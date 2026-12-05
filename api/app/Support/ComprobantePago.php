<?php

namespace App\Support;

use App\Models\ComprobanteIngreso;
use Dompdf\Dompdf;

/**
 * Comprobante de pago con el formato de la organización (tamaño A6 horizontal, como su talonario).
 * Se imprime en cualquier impresora; en una hoja A4 cabe recortando o con la opción "ajustar".
 */
class ComprobantePago
{
    public static function pdf(ComprobanteIngreso $comp): string
    {
        $pdf = new Dompdf(['isRemoteEnabled' => false, 'defaultFont' => 'DejaVu Sans']);
        $pdf->loadHtml(view('pdf.comprobante', compact('comp'))->render(), 'UTF-8');
        $pdf->setPaper('a6', 'landscape');
        $pdf->render();
        return $pdf->output();
    }
}
