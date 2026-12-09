<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Socio;
use App\Models\CategoriaSocio;
use App\Models\HistorialCategoria;
use Illuminate\Support\Facades\DB;
use App\Support\Auditoria;

class SocioController extends Controller
{
    private const MENSAJES_NUMEROS = [
        'numero_socio.unique'      => 'Ese Nº de socio ya pertenece a otra persona (los números no se reutilizan)',
        'numero_socio.integer'     => 'El Nº de socio debe ser un número entero',
        'numero_afiliacion.unique' => 'Ese Nº de afiliación ya está registrado en otro socio',
        'numero_afiliacion.regex'  => 'El Nº de afiliación solo puede tener números',
        'numero_jubilado.unique'   => 'Ese Nº de jubilado ya pertenece a otra persona',
    ];

    /** Número que se sugiere al registrar un socio nuevo */
    public function siguienteNumero()
    {
        return response()->json(['numero_socio' => Socio::siguienteNumero()]);
    }

    public function index(Request $request)
    {
        $query = Socio::with('categoria')
            ->withExists('usuario as tiene_cuenta')
            ->when($request->estado, fn($q) => $q->where('estado_actividad', $request->estado))
            ->when($request->id_categoria, fn($q) => $q->where('id_categoria_actual', $request->id_categoria))
            // Mismo orden que el listado físico: por Nº de socio; luego los que solo tienen Nº de jubilado; al final los sin número
            ->orderByRaw('numero_socio IS NULL, numero_socio, numero_jubilado IS NULL, numero_jubilado, nombres_completos');

        return response()->json($query->get());
    }

    public function show($id)
    {
        $socio = Socio::with('categoria')
            ->withCount(['cuotasMensuales as cuotas_pendientes_count' => function($q) {
                $q->whereIn('estado_cobro', ['Pendiente', 'Parcial', 'Mora']);
            }])
            ->findOrFail($id);

        $cuotasPendientes = $socio->cuotasMensuales()
            ->with('periodo')
            ->whereIn('estado_cobro', ['Pendiente', 'Parcial', 'Mora'])
            ->orderByDesc('created_at')
            ->get();

        return response()->json([
            ...$socio->toArray(),
            'cuotas_pendientes' => $cuotasPendientes,
            'multas_pendientes' => \App\Models\MultaSancion::where('id_socio', $socio->id)
                ->where('estado_cobro', 'Pendiente')->orderBy('fecha_emision')->get(),
            'saldo_anterior' => \App\Models\SaldoAnterior::vigenteDe($socio->id),
        ]);
    }

    /** Certificado de no adeudar de un socio (Directiva / Secretaría) */
    public function certificado(Request $request, $id)
    {
        return $this->responderCertificado(Socio::findOrFail($id), $request->usuario?->correo);
    }

    /** Certificado de no adeudar del propio socio (app móvil / web del socio) */
    public function miCertificado(Request $request)
    {
        if (!$request->usuario->id_socio) {
            return response()->json(['mensaje' => 'Tu cuenta no está vinculada a un socio'], 404);
        }
        return $this->responderCertificado(Socio::findOrFail($request->usuario->id_socio), 'el propio socio');
    }

    private function responderCertificado(Socio $socio, ?string $emitidoPor)
    {
        try {
            $r = \App\Support\Certificado::pdf($socio, $emitidoPor);
        } catch (\DomainException $e) {
            return response()->json(['mensaje' => $e->getMessage()], 422);
        } catch (\RuntimeException $e) {
            return response()->json(['mensaje' => $e->getMessage()], 500);
        }
        return response($r['pdf'], 200, [
            'Content-Type'        => 'application/pdf',
            'Content-Disposition' => "inline; filename=certificado-{$socio->cedula}.pdf",
        ]);
    }

