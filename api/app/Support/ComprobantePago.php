<?php

namespace App\Support;

use App\Models\ComprobanteIngreso;
use Dompdf\Dompdf;

/**
 * Comprobante de pago con el formato de la organización (14,8 × 10,5 cm, A6 horizontal, como su talonario).
 *
 * - $hojaA4 = false: la página mide lo mismo que el comprobante (para verlo o compartirlo en el celular).
 * - $hojaA4 = true: hoja A4 con el comprobante a tamaño real arriba y una línea de corte. Es la que se
 *   imprime en la oficina: aunque la impresora tenga marcado "Ajustar a la página", sale del tamaño real.
 */
class ComprobantePago
{
    public static function pdf(ComprobanteIngreso $comp, bool $hojaA4 = false): string
    {
        $pdf = new Dompdf(['isRemoteEnabled' => false, 'defaultFont' => 'DejaVu Sans']);
        $pdf->loadHtml(view('pdf.comprobante', compact('comp', 'hojaA4'))->render(), 'UTF-8');
        $hojaA4 ? $pdf->setPaper('a4', 'portrait') : $pdf->setPaper('a6', 'landscape');
        $pdf->render();
        return $pdf->output();
    }
}
