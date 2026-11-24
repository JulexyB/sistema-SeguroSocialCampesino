<?php

namespace App\Http\Controllers;

use App\Models\MultaSancion;
use App\Models\Notificacion;
use App\Support\Auditoria;
use Illuminate\Http\Request;

class MultaController extends Controller
{
    private static function formato(MultaSancion $m): array
    {
        return [
            'id'                => $m->id,
            'id_multa'          => $m->id,
            'id_socio'          => $m->id_socio,
            'nombres_completos' => $m->socio?->nombres_completos,
            'cedula'            => $m->socio?->cedula,
            'motivo'            => $m->motivo,
            'monto'             => $m->monto,
            'estado_cobro'      => $m->estado_cobro,
            'motivo_anulacion'  => $m->motivo_anulacion,
            'fecha_emision'     => $m->fecha_emision?->format('Y-m-d'),
            'fecha_limite_pago' => $m->fecha_limite_pago?->format('Y-m-d'),
            'id_reunion'        => $m->id_reunion,
        ];
    }

    public function index(Request $request)
    {
        $estado = $request->query('estado');
        $multas = MultaSancion::with('socio')
            ->when($estado, fn($q) => $q->where('estado_cobro', $estado))
            ->when($request->query('id_socio'), fn($q, $s) => $q->where('id_socio', $s))
            ->orderByDesc('fecha_emision')->orderByDesc('id')->get()
            ->map(fn($m) => self::formato($m));
        return response()->json($multas);
    }

    /** Multas del propio socio (app móvil) */
    public function mias(Request $request)
    {
        return response()->json(
            MultaSancion::where('id_socio', $request->usuario->id_socio)
                ->orderByDesc('fecha_emision')->get()->map(fn($m) => self::formato($m))
        );
    }

    /** Anula una multa (por ejemplo, si el socio justificó su inasistencia después) */
    public function anular(Request $request, $id)
    {
        $request->validate(['motivo' => 'required|string|min:5|max:300']);
        $multa = MultaSancion::with('socio')->findOrFail($id);
        if ($multa->estado_cobro !== 'Pendiente') {
            return response()->json(['mensaje' => $multa->estado_cobro === 'Cobrado'
                ? 'Esta multa ya fue cobrada: para revertirla, anula el recibo correspondiente'
                : 'Esta multa ya está anulada'], 400);
        }

        $multa->update(['estado_cobro' => 'Anulado', 'motivo_anulacion' => $request->motivo]);
        Notificacion::create([
            'id_socio' => $multa->id_socio, 'id_usuario_genera' => $request->usuario->id, 'tipo' => 'Informacion',
            'asunto' => 'Multa anulada',
            'mensaje' => "Se anuló tu multa de \$" . number_format($multa->monto, 2) . " ({$multa->motivo}). Motivo: {$request->motivo}",
            'leida' => false,
        ]);
        Auditoria::registrar('Multas', 'Multa anulada',
            "{$multa->socio?->nombres_completos}: \$" . number_format($multa->monto, 2) . " ({$multa->motivo}). Motivo: {$request->motivo}",
            $multa->id);

        return response()->json(['mensaje' => 'Multa anulada']);
    }
}