    /** Ficha completa del socio: datos, estado de cuenta, recibos, avisos e historial */
    public function ficha($id)
    {
        $socio = Socio::with('categoria')->withExists('usuario as tiene_cuenta')->findOrFail($id);

        $cuotas = $socio->cuotasMensuales()
            ->with(['periodo', 'categoria', 'detalles.comprobante'])
            ->get()
            ->sortByDesc(fn($c) => $c->periodo->anio * 100 + $c->periodo->mes)
            ->values()
            ->map(fn($c) => [
                'id_cuota'          => $c->id,
                'mes'               => $c->periodo->mes,
                'anio'              => $c->periodo->anio,
                'nombre_categoria'  => $c->categoria->nombre_categoria,
                'monto_generado'    => $c->monto_generado,
                'saldo_pendiente'   => $c->saldo_pendiente,
                'estado_cobro'      => $c->estado_cobro,
                'fecha_vencimiento' => $c->fecha_vencimiento?->format('Y-m-d'),
                'comprobantes'      => $c->detalles->map(fn($d) => $d->comprobante)->filter()
                    ->where('estado', 'Activo')->unique('id')->values()
                    ->map(fn($x) => ['id' => $x->id, 'numero_comprobante' => $x->numero_comprobante, 'fecha_pago' => $x->fecha_pago?->format('Y-m-d'), 'monto_total' => $x->monto_total]),
            ]);

        $comprobantes = $socio->comprobantes()->with('anuladoPor')->orderByDesc('fecha_pago')->orderByDesc('id')->get()
            ->map(fn($c) => [
                'id'                 => $c->id,
                'numero_comprobante' => $c->numero_comprobante,
                'fecha_pago'         => $c->fecha_pago?->format('Y-m-d'),
                'monto_total'        => $c->monto_total,
                'forma_pago'         => $c->forma_pago,
                'estado'             => $c->estado,
                'motivo_anulacion'   => $c->motivo_anulacion,
            ]);

        $avisos = $socio->notificaciones()->latest('id')->take(30)->get(['id', 'tipo', 'asunto', 'mensaje', 'leida', 'created_at']);

        $historial = HistorialCategoria::with('categoria')->where('id_socio', $id)->orderByDesc('fecha_inicio')->get()
            ->map(fn($h) => [
                'nombre_categoria' => $h->categoria->nombre_categoria,
                'cuota_mensual'    => $h->categoria->cuota_mensual,
                'fecha_inicio'     => $h->fecha_inicio?->format('Y-m-d'),
                'fecha_fin'        => $h->fecha_fin?->format('Y-m-d'),
                'motivo_cambio'    => $h->motivo_cambio,
            ]);

        $pendientes = $cuotas->where('estado_cobro', '!=', 'Pagado');

        $multas = \App\Models\MultaSancion::where('id_socio', $id)->orderByDesc('fecha_emision')->orderByDesc('id')->get()
            ->map(fn($m) => [
                'id_multa' => $m->id, 'motivo' => $m->motivo, 'monto' => $m->monto,
                'estado_cobro' => $m->estado_cobro, 'motivo_anulacion' => $m->motivo_anulacion,
                'fecha_emision' => $m->fecha_emision?->format('Y-m-d'), 'fecha_limite_pago' => $m->fecha_limite_pago?->format('Y-m-d'),
            ]);
        $multasPendientes = $multas->where('estado_cobro', 'Pendiente');
        $deudaCuotas = round($pendientes->sum(fn($c) => (float) $c['saldo_pendiente']), 2);
        $deudaMultas = round($multasPendientes->sum(fn($m) => (float) $m['monto']), 2);
        $saldoAnterior = \App\Models\SaldoAnterior::where('id_socio', $id)->whereIn('estado', ['Pendiente', 'Parcial', 'Pagado'])->latest('id')->first();
        $deudaAnterior = $saldoAnterior && in_array($saldoAnterior->estado, \App\Models\SaldoAnterior::VIGENTES, true)
            ? round((float) $saldoAnterior->saldo_pendiente, 2) : 0.0;

        return response()->json([
            'socio'        => $socio,
            'resumen'      => [
                'deuda'        => round($deudaCuotas + $deudaMultas + $deudaAnterior, 2),
                'deuda_cuotas' => $deudaCuotas,
                'deuda_multas' => $deudaMultas,
                'deuda_anterior' => $deudaAnterior,
                'multas_pendientes' => $multasPendientes->count(),
                'pendientes'   => $pendientes->count(),
                'vencidas'     => $pendientes->filter(fn($c) => $c['fecha_vencimiento'] < now()->toDateString())->count(),
                'pagadas'      => $cuotas->where('estado_cobro', 'Pagado')->count(),
                'total_pagado' => round($comprobantes->where('estado', 'Activo')->sum(fn($c) => (float) $c['monto_total']), 2),
            ],
            'cuotas'       => $cuotas,
            'comprobantes' => $comprobantes,
            'avisos'       => $avisos,
            'historial'    => $historial,
            'saldo_anterior' => $saldoAnterior,
            'multas'       => $multas->values(),
        ]);
    }

