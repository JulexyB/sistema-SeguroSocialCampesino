import { useEffect, useState } from 'react';
import { View, ScrollView, ActivityIndicator, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Text } from '../src/components/Texto.jsx';
import { Header, Card, Button } from '../src/components/ui.jsx';
import { getPrivacidad } from '../src/services/servicios.js';
import { colors } from '../src/theme.js';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fechaLarga = (iso) => {
  const [a, m, d] = String(iso || '').split('-').map(Number);
  return a ? `${d} de ${MESES[m - 1]} de ${a}` : '';
};

function Parrafos({ lista }) {
  return (lista || []).map((t) => <Text key={t} style={s.parrafo}>{t}</Text>);
}

/** Aviso de privacidad (se puede abrir sin iniciar sesión) */
export default function Privacidad() {
  const router = useRouter();
  const [aviso, setAviso] = useState(null);
  const [error, setError] = useState(false);

  function cargar() {
    setError(false);
    getPrivacidad().then(({ data }) => setAviso(data)).catch(() => setError(true));
  }

  useEffect(() => {
    getPrivacidad().then(({ data }) => setAviso(data)).catch(() => setError(true));
  }, []);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} showsVerticalScrollIndicator={false}>
      <Header
        title="Aviso de privacidad"
        subtitle="Cómo cuidamos tus datos"
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
      <View style={s.body}>
        {error ? (
          <Card>
            <Text style={s.parrafo}>No se pudo cargar el aviso. Revisa tu conexión.</Text>
            <Button title="Reintentar" icon="refresh-outline" onPress={cargar} style={{ marginTop: 12 }} />
          </Card>
        ) : !aviso ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
        ) : (
          <>
            <Card>
              <Text style={s.org}>{aviso.organizacion}</Text>
              <Text style={s.fecha}>Actualizado el {fechaLarga(aviso.version)}</Text>
              <Text style={s.parrafo}>{aviso.introduccion}</Text>
            </Card>
            {aviso.secciones.map((sec) => (
              <Card key={sec.titulo} style={{ marginTop: 12 }}>
                <Text style={s.titulo}>{sec.titulo}</Text>
                <Parrafos lista={sec.texto} />
                {(sec.lista || []).map((l) => (
                  <View key={l} style={s.item}>
                    <Text style={s.punto}>•</Text>
                    <Text style={[s.parrafo, { flex: 1, marginTop: 0 }]}>{l}</Text>
                  </View>
                ))}
                <Parrafos lista={sec.texto_final} />
              </Card>
            ))}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  body: { padding: 16, paddingBottom: 40 },
  org: { fontSize: 16, fontWeight: '800', color: colors.text },
  fecha: { fontSize: 12.5, color: colors.textMuted, marginTop: 2, marginBottom: 6 },
  titulo: { fontSize: 15.5, fontWeight: '800', color: colors.text, marginBottom: 4 },
  parrafo: { fontSize: 14.5, lineHeight: 21, color: colors.text, marginTop: 6 },
  item: { flexDirection: 'row', gap: 8, marginTop: 6 },
  punto: { fontSize: 14.5, lineHeight: 21, color: colors.primary, fontWeight: '800' },
});
