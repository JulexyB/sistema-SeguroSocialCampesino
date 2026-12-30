<?php

namespace App\Support;

use App\Models\ComprobanteIngreso;
use App\Models\Egreso;
use Carbon\Carbon;

/**
 * Datos del cierre de caja de un día: lo recaudado por forma de pago, los gastos
 * que la Secretaría pagó con ese efectivo y lo que queda para entregar al tesorero.
 */
class CierreCaja
{
    public static function datos(Carbon $fecha): array
    {
        $lista = ComprobanteIngreso::with(['socio', 'secretaria', 'detalles.cuota.periodo'])
            ->whereDate('fecha_pago', $fecha->toDateString())
            ->orderBy('id')
            ->get();

        $activos = $lista->where('estado', 'Activo');
        $porForma = collect(['Efectivo', 'Transferencia', 'Deposito'])->mapWithKeys(fn($f) => [$f => [
            'cantidad' => $activos->where('forma_pago', $f)->count(),
            'total'    => round((float) $activos->where('forma_pago', $f)->sum('monto_total'), 2),
        ]]);

        // Solo los gastos pagados con el efectivo cobrado: los pagados por voucher
        // o transferencia no salen de la caja del día.
        $gastos = Egreso::whereDate('fecha', $fecha->toDateString())
            ->where('pagado_de_caja', true)
            ->orderBy('id')
            ->get();
        $totalGastos = round((float) $gastos->sum('monto'), 2);

        return [
            'fecha'               => $fecha,
            'lista'               => $lista,
            'total'               => round((float) $activos->sum('monto_total'), 2),
            'porForma'            => $porForma,
            'gastos'              => $gastos,
            'totalGastos'         => $totalGastos,
            'efectivoAEntregar'   => round($porForma['Efectivo']['total'] - $totalGastos, 2),
        ];
    }
}
