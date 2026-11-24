<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Mensaje;
use App\Models\Notificacion;

class MensajeController extends Controller
{
    public function misMensajes(Request $request)
    {
        $mensajes = Mensaje::where('id_socio', $request->usuario->id_socio)
            ->orderByDesc('created_at')
            ->get();

        return response()->json($mensajes);
    }

    public function enviar(Request $request)
    {
        $request->validate([
            'asunto'   => 'required|string|max:200',
            'contenido' => 'required|string',
        ]);

        Mensaje::create([
            'id_socio' => $request->usuario->id_socio,
            'origen'   => 'Socio',
            'asunto'   => $request->asunto,
            'contenido' => $request->contenido,
            'leido'    => false,
        ]);

        return response()->json(['mensaje' => 'Mensaje enviado correctamente'], 201);
    }

    public function recibidos()
    {
        $mensajes = Mensaje::with('socio')
            ->where('origen', 'Socio')
            ->orderBy('leido')
            ->orderByDesc('created_at')
            ->get()
            ->map(fn($m) => [
                ...$m->toArray(),
                'nombres_completos' => $m->socio->nombres_completos,
                'cedula'            => $m->socio->cedula,
            ]);

        return response()->json([
            'mensajes'  => $mensajes,
            'no_leidos' => $mensajes->where('leido', false)->count(),
        ]);
    }

    public function responder(Request $request)
    {
        $request->validate([
            'id_socio'  => 'required|exists:socios,id',
            'asunto'    => 'nullable|string|max:200',
            'contenido' => 'required|string',
        ]);

        Mensaje::create([
            'id_socio'  => $request->id_socio,
            'origen'    => 'Secretaria',
            'asunto'    => $request->asunto ?? 'Respuesta de secretaría',
            'contenido' => $request->contenido,
            'leido'     => false,
        ]);

        Notificacion::create([
            'id_socio'          => $request->id_socio,
            'id_usuario_genera' => $request->usuario->id,
            'tipo'              => 'Informacion',
            'asunto'            => $request->asunto ?? 'Respuesta de secretaría',
            'mensaje'           => $request->contenido,
            'leida'             => false,
        ]);

        return response()->json(['mensaje' => 'Respuesta enviada correctamente'], 201);
    }

    public function marcarLeido($id)
    {
        Mensaje::findOrFail($id)->update(['leido' => true]);
        return response()->json(['mensaje' => 'Mensaje marcado como leído']);
    }
}