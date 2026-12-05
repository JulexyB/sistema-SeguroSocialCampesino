<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\ComprobanteIngreso;
use App\Support\ComprobantePago;
use App\Support\ReciboTermico;
use App\Models\Notificacion;
use App\Support\Auditoria;
use Illuminate\Support\Facades\DB;

class ComprobanteController extends Controller
{
    /** Un socio solo puede ver sus propios comprobantes */
    private function puedeVer(Request $request, int $idSocio): bool
    {
        $usuario = $request->usuario;
        if ($usuario->rol->nombre_rol !== 'Socio') return true;
        return (int) $usuario->id_socio === $idSocio;
    }

    /** Historial completo de recibos emitidos (respaldo institucional) */
    public function index(Request $request)
    {
        $q = trim((string) $request->query('q', ''));

        $comprobantes = ComprobanteIngreso::with(['socio.categoria', 'secretaria', 'anuladoPor', 'detalles.cuota.periodo'])
            ->when($request->desde, fn($x) => $x->whereDate('fecha_pago', '>=', $request->desde))
            ->when($request->hasta, fn($x) => $x->whereDate('fecha_pago', '<=', $request->hasta))
            ->when($request->forma_pago, fn($x) => $x->where('forma_pago', $request->forma_pago))
            ->when($q !== '', fn($x) => $x->where(function ($w) use ($q) {
                $w->where('numero_comprobante', 'ilike', "%{$q}%")
                  ->orWhereHas('socio', fn($s) => $s
                      ->where('nombres_completos', 'ilike', "%{$q}%")
                      ->orWhere('cedula', 'ilike', "%{$q}%"));
            }))
            ->orderByDesc('fecha_pago')
            ->orderByDesc('id')
            ->get()
            ->map(fn($c) => [
                'id'                 => $c->id,
                'numero_comprobante' => $c->numero_comprobante,
                'fecha_pago'         => $c->fecha_pago?->format('Y-m-d'),
                'hora'               => $c->created_at?->format('H:i'),
                'monto_total'        => $c->monto_total,
                'forma_pago'         => $c->forma_pago,
                'estado'             => $c->estado,
                'id_socio'           => $c->id_socio,
                'nombres_completos'  => $c->socio?->nombres_completos,
                'cedula'             => $c->socio?->cedula,
                'registrado_por'     => $c->secretaria?->correo,
                'motivo_anulacion'   => $c->motivo_anulacion,
                'anulado_por'        => $c->anuladoPor?->correo,
                'fecha_anulacion'    => $c->fecha_anulacion?->format('Y-m-d H:i'),
                'periodos'           => $c->detalles
                    ->map(fn($d) => $d->cuota?->periodo ? sprintf('%02d/%d', $d->cuota->periodo->mes, $d->cuota->periodo->anio) : $d->descripcion_rubro)
                    ->implode(', '),
            ]);

        return response()->json($comprobantes);
    }

    /**
     * Anula un recibo cobrado por error: devuelve el saldo a las cuotas,
     * deja constancia de quién, cuándo y por qué, y avisa al socio.
     */
    public function anular(Request $request, $id)
    {
        $request->validate(['motivo' => 'required|string|min:5|max:300']);

        $comp = ComprobanteIngreso::with('detalles.cuota.periodo')->findOrFail($id);
        if ($comp->estado === 'Anulado') {
            return response()->json(['mensaje' => 'Este recibo ya está anulado'], 400);
        }

        DB::transaction(function () use ($comp, $request) {
            foreach ($comp->detalles as $d) {
                // Multa cobrada en este recibo: vuelve a quedar pendiente
                if ($d->id_multa) {
                    \App\Models\MultaSancion::where('id', $d->id_multa)->where('estado_cobro', 'Cobrado')
                        ->update(['estado_cobro' => 'Pendiente']);
                    continue;
                }
                // Abono al saldo anterior: se devuelve lo cobrado (salvo que el saldo se haya anulado después)
                if ($d->id_saldo_anterior) {
                    $s = \App\Models\SaldoAnterior::find($d->id_saldo_anterior);
                    if ($s && $s->estado !== 'Anulado') {
                        $pendiente = min((float) $s->monto_original, round((float) $s->saldo_pendiente + (float) $d->monto_cobrado, 2));
                        $s->update([
                            'saldo_pendiente' => $pendiente,
                            'estado'          => $pendiente >= (float) $s->monto_original ? 'Pendiente' : 'Parcial',
                        ]);
                    }
                    continue;
                }
                $cuota = $d->cuota;
                if (!$cuota) continue;
                $saldo = min((float) $cuota->monto_generado, round((float) $cuota->saldo_pendiente + (float) $d->monto_cobrado, 2));
                $cuota->update([
                    'saldo_pendiente' => $saldo,
                    'estado_cobro'    => $saldo >= (float) $cuota->monto_generado ? 'Pendiente' : 'Parcial',
                ]);
            }

            $comp->update([
                'estado'           => 'Anulado',
                'motivo_anulacion' => $request->motivo,
                'id_usuario_anula' => $request->usuario->id,
                'fecha_anulacion'  => now(),
            ]);

            Notificacion::create([
                'id_socio'          => $comp->id_socio,
                'id_usuario_genera' => $request->usuario->id,
                'tipo'              => 'Informacion',
                'asunto'            => 'Recibo anulado — ' . $comp->numero_comprobante,
                'mensaje'           => "El recibo {$comp->numero_comprobante} por \$" . number_format($comp->monto_total, 2)
                    . " fue anulado. Motivo: {$request->motivo}. Las cuotas correspondientes vuelven a quedar pendientes.",
                'leida'             => false,
            ]);
        });

        Auditoria::registrar('Cobros', 'Recibo anulado',
            "Recibo {$comp->numero_comprobante} por \$" . number_format($comp->monto_total, 2) . ". Motivo: {$request->motivo}",
            $comp->id);

        return response()->json(['mensaje' => "Recibo {$comp->numero_comprobante} anulado"]);
    }

