@php $cfg = \App\Models\Configuracion::todas(); $org = mb_strtoupper($cfg['org_nombre'] ?? 'Seguro Social Campesino'); @endphp
@php
  $m = fn($v) => '$' . number_format((float) $v, 2);
  $meses = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  $dias = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
  $fechaTxt = $dias[$fecha->dayOfWeek] . ' ' . $fecha->day . ' de ' . $meses[$fecha->month - 1] . ' de ' . $fecha->year;
  $nombreForma = ['Efectivo' => 'Efectivo', 'Transferencia' => 'Transferencia', 'Deposito' => 'Depósito'];
  $periodos = fn($c) => $c->detalles->map(fn($d) => $d->cuota?->periodo ? sprintf('%02d/%d', $d->cuota->periodo->mes, $d->cuota->periodo->anio) : $d->descripcion_rubro)->implode(', ');
  $anulados = $lista->where('estado', 'Anulado');
@endphp
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>Cierre de caja — {{ $fecha->format('d/m/Y') }}</title>
<style>
  @page { margin: 28px 34px 44px; }
  * { font-family: 'DejaVu Sans', sans-serif; }
  body { color: #0F172A; font-size: 9.5px; }
  .head { border-bottom: 2.5px solid #0A2540; padding-bottom: 10px; margin-bottom: 14px; }
  .head table { width: 100%; }
  .org { font-size: 15px; font-weight: bold; color: #0A2540; }
  .sub { color: #64748B; font-size: 9px; }
  .doc { text-align: right; }
  .doc .t { font-size: 13px; font-weight: bold; color: #1D4ED8; }
  .total { background: #0A2540; color: #fff; border-radius: 6px; padding: 12px 14px; margin-bottom: 14px; }
  .total table { width: 100%; }
  .total .k { color: #A9B8CC; font-size: 8.5px; text-transform: uppercase; letter-spacing: .5px; }
  .total .v { font-size: 20px; font-weight: bold; }
  h2 { font-size: 10.5px; color: #0A2540; margin: 16px 0 6px; padding-bottom: 3px; border-bottom: 1px solid #E2E8F0; }
  table.t { width: 100%; border-collapse: collapse; }
  table.t th { background: #F1F5F9; color: #475569; font-size: 7.5px; text-transform: uppercase; text-align: left; padding: 5px 6px; }
  table.t td { padding: 5px 6px; border-bottom: 1px solid #EEF1F6; vertical-align: top; }
  table.t tr.tot td { border-top: 1.5px solid #0A2540; border-bottom: none; font-weight: bold; }
  .r, table.t th.r { text-align: right; }
  .vacio { color: #94A3B8; text-align: center; padding: 12px; }
  .anul td { color: #94A3B8; text-decoration: line-through; }
  .anul td.motivo { text-decoration: none; color: #B91C1C; }
  .conteo { margin-top: 18px; border: 1px dashed #94A3B8; border-radius: 6px; padding: 10px 12px; }
  .conteo td { padding: 6px 4px; }
  .linea-vacia { border-bottom: 1px solid #475569; display: inline-block; width: 120px; }
  .firmas { width: 100%; margin-top: 46px; }
  .firmas td { width: 50%; text-align: center; padding: 0 30px; }
  .firmas .linea { border-top: 1px solid #475569; padding-top: 4px; color: #475569; }
  .pie { position: fixed; bottom: -28px; left: 0; right: 0; color: #94A3B8; font-size: 7.5px; }
  .pie .pag:after { content: "Página " counter(page); }
</style>
</head>
<body>
  <div class="pie">
    <table style="width:100%"><tr>
      <td>{{ $cfg['org_nombre'] ?? '' }} · {{ $cfg['org_sector'] ?? '' }} — Generado el {{ now()->format('d/m/Y H:i') }}{{ $generado ? ' por ' . $generado : '' }}</td>
      <td class="r pag"></td>
    </tr></table>
  </div>

  <div class="head">
    <table><tr>
      <td>
        <div class="org">{{ $org }}</div>
        <div class="sub">{{ $cfg['org_sector'] ?? '' }} · {{ $cfg['org_parroquia'] ?? '' }}</div>
      </td>
      <td class="doc">
        <div class="t">CIERRE DE CAJA</div>
        <div class="sub">{{ ucfirst($fechaTxt) }}</div>
      </td>
    </tr></table>
  </div>

  <div class="total">
    <table><tr>
      <td><div class="k">Total recaudado del día</div><div class="v">{{ $m($total) }}</div></td>
      @foreach ($porForma as $f => $x)
        <td class="r"><div class="k">{{ $nombreForma[$f] }} ({{ $x['cantidad'] }})</div><div style="font-size:12px;font-weight:bold">{{ $m($x['total']) }}</div></td>
      @endforeach
    </tr></table>
  </div>

  <h2>Recibos emitidos ({{ $lista->count() - $anulados->count() }})</h2>
  <table class="t">
    <thead><tr><th style="width:24px">#</th><th style="width:118px">Recibo</th><th>Socio</th><th>Períodos</th><th style="width:70px">Forma</th><th style="width:40px">Hora</th><th class="r" style="width:55px">Monto</th></tr></thead>
    <tbody>
      @php $n = 0; @endphp
      @forelse ($lista->where('estado', 'Activo') as $c)
        <tr>
          <td>{{ ++$n }}</td>
          <td style="white-space:nowrap">{{ $c->numero_comprobante }}</td>
          <td>{{ $c->socio?->nombres_completos }}<br><span class="sub">{{ $c->socio?->cedula ? "C.I. " . $c->socio->cedula : "Nº " . ($c->socio?->numero_socio ?? "—") }}</span></td>
          <td>{{ $periodos($c) }}</td>
          <td>{{ $nombreForma[$c->forma_pago] ?? $c->forma_pago }}</td>
          <td>{{ $c->created_at?->format('H:i') }}</td>
          <td class="r">{{ $m($c->monto_total) }}</td>
        </tr>
      @empty
        <tr><td colspan="7" class="vacio">No se emitieron recibos este día</td></tr>
      @endforelse
      @if ($n)
        <tr class="tot"><td colspan="6">Total</td><td class="r">{{ $m($total) }}</td></tr>
      @endif
    </tbody>
  </table>

  @if ($anulados->count())
    <h2>Recibos anulados ({{ $anulados->count() }}) — no suman al total</h2>
    <table class="t">
      <thead><tr><th style="width:118px">Recibo</th><th>Socio</th><th>Motivo de anulación</th><th class="r" style="width:55px">Monto</th></tr></thead>
      <tbody>
        @foreach ($anulados as $c)
          <tr class="anul">
            <td style="white-space:nowrap">{{ $c->numero_comprobante }}</td>
            <td>{{ $c->socio?->nombres_completos }}</td>
            <td class="motivo">{{ $c->motivo_anulacion }}</td>
            <td class="r">{{ $m($c->monto_total) }}</td>
          </tr>
        @endforeach
      </tbody>
    </table>
  @endif

  <h2>Gastos pagados con el efectivo de caja ({{ $gastos->count() }})</h2>
  <table class="t">
    <thead><tr><th style="width:24px">#</th><th>Concepto</th><th style="width:110px">Responsable</th><th style="width:100px">Factura</th><th class="r" style="width:55px">Monto</th></tr></thead>
    <tbody>
      @forelse ($gastos as $i => $g)
        <tr>
          <td>{{ $i + 1 }}</td>
          <td>{{ $g->concepto }}</td>
          <td>{{ $g->responsable ?: '—' }}</td>
          <td>{{ $g->tiene_factura ? ($g->numero_factura ?: 'S/N') : 'Sin factura' }}</td>
          <td class="r">{{ $m($g->monto) }}</td>
        </tr>
      @empty
        <tr><td colspan="5" class="vacio">No se pagaron gastos con el efectivo de este día</td></tr>
      @endforelse
      @if ($gastos->count())
        <tr class="tot"><td colspan="4">Total gastos</td><td class="r">{{ $m($totalGastos) }}</td></tr>
      @endif
    </tbody>
  </table>

  <div class="conteo">
    <b>Arqueo de efectivo</b> <span class="sub">(completar a mano lo contado)</span>
    <table style="width:100%; margin-top:6px">
      <tr>
        <td>Efectivo recaudado: <b>{{ $m($porForma['Efectivo']['total']) }}</b></td>
        <td>Menos gastos pagados: <b>{{ $m($totalGastos) }}</b></td>
        <td>Efectivo a entregar al tesorero: <b>{{ $m($efectivoAEntregar) }}</b></td>
      </tr>
      <tr>
        <td>Efectivo contado: <span class="linea-vacia"></span></td>
        <td>Diferencia: <span class="linea-vacia"></span></td>
        <td class="sub">Transferencias y depósitos ({{ $m($porForma['Transferencia']['total'] + $porForma['Deposito']['total']) }}) no se cuentan en efectivo.</td>
      </tr>
    </table>
    @if ($efectivoAEntregar < 0)
      <div style="color:#B91C1C; margin-top:6px">Los gastos superan al efectivo recaudado: revisar con Tesorería.</div>
    @endif
  </div>

  <table class="firmas"><tr>
    <td><div class="linea">Entregado por (Secretaría)</div></td>
    <td><div class="linea">Recibido por (Tesorería)</div></td>
  </tr></table>
</body>
</html>
