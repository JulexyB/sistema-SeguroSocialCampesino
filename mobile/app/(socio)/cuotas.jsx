import { useEffect, useState } from 'react';
import { View, ScrollView, RefreshControl, Alert, StyleSheet } from 'react-native';
import { Text } from '../../src/components/Texto.jsx';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../../src/context/AuthContext.js';
import { getMisCuotas } from '../../src/services/servicios.js';
import { colors, tones, estadoCuota, MESES, money, formatFecha, hoyISO } from '../../src/theme.js';
import { Header, Card, Badge, Button, Segmented, EmptyState, Loader } from '../../src/components/ui.jsx';

const FILTROS = [
  { key: 'todas', label: 'Todas' },
  { key: 'pendientes', label: 'Pendientes' },
  { key: 'pagadas', label: 'Pagadas' },
];

function CuotaCard({ c, hoy, onPagar }) {
  const estado = estadoCuota[c.estado_cobro] || estadoCuota.Pendiente;
  const pagada = c.estado_cobro === 'Pagado';
  const vencida = !pagada && String(c.fecha_vencimiento).slice(0, 10) < hoy;
  const tone = vencida ? 'danger' : estado.tone;
  const t = tones[tone];
  return (
    <Card style={s.cuota}>
      <View style={s.cuotaTop}>
        <View style={[s.cuotaIcon, { backgroundColor: t.bg }]}>
          <Ionicons name={vencida ? 'alert-circle' : estado.icon} size={22} color={t.fg} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.cuotaPeriodo}>{MESES[c.mes - 1]} {c.anio}</Text>
          <Text style={s.cuotaSub}>
            {pagada ? 'Cuota cancelada' : `Vence ${formatFecha(c.fecha_vencimiento)}`}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          <Text style={s.cuotaMonto}>{money(pagada ? c.monto_generado : c.saldo_pendiente)}</Text>
          <Badge label={vencida ? 'Vencida' : c.estado_cobro} tone={tone} />
        </View>
      </View>
      {!pagada ? (
        <Button title="Pagar ahora" icon="card-outline" onPress={() => onPagar(c)} style={{ marginTop: 14 }} />
      ) : null}
    </Card>
  );
}

export default function Cuotas() {
  const router = useRouter();
  const { usuario } = useAuth();
  const [cuotas, setCuotas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filtro, setFiltro] = useState('todas');

  useEffect(() => { cargar(); }, []);

  async function cargar() {
    try {
      const { data } = await getMisCuotas();
      setCuotas(data);
    } catch {
      Alert.alert('Error', 'No se pudieron cargar tus cuotas.');
    } finally {
      setCargando(false);
      setRefreshing(false);
    }
  }

  function pagar(c) {
    router.push({
      pathname: '/pagar',
      params: {
        monto: String(c.saldo_pendiente),
        periodo: `${MESES[c.mes - 1]} ${c.anio}`,
        categoria: c.nombre_categoria,
        cedula: usuario?.cedula || '',
        nombres: usuario?.nombres_completos || '',
      },
    });
  }

  if (cargando) return <Loader />;

  const hoy = hoyISO();
  const pendientes = cuotas.filter((c) => c.estado_cobro !== 'Pagado');
  const pagadas = cuotas.filter((c) => c.estado_cobro === 'Pagado');
  const deuda = pendientes.reduce((a, c) => a + parseFloat(c.saldo_pendiente), 0);
  const proxima = [...pendientes].sort((a, b) =>
    String(a.fecha_vencimiento).localeCompare(String(b.fecha_vencimiento)))[0];
  const lista = filtro === 'pendientes' ? pendientes : filtro === 'pagadas' ? pagadas : cuotas;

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
      <Header title="Mis cuotas" subtitle="Estado de tus aportes mensuales" />

      <View style={s.body}>
        <Card style={s.hero}>
          {pendientes.length === 0 ? (
            <View style={s.alDia}>
              <View style={s.alDiaIcon}>
                <Ionicons name="checkmark" size={26} color={colors.success} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.alDiaTitulo}>¡Estás al día!</Text>
                <Text style={s.alDiaSub}>No tienes cuotas pendientes de pago.</Text>
              </View>
            </View>
          ) : (
            <>
              <Text style={s.heroLabel}>Total que debes</Text>
              <Text style={s.heroMonto}>{money(deuda)}</Text>
              <View style={s.heroChip}>
                <Ionicons name="calendar-outline" size={14} color={colors.warning} />
                <Text style={s.heroChipText}>Próximo vencimiento: {formatFecha(proxima?.fecha_vencimiento)}</Text>
              </View>
            </>
          )}
          <View style={s.divider} />
          <View style={{ flexDirection: 'row' }}>
            <View style={s.stat}>
              <Text style={[s.statNum, { color: colors.success }]}>{pagadas.length}</Text>
              <Text style={s.statLabel}>Pagadas</Text>
            </View>
            <View style={s.statDivider} />
            <View style={s.stat}>
              <Text style={[s.statNum, { color: pendientes.length ? colors.danger : colors.textMuted }]}>{pendientes.length}</Text>
              <Text style={s.statLabel}>Pendientes</Text>
            </View>
          </View>
        </Card>

        <View style={{ marginTop: 20, marginBottom: 14 }}>
          <Segmented options={FILTROS} value={filtro} onChange={setFiltro} />
        </View>

        {lista.length === 0 ? (
          <EmptyState icon="wallet-outline" title="Sin cuotas para mostrar" subtitle="Aquí aparecerán tus cuotas mensuales." />
        ) : lista.map((c) => (
          <CuotaCard key={c.id_cuota} c={c} hoy={hoy} onPagar={pagar} />
        ))}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingBottom: 32 },
  hero: { marginTop: -28, padding: 20 },
  heroLabel: { fontSize: 13, color: colors.textMuted, fontWeight: '600' },
  heroMonto: { fontSize: 40, fontWeight: '900', color: colors.text, marginTop: 2 },
  heroChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start',
    backgroundColor: colors.warningSoft, borderRadius: 20,
    paddingHorizontal: 12, paddingVertical: 6, marginTop: 10,
  },
  heroChipText: { fontSize: 12, fontWeight: '700', color: colors.warning },
  alDia: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  alDiaIcon: {
    width: 52, height: 52, borderRadius: 26, backgroundColor: colors.successSoft,
    alignItems: 'center', justifyContent: 'center',
  },
  alDiaTitulo: { fontSize: 18, fontWeight: '800', color: colors.text },
  alDiaSub: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 16 },
  stat: { flex: 1, alignItems: 'center' },
  statNum: { fontSize: 22, fontWeight: '800' },
  statLabel: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  statDivider: { width: 1, backgroundColor: colors.border },
  cuota: { marginBottom: 12 },
  cuotaTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cuotaIcon: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  cuotaPeriodo: { fontSize: 16, fontWeight: '800', color: colors.text },
  cuotaSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  cuotaMonto: { fontSize: 18, fontWeight: '800', color: colors.text },
});
