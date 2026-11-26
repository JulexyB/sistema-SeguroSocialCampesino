import { useEffect, useState } from 'react';
import { View, ScrollView, RefreshControl, Alert, StyleSheet, Switch, ActivityIndicator } from 'react-native';
import { verCertificado } from '../../src/recibos.js';
import { usePreferencias } from '../../src/context/PreferenciasContext.js';
import { vibrarExito } from '../../src/feedback.js';
import { huellaDisponible, pedirHuella } from '../../src/huella.js';
import { Text } from '../../src/components/Texto.jsx';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../../src/context/AuthContext.js';
import { getMiPerfil, actualizarMiPerfil, getMiHistorial } from '../../src/services/servicios.js';
import { colors, money, formatFecha } from '../../src/theme.js';
import {
  Header, IconButton, Card, SectionTitle, Button, InfoRow, ListItem, Input, BottomSheet, Loader,
} from '../../src/components/ui.jsx';

export default function Perfil() {
  const { cerrarSesion } = useAuth();
  const { letraGrande, setLetraGrande, bloqueoHuella, setBloqueoHuella } = usePreferencias();
  const router = useRouter();
  const [tieneHuella, setTieneHuella] = useState(false);

  useEffect(() => { huellaDisponible().then(setTieneHuella); }, []);

  const [generando, setGenerando] = useState(false);
  async function certificado() {
    if (generando) return;
    setGenerando(true);
    try {
      await verCertificado();
    } catch (e) {
      if (e?.message === 'DEUDA') {
        Alert.alert('Aún tienes pagos pendientes',
          'El certificado de no adeudar se entrega cuando estás al día con tus cuotas y multas. Revisa la pestaña Cuotas.',
          [{ text: 'Ver mis cuotas', onPress: () => router.navigate('/(socio)/cuotas') }, { text: 'Entendido' }]);
      } else {
        Alert.alert('No se pudo generar', 'Revisa tu conexión a internet e inténtalo de nuevo.');
      }
    } finally {
      setGenerando(false);
    }
  }

  async function cambiarHuella(activar) {
    if (!activar) return setBloqueoHuella(false);
    // Confirmar que la huella funciona antes de activar el bloqueo
    if (await pedirHuella('Confirma tu huella para activar el bloqueo')) {
      setBloqueoHuella(true);
      vibrarExito();
    }
  }
  const [socio, setSocio] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [editar, setEditar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [form, setForm] = useState({ telefono: '', direccion: '', correo_personal: '' });

  useEffect(() => { cargar(); }, []);

  async function cargar() {
    try {
      const [socioRes, histRes] = await Promise.all([getMiPerfil(), getMiHistorial()]);
      setSocio(socioRes.data);
      setHistorial(histRes.data);
      setForm({
        telefono: socioRes.data.telefono || '',
        direccion: socioRes.data.direccion || '',
        correo_personal: socioRes.data.correo_personal || '',
      });
    } catch (e) {
      Alert.alert('Error', 'No se pudieron cargar tus datos.');
    } finally {
      setCargando(false);
      setRefreshing(false);
    }
  }

  async function guardar() {
    setGuardando(true);
    try {
      await actualizarMiPerfil(form);
      vibrarExito();
      setEditar(false);
      await cargar();
      Alert.alert('Listo', 'Tus datos fueron actualizados.');
    } catch {
      Alert.alert('Error', 'No se pudo actualizar tu perfil.');
    } finally {
      setGuardando(false);
    }
  }

  function salir() {
    Alert.alert('Cerrar sesión', '¿Deseas salir de tu cuenta?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Cerrar sesión', style: 'destructive',
        onPress: async () => { await cerrarSesion(); router.replace('/(auth)/login'); },
      },
    ]);
  }

  if (cargando) return <Loader />;

  const iniciales = (socio?.nombres_completos || '')
    .split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  const activo = socio?.estado_actividad === 'Activo';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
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
        <Header title="Mi perfil" right={<IconButton name="log-out-outline" onPress={salir} />}>
          <View style={s.hero}>
            <View style={s.avatar}><Text style={s.avatarText}>{iniciales}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={s.nombre} numberOfLines={2}>{socio?.nombres_completos}</Text>
              <View style={s.pill}>
                <Ionicons name="ribbon-outline" size={13} color="#fff" />
                <Text style={s.pillText}>{socio?.nombre_categoria}</Text>
              </View>
            </View>
          </View>
        </Header>

        <View style={s.body}>
          <Card style={s.stats}>
            <View style={s.stat}>
              <Text style={s.statLabel}>Cuota mensual</Text>
              <Text style={s.statValue}>{money(socio?.cuota_mensual)}</Text>
            </View>
            <View style={s.statDivider} />
            <View style={s.stat}>
              <Text style={s.statLabel}>Estado</Text>
              <Text style={[s.statValue, { color: activo ? colors.success : colors.danger }]}>
                {socio?.estado_actividad}
              </Text>
            </View>
            <View style={s.statDivider} />
            <View style={s.stat}>
              <Text style={s.statLabel}>Socio desde</Text>
              <Text style={s.statValue}>{String(socio?.fecha_ingreso || '').slice(0, 4) || '—'}</Text>
            </View>
          </Card>

          <SectionTitle>Datos personales</SectionTitle>
          <Card style={{ paddingVertical: 4 }}>
            <InfoRow icon="card-outline" label="Cédula" value={socio?.cedula} />
            <InfoRow icon="call-outline" label="Teléfono" value={socio?.telefono} />
            <InfoRow icon="mail-outline" label="Correo personal" value={socio?.correo_personal} />
            <InfoRow icon="location-outline" label="Dirección" value={socio?.direccion} />
            <InfoRow icon="calendar-outline" label="Fecha de ingreso" value={formatFecha(socio?.fecha_ingreso)} last />
          </Card>

          <SectionTitle>Mi cuenta</SectionTitle>
          <Card style={{ paddingVertical: 4 }}>
            <ListItem
              icon="ribbon-outline" tone="primary"
              title="Certificado de no adeudar" subtitle="PDF que acredita que estás al día"
              onPress={certificado}
              right={generando ? <ActivityIndicator color={colors.primary} /> : undefined}
            />
            <ListItem icon="create-outline" title="Editar mis datos" subtitle="Teléfono, correo y dirección" onPress={() => setEditar(true)} />
            <ListItem
              icon="lock-closed-outline" title="Cambiar contraseña" subtitle="Actualiza tu clave de acceso"
              tone="success" onPress={() => router.push('/(auth)/cambiar-password')}
            />
            <ListItem
              icon="text" tone="warning"
              title="Letra grande" subtitle="Agranda los textos de toda la app"
              onPress={() => setLetraGrande(!letraGrande)}
              right={
                <Switch
                  value={letraGrande}
                  onValueChange={setLetraGrande}
                  trackColor={{ true: colors.primary, false: '#CBD5E1' }}
                  thumbColor="#fff"
                />
              }
            />
            {tieneHuella ? (
              <ListItem
                icon="finger-print" tone="success"
                title="Entrar con huella" subtitle="Pide tu huella al abrir la app"
                onPress={() => cambiarHuella(!bloqueoHuella)}
                right={
                  <Switch
                    value={bloqueoHuella}
                    onValueChange={cambiarHuella}
                    trackColor={{ true: colors.primary, false: '#CBD5E1' }}
                    thumbColor="#fff"
                  />
                }
              />
            ) : null}
            <ListItem
              icon="help-buoy-outline" tone="primary"
              title="Ayuda y contacto" subtitle="WhatsApp de la secretaría y preguntas frecuentes"
              onPress={() => router.push('/ayuda')}
            />
            <ListItem
              icon="shield-checkmark-outline" tone="primary"
              title="Aviso de privacidad" subtitle="Qué datos guardamos y cuáles son tus derechos"
              onPress={() => router.push('/privacidad')} last
            />
          </Card>

          <SectionTitle>Historial de categorías</SectionTitle>
          <Card>
            {historial.length === 0 ? (
              <Text style={{ color: colors.textMuted }}>Sin cambios registrados.</Text>
            ) : historial.map((h, i) => (
              <View key={h.id ?? i} style={s.tl}>
                <View style={s.tlLeft}>
                  <View style={[s.tlDot, !h.fecha_fin ? { backgroundColor: colors.primary } : null]} />
                  {i < historial.length - 1 ? <View style={s.tlLine} /> : null}
                </View>
                <View style={{ flex: 1, paddingBottom: i < historial.length - 1 ? 16 : 0 }}>
                  <Text style={s.tlTitulo}>{h.nombre_categoria}</Text>
                  <Text style={s.tlFecha}>
                    {formatFecha(h.fecha_inicio)} — {h.fecha_fin ? formatFecha(h.fecha_fin) : 'Actual'}
                  </Text>
                  {h.motivo_cambio ? <Text style={s.tlMotivo}>{h.motivo_cambio}</Text> : null}
                </View>
              </View>
            ))}
          </Card>

          <Button title="Cerrar sesión" icon="log-out-outline" variant="danger" onPress={salir} style={{ marginTop: 24 }} />
          <Text style={s.version}>SSC Estancia Vieja · v1.0</Text>
        </View>
      </ScrollView>

      <BottomSheet visible={editar} onClose={() => setEditar(false)} title="Editar mis datos">
        <Input
          label="Teléfono" icon="call-outline" value={form.telefono} keyboardType="phone-pad"
          onChangeText={(v) => setForm({ ...form, telefono: v })} placeholder="0991234567"
        />
        <Input
          label="Correo personal" icon="mail-outline" value={form.correo_personal}
          keyboardType="email-address" autoCapitalize="none"
          onChangeText={(v) => setForm({ ...form, correo_personal: v })} placeholder="correo@ejemplo.com"
        />
        <Input
          label="Dirección" icon="location-outline" value={form.direccion}
          onChangeText={(v) => setForm({ ...form, direccion: v })} placeholder="Sector Estancia Vieja"
        />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button title="Cancelar" variant="outline" onPress={() => setEditar(false)} style={{ flex: 1 }} />
          <Button title="Guardar" onPress={guardar} loading={guardando} style={{ flex: 1 }} />
        </View>
      </BottomSheet>
    </View>
  );
}

