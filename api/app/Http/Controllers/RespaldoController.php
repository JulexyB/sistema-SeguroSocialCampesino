<?php

namespace App\Http\Controllers;

use App\Models\Bitacora;
use App\Support\Auditoria;
use App\Support\Respaldo;
use Illuminate\Http\Request;

class RespaldoController extends Controller
{
    public function index()
    {
        $ultimoAuto = Bitacora::where('modulo', 'Respaldos')->where('accion', 'Respaldo automático')->latest('id')->first();
        return response()->json([
            'respaldos'          => Respaldo::listar(),
            'conservar'          => (int) env('RESPALDOS_CONSERVAR', 30),
            'hora_automatica'    => env('RESPALDO_HORA', '23:00'),
            'ultimo_automatico'  => $ultimoAuto?->created_at?->format('Y-m-d H:i'),
        ]);
    }

    public function store()
    {
        try {
            $info = Respaldo::crear('manual');
        } catch (\Throwable $e) {
            Auditoria::registrar('Respaldos', 'Error al crear respaldo', $e->getMessage());
            return response()->json(['mensaje' => 'No se pudo crear el respaldo: ' . $e->getMessage()], 500);
        }
        Auditoria::registrar('Respaldos', 'Respaldo manual', "Se creó {$info['nombre']} (" . round($info['bytes'] / 1024) . ' KB)');
        return response()->json(['mensaje' => 'Respaldo creado correctamente', 'respaldo' => $info], 201);
    }

    public function descargar(Request $request, string $nombre)
    {
        $ruta = Respaldo::ruta($nombre);
        if (!$ruta) return response()->json(['mensaje' => 'Respaldo no encontrado'], 404);
        Auditoria::registrar('Respaldos', 'Respaldo descargado', "Se descargó {$nombre}");
        return response()->download($ruta, $nombre, ['Content-Type' => 'application/octet-stream']);
    }
}
