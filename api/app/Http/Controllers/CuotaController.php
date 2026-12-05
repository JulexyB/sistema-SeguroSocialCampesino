<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Periodo;
use App\Models\CuotaMensual;
use App\Models\ComprobanteIngreso;
use App\Models\DetalleComprobante;
use App\Models\Socio;
use App\Models\Notificacion;
use App\Models\Configuracion;
use App\Models\MultaSancion;
use App\Support\Auditoria;
use App\Support\CicloCuotas;
use Illuminate\Support\Facades\DB;

class CuotaController extends Controller
{
    // Períodos
    public function listarPeriodos()
    {
        return response()->json(
            Periodo::orderByDesc('anio')->orderByDesc('mes')->get()
        );
    }

    public function crearPeriodo(Request $request)
    {
        $request->validate([
            'mes'  => 'required|integer|min:1|max:12',
            'anio' => 'required|integer|min:2020|max:2099',
        ]);

        if (Periodo::where('mes', $request->mes)->where('anio', $request->anio)->exists()) {
            return response()->json(['mensaje' => "Ya existe el período {$request->mes}/{$request->anio}"], 409);
        }

        $fechaInicio = \Carbon\Carbon::create($request->anio, $request->mes, 1);
        $fechaFin    = $fechaInicio->copy()->endOfMonth();

        $periodo = Periodo::create([
            'mes'         => $request->mes,
            'anio'        => $request->anio,
            'fecha_inicio' => $fechaInicio->toDateString(),
            'fecha_fin'   => $fechaFin->toDateString(),
            'cerrado'     => false,
        ]);

        Auditoria::registrar('Cuotas', 'Período creado', 'Período ' . self::MESES[$periodo->mes - 1] . " {$periodo->anio}", $periodo->id);

        return response()->json([
            'mensaje'    => 'Período creado correctamente',
            'id_periodo' => $periodo->id,
            'mes'        => $periodo->mes,
            'anio'       => $periodo->anio,
        ], 201);
    }

    // Cuotas
    public function listarCuotas(Request $request, $id_periodo)
    {
        $cuotas = CuotaMensual::with(['socio', 'categoria', 'periodo', 'detalles.comprobante'])
            ->where('id_periodo', $id_periodo)
            ->when($request->estado, fn($q) => $q->where('estado_cobro', $request->estado))
            ->orderBy('id')
            ->get()
            ->map(fn($c) => [
                'id_cuota'          => $c->id,
                'id_socio'          => $c->id_socio,
                'cedula'            => $c->socio->cedula,
                'numero_socio'      => $c->socio->numero_socio,
                'nombres_completos' => $c->socio->nombres_completos,
                'nombre_categoria'  => $c->categoria->nombre_categoria,
                'cuota_mensual'     => $c->categoria->cuota_mensual,
                'monto_generado'    => $c->monto_generado,
                'saldo_pendiente'   => $c->saldo_pendiente,
                'estado_cobro'      => $c->estado_cobro,
                'fecha_vencimiento' => $c->fecha_vencimiento?->format('Y-m-d'),
                'mes'               => $c->periodo->mes,
                'anio'              => $c->periodo->anio,
                'comprobantes'      => self::comprobantesDe($c),
            ]);

        return response()->json($cuotas);
    }

    /** Recibos emitidos para una cuota (puede haber varios si se pagó en abonos) */
    private static function comprobantesDe(CuotaMensual $c): array
    {
        return $c->detalles
            ->map(fn($d) => $d->comprobante)
            ->filter()
            ->unique('id')
            ->sortBy('id')
            ->map(fn($comp) => [
                'id'                 => $comp->id,
                'numero_comprobante' => $comp->numero_comprobante,
                'fecha_pago'         => $comp->fecha_pago?->format('Y-m-d'),
                'monto_total'        => $comp->monto_total,
                'estado'             => $comp->estado,
            ])
            ->values()
            ->all();
    }