    public function store(Request $request)
    {
        $request->validate([
            'cedula'              => 'required|string|size:10|unique:socios',
            'nombres_completos'   => 'required|string|max:150',
            'id_categoria_actual' => 'required|exists:categoria_socios,id',
            'fecha_ingreso'       => 'nullable|date|before_or_equal:today', // se completa cuando el socio la dé
            'telefono'            => 'nullable|string|max:15',
            'direccion'           => 'nullable|string|max:250',
            'correo_personal'     => 'nullable|email|max:150',
            'fecha_nacimiento'    => 'nullable|date',
            'genero'              => 'nullable|in:Masculino,Femenino',
            'lugar_nacimiento'    => 'nullable|string|max:100',
            'numero_socio'        => 'nullable|integer|min:1|max:999999|unique:socios,numero_socio',
            'numero_afiliacion'   => ['nullable', 'regex:/^\d{1,20}$/', 'unique:socios,numero_afiliacion'],
        ], self::MENSAJES_NUMEROS);

        DB::beginTransaction();
        try {
            $socio = Socio::create([
                ...$request->only([
                    'cedula', 'nombres_completos', 'telefono',
                    'direccion', 'correo_personal', 'fecha_nacimiento', 'genero', 'lugar_nacimiento',
                    'fecha_ingreso', 'id_categoria_actual', 'numero_afiliacion',
                ]),
                // Si no se indica, se le asigna el siguiente número libre
                'numero_socio'     => $request->filled('numero_socio') ? (int) $request->numero_socio : Socio::siguienteNumero(),
                'estado_actividad' => 'Activo',
            ]);

            HistorialCategoria::create([
                'id_socio'      => $socio->id,
                'id_categoria'  => $request->id_categoria_actual,
                'fecha_inicio'  => $request->fecha_ingreso ?: now()->toDateString(),
                'motivo_cambio' => 'Ingreso inicial del socio',
            ]);

            DB::commit();
            Auditoria::registrar('Socios', 'Socio registrado', "Nº {$socio->numero_socio} · {$socio->nombres_completos} (C.I. {$socio->cedula})", $socio->id);
            return response()->json([
                'mensaje' => "Socio registrado correctamente con el Nº {$socio->numero_socio}",
                'id_socio' => $socio->id, 'numero_socio' => $socio->numero_socio,
            ], 201);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json(['mensaje' => 'Error al registrar el socio'], 500);
        }
    }

    /** Plantilla de Excel para importar socios */
    public function plantilla()
    {
        return response(\App\Support\PlantillaSocios::generar(), 200, [
            'Content-Type'        => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => 'attachment; filename="plantilla-socios.xlsx"',
        ]);
    }

