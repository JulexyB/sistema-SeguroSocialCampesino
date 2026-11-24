<?php

namespace App\Http\Controllers;

use App\Models\Bitacora;
use Illuminate\Http\Request;

class BitacoraController extends Controller
{
    /** Registro de actividad con filtros y paginación */
    public function index(Request $request)
    {
        // Ojo: se leen con query() porque $request->usuario es el usuario de la sesión (lo pone AuthJWT)
        $q       = trim((string) $request->query('q', ''));
        $desde   = $request->query('desde');
        $hasta   = $request->query('hasta');
        $modulo  = $request->query('modulo');
        $usuario = $request->query('usuario');
        $porPagina = min(200, max(10, (int) $request->query('por_pagina', 50)));

        $consulta = Bitacora::query()
            ->when($desde, fn($x) => $x->whereDate('created_at', '>=', $desde))
            ->when($hasta, fn($x) => $x->whereDate('created_at', '<=', $hasta))
            ->when($modulo, fn($x) => $x->where('modulo', $modulo))
            ->when($usuario, fn($x) => $x->where('usuario_correo', $usuario))
            ->when($q !== '', fn($x) => $x->where(fn($w) => $w
                ->where('descripcion', 'ilike', "%{$q}%")
                ->orWhere('accion', 'ilike', "%{$q}%")))
            ->orderByDesc('id');

        $pagina = $consulta->paginate($porPagina);

        return response()->json([
            'registros' => $pagina->items(),
            'total'     => $pagina->total(),
            'pagina'    => $pagina->currentPage(),
            'modulos'   => Bitacora::distinct()->orderBy('modulo')->pluck('modulo'),
            'usuarios'  => Bitacora::whereNotNull('usuario_correo')->distinct()->orderBy('usuario_correo')->pluck('usuario_correo'),
        ]);
    }
}
