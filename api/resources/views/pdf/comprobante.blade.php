{{--
  Comprobante de pago con el formato que usa la organización (A6 horizontal, como el talonario).
  Dos variantes según la categoría del socio:
   - Comuneros / Comuneros y Seguridad Social: comprobante del IESS, con el Nº de afiliación.
   - Jubilados: comprobante del fondo mortuorio para jubilados (sin Nº de afiliación).
  Arriba a la derecha va el Nº de socio, que es como la organización ubica a la persona en su listado.
  Con $hojaA4 el comprobante va a tamaño real (14,8 × 10,5 cm) arriba de una hoja A4, con línea de corte.
--}}
@php
  $hojaA4 = $hojaA4 ?? false;
  $cfg = \App\Models\Configuracion::todas();
  $t = fn($k, $d = '') => trim((string) ($cfg[$k] ?? '')) !== '' ? trim($cfg[$k]) : $d;
  $socio = $comp->socio;
  $jubilado = str_contains(\App\Support\ImportadorSocios::normalizar($socio->categoria->nombre_categoria ?? ''), 'jubilad');
  $anulado = $comp->estado !== 'Activo';
  $m = fn($v) => number_format((float) $v, 2, ',', '.');
  $MESES = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'];

  // "Válida por el mes(es) de": ENE, FEB 2026 · DIC 2025
  $periodos = $comp->detalles->filter(fn($d) => $d->tipo_rubro === 'Cuota' && $d->cuota?->periodo)
      ->map(fn($d) => $d->cuota->periodo)->unique('id')->sortBy(fn($p) => $p->anio * 100 + $p->mes);
  $validez = $periodos->groupBy('anio')->map(fn($ps, $anio) => $ps->map(fn($p) => $MESES[$p->mes - 1])->implode(', ') . " {$anio}")->implode(' · ');

  // Si el pago incluye algo más que cuotas (multas, saldo anterior) se detalla debajo
  $grupos = $comp->detalles->groupBy(fn($d) => match ($d->tipo_rubro) {
      'Cuota' => 'Aportes', 'Multa' => 'Multa por inasistencia', default => $d->id_saldo_anterior ? 'Saldo anterior' : $d->descripcion_rubro,
  })->map(fn($ds) => $ds->sum('monto_cobrado'));
  $soloCuotas = $grupos->keys()->all() === ['Aportes'];
  if (!$validez) $validez = $grupos->keys()->implode(', ');

  // dompdf necesita la extensión GD para dibujar PNG; sin ella el recibo sale sin logo en vez de fallar
  $logo = extension_loaded('gd') ? base64_encode(file_get_contents(resource_path('img/logo-iess.png'))) : null;
  $puntos = array_values(array_filter([
      ['Aportes USD', $m($comp->monto_total), 'monto'],
      ['Organización:', $t('recibo_organizacion', $t('org_sector', '')), ''],
      ['Afiliado:', $socio->nombres_completos, 'afiliado'],
      $jubilado ? null : ['Afiliación Nº', $socio->numero_afiliacion ?? '', 'mono'],
      ['Válida por el mes (es) de:', $validez, ''],
      ['Fecha de pago:', \Carbon\Carbon::parse($comp->fecha_pago)->format('d/m/Y'), ''],
      ['Agendamiento:', $t('recibo_agendamiento', ''), ''],
  ]));