    /**
     * Importa socios desde Excel (.xlsx) o CSV.
     * Sin "confirmar" solo revisa y devuelve el resultado fila por fila; con "confirmar" guarda los correctos.
     */
    public function importar(Request $request)
    {
        $request->validate([
            'archivo'               => 'required|file|max:5120',
            'id_categoria_defecto'  => 'nullable|integer|exists:categoria_socios,id',
            'fecha_ingreso_defecto' => 'nullable|date|before_or_equal:today',
            'confirmar'             => 'nullable|boolean',
            'completar'             => 'nullable|boolean', // llenar datos vacíos de socios ya registrados
            'categorias_hojas'      => 'nullable|json', // {"NOMBRE DE HOJA": id_categoria}
        ], [
            'archivo.required' => 'Selecciona el archivo de Excel',
            'archivo.max'      => 'El archivo es demasiado grande (máximo 5 MB)',
        ]);

        $archivo = $request->file('archivo');
        $extension = strtolower($archivo->getClientOriginalExtension());
        if ($extension === 'xls') {
            return response()->json(['mensaje' => 'Ese es un formato antiguo de Excel. Ábrelo y usa "Guardar como" → "Libro de Excel (.xlsx)".'], 422);
        }
        if (!in_array($extension, ['xlsx', 'csv'], true)) {
            return response()->json(['mensaje' => 'El archivo debe ser de Excel (.xlsx) o CSV'], 422);
        }

        try {
            $hojas = \App\Support\LectorExcel::leer($archivo->getRealPath(), $extension);

            // Padrón físico de la organización (N°, nombres, N° de encuesta/carpeta, sin cédula)
            if (\App\Support\ImportadorPadron::esPadron($hojas)) {
                return $this->importarPadron($request, $hojas, $archivo->getClientOriginalName());
            }

            $categoriasHojas = array_filter(
                array_map('intval', (array) json_decode((string) $request->input('categorias_hojas', '{}'), true)),
            );
            $importador = new \App\Support\ImportadorSocios(
                $request->integer('id_categoria_defecto') ?: null,
                $request->input('fecha_ingreso_defecto') ?: null,
                $categoriasHojas,
            );
            $revision = $importador->revisar($hojas);
        } catch (\DomainException | \RuntimeException $e) {
            return response()->json(['mensaje' => $e->getMessage()], 422);
        }

        if ($revision['resumen']['total'] > \App\Support\LectorExcel::MAX_FILAS) {
            return response()->json(['mensaje' => 'El archivo tiene demasiadas filas (máximo ' . \App\Support\LectorExcel::MAX_FILAS . ')'], 422);
        }

        if (!$request->boolean('confirmar')) {
            return response()->json($revision);
        }

        ['creados' => $creados, 'completados' => $completados] = $importador->importar($revision, $request->boolean('completar'));
        $nombreArchivo = $archivo->getClientOriginalName();
        if ($creados > 0) {
            Auditoria::registrar('Socios', 'Socios importados',
                "{$creados} socios importados desde el archivo \"{$nombreArchivo}\""
                . ($revision['resumen']['errores'] ? " ({$revision['resumen']['errores']} filas con errores no se importaron)" : ''),
                null, $revision['resumen']);
        }
        if ($completados > 0) {
            Auditoria::registrar('Socios', 'Datos completados desde Excel',
                "Se completaron datos vacíos de {$completados} socios ya registrados con el archivo \"{$nombreArchivo}\"",
                null, ['completados' => $completados]);
        }

        $partes = array_filter([
            $creados ? "se importaron {$creados} socios" : null,
            $completados ? "se completaron los datos de {$completados}" : null,
        ]);

        return response()->json([
            'mensaje'     => $partes ? ucfirst(implode(' y ', $partes)) : 'No había socios nuevos ni datos por completar',
            'importados'  => $creados,
            'completados' => $completados,
            'resumen'     => $revision['resumen'],
        ], $creados ? 201 : 200);
    }

