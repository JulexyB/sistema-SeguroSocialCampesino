import { useCallback, useEffect, useRef, useState } from 'react';
import { View, ScrollView, RefreshControl, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { Text } from '../../src/components/Texto.jsx';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '../../src/context/AuthContext.js';
import {
  getMiPerfil, getMisCuotas, getMisNotificaciones, getMisComprobantes, getMisMultas, getMiSaldoAnterior,
} from '../../src/services/servicios.js';
import { verRecibo as abrirRecibo } from '../../src/recibos.js';
import { escucharContador } from '../../src/notificaciones.js';
import { colors, tones, MESES, money, formatFecha, formatFechaHora, hoyISO, diasHasta } from '../../src/theme.js';
import { Header, Card, SectionTitle, Button, ListItem, Loader } from '../../src/components/ui.jsx';

const TIPO_AVISO = {
  Recordatorio: { icon: 'time-outline', tone: 'primary' },
  Mora: { icon: 'alert-circle-outline', tone: 'danger' },
  Informacion: { icon: 'information-circle-outline', tone: 'success' },
};

// Estado visual de una cuota en el calendario
function estadoMes(c, hoy) {
  if (!c) return { tone: 'neutral', icon: 'remove', label: 'Sin cuota' };
  if (c.estado_cobro === 'Pagado') return { tone: 'success', icon: 'checkmark', label: 'Pagado' };
  if (String(c.fecha_vencimiento).slice(0, 10) < hoy) return { tone: 'danger', icon: 'alert', label: 'Vencido' };
  if (c.estado_cobro === 'Parcial') return { tone: 'primary', icon: 'pie-chart', label: 'Abonado' };
  return { tone: 'warning', icon: 'time', label: 'Pendiente' };
}

function textoDias(dias) {
  if (dias === null) return '';
  if (dias < 0) return `Venció hace ${Math.abs(dias)} ${Math.abs(dias) === 1 ? 'día' : 'días'}`;
  if (dias === 0) return 'Vence hoy';
  if (dias === 1) return 'Vence mañana';
  return `Vence en ${dias} días`;
}

function saludo() {
  const h = new Date().getHours();
  if (h < 12) return 'Buenos días';
  if (h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

export default function Inicio() {
  const router = useRouter();
  const { usuario } = useAuth();
  const [perfil, setPerfil] = useState(null);
  const [cuotas, setCuotas] = useState([]);
  const [aviso, setAviso] = useState(null);
  const [recibo, setRecibo] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sinConexion, setSinConexion] = useState(false);
  const [anio, setAnio] = useState(new Date().getFullYear());
  const [noLeidas, setNoLeidas] = useState(0);
  const [multas, setMultas] = useState([]);
  const deudaMultasRef = useRef(0);
  const [saldosAnt, setSaldosAnt] = useState([]);   // deuda que venía del cuaderno

  useEffect(() => escucharContador(setNoLeidas), []);
  useFocusEffect(useCallback(() => { cargar(); }, []));

  async function cargar() {
    const [p, c, n, r, m, sa] = await Promise.allSettled([
      getMiPerfil(), getMisCuotas(), getMisNotificaciones(), getMisComprobantes(), getMisMultas(), getMiSaldoAnterior(),
    ]);
    if (p.status === 'fulfilled') setPerfil(p.value.data);
    if (c.status === 'fulfilled') setCuotas(c.value.data);
    if (n.status === 'fulfilled') setAviso(n.value.data.notificaciones?.[0] || null);
    if (r.status === 'fulfilled') setRecibo(r.value.data?.[0] || null);
    if (m.status === 'fulfilled') setMultas(m.value.data || []);
    if (sa.status === 'fulfilled') setSaldosAnt(sa.value.data || []);
    setSinConexion([p, c, n, r].every((x) => x.status === 'rejected'));
    setCargando(false);
    setRefreshing(false);
  }

  function pagar(c) {
    router.push({
      pathname: '/pagar',
      params: {
        monto: String(c.saldo_pendiente),
        periodo: `${MESES[c.mes - 1]} ${c.anio}`,
        categoria: c.nombre_categoria,
        cedula: perfil?.cedula || usuario?.cedula || '',
        nombres: perfil?.nombres_completos || usuario?.nombres_completos || '',
      },
    });
  }

  function pagarMultas() {
    router.push({
      pathname: '/pagar',
      params: {
        monto: String(deudaMultasRef.current),
        periodo: 'Multas por inasistencia',
        categoria: 'Multa',
        cedula: perfil?.cedula || usuario?.cedula || '',
        nombres: perfil?.nombres_completos || usuario?.nombres_completos || '',
      },
    });
  }

  function pagarAnterior(monto) {
    router.push({
      pathname: '/pagar',
      params: {
        monto: String(monto),
        periodo: 'Saldo anterior',
        categoria: 'Saldo anterior',
        cedula: perfil?.cedula || usuario?.cedula || '',
        nombres: perfil?.nombres_completos || usuario?.nombres_completos || '',
      },
    });
  }

  function verRecibo(id, numero) {
    abrirRecibo(id, numero).catch(() => Alert.alert('Error', 'No se pudo abrir el recibo. Revisa tu conexión.'));
  }

  function tocarMes(c, est) {
    if (!c) return;
    if (c.estado_cobro !== 'Pagado') return pagar(c);
    const ultimo = c.comprobantes?.[c.comprobantes.length - 1];
    if (ultimo) verRecibo(ultimo.id, ultimo.numero_comprobante);
    else Alert.alert(`${MESES[c.mes - 1]} ${c.anio}`, est.label);
  }

  if (cargando) return <Loader />;

  const hoy = hoyISO();
  const pendientes = cuotas
    .filter((c) => c.estado_cobro !== 'Pagado')
    .sort((a, b) => String(a.fecha_vencimiento).localeCompare(String(b.fecha_vencimiento)));
  const multasPend = multas.filter((m) => m.estado_cobro === 'Pendiente');
  const deudaMultas = multasPend.reduce((a, m) => a + parseFloat(m.monto || 0), 0);
  deudaMultasRef.current = deudaMultas;
  const anterior = saldosAnt.find((x) => x.estado === 'Pendiente' || x.estado === 'Parcial');
  const deudaAnterior = anterior ? parseFloat(anterior.saldo_pendiente || 0) : 0;
  const deuda = pendientes.reduce((a, c) => a + parseFloat(c.saldo_pendiente || 0), 0) + deudaMultas + deudaAnterior;
  const proxima = pendientes[0];
  const dias = proxima ? diasHasta(proxima.fecha_vencimiento) : null;
  const vencidas = pendientes.filter((c) => String(c.fecha_vencimiento).slice(0, 10) < hoy).length;

  const anios = [...new Set([new Date().getFullYear(), ...cuotas.map((c) => c.anio)])].sort();
  const delAnio = Object.fromEntries(cuotas.filter((c) => c.anio === anio).map((c) => [c.mes, c]));
  const nombre = (perfil?.nombres_completos || usuario?.nombres_completos || '').split(' ')[0];
  const fecha = new Date().toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => { setRefreshing(true); cargar(); }}
          tintColor="#fff"
          colors={[colors.primary]}
        />
      }
    >
      <Header>
        <View style={s.top}>
          <View style={{ flex: 1 }}>
            <Text style={s.fecha}>{fecha}</Text>
            <Text style={s.hola}>{saludo()}{nombre ? `, ${nombre}` : ''}</Text>
          </View>
          <TouchableOpacity style={s.campana} onPress={() => router.navigate('/(socio)/notificaciones')} hitSlop={8}>
            <Ionicons name="notifications-outline" size={23} color="#fff" />
            {noLeidas > 0 ? (
              <View style={s.campanaBadge}><Text style={s.campanaBadgeText}>{noLeidas > 9 ? '9+' : noLeidas}</Text></View>
            ) : null}
          </TouchableOpacity>
        </View>
      </Header>

      <View style={s.body}>
        {sinConexion ? (
          <View style={s.offline}>
            <Ionicons name="cloud-offline-outline" size={18} color={colors.warning} />
            <Text style={s.offlineText}>Sin conexión. Desliza hacia abajo para reintentar.</Text>
          </View>
        ) : null}

        {/* Estado de cuenta */}
        <Card style={[s.estado, sinConexion ? { marginTop: 12 } : null]}>
          {deuda > 0 ? (
            <>
              <View style={s.estadoFila}>
                <View style={[s.estadoIcon, { backgroundColor: tones.danger.bg }]}>
                  <Ionicons name="wallet" size={26} color={colors.danger} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.estadoLabel}>Debes</Text>
                  <Text style={[s.estadoMonto, { color: colors.danger }]}>{money(deuda)}</Text>
                </View>
              </View>
              {proxima ? (
                <View style={[s.chip, { backgroundColor: dias < 0 ? tones.danger.bg : tones.warning.bg }]}>
                  <Ionicons name="calendar-outline" size={15} color={dias < 0 ? colors.danger : colors.warning} />
                  <Text style={[s.chipText, { color: dias < 0 ? colors.danger : colors.warning }]}>
                    {MESES[proxima.mes - 1]}: {textoDias(dias)}
                    {vencidas > 1 ? ` · ${vencidas} cuotas vencidas` : ''}
                  </Text>
                </View>
              ) : null}
              {multasPend.length ? (
                <View style={[s.chip, { backgroundColor: tones.danger.bg }]}>
                  <Ionicons name="alert-circle-outline" size={15} color={colors.danger} />
                  <Text style={[s.chipText, { color: colors.danger }]}>
                    {multasPend.length === 1 ? '1 multa' : `${multasPend.length} multas`} por inasistencia: {money(deudaMultas)}
                  </Text>
                </View>
              ) : null}
              {anterior ? (
                <View style={[s.chip, { backgroundColor: tones.warning.bg }]}>
                  <Ionicons name="book-outline" size={15} color={colors.warning} />
                  <Text style={[s.chipText, { color: colors.warning }]}>Saldo anterior: {money(deudaAnterior)}</Text>
                </View>
              ) : null}
              <Button
                title="Pagar ahora" icon="card-outline" style={{ marginTop: 16 }}
                onPress={() => (proxima ? pagar(proxima) : multasPend.length ? pagarMultas() : pagarAnterior(deudaAnterior))}
              />
            </>
          ) : (
            <View style={s.estadoFila}>
              <View style={[s.estadoIcon, { backgroundColor: tones.success.bg }]}>
                <Ionicons name="checkmark-circle" size={30} color={colors.success} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.estadoMonto, { color: colors.success, fontSize: 24 }]}>¡Estás al día!</Text>
                <Text style={s.estadoSub}>No tienes cuotas, multas ni saldos pendientes. Gracias por tu puntualidad.</Text>
              </View>
            </View>
          )}
        </Card>

        {/* Saldo anterior (lo que debía antes de usar el sistema) */}
        {anterior ? (
          <>
            <SectionTitle>Saldo anterior</SectionTitle>
            <Card>
              <View style={s.multa}>
                <View style={[s.avisoIcon, { backgroundColor: tones.warning.bg }]}>
                  <Ionicons name="book-outline" size={20} color={colors.warning} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.avisoTitulo} numberOfLines={3}>{anterior.descripcion}</Text>
                  <Text style={s.avisoFecha}>
                    {parseFloat(anterior.abonado) > 0
                      ? `Has abonado ${money(anterior.abonado)} de ${money(anterior.monto_original)}`
                      : 'Puedes pagarlo completo o por partes en la oficina'}
                  </Text>
                </View>
                <Text style={[s.avisoTitulo, { color: colors.warning }]}>{money(deudaAnterior)}</Text>
              </View>
            </Card>
          </>
        ) : null}

        {/* Multas por inasistencia */}
        {multasPend.length ? (
          <>
            <SectionTitle>Multas pendientes</SectionTitle>
            <Card style={{ paddingVertical: 4 }}>
              {multasPend.map((m, i) => (
                <View key={m.id_multa} style={[s.multa, i < multasPend.length - 1 ? s.multaBorde : null]}>
                  <View style={[s.avisoIcon, { backgroundColor: tones.danger.bg }]}>
                    <Ionicons name="people-outline" size={20} color={colors.danger} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.avisoTitulo} numberOfLines={2}>{m.motivo}</Text>
                    <Text style={s.avisoFecha}>Emitida {formatFecha(m.fecha_emision)}</Text>
                  </View>
                  <Text style={[s.avisoTitulo, { color: colors.danger }]}>{money(m.monto)}</Text>
                </View>
              ))}
            </Card>
          </>
        ) : null}

        {/* Calendario del año */}
        <SectionTitle
          right={anios.length > 1 ? (
            <View style={s.anioSel}>
              <TouchableOpacity
                onPress={() => setAnio(anios[Math.max(0, anios.indexOf(anio) - 1)])}
                disabled={anios.indexOf(anio) <= 0} hitSlop={10}
              >
                <Ionicons name="chevron-back" size={20} color={anios.indexOf(anio) <= 0 ? colors.border : colors.primary} />
              </TouchableOpacity>
              <Text style={s.anioText}>{anio}</Text>
              <TouchableOpacity
                onPress={() => setAnio(anios[Math.min(anios.length - 1, anios.indexOf(anio) + 1)])}
                disabled={anios.indexOf(anio) >= anios.length - 1} hitSlop={10}
              >
                <Ionicons name="chevron-forward" size={20} color={anios.indexOf(anio) >= anios.length - 1 ? colors.border : colors.primary} />
              </TouchableOpacity>
            </View>
          ) : null}
        >
          Mis pagos {anios.length > 1 ? '' : anio}
        </SectionTitle>
        <Card>
          <View style={s.grid}>
            {MESES.map((m, i) => {
              const c = delAnio[i + 1];
              const est = estadoMes(c, hoy);
              const t = tones[est.tone];
              return (
                <TouchableOpacity
                  key={m}
                  activeOpacity={c ? 0.7 : 1}
                  onPress={() => tocarMes(c, est)}
                  style={[s.mes, { backgroundColor: t.bg }, !c ? s.mesVacio : null]}
                  accessibilityLabel={`${m} ${anio}: ${est.label}`}
                >
                  <Text style={[s.mesNombre, { color: c ? t.fg : colors.textLight }]}>{m.slice(0, 3)}</Text>
                  <Ionicons name={est.icon} size={16} color={c ? t.fg : colors.textLight} />
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={s.leyenda}>
            {[['success', 'Pagado'], ['warning', 'Pendiente'], ['danger', 'Vencido'], ['primary', 'Abonado']].map(([tone, label]) => (
              <View key={label} style={s.leyendaItem}>
                <View style={[s.leyendaDot, { backgroundColor: tones[tone].fg }]} />
                <Text style={s.leyendaText}>{label}</Text>
              </View>
            ))}
          </View>
          <Text style={s.ayudaMes}>Toca un mes pendiente para pagarlo, o uno pagado para ver su recibo.</Text>
        </Card>

        {/* Último aviso */}
        {aviso ? (
          <>
            <SectionTitle right={
              <Text style={s.verTodo} onPress={() => router.navigate('/(socio)/notificaciones')}>Ver todos</Text>
            }>
              Último aviso
            </SectionTitle>
            <TouchableOpacity activeOpacity={0.85} onPress={() => router.navigate('/(socio)/notificaciones')}>
              <Card style={[s.aviso, !aviso.leida ? s.avisoNuevo : null]}>
                {(() => {
                  const tipo = TIPO_AVISO[aviso.tipo] || TIPO_AVISO.Informacion;
                  return (
                    <View style={[s.avisoIcon, { backgroundColor: tones[tipo.tone].bg }]}>
                      <Ionicons name={tipo.icon} size={22} color={tones[tipo.tone].fg} />
                    </View>
                  );
                })()}
                <View style={{ flex: 1 }}>
                  <Text style={s.avisoTitulo} numberOfLines={1}>{aviso.asunto}</Text>
                  <Text style={s.avisoMsg} numberOfLines={2}>{aviso.mensaje}</Text>
                  <Text style={s.avisoFecha}>{formatFechaHora(aviso.created_at ?? aviso.fecha_creacion)}</Text>
                </View>
              </Card>
            </TouchableOpacity>
          </>
        ) : null}

        {/* Último recibo */}
        {recibo ? (
          <>
            <SectionTitle right={
              <Text style={s.verTodo} onPress={() => router.navigate('/(socio)/comprobantes')}>Ver todos</Text>
            }>
              Último recibo
            </SectionTitle>
            <Card style={s.recibo}>
              <View style={[s.avisoIcon, { backgroundColor: tones.success.bg }]}>
                <Ionicons name="receipt-outline" size={22} color={colors.success} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.avisoTitulo}>{money(recibo.monto_total)}</Text>
                <Text style={s.avisoMsg}>{recibo.numero_comprobante} · {formatFecha(recibo.fecha_pago)}</Text>
              </View>
              <Button title="Ver" icon="document-text-outline" small variant="soft" onPress={() => verRecibo(recibo.id, recibo.numero_comprobante)} />
            </Card>
          </>
        ) : null}

        {/* Ayuda */}
        <SectionTitle>¿Necesitas ayuda?</SectionTitle>
        <Card style={{ paddingVertical: 4 }}>
          <ListItem
            icon="logo-whatsapp" tone="success"
            title="Habla con la secretaría"
            subtitle="WhatsApp, horario y preguntas frecuentes"
            onPress={() => router.push('/ayuda')}
            last
          />
        </Card>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fecha: { color: 'rgba(255,255,255,0.65)', fontSize: 13, textTransform: 'capitalize' },
  hola: { color: '#fff', fontSize: 24, fontWeight: '800', marginTop: 2 },
  campana: {
    width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center', justifyContent: 'center',
  },
  campanaBadge: {
    position: 'absolute', top: 6, right: 6, minWidth: 18, height: 18, borderRadius: 9,
    backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
    borderWidth: 2, borderColor: colors.navy,
  },
  campanaBadgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  body: { paddingHorizontal: 16, paddingBottom: 36 },
  offline: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: -20,
    backgroundColor: colors.warningSoft, borderRadius: 12, padding: 12,
  },
  offlineText: { flex: 1, color: colors.warning, fontSize: 13, fontWeight: '600' },
  estado: { marginTop: -28, padding: 20 },
  estadoFila: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  estadoIcon: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  estadoLabel: { fontSize: 14, color: colors.textMuted, fontWeight: '700' },
  estadoMonto: { fontSize: 34, fontWeight: '900' },
  estadoSub: { fontSize: 14, color: colors.textMuted, marginTop: 2, lineHeight: 20 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start',
    borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7, marginTop: 14,
  },
  chipText: { fontSize: 13, fontWeight: '700' },
  anioSel: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  anioText: { fontSize: 14, fontWeight: '800', color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  mes: {
    width: '23%', aspectRatio: 1, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center', gap: 4,
  },
  mesVacio: { backgroundColor: '#F4F6FA', borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed' },
  mesNombre: { fontSize: 13, fontWeight: '800', textTransform: 'capitalize' },
  leyenda: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 16, justifyContent: 'center' },
  leyendaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  leyendaDot: { width: 10, height: 10, borderRadius: 5 },
  leyendaText: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  ayudaMes: { fontSize: 12, color: colors.textLight, textAlign: 'center', marginTop: 10 },
  verTodo: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  aviso: { flexDirection: 'row', gap: 12 },
  avisoNuevo: { borderLeftWidth: 4, borderLeftColor: colors.primary },
  avisoIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  avisoTitulo: { fontSize: 15, fontWeight: '800', color: colors.text },
  multa: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  multaBorde: { borderBottomWidth: 1, borderBottomColor: colors.border },
  avisoMsg: { fontSize: 13, color: colors.textMuted, marginTop: 2, lineHeight: 18 },
  avisoFecha: { fontSize: 11, color: colors.textLight, marginTop: 6 },
  recibo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
