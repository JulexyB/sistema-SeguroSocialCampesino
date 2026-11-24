import { useEffect, useRef, useState } from 'react';
import { AppState, View, Image, StyleSheet } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../../src/components/Texto.jsx';
import { Button } from '../../src/components/ui.jsx';
import { colors } from '../../src/theme.js';
import { useAuth } from '../../src/context/AuthContext.js';
import { usePreferencias } from '../../src/context/PreferenciasContext.js';
import { escucharConexion } from '../../src/services/api.js';
import { pedirHuella } from '../../src/huella.js';
import { vibrarToque } from '../../src/feedback.js';
import { ORGANIZACION } from '../../src/config.js';
import {
  prepararNotificaciones, registrarPush, revisarAvisos, escucharContador, alTocarNotificacion,
} from '../../src/notificaciones.js';

const INTERVALO_MS = 20000;            // revisar avisos nuevos cada 20 segundos
const BLOQUEAR_TRAS_MS = 5 * 60 * 1000; // pedir huella si estuvo 5 min fuera de la app

const icono = (activo, inactivo) =>
  ({ focused, color }) => <Ionicons name={focused ? activo : inactivo} size={24} color={color} />;

export default function SocioLayout() {
  const insets = useSafeAreaInsets();
  const { usuario, cargando, cerrarSesion } = useAuth();
  const { bloqueoHuella, listo } = usePreferencias();
  const router = useRouter();
  const [noLeidas, setNoLeidas] = useState(0);
  const [sinConexion, setSinConexion] = useState(false);
  const [bloqueada, setBloqueada] = useState(false);
  const salioEn = useRef(null);
  const yaDesbloqueo = useRef(false);

  useEffect(() => {
    if (!cargando && !usuario) router.replace('/(auth)/login');
    // Ingresó con una clave temporal: primero debe crear su contraseña
    if (!cargando && usuario?.debe_cambiar_password) {
      router.replace({ pathname: '/(auth)/cambiar-password', params: { obligatorio: '1' } });
    }
  }, [usuario, cargando]);

  useEffect(() => escucharContador(setNoLeidas), []);
  useEffect(() => escucharConexion(setSinConexion), []);

  // ── Bloqueo con huella ────────────────────────────────────────────────────
  async function desbloquear() {
    if (await pedirHuella(`Desbloquea tu cuenta del ${ORGANIZACION.nombre}`)) {
      yaDesbloqueo.current = true;
      setBloqueada(false);
    }
  }

  // Al abrir la app
  useEffect(() => {
    if (!listo || !usuario || !bloqueoHuella || yaDesbloqueo.current) return;
    setBloqueada(true);
    desbloquear();
  }, [listo, usuario, bloqueoHuella]);

  // Al volver después de un rato
  useEffect(() => {
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado === 'background') salioEn.current = Date.now();
      if (estado === 'active' && bloqueoHuella && salioEn.current
        && Date.now() - salioEn.current > BLOQUEAR_TRAS_MS) {
        setBloqueada(true);
        desbloquear();
      }
    });
    return () => sub.remove();
  }, [bloqueoHuella]);

  // ── Notificaciones: permisos, registro push y revisión periódica ──────────
  useEffect(() => {
    if (!usuario) return;
    let intervalo = null;
    const revisar = () => revisarAvisos().catch(() => { /* sin conexión */ });

    (async () => {
      const permitido = await prepararNotificaciones().catch(() => false);
      if (permitido) await registrarPush();
      revisar();
    })();

    const iniciar = () => { if (!intervalo) intervalo = setInterval(revisar, INTERVALO_MS); };
    const detener = () => { clearInterval(intervalo); intervalo = null; };
    iniciar();

    const sub = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') { revisar(); iniciar(); }
    });

    return () => { detener(); sub.remove(); };
  }, [usuario]);

  // Al tocar una notificación, abrir la pantalla de avisos
  useEffect(() => alTocarNotificacion(() => router.navigate('/(socio)/notificaciones')), []);

  const altoBarra = 62 + insets.bottom;

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenListeners={{ tabPress: () => vibrarToque() }}
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textLight,
          tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
          tabBarStyle: {
            backgroundColor: '#fff',
            borderTopColor: colors.border,
            height: altoBarra,
            paddingTop: 8,
            paddingBottom: insets.bottom + 6,
          },
        }}
      >
        <Tabs.Screen name="inicio" options={{ title: 'Inicio', tabBarIcon: icono('home', 'home-outline') }} />
        <Tabs.Screen name="cuotas" options={{ title: 'Cuotas', tabBarIcon: icono('wallet', 'wallet-outline') }} />
        <Tabs.Screen name="comprobantes" options={{ title: 'Recibos', tabBarIcon: icono('receipt', 'receipt-outline') }} />
        <Tabs.Screen
          name="notificaciones"
          options={{
            title: 'Avisos',
            tabBarIcon: icono('notifications', 'notifications-outline'),
            tabBarBadge: noLeidas > 0 ? (noLeidas > 9 ? '9+' : noLeidas) : undefined,
            tabBarBadgeStyle: { backgroundColor: colors.danger, fontSize: 10, fontWeight: '700' },
          }}
        />
        <Tabs.Screen name="perfil" options={{ title: 'Perfil', tabBarIcon: icono('person', 'person-outline') }} />
      </Tabs>

      {/* Aviso de "sin conexión": se muestran los últimos datos guardados */}
      {sinConexion && !bloqueada ? (
        <View style={[s.offline, { bottom: altoBarra + 10 }]} pointerEvents="none">
          <Ionicons name="cloud-offline-outline" size={16} color="#fff" />
          <Text style={s.offlineText}>Sin conexión · mostrando datos guardados</Text>
        </View>
      ) : null}

      {/* Pantalla de bloqueo */}
      {bloqueada ? (
        <View style={[StyleSheet.absoluteFill, s.bloqueo, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 30 }]}>
          <View style={{ alignItems: 'center' }}>
            <Image source={require('../../assets/adaptive-icon.png')} style={s.bloqueoLogo} resizeMode="contain" />
            <Text style={s.bloqueoTitulo}>{ORGANIZACION.nombre}</Text>
            <Text style={s.bloqueoSub}>{ORGANIZACION.sector}</Text>
          </View>
          <View style={{ alignItems: 'center', alignSelf: 'stretch', paddingHorizontal: 28 }}>
            <View style={s.huellaIcon}>
              <Ionicons name="finger-print" size={46} color={colors.primary} />
            </View>
            <Text style={s.bloqueoTexto}>Tu cuenta está protegida</Text>
            <Button title="Desbloquear" icon="lock-open-outline" onPress={desbloquear} style={{ alignSelf: 'stretch', marginTop: 20 }} />
            <Text
              style={s.bloqueoSalir}
              onPress={async () => { await cerrarSesion(); router.replace('/(auth)/login'); }}
            >
              Entrar con mi contraseña
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  offline: {
    position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: 'rgba(15,23,42,0.88)', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8,
  },
  offlineText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  bloqueo: { backgroundColor: '#fff', alignItems: 'center', justifyContent: 'space-between' },
  bloqueoLogo: { width: 180, height: 180 },
  bloqueoTitulo: { fontSize: 20, fontWeight: '800', color: colors.navy, marginTop: -10 },
  bloqueoSub: { fontSize: 14, color: colors.textMuted, marginTop: 2 },
  huellaIcon: {
    width: 88, height: 88, borderRadius: 44, backgroundColor: colors.primarySoft,
    alignItems: 'center', justifyContent: 'center',
  },
  bloqueoTexto: { fontSize: 16, fontWeight: '700', color: colors.text, marginTop: 14 },
  bloqueoSalir: { color: colors.primary, fontSize: 14, fontWeight: '700', marginTop: 18 },
});