@endphp
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>Comprobante {{ $comp->numero_comprobante }}</title>
<style>
  @page { margin: 0; }
  * { margin: 0; padding: 0; }
  body { font-family: 'DejaVu Serif', serif; color: #111; font-size: 9pt; }
  .comprobante { position: relative; padding: 13pt 20pt 10pt; }
  /* Hoja A4: recuadro del tamaño exacto del talonario, con el borde punteado como línea de corte */
  .recorte { position: absolute; top: 12mm; left: 31mm; width: 148mm; height: 105mm; border: 0.8pt dashed #64748B; }
  .recorte .comprobante { height: 100%; }
  .aviso-corte { position: absolute; top: 118.5mm; left: 31mm; width: 148mm; text-align: center;
                 font-family: 'DejaVu Sans', sans-serif; font-size: 7pt; color: #64748B; }
  .azul { color: #1F3A93; }
  .sans { font-family: 'DejaVu Sans', sans-serif; }
  .mono { font-family: 'DejaVu Sans Mono', monospace; }

  .cab { width: 100%; border-collapse: collapse; }
  .cab td { vertical-align: top; }
  .logo { width: 52pt; text-align: center; }
  .logo img { width: 40pt; }
  .logo div { font-family: 'DejaVu Sans', sans-serif; font-weight: bold; font-size: 9pt; color: #1F3A93; margin-top: -2pt; }
  .titulos { text-align: center; line-height: 1.25; }
  .t1 { font-family: 'DejaVu Sans', sans-serif; font-weight: bold; font-size: 8.7pt; white-space: nowrap; }
  .t2 { font-size: 9.2pt; }
  .t3 { font-family: 'DejaVu Sans', sans-serif; font-weight: bold; font-size: 10pt; margin-top: 1pt; }
  .t4 { font-family: 'DejaVu Sans', sans-serif; font-weight: bold; font-size: 8.6pt; }
  .numero { width: 62pt; text-align: right; }
  .numero .n { font-family: 'DejaVu Sans', sans-serif; font-weight: bold; font-size: 17pt; color: #B91C1C; }
  .numero .l { font-family: 'DejaVu Sans', sans-serif; font-size: 6.5pt; color: #64748B; }

  .datos { width: 100%; border-collapse: collapse; margin-top: 8pt; }
  .datos td { padding: 3.2pt 0 0; vertical-align: bottom; }
  .datos .k { white-space: nowrap; padding-right: 6pt; font-weight: bold; }
  .datos .v { border-bottom: 0.7pt dotted #1F3A93; font-family: 'DejaVu Sans', sans-serif; font-size: 9.4pt; padding-left: 4pt; }
  .datos .v.monto { font-weight: bold; font-size: 11pt; }
  .datos .v.afiliado { font-weight: bold; text-transform: uppercase; }
  .sub { font-family: 'DejaVu Sans', sans-serif; font-size: 6.2pt; text-align: center; color: #1F3A93; }
  .detalle { font-family: 'DejaVu Sans', sans-serif; font-size: 7pt; color: #334155; margin-top: 3pt; }

  .pie { width: 100%; border-collapse: collapse; margin-top: 30pt; }
  .pie td { vertical-align: bottom; }
  .ref { font-family: 'DejaVu Sans', sans-serif; font-size: 6.4pt; color: #64748B; line-height: 1.35; }
  .firma { width: 46%; text-align: center; border-top: 0.8pt dotted #1F3A93; padding-top: 2pt; font-weight: bold; font-size: 8.4pt; }

  .anulado {
    position: absolute; top: 105pt; left: 70pt; width: 280pt; text-align: center;
    font-family: 'DejaVu Sans', sans-serif; font-weight: bold; font-size: 34pt; color: #DC2626;
    border: 3pt solid #DC2626; padding: 2pt 0; transform: rotate(-14deg); opacity: .55;
  }
</style>
</head>
<body>
@if ($hojaA4)<div class="recorte">@endif
<div class="comprobante">
  <table class="cab">
    <tr>
      <td class="logo">@if ($logo)<img src="data:image/png;base64,{{ $logo }}" alt="">@endif<div>IESS</div></td>
      <td class="titulos azul">
        @if ($jubilado)
          <div class="t1">{{ mb_strtoupper($t('recibo_comuna', 'COMUNA')) }}</div>
          <div class="t2">{{ mb_strtoupper($t('recibo_unidad', 'SEGURO SOCIAL CAMPESINO')) }}</div>
          <div class="t3">COMPROBANTE DE PAGO</div>
          <div class="t4">FONDO MORTUORIO PARA JUBILADOS</div>
        @else
          <div class="t1">INSTITUTO ECUATORIANO DE SEGURIDAD SOCIAL</div>
          <div class="t2">{{ mb_strtoupper($t('recibo_unidad', 'SEGURO SOCIAL CAMPESINO')) }}</div>
          <div class="t3">COMPROBANTE DE PAGO</div>
        @endif
      </td>
      <td class="numero">
        <div class="n">{{ ($jubilado ? $socio->numero_jubilado : null) ?? $socio->numero_socio ?? '—' }}</div>
        <div class="l">{{ $jubilado && $socio->numero_jubilado ? 'Nº DE JUBILADO' : 'Nº DE SOCIO' }}</div>
      </td>
    </tr>
  </table>

  <table class="datos">
    @foreach ($puntos as $i => [$k, $v, $clase])
      <tr>
        <td class="k azul">{{ $i + 1 }}. {{ $k }}</td>
        <td class="v {{ $clase }}">{{ $v !== '' ? $v : ' ' }}</td>
      </tr>
      @if ($clase === 'afiliado')
        <tr><td></td><td class="sub" style="padding:0">(Apellidos y Nombres)</td></tr>
      @endif
    @endforeach
  </table>

  @unless ($soloCuotas)
    <div class="detalle">
      Detalle: {{ $grupos->map(fn($v, $k) => "{$k} \$" . $m($v))->implode(' · ') }}
    </div>
  @endunless

  <table class="pie">
    <tr>
      <td class="ref">
        Recibo {{ $comp->numero_comprobante }} · {{ $comp->forma_pago === 'Deposito' ? 'Depósito' : $comp->forma_pago }}<br>
        {{ $socio->cedula ? "C.I. " . $socio->cedula . " · " : "" }}{{ $socio->categoria->nombre_categoria ?? "" }}
      </td>
      <td class="firma azul">TESORERO</td>
    </tr>
  </table>

  @if ($anulado)
    <div class="anulado">ANULADO</div>
  @endif
</div>
@if ($hojaA4)
</div>
<div class="aviso-corte">✂ Recorte por la línea punteada · Comprobante de 14,8 × 10,5 cm</div>
@endif
</body>
</html>
