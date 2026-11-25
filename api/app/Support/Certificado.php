<?php

namespace App\Support;

use App\Models\ComprobanteIngreso;
use App\Models\CuotaMensual;
use App\Models\MultaSancion;
use App\Models\Socio;

/** Certificado de no adeudar */
class Certificado
{
    /** Deuda pendiente del socio: cuotas + multas + saldo anterior (del cuaderno) */
    public static function deuda(Socio $socio): array
    {
        $cuotas = (float) CuotaMensual::where('id_socio', $socio->id)
            ->whereIn('estado_cobro', ['Pendiente', 'Parcial', 'Mora'])->sum('saldo_pendiente');
        $multas = (float) MultaSancion::where('id_socio', $socio->id)
            ->where('estado_cobro', 'Pendiente')->sum('monto');
        $anterior = \App\Models\SaldoAnterior::deudaDe($socio->id);
        return [
            'cuotas' => round($cuotas, 2), 'multas' => round($multas, 2), 'anterior' => $anterior,
            'total'  => round($cuotas + $multas + $anterior, 2),
        ];
    }

    /** Código de verificación: identifica socio, día de emisión y una huella que no se puede adivinar */
    public static function codigo(Socio $socio): string
    {
        $huella = strtoupper(substr(hash_hmac('sha256', $socio->id . '|' . now()->toDateString(), config('app.key')), 0, 6));
        return sprintf('CND-%s-%05d-%s', now()->format('Ymd'), $socio->id, $huella);
    }

    /** Genera el PDF. Lanza \DomainException si el socio tiene deudas. */
    public static function pdf(Socio $socio, ?string $emitidoPor = null): array
    {
        if (!class_exists(\Dompdf\Dompdf::class)) {
            throw new \RuntimeException('Falta instalar la librería de PDF (composer require dompdf/dompdf)');
        }
        $deuda = self::deuda($socio);
        if ($deuda['total'] > 0) {
            throw new \DomainException(sprintf('El socio tiene deudas pendientes por $%s (cuotas $%s, multas $%s%s).',
                number_format($deuda['total'], 2), number_format($deuda['cuotas'], 2), number_format($deuda['multas'], 2),
                $deuda['anterior'] > 0 ? ', saldo anterior $' . number_format($deuda['anterior'], 2) : ''));
        }

        $socio->loadMissing('categoria');
        $ultimo = ComprobanteIngreso::where('id_socio', $socio->id)->where('estado', 'Activo')
            ->orderByDesc('fecha_pago')->orderByDesc('id')->first();
        $pagadas = CuotaMensual::where('id_socio', $socio->id)->where('estado_cobro', 'Pagado')->count();
        $codigo = self::codigo($socio);

        $html = view('pdf.certificado', compact('socio', 'ultimo', 'pagadas', 'codigo', 'emitidoPor'))->render();
        $pdf = new \Dompdf\Dompdf(['isRemoteEnabled' => false, 'defaultFont' => 'DejaVu Sans']);
        $pdf->loadHtml($html, 'UTF-8');
        $pdf->setPaper('A4', 'portrait');
        $pdf->render();

        Auditoria::registrar('Socios', 'Certificado emitido',
            "Certificado de no adeudar {$codigo} para {$socio->nombres_completos}", $socio->id);

        return ['pdf' => $pdf->output(), 'codigo' => $codigo];
    }
}
