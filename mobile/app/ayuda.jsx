import { useState } from 'react';
import { View, ScrollView, TouchableOpacity, Linking, Alert, Switch, StyleSheet } from 'react-native';
import { Text } from '../src/components/Texto.jsx';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/context/AuthContext.js';
import { usePreferencias } from '../src/context/PreferenciasContext.js';
import { CONTACTO, PREGUNTAS, ORGANIZACION, urlWhatsApp } from '../src/config.js';
import { colors, tones } from '../src/theme.js';
import { Header, Card, SectionTitle, Button } from '../src/components/ui.jsx';

function Pregunta({ p, r }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <TouchableOpacity activeOpacity={0.8} onPress={() => setAbierta(!abierta)} style={s.preg}>
      <View style={s.pregTop}>
        <Text style={s.pregTitulo}>{p}</Text>
        <Ionicons name={abierta ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textMuted} />
      </View>
      {abierta ? <Text style={s.pregResp}>{r}</Text> : null}
    </TouchableOpacity>
  );
}

export default function Ayuda() {
  const router = useRouter();
  const { usuario } = useAuth();
  const { letraGrande, setLetraGrande } = usePreferencias();

  function abrir(url, error) {
    Linking.openURL(url).catch(() => Alert.alert('No se pudo abrir', error));
  }

  function escribir() {
    const quien = usuario?.nombres_completos
      ? `Hola, soy ${usuario.nombres_completos} (CI: ${usuario.cedula}). `
      : 'Hola, ';
    abrir(urlWhatsApp(`${quien}Necesito ayuda con la app del ${ORGANIZACION.nombre}.`),
      'Instala WhatsApp o llama a la secretaría.');
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} showsVerticalScrollIndicator={false}>
      <Header
        title="Ayuda"
        subtitle="Estamos para ayudarte"
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />

      <View style={s.body}>
        {/* Contacto principal */}
        <Card style={s.contacto}>
          <View style={s.contactoIcon}>
            <Ionicons name="chatbubbles" size={30} color={colors.whatsapp} />
          </View>
          <Text style={s.contactoTitulo}>Habla con la secretaría</Text>
          <Text style={s.contactoSub}>Escríbenos por WhatsApp y te responderemos lo antes posible.</Text>
          <Button title="Escribir por WhatsApp" icon="logo-whatsapp" variant="whatsapp" onPress={escribir} style={{ alignSelf: 'stretch', marginTop: 16 }} />
          <Button
            title="Llamar"
            icon="call-outline"
            variant="outline"
            onPress={() => abrir(`tel:${CONTACTO.telefono}`, 'No se pudo iniciar la llamada.')}
            style={{ alignSelf: 'stretch', marginTop: 10 }}
          />
        </Card>

        {/* Datos de la oficina */}
        <SectionTitle>Oficina</SectionTitle>
        <Card style={{ paddingVertical: 6 }}>
          <View style={[s.dato, s.datoBorde]}>
            <View style={[s.datoIcon, { backgroundColor: tones.primary.bg }]}>
              <Ionicons name="time-outline" size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.datoLabel}>Horario de atención</Text>
              <Text style={s.datoValor}>{CONTACTO.horario}</Text>
            </View>
          </View>
          <View style={s.dato}>
            <View style={[s.datoIcon, { backgroundColor: tones.success.bg }]}>
              <Ionicons name="location-outline" size={20} color={colors.success} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.datoLabel}>Dirección</Text>
              <Text style={s.datoValor}>{CONTACTO.direccion}</Text>
            </View>
          </View>
        </Card>

        {/* Preguntas frecuentes */}
        <SectionTitle>Preguntas frecuentes</SectionTitle>
        <Card style={{ paddingVertical: 4 }}>
          {PREGUNTAS.map((q, i) => (
            <View key={q.p} style={i < PREGUNTAS.length - 1 ? s.datoBorde : null}>
              <Pregunta p={q.p} r={q.r} />
            </View>
          ))}
        </Card>

        {/* Accesibilidad */}
        <SectionTitle>Lectura</SectionTitle>
        <Card style={s.letra}>
          <View style={[s.datoIcon, { backgroundColor: tones.warning.bg }]}>
            <Ionicons name="text" size={20} color={colors.warning} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.datoValor}>Letra grande</Text>
            <Text style={s.datoLabel}>Agranda los textos de toda la app</Text>
          </View>
          <Switch
            value={letraGrande}
            onValueChange={setLetraGrande}
            trackColor={{ true: colors.primary, false: '#CBD5E1' }}
            thumbColor="#fff"
          />
        </Card>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingBottom: 40 },
  contacto: { marginTop: -28, alignItems: 'center', padding: 22 },
  contactoIcon: {
    width: 64, height: 64, borderRadius: 32, backgroundColor: '#DCFCE7',
    alignItems: 'center', justifyContent: 'center', marginBottom: 12,
  },
  contactoTitulo: { fontSize: 19, fontWeight: '800', color: colors.text },
  contactoSub: { fontSize: 14, color: colors.textMuted, textAlign: 'center', marginTop: 4, lineHeight: 20 },
  dato: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  datoBorde: { borderBottomWidth: 1, borderBottomColor: colors.border },
  datoIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  datoLabel: { fontSize: 12, color: colors.textMuted },
  datoValor: { fontSize: 15, fontWeight: '700', color: colors.text, marginTop: 1 },
  preg: { paddingVertical: 14 },
  pregTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  pregTitulo: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  pregResp: { fontSize: 14, color: colors.textMuted, lineHeight: 21, marginTop: 8 },
  letra: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