    public function generarCuotas(Request $request, $id_periodo)
    {
        $periodo = Periodo::findOrFail($id_periodo);

        if ($periodo->cerrado) {
            return response()->json(['mensaje' => 'El período ya está cerrado'], 400);
        }

        if (!Socio::where('estado_actividad', 'Activo')->exists()) {
            return response()->json(['mensaje' => 'No hay socios activos'], 400);
        }

        $r = CicloCuotas::generarCuotas($periodo, true, $request->usuario->id);
        $generadas = $r['generadas'];
        $omitidas  = $r['omitidas'];

        Auditoria::registrar('Cuotas', 'Cuotas generadas',
            "{$generadas} cuotas generadas para " . self::MESES[$periodo->mes - 1] . " {$periodo->anio}"
            . ($omitidas ? " ({$omitidas} ya existían)" : '')
            . ($r['sin_monto'] ? " · {$r['sin_monto']} socios omitidos: su categoría no tiene monto" : ''),
            $periodo->id);

        return response()->json([
            'mensaje'   => 'Cuotas generadas correctamente',
            'generadas' => $generadas,
            'omitidas'  => $omitidas,
            'sin_monto' => $r['sin_monto'],
            'por_confirmar' => $r['por_confirmar'],
        ]);
    }

    public function registrarPago(Request $request, $id_cuota)
    {
        $request->validate([
            'monto_pagado' => 'required|numeric|min:0.01',
            'forma_pago'   => 'nullable|string|in:Efectivo,Transferencia,Deposito',
            'observaciones' => 'nullable|string|max:300',
        ]);

        $cuota = CuotaMensual::with(['socio', 'periodo', 'categoria'])->findOrFail($id_cuota);

        if ($cuota->estado_cobro === 'Pagado') {
            return response()->json(['mensaje' => 'Esta cuota ya está pagada'], 400);
        }

        if ($request->monto_pagado > $cuota->saldo_pendiente) {
            return response()->json([
                'mensaje' => "El monto no puede ser mayor al saldo pendiente (\${$cuota->saldo_pendiente})"
            ], 400);
        }

        try {
            $resultado = DB::transaction(fn() => $this->procesarPago(
                $request,
                $cuota->id_socio,
                [['cuota' => $cuota, 'monto' => (float) $request->monto_pagado]]
            ));
        } catch (\Exception $e) {
            report($e);
            return response()->json(['mensaje' => 'Error al registrar el pago'], 500);
        }

        $cuota->refresh();

        return response()->json([
            'mensaje'            => 'Pago registrado correctamente',
            'id_comprobante'     => $resultado['comprobante']->id,
            'numero_comprobante' => $resultado['comprobante']->numero_comprobante,
            'monto_total'        => $resultado['comprobante']->monto_total,
            'estado_cuota'       => $cuota->estado_cobro,
            'saldo_pendiente'    => $cuota->saldo_pendiente,
        ], 201);
    }

