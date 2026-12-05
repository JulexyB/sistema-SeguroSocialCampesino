@php $cfg = \App\Models\Configuracion::todas(); $org = mb_strtoupper($cfg['org_nombre'] ?? 'Seguro Social Campesino'); @endphp
@php
  $r = $d['resumen'];
  $m = fn($v) => '$' . number_format((float) $v, 2);
  $f = fn($v) => $v ? \Carbon\Carbon::parse($v)->format('d/m/Y') : '—';
  $saldo = (float) $r['saldo_disponible'];
  $formas = ['efectivo' => 'Efectivo', 'transferencia' => 'Transferencia', 'deposito' => 'Depósito'];
  $nombreForma = fn($v) => $v === 'Deposito' ? 'Depósito' : ($v ?: 'Efectivo');
@endphp
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>Balance — {{ $titulo }}</title>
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
  .cards { width: 100%; border-collapse: separate; border-spacing: 6px 0; margin: 0 -6px 14px; }
  .card { border: 1px solid #E2E8F0; border-radius: 6px; padding: 9px 10px; width: 25%; }
  .card .k { color: #64748B; font-size: 8px; text-transform: uppercase; letter-spacing: .5px; }
  .card .v { font-size: 14px; font-weight: bold; margin-top: 3px; }
  .card.saldo { background: #0A2540; border-color: #0A2540; color: #fff; }
  .card.saldo .k { color: #A9B8CC; }
  h2 { font-size: 10.5px; color: #0A2540; margin: 16px 0 6px; padding-bottom: 3px; border-bottom: 1px solid #E2E8F0; }
  table.t { width: 100%; border-collapse: collapse; }
  table.t th { background: #F1F5F9; color: #475569; font-size: 7.5px; text-transform: uppercase; text-align: left; padding: 5px 6px; }
  table.t td { padding: 5px 6px; border-bottom: 1px solid #EEF1F6; vertical-align: top; }
  table.t tr.total td { border-top: 1.5px solid #0A2540; border-bottom: none; font-weight: bold; }
  .r, table.t th.r { text-align: right; }
  .verde { color: #15803D; } .rojo { color: #B91C1C; }
  .vacio { color: #94A3B8; text-align: center; padding: 10px; }
  .firmas { width: 100%; margin-top: 50px; }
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
        <div class="t">BALANCE FINANCIERO</div>
        <div class="sub">Período: <b>{{ $titulo }}</b></div>
      </td>
    </tr></table>
  </div>

  <table class="cards"><tr>
    <td class="card"><div class="k">Total ingresos</div><div class="v verde">{{ $m($r['total_ingresos']) }}</div></td>
    <td class="card"><div class="k">Total egresos</div><div class="v rojo">{{ $m($r['total_egresos']) }}</div></td>
    <td class="card"><div class="k">Ingresos por multas</div><div class="v">{{ $m($r['total_multas']) }}</div></td>
    <td class="card saldo"><div class="k">Saldo disponible</div><div class="v">{{ $saldo < 0 ? '−' : '' }}{{ $m(abs($saldo)) }}</div></td>
  </tr></table>

  @if (!empty($d['mensual']))
    <h2>Resultado mes a mes y saldo acumulado</h2>
    <table class="t">
      <thead><tr><th>Mes</th><th class="r">Ingresos</th><th class="r">Egresos</th><th class="r">Saldo del mes</th><th class="r">Acumulado</th></tr></thead>
      <tbody>
        @foreach ($d['mensual'] as $fila)
          <tr>
            <td>{{ $fila['nombre'] }}</td>
            <td class="r verde">{{ $m($fila['ingresos']) }}</td>
            <td class="r rojo">{{ $m($fila['egresos']) }}</td>
            <td class="r">{{ (float) $fila['saldo'] < 0 ? '−' : '' }}{{ $m(abs((float) $fila['saldo'])) }}</td>
            <td class="r"><b>{{ (float) $fila['acumulado'] < 0 ? '−' : '' }}{{ $m(abs((float) $fila['acumulado'])) }}</b></td>
          </tr>
        @endforeach
        <tr class="total"><td>Total del año</td><td class="r">{{ $m($r['total_ingresos']) }}</td><td class="r">{{ $m($r['total_egresos']) }}</td><td></td><td class="r">{{ $saldo < 0 ? '−' : '' }}{{ $m(abs($saldo)) }}</td></tr>
      </tbody>
    </table>
  @endif

  <h2>Ingresos por forma de pago</h2>
  <table class="t">
    <thead><tr><th>Forma de pago</th><th class="r">N° de pagos</th><th class="r">Total</th></tr></thead>
    <tbody>
      @foreach ($formas as $k => $label)
        <tr>
          <td>{{ $label }}</td>
          <td class="r">{{ $r['por_forma_pago'][$k]['cantidad'] }}</td>
          <td class="r">{{ $m($r['por_forma_pago'][$k]['total']) }}</td>
        </tr>
      @endforeach
      <tr class="total"><td>Total</td><td></td><td class="r">{{ $m($r['total_ingresos']) }}</td></tr>
    </tbody>
  </table>

  <h2>Detalle de ingresos ({{ count($d['detalle_ingresos']) }})</h2>
  <table class="t">
    <thead><tr><th style="width:62px">Fecha</th><th>Socio</th><th>Concepto</th><th style="width:70px">Forma</th><th class="r" style="width:60px">Monto</th></tr></thead>
    <tbody>
      @forelse ($d['detalle_ingresos'] as $i)
        <tr>
          <td>{{ $f($i->fecha_pago) }}</td>
          <td>{{ $i->nombres_completos }}<br><span class="sub">{{ $i->cedula ? "C.I. " . $i->cedula : "Sin cédula" }}</span></td>
          <td>{{ $i->descripcion_rubro }}</td>
          <td>{{ $nombreForma($i->forma_pago) }}</td>
          <td class="r verde">{{ $m($i->monto_cobrado) }}</td>
        </tr>
      @empty
        <tr><td colspan="5" class="vacio">Sin ingresos en este período</td></tr>
      @endforelse
      @if (count($d['detalle_ingresos']))
        <tr class="total"><td colspan="4">Total ingresos</td><td class="r verde">{{ $m($r['total_ingresos']) }}</td></tr>
      @endif
    </tbody>
  </table>

  <h2>Detalle de egresos ({{ count($d['detalle_egresos']) }})</h2>
  <table class="t">
    <thead><tr><th style="width:62px">Fecha</th><th>Concepto</th><th>Responsable</th><th style="width:80px">Factura</th><th class="r" style="width:60px">Monto</th></tr></thead>
    <tbody>
      @forelse ($d['detalle_egresos'] as $e)
        <tr>
          <td>{{ $f($e->fecha) }}</td>
          <td>{{ $e->concepto }}@if ($e->documento_respaldo)<br><span class="sub">Respaldo: {{ $e->documento_respaldo }}</span>@endif</td>
          <td>{{ $e->responsable ?: '—' }}</td>
          <td>{{ $e->tiene_factura ? ($e->numero_factura ?: 'S/N') : 'Sin factura' }}</td>
          <td class="r rojo">{{ $m($e->monto) }}</td>
        </tr>
      @empty
        <tr><td colspan="5" class="vacio">Sin egresos en este período</td></tr>
      @endforelse
      @if (count($d['detalle_egresos']))
        <tr class="total"><td colspan="4">Total egresos</td><td class="r rojo">{{ $m($r['total_egresos']) }}</td></tr>
      @endif
    </tbody>
  </table>

  <table class="firmas"><tr>
    <td><div class="linea">Tesorería / Secretaría</div></td>
    <td><div class="linea">Presidencia de la Directiva</div></td>
  </tr></table>
</body>
</html>
