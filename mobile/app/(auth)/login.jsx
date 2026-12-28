import { useEffect, useState } from 'react';
import { View, StyleSheet, Alert, ScrollView, KeyboardAvoidingView, Platform, Linking, Image } from 'react-native';
import { urlWhatsApp, ORGANIZACION, cargarConfigOrganizacion } from '../../src/config.js';
import { vibrarExito } from '../../src/feedback.js';
import { Text } from '../../src/components/Texto.jsx';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../src/context/AuthContext.js';
import { login } from '../../src/services/servicios.js';
import { BASE_URL } from '../../src/services/api.js';
import { colors, radius } from '../../src/theme.js';
import { Button, Input } from '../../src/components/ui.jsx';

export default function Login() {
  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [cargando, setCargando] = useState(false);
  const { iniciarSesion } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [org, setOrg] = useState({ ...ORGANIZACION });

  // Nombre y sector configurados por la Directiva en la web
  useEffect(() => { cargarConfigOrganizacion().then(() => setOrg({ ...ORGANIZACION })); }, []);

  async function handleLogin() {
    if (!correo.trim() || !password) {
      Alert.alert('Campos requeridos', 'Ingresa tu correo y contraseña.');
      return;
    }
    setCargando(true);
    try {
      const { data } = await login(correo.trim(), password);
      if (data.usuario.rol !== 'Socio') {
        Alert.alert('Acceso denegado', 'Esta app es solo para socios. La directiva y la secretaría ingresan desde la web.');
        return;
      }
      await iniciarSesion(data.token, data.usuario);
      vibrarExito();
      if (data.usuario.debe_cambiar_password) {
        router.replace({ pathname: '/(auth)/cambiar-password', params: { obligatorio: '1' } });
      } else {
        router.replace('/(socio)/inicio');
      }
    } catch (err) {
      if (err.response) {
        Alert.alert('No se pudo ingresar', err.response.data?.mensaje || 'Verifica tu correo y contraseña.');
      } else {
        // Sin respuesta: el celular no llega al servidor
        Alert.alert(
          'Sin conexión con el servidor',
          `No se pudo conectar a:\n${BASE_URL}\n\nVerifica que el celular esté en el mismo WiFi que la PC y que Laravel esté encendido.\n\n(${err.message})`,
        );
      }
    } finally {
      setCargando(false);
    }
  }

  function olvidePassword() {
    Alert.alert(
      'Restablecer contraseña',
      'La secretaría puede asignarte una contraseña nueva. ¿Quieres escribirle por WhatsApp?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Escribir',
          onPress: () => Linking.openURL(urlWhatsApp(
            `Hola, olvidé mi contraseña de la app del ${org.nombre}.${correo.trim() ? ` Mi correo es ${correo.trim()}.` : ''} ¿Me pueden ayudar?`,
          )).catch(() => Alert.alert('No se pudo abrir WhatsApp', 'Comunícate directamente con la secretaría.')),
        },
      ],
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.navy }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false}>
          <View style={[s.top, { paddingTop: insets.top + 36 }]}>
            <View style={s.circleA} pointerEvents="none" />
            <View style={s.circleB} pointerEvents="none" />
            <View style={s.logo}>
              <Image source={require('../../assets/adaptive-icon.png')} style={s.logoImg} resizeMode="contain" />
            </View>
            <Text style={s.brand}>{org.nombre}</Text>
            <Text style={s.brandSub}>{org.sector}</Text>
            <Text style={s.brandLoc}>{org.parroquia}</Text>
          </View>

          <View style={s.sheet}>
            <Text style={s.title}>Bienvenido</Text>
            <Text style={s.sub}>Ingresa con el correo y la contraseña que te entregó la organización</Text>

            <Input
              label="Correo"
              icon="mail-outline"
              placeholder="Correo asignado por la organización"
              value={correo}
              onChangeText={setCorreo}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Input
              label="Contraseña"
              icon="lock-closed-outline"
              placeholder="Tu contraseña"
              value={password}
              onChangeText={setPassword}
              secure
              autoCapitalize="none"
              autoCorrect={false}
            />

            <Text style={s.olvide} onPress={olvidePassword}>¿Olvidaste tu contraseña?</Text>

            <Button title="Ingresar" icon="log-in-outline" onPress={handleLogin} loading={cargando} />

            <Button
              title="¿Necesitas ayuda?"
              icon="help-circle-outline"
              variant="outline"
              onPress={() => router.push('/ayuda')}
              style={{ marginTop: 12 }}
            />

            <View style={s.footer}>
              <Ionicons name="lock-closed" size={13} color={colors.textLight} />
              <Text style={s.footerText}>Conexión segura · Solo para socios afiliados</Text>
            </View>
            <Text style={s.privacidad} onPress={() => router.push('/privacidad')}>Aviso de privacidad</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  top: { alignItems: 'center', paddingHorizontal: 24, paddingBottom: 56, overflow: 'hidden' },
  circleA: {
    position: 'absolute', top: -80, right: -60, width: 240, height: 240,
    borderRadius: 120, backgroundColor: 'rgba(255,255,255,0.05)',
  },
  circleB: {
    position: 'absolute', bottom: -60, left: -50, width: 180, height: 180,
    borderRadius: 90, backgroundColor: 'rgba(29,78,216,0.28)',
  },
  logo: {
    width: 104, height: 104, borderRadius: 28, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center', marginBottom: 18,
    borderWidth: 4, borderColor: 'rgba(255,255,255,0.18)',
  },
  logoImg: { width: 150, height: 150 },
  privacidad: { textAlign: 'center', color: colors.primary, fontSize: 13, fontWeight: '600', marginTop: 10, paddingVertical: 6 },
  brand: { color: '#fff', fontSize: 23, fontWeight: '800', textAlign: 'center' },
  brandSub: { color: 'rgba(255,255,255,0.85)', fontSize: 15, fontWeight: '600', marginTop: 4 },
  brandLoc: { color: 'rgba(255,255,255,0.55)', fontSize: 12, marginTop: 2 },
  sheet: {
    flex: 1, backgroundColor: '#fff', padding: 26, paddingTop: 30,
    borderTopLeftRadius: radius.xl + 4, borderTopRightRadius: radius.xl + 4, marginTop: -28,
  },
  title: { fontSize: 24, fontWeight: '800', color: colors.text },
  sub: { fontSize: 14, color: colors.textMuted, marginTop: 4, marginBottom: 24 },
  olvide: {
    alignSelf: 'flex-end', color: colors.primary, fontSize: 13, fontWeight: '700',
    marginTop: -4, marginBottom: 22,
  },
  footer: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, marginTop: 28,
  },
  footerText: { fontSize: 12, color: colors.textLight },
});