    /**
     * Paga por completo varias cuotas de un mismo socio con un solo comprobante.
     */
    public function pagarVarias(Request $request)
    {
        $request->validate([
            'ids'           => 'nullable|array',          // cuotas
            'ids.*'         => 'integer',
            'multas'        => 'nullable|array',          // multas por inasistencia
            'multas.*'      => 'integer',
            'saldo_anterior'       => 'nullable|array',  // abono a la deuda que venía del cuaderno
            'saldo_anterior.id'    => 'required_with:saldo_anterior|integer',
            'saldo_anterior.monto' => 'required_with:saldo_anterior|numeric|min:0.01',
            'forma_pago'    => 'nullable|string|in:Efectivo,Transferencia,Deposito',
            'observaciones' => 'nullable|string|max:300',
        ]);

        $saldo = null;
        $abono = 0.0;
        if ($request->filled('saldo_anterior.id')) {
            $saldo = \App\Models\SaldoAnterior::whereIn('estado', \App\Models\SaldoAnterior::VIGENTES)->find($request->input('saldo_anterior.id'));
            if (!$saldo) {
                return response()->json(['mensaje' => 'El saldo anterior ya está pagado o anulado'], 400);
            }
            $abono = round((float) $request->input('saldo_anterior.monto'), 2);
            if ($abono > (float) $saldo->saldo_pendiente) {
                return response()->json(['mensaje' => "El abono no puede ser mayor al saldo anterior pendiente (\${$saldo->saldo_pendiente})"], 400);
            }
        }

        $cuotas = CuotaMensual::with(['periodo', 'categoria'])
            ->whereIn('id', $request->ids ?? [])
            ->where('estado_cobro', '!=', 'Pagado')
            ->get();
        $multas = MultaSancion::whereIn('id', $request->multas ?? [])
            ->where('estado_cobro', 'Pendiente')
            ->get();

        if ($cuotas->isEmpty() && $multas->isEmpty() && !$saldo) {
            return response()->json(['mensaje' => 'Lo seleccionado ya está pagado o anulado'], 400);
        }

        $socios = $cuotas->pluck('id_socio')->merge($multas->pluck('id_socio'))
            ->when($saldo, fn($c) => $c->push($saldo->id_socio))->unique();
        if ($socios->count() > 1) {
            return response()->json(['mensaje' => 'Todo lo que se cobra en un recibo debe ser del mismo socio'], 400);
        }

        // toBase(): con una colección Eloquent vacía, merge() intentaría leer getKey() de arreglos
        $lineas = $cuotas->toBase()->map(fn($c) => ['cuota' => $c, 'monto' => (float) $c->saldo_pendiente])
            ->merge($multas->toBase()->map(fn($m) => ['multa' => $m, 'monto' => (float) $m->monto]))
            ->when($saldo, fn($c) => $c->prepend(['saldo' => $saldo, 'monto' => $abono]))  // lo más antiguo primero
            ->all();

        try {
            $resultado = DB::transaction(fn() => $this->procesarPago($request, $socios->first(), $lineas));
        } catch (\Exception $e) {
            report($e);
            return response()->json(['mensaje' => 'Error al registrar el pago'], 500);
        }

        return response()->json([
            'mensaje'            => 'Pago registrado correctamente',
            'id_comprobante'     => $resultado['comprobante']->id,
            'numero_comprobante' => $resultado['comprobante']->numero_comprobante,
            'monto_total'        => $resultado['comprobante']->monto_total,
            'cuotas_pagadas'     => $cuotas->count(),
            'multas_pagadas'     => $multas->count(),
            'abono_saldo_anterior' => $saldo ? number_format($abono, 2, '.', '') : null,
        ], 201);
    }