const s = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 20 },
  avatar: {
    width: 68, height: 68, borderRadius: 34, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: 'rgba(255,255,255,0.25)',
  },
  avatarText: { color: '#fff', fontSize: 24, fontWeight: '800' },
  nombre: { color: '#fff', fontSize: 19, fontWeight: '800' },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 20,
    paddingHorizontal: 11, paddingVertical: 5, marginTop: 8,
  },
  pillText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  body: { paddingHorizontal: 16, paddingBottom: 32 },
  stats: { flexDirection: 'row', marginTop: -28, paddingVertical: 16 },
  stat: { flex: 1, alignItems: 'center' },
  statLabel: { fontSize: 11, color: colors.textMuted, marginBottom: 4 },
  statValue: { fontSize: 16, fontWeight: '800', color: colors.text },
  statDivider: { width: 1, backgroundColor: colors.border },
  tl: { flexDirection: 'row', gap: 12 },
  tlLeft: { alignItems: 'center', width: 14 },
  tlDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.textLight, marginTop: 4 },
  tlLine: { flex: 1, width: 2, backgroundColor: colors.border, marginTop: 2 },
  tlTitulo: { fontSize: 15, fontWeight: '700', color: colors.text },
  tlFecha: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  tlMotivo: { fontSize: 12, color: colors.textMuted, fontStyle: 'italic', marginTop: 2 },
  version: { textAlign: 'center', color: colors.textLight, fontSize: 12, marginTop: 18 },
});
