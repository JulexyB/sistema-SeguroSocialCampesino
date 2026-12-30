<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Egreso;
use App\Support\Auditoria;

class EgresoController extends Controller
{
    public function index()
    {
        $egresos = Egreso::with('usuario')
            ->orderByDesc('fecha')
            ->get()
            ->map(fn($e) => [
                ...$e->toArray(),
                'usuario_correo' => $e->usuario->correo,
            ]);

        return response()->json($egresos);
    }

    public function store(Request $request)
    {
        $request->validate([
            'concepto'          => 'required|string|max:200',
            'monto'             => 'required|numeric|min:0.01',
            'pagado_de_caja'    => 'nullable|boolean',
            'fecha'             => 'required|date',
            'responsable'       => 'nullable|string|max:150',
            'tiene_factura'     => 'nullable|boolean',
            'numero_factura'    => 'nullable|string|max:50',
            'documento_respaldo' => 'nullable|string|max:300',
        ]);

        $egreso = Egreso::create([
            ...$request->only([
                'concepto', 'monto', 'fecha', 'responsable',
                'tiene_factura', 'numero_factura', 'documento_respaldo'
            ]),
            'id_usuario'     => $request->usuario->id,
            'pagado_de_caja' => $request->boolean('pagado_de_caja'),
            'tiene_factura'  => $request->tiene_factura ?? false,
            'numero_factura' => $request->tiene_factura ? $request->numero_factura : null,
        ]);

        Auditoria::registrar('Egresos', 'Egreso registrado',
            "{$egreso->concepto} por \$" . number_format($egreso->monto, 2), $egreso->id);

        return response()->json([
            'mensaje'   => 'Egreso registrado correctamente',
            'id_egreso' => $egreso->id,
        ], 201);
    }

    public function destroy($id)
    {
        $egreso = Egreso::findOrFail($id);
        // Se guarda una copia completa en la bitácora: el egreso se elimina definitivamente
        $copia = $egreso->only(['concepto', 'monto', 'pagado_de_caja', 'fecha', 'responsable', 'tiene_factura', 'numero_factura', 'documento_respaldo']);
        $egreso->delete();
        Auditoria::registrar('Egresos', 'Egreso eliminado',
            "{$copia['concepto']} por \$" . number_format($copia['monto'], 2), (int) $id, $copia);
        return response()->json(['mensaje' => 'Egreso eliminado correctamente']);
    }
}