    /**
     * Actualiza saldos, emite el comprobante con su detalle y avisa al socio.
     * Debe llamarse dentro de una transacción.
     */
    private function procesarPago(Request $request, int $idSocio, array $lineas): array
    {
        $total = round(array_sum(array_column($lineas, 'monto')), 2);

        $comprobante = ComprobanteIngreso::create([
            'id_socio'              => $idSocio,
            'id_usuario_secretaria' => $request->usuario->id,
            'numero_comprobante'    => 'TMP-' . uniqid(),
            'fecha_pago'            => now()->toDateString(),
            'monto_total'           => $total,
            'forma_pago'            => $request->forma_pago ?? 'Efectivo',
            'estado'                => 'Activo',
        ]);

        // Número legible y único: COMP-2026-000123
        $comprobante->update([
            'numero_comprobante' => sprintf('COMP-%s-%06d', now()->year, $comprobante->id),
        ]);

        $periodos = [];
        foreach ($lineas as $linea) {
            $monto = $linea['monto'];

            // Saldo anterior (deuda del cuaderno): se puede abonar por partes
            if (isset($linea['saldo'])) {
                $s = $linea['saldo'];
                $restante = round((float) $s->saldo_pendiente - $monto, 2);
                $estado = $restante <= 0 ? 'Pagado' : 'Parcial';
                $s->update(['saldo_pendiente' => max($restante, 0), 'estado' => $estado]);
                DetalleComprobante::create([
                    'id_comprobante'    => $comprobante->id,
                    'id_saldo_anterior' => $s->id,
                    'tipo_rubro'        => 'Otro',
                    'descripcion_rubro' => mb_substr('Saldo anterior: ' . $s->descripcion, 0, 200),
                    'monto_cobrado'     => $monto,
                    'estado_linea'      => $estado,
                    'observaciones'     => $request->observaciones,
                ]);
                $periodos[] = $estado === 'Pagado' ? 'saldo anterior (cancelado)' : 'abono al saldo anterior';
                continue;
            }

            // Multa por inasistencia: se cobra completa
            if (isset($linea['multa'])) {
                $multa = $linea['multa'];
                $multa->update(['estado_cobro' => 'Cobrado']);
                DetalleComprobante::create([
                    'id_comprobante'    => $comprobante->id,
                    'id_cuota'          => null,
                    'id_multa'          => $multa->id,
                    'tipo_rubro'        => 'Multa',
                    'descripcion_rubro' => mb_substr('Multa: ' . $multa->motivo, 0, 200),
                    'monto_cobrado'     => $monto,
                    'estado_linea'      => 'Pagado',
                    'observaciones'     => $request->observaciones,
                ]);
                $periodos[] = 'multa por inasistencia';
                continue;
            }

            $cuota = $linea['cuota'];

            $nuevoSaldo  = round($cuota->saldo_pendiente - $monto, 2);
            $nuevoEstado = $nuevoSaldo <= 0 ? 'Pagado' : 'Parcial';

            $cuota->update([
                'saldo_pendiente' => max($nuevoSaldo, 0),
                'estado_cobro'    => $nuevoEstado,
            ]);

            DetalleComprobante::create([
                'id_comprobante'    => $comprobante->id,
                'id_cuota'          => $cuota->id,
                'id_multa'          => null,
                'tipo_rubro'        => 'Cuota',
                'descripcion_rubro' => "Cuota mensual {$cuota->periodo->mes}/{$cuota->periodo->anio} - {$cuota->categoria->nombre_categoria}",
                'monto_cobrado'     => $monto,
                'estado_linea'      => $nuevoEstado,
                'observaciones'     => $request->observaciones,
            ]);

            $periodos[] = self::MESES[$cuota->periodo->mes - 1] . ' ' . $cuota->periodo->anio;
        }

        // Aviso al socio: lo verá en su bandeja (web y app móvil)
        Notificacion::create([
            'id_socio'          => $idSocio,
            'id_usuario_genera' => $request->usuario->id,
            'tipo'              => 'Informacion',
            'asunto'            => 'Pago registrado — ' . $comprobante->numero_comprobante,
            'mensaje'           => sprintf(
                'Se registró tu pago de $%s (%s) correspondiente a: %s. Puedes descargar tu recibo en la sección de comprobantes.',
                number_format($total, 2),
                $comprobante->forma_pago,
                implode(', ', $periodos)
            ),
            'leida'             => false,
        ]);

        $socio = \App\Models\Socio::find($idSocio);
        Auditoria::registrar('Cobros', 'Pago registrado',
            sprintf('Recibo %s por $%s (%s) a %s — %s',
                $comprobante->numero_comprobante, number_format($total, 2), $comprobante->forma_pago,
                $socio?->nombres_completos ?? "socio #{$idSocio}", implode(', ', $periodos)),
            $comprobante->id);

        return ['comprobante' => $comprobante->fresh()];
    }

    private const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
        'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

    public function misCuotas(Request $request)
    {
        $cuotas = CuotaMensual::with('periodo', 'categoria', 'detalles.comprobante')
            ->where('id_socio', $request->usuario->id_socio)
            ->orderByDesc('created_at')
            ->get()
            ->map(fn($c) => [
                'id_cuota'          => $c->id,
                'monto_generado'    => $c->monto_generado,
                'saldo_pendiente'   => $c->saldo_pendiente,
                'estado_cobro'      => $c->estado_cobro,
                'fecha_vencimiento' => $c->fecha_vencimiento?->format('Y-m-d'),
                'mes'               => $c->periodo->mes,
                'anio'              => $c->periodo->anio,
                'nombre_categoria'  => $c->categoria->nombre_categoria,
                'comprobantes'      => self::comprobantesDe($c),
            ]);

        return response()->json($cuotas);
    }
}