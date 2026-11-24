import { useCallback, useEffect, useRef, useState } from 'react';
import { View, ScrollView, RefreshControl, Alert, TouchableOpacity, StyleSheet, Linking } from 'react-native';
import { Text } from '../../src/components/Texto.jsx';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import {
  escucharContador, revisarAvisos, estadoPermiso, probarNotificacion,
} from '../../src/notificaciones.js';
import { getMisNotificaciones, marcarNotifLeida, marcarTodasLeidas } from '../../src/services/servicios.js';
import { colors, tones, formatFechaHora } from '../../src/theme.js';
import { Header, Card, Badge, Button, EmptyState, Loader } from '../../src/components/ui.jsx';

const TIPO = {
  Recordatorio: { icon: 'time-outline', tone: 'primary' },
  Mora: { icon: 'alert-circle-outline', tone: 'danger' },
  Informacion: { icon: 'information-circle-outline', tone: 'success' },
};

export default function Notificaciones() {
  const [notifs, setNotifs] = useState([]);
  const [noLeidas, setNoLeidas] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Recargar cada vez que se entra a la pestaña
  useFocusEffect(useCallback(() => { cargar(); leerPermiso(); }, []));

  // Permiso de notificaciones del celular
  const [permiso, setPermiso] = useState(null);
  const [probando, setProbando] = useState(false);

  async function leerPermiso() {
    try { setPermiso((await estadoPermiso()).estado); } catch { setPermiso(null); }
  }

  async function probar() {
    setProbando(true);
    const r = await probarNotificacion();
    setProbando(false);
    leerPermiso();
    if (r.ok) return; // la notificación de prueba aparece en la barra del celular

    const abrirAjustes = { text: 'Abrir ajustes', onPress: () => Linking.openSettings() };
    if (r.motivo === 'permiso' || r.motivo === 'permiso-bloqueado') {
      Alert.alert(
        'Permiso desactivado',
        'El celular no permite notificaciones para esta app. En Ajustes, entra a Notificaciones y actívalas.',
        [{ text: 'Cancelar', style: 'cancel' }, abrirAjustes],
      );
    } else if (r.motivo === 'canal-silenciado') {
      Alert.alert(
        'Avisos silenciados',
        'La categoría "Avisos de la organización" está silenciada. En Ajustes → Notificaciones, actívala con sonido.',
        [{ text: 'Cancelar', style: 'cancel' }, abrirAjustes],
      );
    } else {
      Alert.alert('No se pudo mostrar la notificación', r.detalle || 'Error desconocido');
    }
  }

  // Si llegan avisos nuevos mientras se está en esta pantalla, recargar sin aviso de error
  const contadorPrevio = useRef(null);
  useEffect(() => escucharContador((n) => {
    if (contadorPrevio.current !== null && n !== contadorPrevio.current) cargar(true);
    contadorPrevio.current = n;
  }), []);

  async function cargar(silencioso = false) {
    try {
      const { data } = await getMisNotificaciones();
      setNotifs(data.notificaciones);
      setNoLeidas(data.total_no_leidas);
    } catch {
      if (!silencioso) Alert.alert('Error', 'No se pudieron cargar tus avisos.');
    } finally {
      setCargando(false);
      setRefreshing(false);
    }
  }

  // Tras marcar como leído, actualizar lista y contador de la pestaña
  const actualizarTodo = async () => { await cargar(true); revisarAvisos().catch(() => {}); };

  async function leer(n) {
    if (n.leida) return;
    try { await marcarNotifLeida(n.id ?? n.id_notificacion); actualizarTodo(); } catch { }
  }

  async function leerTodas() {
    try { await marcarTodasLeidas(); actualizarTodo(); } catch { }
  }

  if (cargando) return <Loader />;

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
      <Header title="Avisos" subtitle="Mensajes de la organización" />

      <View style={s.body}>
        <Card style={s.resumen}>
          <View style={[s.resumenIcon, { backgroundColor: noLeidas ? tones.primary.bg : tones.success.bg }]}>
            <Ionicons
              name={noLeidas ? 'notifications' : 'checkmark-done'}
              size={22}
              color={noLeidas ? colors.primary : colors.success}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.resumenTitulo}>
              {noLeidas ? `${noLeidas} sin leer` : 'Todo al día'}
            </Text>
            <Text style={s.resumenSub}>
              {noLeidas ? 'Toca un aviso para marcarlo como leído' : 'No tienes avisos pendientes'}
            </Text>
          </View>
          {noLeidas ? <Button title="Leer todas" small variant="soft" onPress={leerTodas} /> : null}
        </Card>

        {/* Solo se muestra si las notificaciones del celular están desactivadas */}
        {permiso && permiso !== 'granted' ? (
          <Card style={s.permiso}>
            <View style={[s.resumenIcon, { backgroundColor: tones.warning.bg }]}>
              <Ionicons name="notifications-off-outline" size={22} color={colors.warning} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.resumenTitulo}>Notificaciones desactivadas</Text>
              <Text style={s.resumenSub}>Actívalas para enterarte al instante de cada aviso</Text>
            </View>
            <Button title="Activar" small variant="soft" loading={probando} onPress={probar} />
          </Card>
        ) : null}

        <View style={{ marginTop: 20 }}>
          {notifs.length === 0 ? (
            <EmptyState icon="notifications-off-outline" title="Sin avisos" subtitle="Cuando la secretaría te envíe un aviso aparecerá aquí." />
          ) : notifs.map((n) => {
            const tipo = TIPO[n.tipo] || TIPO.Informacion;
            const t = tones[tipo.tone];
            return (
              <TouchableOpacity key={n.id ?? n.id_notificacion} activeOpacity={0.85} onPress={() => leer(n)}>
                <Card style={[s.item, !n.leida ? s.itemNueva : null]}>
                  <View style={s.itemTop}>
                    <View style={[s.itemIcon, { backgroundColor: t.bg }]}>
                      <Ionicons name={tipo.icon} size={22} color={t.fg} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={s.itemRow}>
                        <Badge label={n.tipo} tone={tipo.tone} />
                        {!n.leida ? <View style={s.dot} /> : null}
                      </View>
                      <Text style={s.asunto}>{n.asunto}</Text>
                    </View>
                  </View>
                  <Text style={s.mensaje}>{n.mensaje}</Text>
                  <Text style={s.fecha}>{formatFechaHora(n.created_at ?? n.fecha_creacion)}</Text>
                </Card>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingBottom: 32 },
  resumen: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: -28 },
  permiso: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  resumenIcon: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  resumenTitulo: { fontSize: 16, fontWeight: '800', color: colors.text },
  resumenSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  item: { marginBottom: 12 },
  itemNueva: { borderLeftWidth: 4, borderLeftColor: colors.primary },
  itemTop: { flexDirection: 'row', gap: 12 },
  itemIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  itemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.primary },
  asunto: { fontSize: 15, fontWeight: '800', color: colors.text },
  mensaje: { fontSize: 13, color: colors.textMuted, lineHeight: 19, marginTop: 10 },
  fecha: { fontSize: 11, color: colors.textLight, marginTop: 10 },
});
