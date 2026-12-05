@php $cfg = \App\Models\Configuracion::todas(); $org = mb_strtoupper($cfg['org_nombre'] ?? 'Seguro Social Campesino'); @endphp
{{--
  Recibo para impresora térmica (rollo de 80 mm o 58 mm).
  Solo negro, sin fondos ni grises: las térmicas no los imprimen bien.
  El alto de la página lo calcula ComprobanteController según el contenido.
--}}
@php
  $angosto = ($ancho ?? 80) <= 58;
  $meses = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  $f = \Carbon\Carbon::parse($comp->fecha_pago);
  $hora = $comp->created_at ? $comp->created_at->timezone(config('app.timezone'))->format('H:i') : null;
  $formas = ['Deposito' => 'Depósito', 'Transferencia' => 'Transferencia', 'Efectivo' => 'Efectivo'];
  $anulado = $comp->estado !== 'Activo';
  $m = fn($v) => '$' . number_format((float) $v, 2);

  // "Cuota mensual 10/2026 - Comuneros" -> "Cuota Octubre 2026"
  $concepto = function ($d) use ($meses) {
      $p = $d->cuota?->periodo;
      if ($d->tipo_rubro === 'Cuota' && $p) return 'Cuota ' . $meses[$p->mes - 1] . ' ' . $p->anio;
      return $d->descripcion_rubro;
  };
  $observaciones = $comp->detalles->pluck('observaciones')->filter()->unique()->implode(' · ');
@endphp
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>Recibo {{ $comp->numero_comprobante }}</title>
<style>
  @page { margin: 0; }
  * { margin: 0; padding: 0; }
  body {
    font-family: 'DejaVu Sans', sans-serif;
    color: #000;
    font-size: {{ $angosto ? '7.2pt' : '8.4pt' }};
    line-height: 1.35;
    padding: 10pt {{ $angosto ? '6pt' : '9pt' }} 14pt;
  }
  .c { text-align: center; }
  .r { text-align: right; }
  .b { font-weight: bold; }
  .mono { font-family: 'DejaVu Sans Mono', monospace; }
  .up { text-transform: uppercase; }
  .sm { font-size: {{ $angosto ? '6.2pt' : '7pt' }}; }

  .org { font-size: {{ $angosto ? '9.5pt' : '11.5pt' }}; font-weight: bold; letter-spacing: .3pt; }
  .titulo {
    margin: 7pt 0 2pt; padding: 3pt 0;
    border-top: 1.2pt solid #000; border-bottom: 1.2pt solid #000;
    font-size: {{ $angosto ? '8.5pt' : '10pt' }}; font-weight: bold; letter-spacing: 1.5pt;
  }
  .num { font-size: {{ $angosto ? '9pt' : '10.5pt' }}; font-weight: bold; margin-top: 3pt; }

  hr { border: 0; border-top: 0.8pt dashed #000; margin: 6pt 0; }
  hr.doble { border-top: 2.4pt double #000; }

  table { width: 100%; border-collapse: collapse; }
  td { vertical-align: top; padding: 1.2pt 0; }
  .k { width: 38%; }

  .items td { padding: 2.5pt 0; }
  .items .monto { width: 30%; text-align: right; white-space: nowrap; }

  .total td { padding-top: 3pt; font-size: {{ $angosto ? '10.5pt' : '12.5pt' }}; font-weight: bold; }

  .sello {
    margin: 8pt auto 2pt; padding: 3pt 0; width: 70%;
    border: 1.6pt solid #000; text-align: center;
    font-weight: bold; letter-spacing: 2pt; font-size: {{ $angosto ? '9pt' : '10.5pt' }};
  }
  .firma { margin: 24pt auto 0; width: 75%; border-top: 0.8pt solid #000; padding-top: 2pt; }
  .corte { margin-top: 10pt; letter-spacing: 1pt; }
</style>
</head>
<body>

  {{-- Encabezado --}}
  <div class="c">
    <div class="org">{{ $org }}</div>
    <div>{{ $cfg['org_sector'] ?? '' }}</div>
    <div class="sm">{{ $cfg['org_parroquia'] ?? '' }}</div>
    <div class="titulo c">RECIBO DE PAGO</div>
    <div class="num mono">N° {{ $comp->numero_comprobante }}</div>
  </div>

  <hr>

  <table>
    <tr><td class="k">Fecha:</td><td class="b">{{ $f->format('d/m/Y') }}{{ $hora ? '  ' . $hora : '' }}</td></tr>
    <tr><td class="k">Pago:</td><td>{{ $formas[$comp->forma_pago] ?? $comp->forma_pago }}</td></tr>
  </table>

  <hr>

  {{-- Socio --}}
  <div class="b up">{{ $comp->socio->nombres_completos }}</div>
  <table>
    @if ($comp->socio->numero_socio)<tr><td class="k">Nº socio:</td><td class="b">{{ $comp->socio->numero_socio }}</td></tr>@endif
    @if ($comp->socio->numero_afiliacion)<tr><td class="k">Afiliación:</td><td class="mono">{{ $comp->socio->numero_afiliacion }}</td></tr>@endif
    @if ($comp->socio->cedula)<tr><td class="k">C.I.:</td><td class="mono">{{ $comp->socio->cedula }}</td></tr>@endif
    <tr><td class="k">Categoría:</td><td>{{ $comp->socio->categoria->nombre_categoria ?? '—' }}</td></tr>
  </table>

  <hr>

  {{-- Detalle --}}
  <table class="items">
    <tr class="sm b up"><td>Concepto</td><td class="monto">Valor</td></tr>
    @foreach ($comp->detalles as $d)
      <tr>
        <td>
          {{ $concepto($d) }}
          @if ($d->estado_linea === 'Parcial')<br><span class="sm">(abono parcial)</span>@endif
        </td>
        <td class="monto mono">{{ $m($d->monto_cobrado) }}</td>
      </tr>
    @endforeach
  </table>

  <hr class="doble">

  <table class="total">
    <tr><td>TOTAL</td><td class="r mono">{{ $m($comp->monto_total) }}</td></tr>
  </table>
  <div class="sm r">{{ $comp->detalles->count() }} {{ $comp->detalles->count() === 1 ? 'rubro' : 'rubros' }}</div>

  @if ($observaciones)
    <hr>
    <div class="sm"><span class="b">Obs.:</span> {{ $observaciones }}</div>
  @endif

  <div class="sello">{{ $anulado ? '*** ANULADO ***' : 'PAGADO' }}</div>

  {{-- Firma --}}
  <div class="firma c sm">
    Recibido por
    @if ($comp->secretaria)<br>{{ $comp->secretaria->correo }}@endif
  </div>

  <hr>

  <div class="c sm">
    {{ $cfg['recibo_mensaje'] ?? '¡Gracias por su puntualidad!' }}<br>
    Conserve este recibo como respaldo de su pago.<br>
    Impreso: {{ now()->format('d/m/Y H:i') }}
  </div>

  <div class="c sm corte">- - - - - - - - - - - - - - - - - - - -</div>
</body>
</html>