    private function importarPadron(Request $request, array $hojas, string $nombreArchivo)
    {
        $importador = new \App\Support\ImportadorPadron();
        $revision = $importador->revisar($hojas);
        if (!$request->boolean('confirmar')) {
            return response()->json($revision);
        }

        ['creados' => $creados, 'completados' => $completados] = $importador->importar($revision);
        $r = $revision['resumen'];
        if ($creados || $completados) {
            Auditoria::registrar('Socios', 'Padrón importado',
                "Archivo \"{$nombreArchivo}\": {$creados} socios nuevos ({$r['jubilados']} jubilados, {$r['por_confirmar']} con categoría por confirmar)"
                . ($completados ? " y se completaron los datos de {$completados} ya registrados" : ''),
                null, $r);
        }
        $partes = array_filter([
            $creados ? "se registraron {$creados} socios" : null,
            $completados ? "se completaron los datos de {$completados}" : null,
        ]);
        return response()->json([
            'mensaje'     => $partes ? ucfirst(implode(' y ', $partes)) : 'No había socios nuevos ni datos por completar',
            'importados'  => $creados,
            'completados' => $completados,
            'resumen'     => $r,
        ], $creados ? 201 : 200);
    }

    /** Confirma la categoría de un socio importado del padrón (desde ahí se le generan cuotas) */
    public function confirmarCategoria(Request $request, $id)
    {
        $socio = Socio::with('categoria')->findOrFail($id);
        $request->validate(['id_categoria' => 'required|exists:categoria_socios,id']);

        DB::transaction(function () use ($socio, $request) {
            // La categoría provisional nunca rigió: se corrige el registro abierto en vez de abrir uno nuevo
            HistorialCategoria::where('id_socio', $socio->id)->whereNull('fecha_fin')
                ->update(['id_categoria' => $request->id_categoria, 'motivo_cambio' => 'Categoría confirmada']);
            $socio->update(['id_categoria_actual' => $request->id_categoria, 'categoria_por_confirmar' => false]);
        });

        $socio->load('categoria');
        Auditoria::registrar('Socios', 'Categoría confirmada', "{$socio->nombres_completos}: {$socio->categoria->nombre_categoria}", $socio->id);
        return response()->json([
            'mensaje' => "Categoría confirmada: {$socio->categoria->nombre_categoria}. Desde ahora se le generan sus cuotas.",
        ]);
    }

    public function update(Request $request, $id)
    {
        $socio = Socio::findOrFail($id);

        $request->validate([
            'cedula'            => 'sometimes|nullable|string|size:10|unique:socios,cedula,' . $socio->id,
            'numero_jubilado'   => 'nullable|integer|min:1|max:999999|unique:socios,numero_jubilado,' . $socio->id,
            'numero_carpeta'    => 'nullable|string|max:20',
            'observacion'       => 'nullable|string|max:255',
            'color_listado'     => 'nullable|in:amarillo,rojo',
            'nombres_completos' => 'sometimes|required|string|max:150',
            'telefono'          => 'nullable|string|max:15',
            'direccion'         => 'nullable|string|max:250',
            'correo_personal'   => 'nullable|email|max:150',
            'fecha_nacimiento'  => 'nullable|date',
            'fecha_ingreso'     => 'nullable|date|before_or_equal:today',
            'genero'            => 'nullable|in:Masculino,Femenino',
            'lugar_nacimiento'  => 'nullable|string|max:100',
            'estado_actividad'  => 'nullable|in:Activo,Inactivo,Retirado,Fallecido',
            'fecha_fallecimiento' => 'nullable|date|before_or_equal:today',
            'numero_socio'      => 'sometimes|required|integer|min:1|max:999999|unique:socios,numero_socio,' . $socio->id,
            'numero_afiliacion' => ['nullable', 'regex:/^\d{1,20}$/', 'unique:socios,numero_afiliacion,' . $socio->id],
        ], [
            'cedula.unique' => 'Ya existe otro socio con esa cédula',
            'cedula.size'   => 'La cédula debe tener 10 dígitos',
            ...self::MENSAJES_NUMEROS,
        ]);

        $campos = $request->only([
            'cedula', 'nombres_completos', 'telefono', 'direccion', 'correo_personal',
            'fecha_nacimiento', 'genero', 'lugar_nacimiento', 'estado_actividad', 'numero_socio', 'numero_afiliacion',
            'fecha_fallecimiento', 'numero_jubilado', 'numero_carpeta', 'observacion', 'color_listado', 'fecha_ingreso',
        ]);
        // La fecha de fallecimiento solo tiene sentido con ese estado
        $estadoFinal = $campos['estado_actividad'] ?? $socio->estado_actividad;
        if ($estadoFinal !== 'Fallecido' && ($socio->fecha_fallecimiento || array_key_exists('fecha_fallecimiento', $campos))) {
            $campos['fecha_fallecimiento'] = null;
        }
        $antes = array_map(fn($v) => $v instanceof \DateTimeInterface ? $v->format('Y-m-d') : $v, $socio->only(array_keys($campos)));
        $socio->update($campos);

        // Un socio fallecido ya no puede entrar a la app (su Nº de socio sigue siendo suyo)
        if ($estadoFinal === 'Fallecido' && $socio->usuario?->estado_activo) {
            $socio->usuario->update(['estado_activo' => false]);
        }

        if ($cambios = Auditoria::cambios($antes, $campos)) {
            $accion = isset($cambios['estado_actividad']) ? "Estado cambiado a {$campos['estado_actividad']}" : 'Datos editados';
            Auditoria::registrar('Socios', $accion,
                "{$socio->nombres_completos}: " . implode(', ', array_keys($cambios)), $socio->id, $cambios);
        }

        return response()->json(['mensaje' => 'Socio actualizado correctamente']);
    }

