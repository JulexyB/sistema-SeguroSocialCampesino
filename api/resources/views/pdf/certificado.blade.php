@php
  $cfg = \App\Models\Configuracion::todas();
  $org = $cfg['org_nombre'] ?? 'Seguro Social Campesino';
  $meses = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  $fechaLarga = fn($f) => $f->day . ' de ' . $meses[$f->month - 1] . ' de ' . $f->year;
  $hoy = now();
  $valido = $hoy->copy()->addDays(30);
  $lugar = trim(str_replace('Parroquia', '', $cfg['org_parroquia'] ?? ''));
@endphp
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>Certificado de no adeudar — {{ $socio->nombres_completos }}</title>
<style>
  @page { margin: 40px 54px 40px; }
  * { font-family: 'DejaVu Sans', sans-serif; }
  body { color: #0F172A; font-size: 11px; line-height: 1.55; }
  .marco { border: 2px solid #0A2540; border-radius: 10px; padding: 28px 36px 22px; position: relative; }
  .marco:before { content: ''; position: absolute; top: 5px; left: 5px; right: 5px; bottom: 5px; border: 0.8px solid #94A3B8; border-radius: 7px; }
  .encabezado { text-align: center; border-bottom: 1.5px solid #0A2540; padding-bottom: 14px; }
  .org { font-size: 17px; font-weight: bold; color: #0A2540; letter-spacing: 1px; text-transform: uppercase; }
  .sub { color: #64748B; font-size: 10px; }
  .titulo { text-align: center; margin: 20px 0 4px; font-size: 19px; font-weight: bold; letter-spacing: 3px; color: #1D4ED8; }
  .codigo { text-align: center; color: #64748B; font-size: 9.5px; margin-bottom: 18px; }
  .texto { text-align: justify; font-size: 12px; }
  .datos { width: 100%; margin: 14px 0; border-collapse: collapse; }
  .datos td { padding: 5px 10px; border-bottom: 1px dashed #CBD5E1; }
  .datos td.k { color: #64748B; width: 42%; }
  .sello { margin: 18px auto 0; width: 62%; text-align: center; border: 2px solid #15803D; color: #15803D; border-radius: 6px; padding: 8px; font-weight: bold; letter-spacing: 2px; font-size: 13px; }
  .firmas { width: 100%; margin-top: 52px; }
  .firmas td { width: 50%; text-align: center; padding: 0 24px; font-size: 10px; color: #475569; }
  .firmas .linea { border-top: 1px solid #475569; padding-top: 5px; }
  .pie { margin-top: 18px; font-size: 8.5px; color: #94A3B8; text-align: center; line-height: 1.5; }
</style>
</head>
<body>
<div class="marco">
  <div class="encabezado">
    <div class="org">{{ $org }}</div>
    <div class="sub">{{ $cfg['org_sector'] ?? '' }} · {{ $cfg['org_parroquia'] ?? '' }}</div>
  </div>

  <div class="titulo">CERTIFICADO DE NO ADEUDAR</div>
  <div class="codigo">Código de verificación: <b>{{ $codigo }}</b></div>

  <div class="texto">
    La Secretaría del <b>{{ $org }}</b> – {{ $cfg['org_sector'] ?? '' }}, a petición de la parte interesada,
    <b>CERTIFICA</b> que el/la socio/a:
  </div>

  <table class="datos">
    <tr><td class="k">Nombres completos</td><td><b>{{ mb_strtoupper($socio->nombres_completos) }}</b></td></tr>
    <tr><td class="k">Cédula de identidad</td><td>{{ $socio->cedula ?: "No registrada" }}</td></tr>
    <tr><td class="k">Categoría</td><td>{{ $socio->categoria->nombre_categoria ?? '—' }}</td></tr>
    <tr><td class="k">Socio/a desde</td><td>{{ $socio->fecha_ingreso ? $fechaLarga($socio->fecha_ingreso) : '—' }}</td></tr>
    <tr><td class="k">Cuotas pagadas</td><td>{{ $pagadas }}</td></tr>
    <tr><td class="k">Último pago</td><td>{{ $ultimo ? $fechaLarga($ultimo->fecha_pago) . ' · recibo ' . $ultimo->numero_comprobante : '—' }}</td></tr>
  </table>

  <div class="texto">
    se encuentra <b>AL DÍA</b> en el pago de sus cuotas mensuales y no registra multas ni otras obligaciones
    económicas pendientes con la organización a la fecha de emisión del presente documento.
  </div>
  <div class="texto" style="margin-top: 10px">
    Se extiende el presente certificado para los fines que el/la interesado/a estime conveniente.
  </div>

  <div class="sello">AL DÍA CON SUS OBLIGACIONES</div>

  <div class="texto" style="margin-top: 18px; text-align: right">
    {{ $lugar ? $lugar . ', ' : '' }}{{ $fechaLarga($hoy) }}
  </div>

  <table class="firmas"><tr>
    <td><div class="linea">Secretaría</div></td>
    <td><div class="linea">Presidencia de la Directiva</div></td>
  </tr></table>

  <div class="pie">
    Válido por 30 días (hasta el {{ $valido->format('d/m/Y') }}) o hasta que se genere una nueva obligación.<br>
    Emitido el {{ $hoy->format('d/m/Y H:i') }}{{ $emitidoPor ? ' por ' . $emitidoPor : '' }} · Código {{ $codigo }}
  </div>
</div>
</body>
</html>
