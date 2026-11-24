import { useState } from 'react';
import { View, ScrollView, Alert, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import { Text } from '../../src/components/Texto.jsx';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { cambiarMiPassword } from '../../src/services/servicios.js';
import { useAuth } from '../../src/context/AuthContext.js';
import { vibrarExito } from '../../src/feedback.js';
import { colors, tones } from '../../src/theme.js';
import { Header, Card, Button, Input } from '../../src/components/ui.jsx';

function Requisito({ ok, texto }) {
  return (
    <View style={s.req}>
      <Ionicons name={ok ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={ok ? colors.success : colors.textLight} />
      <Text style={[s.reqTexto, ok ? { color: colors.success, fontWeight: '700' } : null]}>{texto}</Text>
    </View>
  );
}

export default function CambiarPassword() {
  const router = useRouter();
  const { obligatorio } = useLocalSearchParams();
  const esObligatorio = obligatorio === '1';
  const { actualizarUsuario, cerrarSesion } = useAuth();
  const [form, setForm] = useState({ actual: '', nueva: '', confirmar: '' });
  const [guardando, setGuardando] = useState(false);

  const largoOk = form.nueva.length >= 8;
  const letraOk = /[a-záéíóúñ]/i.test(form.nueva);
  const numeroOk = /\d/.test(form.nueva);
  const coincideOk = form.confirmar.length > 0 && form.nueva === form.confirmar;
  const noCoincide = form.confirmar.length > 0 && form.nueva !== form.confirmar;
  const listo = form.actual.length > 0 && largoOk && letraOk && numeroOk && coincideOk;

  async function guardar() {
    setGuardando(true);
    try {
      await cambiarMiPassword({ password_actual: form.actual, nueva_password: form.nueva });
      vibrarExito();
      if (esObligatorio) {
        await actualizarUsuario({ debe_cambiar_password: false });
        Alert.alert('¡Listo!', 'Tu nueva contraseña quedó guardada. Úsala la próxima vez que ingreses.', [
          { text: 'Continuar', onPress: () => router.replace('/(socio)/inicio') },
        ]);
      } else {
        Alert.alert('Contraseña actualizada', 'Tu contraseña fue cambiada correctamente.', [
          { text: 'Aceptar', onPress: () => router.back() },
        ]);
      }
    } catch (err) {
      const errores = err.response?.data?.errors;
      Alert.alert('No se pudo cambiar', errores ? Object.values(errores)[0][0] : (err.response?.data?.mensaje || 'Revisa tu conexión e inténtalo de nuevo.'));
    } finally {
      setGuardando(false);
    }
  }

  async function salir() {
    await cerrarSesion();
    router.replace('/(auth)/login');
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 32 }}>
        <Header
          title={esObligatorio ? 'Crea tu contraseña' : 'Cambiar contraseña'}
          subtitle={esObligatorio ? 'Ingresaste con una clave temporal' : 'Protege el acceso a tu cuenta'}
          onBack={esObligatorio ? undefined : () => router.back()}
        />
        <View style={s.body}>
          {esObligatorio ? (
            <Card style={[s.aviso, { marginTop: -28 }]}>
              <Ionicons name="information-circle" size={24} color={colors.warning} />
              <Text style={s.avisoTexto}>
                La secretaría restableció tu contraseña. Escribe la <Text style={{ fontWeight: '800' }}>clave temporal</Text> que te dieron y luego crea una contraseña que solo tú conozcas.
              </Text>
            </Card>
          ) : null}

          <Card style={{ marginTop: esObligatorio ? 14 : -28 }}>
            <Input
              label={esObligatorio ? 'Clave temporal' : 'Contraseña actual'}
              icon="lock-closed-outline" secure
              placeholder={esObligatorio ? 'Ej: ABCD-1234' : 'Tu contraseña actual'}
              value={form.actual} onChangeText={(v) => setForm({ ...form, actual: v })}
              autoCapitalize={esObligatorio ? 'characters' : 'none'}
            />
            <Input
              label="Nueva contraseña" icon="key-outline" secure placeholder="Mínimo 8 caracteres"
              value={form.nueva} onChangeText={(v) => setForm({ ...form, nueva: v })} autoCapitalize="none"
            />
            <Input
              label="Confirmar nueva contraseña" icon="key-outline" secure placeholder="Repite la nueva contraseña"
              value={form.confirmar} onChangeText={(v) => setForm({ ...form, confirmar: v })} autoCapitalize="none"
              error={noCoincide ? 'Las contraseñas no coinciden' : null}
            />
            <View style={s.reqBox}>
              <Requisito ok={largoOk} texto="Al menos 8 caracteres" />
              <Requisito ok={letraOk} texto="Al menos una letra" />
              <Requisito ok={numeroOk} texto="Al menos un número" />
              <Requisito ok={coincideOk} texto="Las contraseñas coinciden" />
            </View>
            <Button
              title={esObligatorio ? 'Guardar y continuar' : 'Actualizar contraseña'}
              icon="shield-checkmark-outline" onPress={guardar} loading={guardando} disabled={!listo}
            />
          </Card>

          {esObligatorio ? (
            <Text style={s.salir} onPress={salir}>Cerrar sesión</Text>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  body: { paddingHorizontal: 16 },
  aviso: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', backgroundColor: tones.warning.bg },
  avisoTexto: { flex: 1, fontSize: 14, color: colors.text, lineHeight: 20 },
  reqBox: { backgroundColor: '#F8FAFC', borderRadius: 14, padding: 14, gap: 8, marginBottom: 18 },
  req: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reqTexto: { fontSize: 13, color: colors.textMuted },
  salir: { textAlign: 'center', color: colors.primary, fontWeight: '700', fontSize: 14, marginTop: 20 },
});
