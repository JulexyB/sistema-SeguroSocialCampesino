import { useState } from 'react';
import { View, ScrollView, Alert, Linking, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from '../src/components/Texto.jsx';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PAGO } from '../src/config.js';
import { colors, money } from '../src/theme.js';
import { Header, Card, SectionTitle, Button } from '../src/components/ui.jsx';

function DatoRow({ label, value, clave, copiado, onCopy, destacado, last }) {
  const ok = copiado === clave;
  return (
    <View style={[s.dato, last ? null : s.datoBorder]}>
      <View style={{ flex: 1 }}>
        <Text style={s.datoLabel}>{label}</Text>
        <Text style={[s.datoValor, destacado ? s.datoDestacado : null]}>{value}</Text>
      </View>
      {onCopy ? (
        <TouchableOpacity onPress={() => onCopy(clave, value)} style={[s.copyBtn, ok ? s.copyOk : null]} hitSlop={8}>
          <Ionicons name={ok ? 'checkmark' : 'copy-outline'} size={18} color={ok ? colors.success : colors.primary} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function Paso({ n, texto }) {
  return (
    <View style={s.paso}>
      <View style={s.pasoN}><Text style={s.pasoNText}>{n}</Text></View>
      <Text style={s.pasoTexto}>{texto}</Text>
    </View>
  );
}

export default function Pagar() {
  const { monto, periodo, categoria, cedula, nombres } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [copiado, setCopiado] = useState('');
  const concepto = `Cuota ${periodo} - ${categoria} - CI: ${cedula}`;

  async function copiar(clave, texto) {
    await Clipboard.setStringAsync(String(texto));
    setCopiado(clave);
    setTimeout(() => setCopiado(''), 2000);
  }

  function notificar() {
    const msg =
      `Hola, soy ${nombres} (CI: ${cedula}).\n` +
      `Realicé la transferencia de ${money(monto)} correspondiente a mi cuota de ${periodo} (${categoria}).\n` +
      `Por favor confirmar el registro de mi pago. Gracias.`;
    Linking.openURL(`https://wa.me/${PAGO.whatsapp}?text=${encodeURIComponent(msg)}`).catch(() =>
      Alert.alert('No se pudo abrir WhatsApp', 'Comunícate directamente con la secretaría.')
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
        <Header title="Realizar pago" subtitle="Transferencia bancaria" onBack={() => router.back()}>
          <View style={s.hero}>
            <Text style={s.heroLabel}>Cuota {periodo}</Text>
            <Text style={s.heroMonto}>{money(monto)}</Text>
            <View style={s.heroPill}>
              <Ionicons name="ribbon-outline" size={13} color="#fff" />
              <Text style={s.heroPillText}>{categoria}</Text>
            </View>
          </View>
        </Header>

        <View style={s.body}>
          <Card style={{ marginTop: -28, paddingVertical: 6 }}>
            <DatoRow label="Banco" value={PAGO.banco} />
            <DatoRow label="Tipo de cuenta" value={PAGO.tipoCuenta} />
            <DatoRow label="Beneficiario" value={PAGO.beneficiario} />
            <DatoRow label="Número de cuenta" value={PAGO.numero} clave="cuenta" copiado={copiado} onCopy={copiar} destacado last />
          </Card>

          <SectionTitle>Concepto de la transferencia</SectionTitle>
          <Card style={{ paddingVertical: 6 }}>
            <DatoRow label="Escríbelo así para identificar tu pago" value={concepto} clave="concepto" copiado={copiado} onCopy={copiar} last />
          </Card>

          <SectionTitle>¿Cómo pagar?</SectionTitle>
          <Card style={{ gap: 14 }}>
            <Paso n="1" texto="Copia el número de cuenta." />
            <Paso n="2" texto="Abre la app de tu banco y realiza la transferencia por el monto exacto." />
            <Paso n="3" texto="Usa el concepto indicado para que podamos identificarte." />
            <Paso n="4" texto="Avisa a la secretaría con el botón de abajo para registrar tu pago." />
          </Card>

          <View style={s.nota}>
            <Ionicons name="information-circle" size={20} color={colors.warning} />
            <Text style={s.notaTexto}>
              Tu cuota se marcará como pagada cuando la secretaría verifique la transferencia.
            </Text>
          </View>
        </View>
      </ScrollView>

      <View style={[s.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Button title="Ya transferí · Avisar por WhatsApp" icon="logo-whatsapp" variant="whatsapp" onPress={notificar} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  hero: { alignItems: 'center', marginTop: 22 },
  heroLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 14, fontWeight: '600' },
  heroMonto: { color: '#fff', fontSize: 48, fontWeight: '900', marginVertical: 4 },
  heroPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 20,
    paddingHorizontal: 12, paddingVertical: 5, marginTop: 4,
  },
  heroPillText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  body: { paddingHorizontal: 16 },
  dato: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, gap: 12 },
  datoBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  datoLabel: { fontSize: 12, color: colors.textMuted, marginBottom: 2 },
  datoValor: { fontSize: 15, fontWeight: '700', color: colors.text },
  datoDestacado: { fontSize: 20, fontWeight: '900', color: colors.primary, letterSpacing: 1 },
  copyBtn: {
    width: 38, height: 38, borderRadius: 12, backgroundColor: colors.primarySoft,
    alignItems: 'center', justifyContent: 'center',
  },
  copyOk: { backgroundColor: colors.successSoft },
  paso: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pasoN: {
    width: 28, height: 28, borderRadius: 14, backgroundColor: colors.navy,
    alignItems: 'center', justifyContent: 'center',
  },
  pasoNText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  pasoTexto: { flex: 1, fontSize: 14, color: colors.text, lineHeight: 20 },
  nota: {
    flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 18,
    backgroundColor: colors.warningSoft, borderRadius: 14, padding: 14,
  },
  notaTexto: { flex: 1, fontSize: 12, color: colors.warning, lineHeight: 18, fontWeight: '600' },
  footer: {
    backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 12,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
});
