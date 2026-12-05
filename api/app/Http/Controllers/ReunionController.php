<?php

namespace App\Http\Controllers;

use App\Models\Asistencia;
use App\Models\CategoriaSocio;
use App\Models\MultaSancion;
use App\Models\Notificacion;
use App\Models\Reunion;
use App\Models\Socio;
use App\Support\Auditoria;
use App\Support\CicloCuotas;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ReunionController extends Controller
{
    private static function fechaTexto(Reunion $r): string
    {
        return $r->fecha->format('d/m/Y') . ($r->hora ? " a las {$r->hora}" : '');
    }

    /** Categorías activas que tienen multa por inasistencia (para mostrarlas en pantalla) */
    private static function multasPorCategoria()
    {
        return CategoriaSocio::where('estado_activo', true)->where('multa_inasistencia', '>', 0)->orderBy('id')
            ->get(['id', 'nombre_categoria', 'multa_inasistencia'])
            ->map(fn($c) => ['nombre_categoria' => $c->nombre_categoria, 'multa' => (float) $c->multa_inasistencia])->values();
    }

    public function index()
    {
        $reuniones = Reunion::withCount([
            'asistencias as presentes'    => fn($q) => $q->where('estado', 'Presente'),
            'asistencias as ausentes'     => fn($q) => $q->where('estado', 'Ausente'),
            'asistencias as justificados' => fn($q) => $q->where('estado', 'Justificado'),
            'multas as multas'            => fn($q) => $q->where('estado_cobro', '!=', 'Anulado'),
        ])->withSum(['multas as multas_cobradas' => fn($q) => $q->where('estado_cobro', 'Cobrado')], 'monto')
            ->withSum(['multas as multas_total' => fn($q) => $q->where('estado_cobro', '!=', 'Anulado')], 'monto')
            ->orderByDesc('fecha')->orderByDesc('id')->get();

        return response()->json([
            'reuniones'      => $reuniones,
            'socios_activos' => Socio::where('estado_actividad', 'Activo')->count(),
            'multas_categoria' => self::multasPorCategoria(),
        ]);
    }

    public function store(Request $request)
    {
        $datos = $request->validate([
            'titulo'      => 'required|string|max:150',
            'tipo'        => 'required|in:Asamblea,Reunión,Minga',
            'fecha'       => 'required|date',
            'hora'        => ['nullable', 'regex:/^\d{2}:\d{2}$/'],
            'lugar'       => 'nullable|string|max:200',
            'descripcion' => 'nullable|string|max:2000',
            'convocar'    => 'boolean',
        ]);

        $reunion = Reunion::create($datos + ['id_usuario_crea' => $request->usuario->id, 'estado' => 'Programada']);
        $avisados = 0;

        if ($request->boolean('convocar')) {
            $texto = sprintf('%s: "%s" el %s%s.%s',
                $reunion->tipo === 'Minga' ? 'Convocatoria a minga' : "Convocatoria a {$reunion->tipo}",
                $reunion->titulo, self::fechaTexto($reunion),
                $reunion->lugar ? " en {$reunion->lugar}" : '',
                $reunion->descripcion ? " {$reunion->descripcion}" : '');

            // A cada socio se le indica la multa de su propia categoría (si tiene)
            foreach (Socio::with('categoria')->where('estado_actividad', 'Activo')->get() as $socio) {
                $multa = (float) ($socio->categoria?->multa_inasistencia ?? 0);
                Notificacion::create([
                    'id_socio' => $socio->id, 'id_usuario_genera' => $request->usuario->id, 'tipo' => 'Informacion',
                    'asunto' => "Convocatoria: {$reunion->titulo}",
                    'mensaje' => $texto . ($multa > 0 ? sprintf(' La inasistencia sin justificación tiene una multa de $%s.', number_format($multa, 2)) : ''),
                    'leida' => false,
                ]);
                $avisados++;
            }
        }

        Auditoria::registrar('Reuniones', 'Reunión programada',
            "{$reunion->tipo} \"{$reunion->titulo}\" el " . self::fechaTexto($reunion) . ($avisados ? " · {$avisados} socios convocados" : ''),
            $reunion->id);

        return response()->json(['mensaje' => $avisados ? "Reunión creada y {$avisados} socios convocados" : 'Reunión creada', 'reunion' => $reunion], 201);
    }

    /** Detalle con la lista de asistencia (socios activos + quienes ya tienen registro) */
    public function show($id)
    {
        $reunion = Reunion::with(['creador:id,correo'])->findOrFail($id);
        $registros = Asistencia::where('id_reunion', $id)->get()->keyBy('id_socio');
        $multas = MultaSancion::where('id_reunion', $id)->get()->keyBy('id_socio');

        $idsSocios = Socio::where('estado_actividad', 'Activo')->pluck('id')->merge($registros->keys())->unique();
        $socios = Socio::with('categoria')->whereIn('id', $idsSocios)->orderBy('nombres_completos')->get()
            ->map(fn($s) => [
                'id_socio'          => $s->id,
                'nombres_completos' => $s->nombres_completos,
                'cedula'            => $s->cedula,
                'telefono'          => $s->telefono,
                'estado'            => $registros[$s->id]->estado ?? null,
                'observacion'       => $registros[$s->id]->observacion ?? null,
                'nombre_categoria'  => $s->categoria?->nombre_categoria,
                'multa_categoria'   => (float) ($s->categoria?->multa_inasistencia ?? 0),
                'multa'             => isset($multas[$s->id]) ? [
                    'id' => $multas[$s->id]->id, 'monto' => $multas[$s->id]->monto, 'estado_cobro' => $multas[$s->id]->estado_cobro,
                ] : null,
            ]);

        return response()->json([
            'reunion'      => $reunion,
            'socios'       => $socios,
            'multas_categoria' => self::multasPorCategoria(),
        ]);
    }

    /** Guarda la asistencia (se puede guardar varias veces mientras la reunión no esté cerrada) */
    public function guardarAsistencia(Request $request, $id)
    {
        $reunion = Reunion::findOrFail($id);
        if ($reunion->estado !== 'Programada') {
            return response()->json(['mensaje' => 'La reunión ya está cerrada; la asistencia no se puede modificar'], 400);
        }

        $request->validate([
            'asistencias'               => 'required|array',
            'asistencias.*.id_socio'    => 'required|exists:socios,id',
            'asistencias.*.estado'      => 'required|in:Presente,Ausente,Justificado',
            'asistencias.*.observacion' => 'nullable|string|max:200',
        ]);

        DB::transaction(function () use ($request, $id) {
            foreach ($request->asistencias as $a) {
                Asistencia::updateOrCreate(
                    ['id_reunion' => $id, 'id_socio' => $a['id_socio']],
                    ['estado' => $a['estado'], 'observacion' => $a['observacion'] ?? null]
                );
            }
        });

        return response()->json(['mensaje' => 'Asistencia guardada']);
    }

    /**
     * Cierra la reunión. Los socios activos sin registro se consideran ausentes.
     * A cada ausente se le genera la multa que fija su categoría (si es mayor a $0) y se le avisa.
     */
    public function cerrar(Request $request, $id)
    {
        $reunion = Reunion::findOrFail($id);
        if ($reunion->estado !== 'Programada') {
            return response()->json(['mensaje' => 'La reunión ya fue cerrada'], 400);
        }
        if ($reunion->fecha->isFuture()) {
            return response()->json(['mensaje' => 'No se puede cerrar una reunión que todavía no se realiza'], 400);
        }

        $res = ['ausentes' => 0, 'multas' => 0, 'total' => 0];

        DB::transaction(function () use ($reunion, $request, &$res) {
            // Quien no tiene registro cuenta como ausente
            $conRegistro = Asistencia::where('id_reunion', $reunion->id)->pluck('id_socio');
            foreach (Socio::where('estado_actividad', 'Activo')->whereNotIn('id', $conRegistro)->pluck('id') as $idSocio) {
                Asistencia::create(['id_reunion' => $reunion->id, 'id_socio' => $idSocio, 'estado' => 'Ausente', 'observacion' => 'Sin registro al cerrar']);
            }

            $ausentes = Asistencia::where('id_reunion', $reunion->id)->where('estado', 'Ausente')->pluck('id_socio');
            $res['ausentes'] = $ausentes->count();

            // Multa según la categoría de cada ausente (solo las categorías con multa > $0)
            $multados = Socio::with('categoria')->whereIn('id', $ausentes)->get()
                ->mapWithKeys(fn($s) => [$s->id => round((float) ($s->categoria?->multa_inasistencia ?? 0), 2)])
                ->filter(fn($m) => $m > 0);

            if ($multados->isNotEmpty()) {
                [$periodo] = CicloCuotas::asegurarPeriodo($reunion->fecha->month, $reunion->fecha->year);
                $motivo = "Inasistencia a {$reunion->tipo}: {$reunion->titulo} ({$reunion->fecha->format('d/m/Y')})";
                foreach ($multados as $idSocio => $monto) {
                    MultaSancion::create([
                        'id_socio' => $idSocio, 'id_periodo' => $periodo->id, 'id_reunion' => $reunion->id,
                        'id_usuario_emite' => $request->usuario->id, 'motivo' => $motivo, 'monto' => $monto,
                        'estado_cobro' => 'Pendiente', 'fecha_emision' => now()->toDateString(),
                        'fecha_limite_pago' => now()->addDays(30)->toDateString(),
                    ]);
                    Notificacion::create([
                        'id_socio' => $idSocio, 'id_usuario_genera' => $request->usuario->id, 'tipo' => 'Mora',
                        'asunto'  => 'Multa por inasistencia',
                        'mensaje' => sprintf('No registraste asistencia a "%s" del %s. Se generó una multa de $%s. Si tuviste un motivo, comunícate con la secretaría.',
                            $reunion->titulo, $reunion->fecha->format('d/m/Y'), number_format($monto, 2)),
                        'leida' => false,
                    ]);
                    $res['multas']++;
                }
                $res['total'] = round($multados->sum(), 2);
            }

            // monto_multa guarda el valor aplicado (el mayor, si hubo categorías con montos distintos)
            $reunion->update(['estado' => 'Realizada', 'monto_multa' => $multados->max() ?? 0, 'cerrada_en' => now()]);
        });

        Auditoria::registrar('Reuniones', 'Reunión cerrada',
            "\"{$reunion->titulo}\": {$res['ausentes']} ausentes, {$res['multas']} multas"
            . " (total \$" . number_format($res['total'], 2) . ')', $reunion->id, $res);

        return response()->json([
            'mensaje' => $res['multas'] ? "Reunión cerrada: {$res['multas']} multas generadas" : 'Reunión cerrada sin multas',
            'resultado' => $res,
        ]);
    }

    /** Cancela una reunión programada y avisa a los socios si se les había convocado */
    public function cancelar(Request $request, $id)
    {
        $reunion = Reunion::findOrFail($id);
        if ($reunion->estado !== 'Programada') {
            return response()->json(['mensaje' => 'Solo se pueden cancelar reuniones programadas'], 400);
        }
        $reunion->update(['estado' => 'Cancelada']);

        $convocados = Notificacion::where('asunto', "Convocatoria: {$reunion->titulo}")->pluck('id_socio')->unique();
        foreach ($convocados as $idSocio) {
            Notificacion::create([
                'id_socio' => $idSocio, 'id_usuario_genera' => $request->usuario->id, 'tipo' => 'Informacion',
                'asunto' => "Cancelada: {$reunion->titulo}",
                'mensaje' => "La {$reunion->tipo} \"{$reunion->titulo}\" del " . self::fechaTexto($reunion) . ' fue cancelada.',
                'leida' => false,
            ]);
        }

        Auditoria::registrar('Reuniones', 'Reunión cancelada', "\"{$reunion->titulo}\" del " . self::fechaTexto($reunion), $reunion->id);
        return response()->json(['mensaje' => 'Reunión cancelada' . ($convocados->count() ? " y {$convocados->count()} socios avisados" : '')]);
    }
}