    public function cambiarCategoria(Request $request, $id)
    {
        $request->validate([
            'id_categoria_nueva' => 'required|exists:categoria_socios,id',
            'fecha_cambio'       => 'required|date',
            'motivo_cambio'      => 'nullable|string|max:200',
        ]);

        DB::beginTransaction();
        try {
            HistorialCategoria::where('id_socio', $id)
                ->whereNull('fecha_fin')
                ->update(['fecha_fin' => $request->fecha_cambio]);

            HistorialCategoria::create([
                'id_socio'      => $id,
                'id_categoria'  => $request->id_categoria_nueva,
                'fecha_inicio'  => $request->fecha_cambio,
                'motivo_cambio' => $request->motivo_cambio ?? 'Cambio de categoría',
            ]);

            $socio = Socio::with('categoria')->findOrFail($id);
            $anterior = $socio->categoria?->nombre_categoria;
            $socio->update([
                'id_categoria_actual'     => $request->id_categoria_nueva,
                'categoria_por_confirmar' => false,
            ]);

            DB::commit();
            $nueva = CategoriaSocio::find($request->id_categoria_nueva)?->nombre_categoria;
            Auditoria::registrar('Socios', 'Categoría cambiada',
                "{$socio->nombres_completos}: {$anterior} → {$nueva}" . ($request->motivo_cambio ? " ({$request->motivo_cambio})" : ''),
                $socio->id);
            return response()->json(['mensaje' => 'Categoría actualizada correctamente']);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json(['mensaje' => 'Error al cambiar la categoría'], 500);
        }
    }

    public function porCategoria()
    {
        $categorias = CategoriaSocio::withCount([
            'socios as total_socios_activos' => fn($q) => $q->where('estado_actividad', 'Activo')
        ])->get();

        return response()->json($categorias);
    }

    public function miPerfil(Request $request)
    {
    $socio = Socio::with('categoria')->findOrFail($request->usuario->id_socio);

    return response()->json([
        ...$socio->toArray(),
        'nombre_categoria' => $socio->categoria->nombre_categoria,
        'cuota_mensual'    => $socio->categoria->cuota_mensual,
    ]);
    }

    public function actualizarMiPerfil(Request $request)
    {
        $usuario = $request->usuario;
        $socio = Socio::findOrFail($usuario->id_socio);

        $socio->update($request->only(['telefono', 'direccion', 'correo_personal']));

        return response()->json(['mensaje' => 'Perfil actualizado correctamente']);
    }
}