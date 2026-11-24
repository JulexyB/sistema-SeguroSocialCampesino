import { useCallback, useState } from 'react';
import { View, ScrollView, RefreshControl, Alert, StyleSheet } from 'react-native';
import { Text } from '../../src/components/Texto.jsx';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { getMisComprobantes } from '../../src/services/servicios.js';
import { verRecibo, compartirRecibo } from '../../src/recibos.js';
import { colors, money, formatFecha } from '../../src/theme.js';
import { Header, Card, Badge, Button, EmptyState, Loader } from '../../src/components/ui.jsx';

export default function Comprobantes() {
  const [lista, setLista] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [ocupado, setOcupado] = useState(null); // `${id}-ver` | `${id}-compartir`

  useFocusEffect(useCallback(() => { cargar(); }, []));

  async function cargar() {
    try {
      const { data } = await getMisComprobantes();
      setLista(data);
    } catch {
      Alert.alert('Error', 'No se pudieron cargar tus recibos.');
    } finally {
      setCargando(false);
      setRefreshing(false);
    }
  }

  async function accion(tipo, id, numero) {
    setOcupado(`${id}-${tipo}`);
    try {
      if (tipo === 'ver') await verRecibo(id, numero);
      else await compartirRecibo(id, numero);
    } catch (e) {
      Alert.alert(
        tipo === 'ver' ? 'No se pudo abrir el recibo' : 'No se pudo compartir el recibo',
        'Revisa tu conexión a internet e inténtalo de nuevo.',
      );
    } finally {
      setOcupado(null);
    }
  }

  if (cargando) return <Loader />;

  const total = lista.reduce((a, c) => a + parseFloat(c.monto_total), 0);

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
      <Header title="Mis recibos" subtitle="Comprobantes de tus pagos" />

      <View style={s.body}>
        <Card style={s.hero}>
          <View style={s.stat}>
            <Text style={s.statLabel}>Total pagado</Text>
            <Text style={[s.statValue, { color: colors.success }]}>{money(total)}</Text>
          </View>
          <View style={s.statDivider} />
          <View style={s.stat}>
            <Text style={s.statLabel}>Comprobantes</Text>
            <Text style={s.statValue}>{lista.length}</Text>
          </View>
        </Card>

        <View style={{ marginTop: 20 }}>
          {lista.length === 0 ? (
            <EmptyState icon="receipt-outline" title="Aún no tienes recibos" subtitle="Cuando la secretaría registre tus pagos, tus comprobantes aparecerán aquí." />
          ) : lista.map((c) => {
            const id = c.id ?? c.id_comprobante;
            return (
              <Card key={id} style={s.item}>
                <View style={s.itemTop}>
                  <View style={s.itemIcon}>
                    <Ionicons name="receipt-outline" size={22} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.itemNumero} numberOfLines={1}>{c.numero_comprobante}</Text>
                    <Text style={s.itemFecha}>{formatFecha(c.fecha_pago)}</Text>
                  </View>
                  <Text style={s.itemMonto}>{money(c.monto_total)}</Text>
                </View>
                <View style={s.itemMeta}>
                  <Badge label={c.forma_pago || 'Efectivo'} tone="primary" icon="cash-outline" />
                  <Badge label={c.estado} tone={c.estado === 'Activo' ? 'success' : 'danger'} />
                </View>
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                  <Button
                    title="Ver" icon="document-text-outline" variant="soft" style={{ flex: 1 }}
                    loading={ocupado === `${id}-ver`} disabled={!!ocupado}
                    onPress={() => accion('ver', id, c.numero_comprobante)}
                  />
                  <Button
                    title="Compartir" icon="share-social-outline" variant="outline" style={{ flex: 1 }}
                    loading={ocupado === `${id}-compartir`} disabled={!!ocupado}
                    onPress={() => accion('compartir', id, c.numero_comprobante)}
                  />
                </View>
              </Card>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingBottom: 32 },
  hero: { flexDirection: 'row', marginTop: -28, paddingVertical: 18 },
  stat: { flex: 1, alignItems: 'center' },
  statLabel: { fontSize: 12, color: colors.textMuted, marginBottom: 4 },
  statValue: { fontSize: 24, fontWeight: '900', color: colors.text },
  statDivider: { width: 1, backgroundColor: colors.border },
  item: { marginBottom: 12 },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemIcon: {
    width: 46, height: 46, borderRadius: 15, backgroundColor: colors.primarySoft,
    alignItems: 'center', justifyContent: 'center',
  },
  itemNumero: { fontSize: 14, fontWeight: '800', color: colors.text },
  itemFecha: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  itemMonto: { fontSize: 19, fontWeight: '900', color: colors.success },
  itemMeta: { flexDirection: 'row', gap: 8, marginTop: 14 },
});