    /** Cierre de caja: resumen imprimible de lo cobrado en un día */
    public function cierreCaja(Request $request)
    {
        $request->validate(['fecha' => 'nullable|date']);
        if (!class_exists(\Dompdf\Dompdf::class)) {
            return response()->json(['mensaje' => 'Falta instalar la librería de PDF (composer require dompdf/dompdf)'], 500);
        }

        $fecha = $request->fecha ? \Carbon\Carbon::parse($request->fecha) : now();
        $lista = ComprobanteIngreso::with(['socio', 'secretaria', 'detalles.cuota.periodo'])
            ->whereDate('fecha_pago', $fecha->toDateString())
            ->orderBy('id')
            ->get();

        $activos = $lista->where('estado', 'Activo');
        $porForma = collect(['Efectivo', 'Transferencia', 'Deposito'])->mapWithKeys(fn($f) => [$f => [
            'cantidad' => $activos->where('forma_pago', $f)->count(),
            'total'    => $activos->where('forma_pago', $f)->sum('monto_total'),
        ]]);

        $html = view('pdf.cierre_caja', [
            'fecha'    => $fecha,
            'lista'    => $lista,
            'total'    => $activos->sum('monto_total'),
            'porForma' => $porForma,
            'generado' => $request->usuario?->correo,
        ])->render();

        $pdf = new \Dompdf\Dompdf(['isRemoteEnabled' => false, 'defaultFont' => 'DejaVu Sans']);
        $pdf->loadHtml($html, 'UTF-8');
        $pdf->setPaper('A4', 'portrait');
        $pdf->render();

        return response($pdf->output(), 200, [
            'Content-Type'        => 'application/pdf',
            'Content-Disposition' => 'inline; filename=cierre-caja-' . $fecha->format('Y-m-d') . '.pdf',
        ]);
    }

    public function show(Request $request, $id)
    {
        $comprobante = ComprobanteIngreso::with([
            'socio.categoria',
            'secretaria',
            'detalles.cuota.periodo',
        ])->findOrFail($id);

        if (!$this->puedeVer($request, $comprobante->id_socio)) {
            return response()->json(['mensaje' => 'No tienes permisos para ver este comprobante'], 403);
        }

        return response()->json($comprobante);
    }

    public function porSocio(Request $request, $id_socio)
    {
        if (!$this->puedeVer($request, (int) $id_socio)) {
            return response()->json(['mensaje' => 'No tienes permisos para ver estos comprobantes'], 403);
        }

        $comprobantes = ComprobanteIngreso::with('socio')
            ->where('id_socio', $id_socio)
            ->orderByDesc('fecha_pago')
            ->orderByDesc('id')
            ->get();

        return response()->json($comprobantes);
    }

    public function misComprobantes(Request $request)
    {
        $comprobantes = ComprobanteIngreso::where('id_socio', $request->usuario->id_socio)
            ->orderByDesc('fecha_pago')
            ->orderByDesc('id')
            ->get();

        return response()->json($comprobantes);
    }

    public function generarPDF(Request $request, $id)
    {
        $comp = ComprobanteIngreso::with([
            'socio.categoria',
            'secretaria',
            'detalles.cuota.periodo',
        ])->findOrFail($id);

        if (!$this->puedeVer($request, $comp->id_socio)) {
            return response()->json(['mensaje' => 'No tienes permisos para ver este comprobante'], 403);
        }

        if (!class_exists(\Dompdf\Dompdf::class)) {
            return response()->json([
                'mensaje' => 'Falta instalar la librería de PDF. Ejecuta: composer require dompdf/dompdf',
            ], 500);
        }

        // Por defecto, el comprobante con el formato de la organización.
        // ?formato=termico da el recibo para impresora de rollo (80 mm, o ?ancho=58).
        $contenido = $request->query('formato') === 'termico'
            ? ReciboTermico::pdf($comp, (int) $request->query('ancho', config('app.recibo_ancho_mm', 80)))
            : ComprobantePago::pdf($comp);

        return response($contenido, 200, [
            'Content-Type'        => 'application/pdf',
            'Content-Disposition' => "inline; filename=recibo-{$comp->numero_comprobante}.pdf",
        ]);
    }
}
