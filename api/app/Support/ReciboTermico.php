<?php

namespace App\Support;

use App\Models\ComprobanteIngreso;
use Dompdf\Dompdf;

/**
 * Genera el recibo en formato de rollo para impresoras térmicas.
 * El alto de la página se ajusta al contenido para no desperdiciar papel.
 */
class ReciboTermico
{
    private const MM_A_PT = 72 / 25.4;

    public static function pdf(ComprobanteIngreso $comp, int $ancho = 80): string
    {
        $ancho = in_array($ancho, [58, 80], true) ? $ancho : 80;
        $html  = view('pdf.recibo', compact('comp', 'ancho'))->render();
        $w     = $ancho * self::MM_A_PT;

        // 1ª pasada: página muy alta para medir cuánto ocupa el contenido
        $alto = 0;
        $medir = self::nuevo();
        $medir->setCallbacks([[
            'event' => 'end_frame',
            'f' => function ($frame) use (&$alto) {
                if ($frame->get_node()->nodeName === 'body') {
                    $alto = $frame->get_margin_height();
                }
            },
        ]]);
        $medir->loadHtml($html, 'UTF-8');
        $medir->setPaper([0, 0, $w, 3000]);
        $medir->render();

        // 2ª pasada: página con el alto exacto (más un pequeño margen para el corte)
        $pdf = self::nuevo();
        $pdf->loadHtml($html, 'UTF-8');
        $pdf->setPaper([0, 0, $w, max($alto, 200) + 12]);
        $pdf->render();

        return $pdf->output();
    }

    private static function nuevo(): Dompdf
    {
        return new Dompdf([
            'isRemoteEnabled' => false,
            'defaultFont'     => 'DejaVu Sans',
            'dpi'             => 203, // resolución típica de impresoras térmicas
        ]);
    }
}
