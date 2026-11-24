<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Notificacion;
use App\Models\CuotaMensual;
use App\Models\Socio;
use App\Support\Auditoria;

class NotificacionController extends Controller
{
    public function misNotificaciones(Request $request)
    {
        $notifs = Notificacion::where('id_socio', $request->usuario->id_socio)
            ->orderByDesc('created_at')
            ->limit(20)
            ->get();

        return response()->json([
            'notificaciones'   => $notifs,
            'total_no_leidas'  => $notifs->where('leida', false)->count(),
        ]);
    }

    public function marcarLeida($id)
    {
        Notificacion::findOrFail($id)->update(['leida' => true]);
        return response()->json(['mensaje' => 'Notificación marcada como leída']);
    }

    public function marcarTodasLeidas(Request $request)
    {
        Notificacion::where('id_socio', $request->usuario->id_socio)->update(['leida' => true]);
        return response()->json(['mensaje' => 'Todas marcadas como leídas']);
    }

    public function proximosVencer()
    {
        $hoy = now();
        $cuotas = CuotaMensual::with(['socio.categoria', 'periodo'])
            ->whereIn('estado_cobro', ['Pendiente', 'Parcial', 'Mora'])
            ->where('socios.estado_actividad', 'Activo')
            ->join('socios', 'cuotas_mensuales.id_socio', '=', 'socios.id')
            ->select('cuotas_mensuales.*')
            ->orderBy('fecha_vencimiento')
            ->get()
            ->map(function($c) use ($hoy) {
                $dias = $hoy->diffInDays($c->fecha_vencimiento, false);
                $urgencia = $dias < 0 ? 'vencida' : ($dias <= 5 ? 'critica' : ($dias <= 10 ? 'proxima' : 'normal'));
                return [
                    'id_cuota'          => $c->id,
                    'id_socio'          => $c->id_socio,
                    'cedula'            => $c->socio->cedula,
                    'nombres_completos' => $c->socio->nombres_completos,
                    'telefono'          => $c->socio->telefono,
                    'nombre_categoria'  => $c->socio->categoria->nombre_categoria,
                    'saldo_pendiente'   => $c->saldo_pendiente,
                    'fecha_vencimiento' => $c->fecha_vencimiento,
                    'estado_cobro'      => $c->estado_cobro,
                    'mes'               => $c->periodo->mes,
                    'anio'              => $c->periodo->anio,
                    'dias_restantes'    => $dias,
                    'urgencia'          => $urgencia,
                ];
            });

        return response()->json($cuotas);
    }

    public function enviar(Request $request)
    {
        $request->validate([
            'id_socio' => 'required|exists:socios,id',
            'tipo'     => 'nullable|string',
            'asunto'   => 'required|string|max:200',
            'mensaje'  => 'required|string',
        ]);

        $n = Notificacion::create([
            'id_socio'         => $request->id_socio,
            'id_usuario_genera' => $request->usuario->id,
            'tipo'             => $request->tipo ?? 'Recordatorio',
            'asunto'           => $request->asunto,
            'mensaje'          => $request->mensaje,
            'leida'            => false,
        ]);
        $socio = Socio::find($request->id_socio);
        Auditoria::registrar('Avisos', 'Aviso enviado', "\"{$request->asunto}\" a {$socio?->nombres_completos}", $n->id);

        return response()->json(['mensaje' => 'Notificación enviada correctamente'], 201);
    }

    public function enviarMasiva(Request $request)
    {
        $request->validate([
            'asunto'  => 'required|string|max:200',
            'mensaje' => 'required|string',
            'destino' => 'nullable|in:morosos,todos',
            'tipo'    => 'nullable|in:Recordatorio,Mora,Informacion',
        ]);

        $destino = $request->destino ?? 'morosos';

        $socios = $destino === 'todos'
            // Todos los socios activos (avisos generales: reuniones, comunicados…)
            ? Socio::where('estado_actividad', 'Activo')->pluck('id')
            // Solo socios con cuotas pendientes
            : CuotaMensual::whereIn('estado_cobro', ['Pendiente', 'Parcial', 'Mora'])
                ->join('socios', 'cuotas_mensuales.id_socio', '=', 'socios.id')
                ->where('socios.estado_actividad', 'Activo')
                ->distinct()
                ->pluck('cuotas_mensuales.id_socio');

        if ($socios->isEmpty()) {
            return response()->json([
                'mensaje' => $destino === 'todos'
                    ? 'No hay socios activos para enviar el aviso'
                    : 'No hay socios con cuotas pendientes; el aviso no se envió a nadie',
                'total'   => 0,
            ], 422);
        }

        foreach ($socios as $idSocio) {
            Notificacion::create([
                'id_socio'          => $idSocio,
                'id_usuario_genera' => $request->usuario->id,
                'tipo'              => $request->tipo ?? ($destino === 'todos' ? 'Informacion' : 'Recordatorio'),
                'asunto'            => $request->asunto,
                'mensaje'           => $request->mensaje,
                'leida'             => false,
            ]);
        }

        Auditoria::registrar('Avisos', 'Aviso masivo enviado',
            "\"{$request->asunto}\" a {$socios->count()} socios (" . ($destino === 'todos' ? 'todos los activos' : 'morosos') . ')');

        return response()->json(['mensaje' => "Aviso enviado a {$socios->count()} socios", 'total' => $socios->count()]);
    }

    public function generarAutomaticas(Request $request)
    {
        $meses = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
        $enviadas = 0;

        $proximas = CuotaMensual::with(['socio', 'periodo'])
            ->whereIn('estado_cobro', ['Pendiente', 'Parcial'])
            ->whereBetween('fecha_vencimiento', [now()->toDateString(), now()->addDays(5)->toDateString()])
            ->join('socios', 'cuotas_mensuales.id_socio', '=', 'socios.id')
            ->where('socios.estado_actividad', 'Activo')
            ->select('cuotas_mensuales.*')
            ->get();

        foreach ($proximas as $c) {
            Notificacion::create([
                'id_socio'          => $c->id_socio,
                'id_usuario_genera' => $request->usuario->id,
                'tipo'              => 'Recordatorio',
                'asunto'            => "Recordatorio de pago — {$meses[$c->periodo->mes - 1]} {$c->periodo->anio}",
                'mensaje'           => "Estimado/a {$c->socio->nombres_completos}, le recordamos que su cuota por \${$c->saldo_pendiente} vence el {$c->fecha_vencimiento}.",
                'leida'             => false,
            ]);
            $enviadas++;
        }

        if ($enviadas === 0) {
            return response()->json([
                'mensaje'  => 'No hay cuotas que venzan en los próximos 5 días; no se generó ningún aviso',
                'enviadas' => 0,
            ], 422);
        }

        Auditoria::registrar('Avisos', 'Recordatorios automáticos', "{$enviadas} recordatorios de pago generados");

        return response()->json(['mensaje' => "{$enviadas} notificaciones generadas", 'enviadas' => $enviadas]);
    }
}