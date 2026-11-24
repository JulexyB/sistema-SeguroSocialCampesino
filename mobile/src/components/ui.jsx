import { useEffect, useRef, useState } from 'react';
import { View, TouchableOpacity, TextInput, StyleSheet, Modal, Pressable, KeyboardAvoidingView, Platform, ActivityIndicator, Animated } from 'react-native';
import { vibrarToque } from '../feedback.js';
import { Text } from './Texto.jsx';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, shadow, tones } from '../theme.js';
import { usePreferencias } from '../context/PreferenciasContext.js';

export function Header({ title, subtitle, onBack, right, children }) {
  const insets = useSafeAreaInsets();
  const showRow = Boolean(title || onBack || right);
  return (
    <View style={[s.header, { paddingTop: insets.top + 12 }]}>
      <View style={s.circleA} pointerEvents="none" />
      <View style={s.circleB} pointerEvents="none" />
      {showRow ? (
        <View style={s.headerRow}>
          {onBack ? (
            <TouchableOpacity onPress={onBack} style={s.iconBtn} hitSlop={8}>
              <Ionicons name="chevron-back" size={22} color="#fff" />
            </TouchableOpacity>
          ) : null}
          <View style={{ flex: 1 }}>
            <Text style={s.headerTitle}>{title}</Text>
            {subtitle ? <Text style={s.headerSub}>{subtitle}</Text> : null}
          </View>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function IconButton({ name, onPress }) {
  return (
    <TouchableOpacity onPress={onPress} style={s.iconBtn} hitSlop={8}>
      <Ionicons name={name} size={21} color="#fff" />
    </TouchableOpacity>
  );
}

export function Card({ style, children }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function SectionTitle({ children, right }) {
  return (
    <View style={s.sectionRow}>
      <Text style={s.sectionTitle}>{children}</Text>
      {right}
    </View>
  );
}

export function Badge({ label, tone = 'primary', icon }) {
  const t = tones[tone] || tones.primary;
  return (
    <View style={[s.badge, { backgroundColor: t.bg }]}>
      {icon ? <Ionicons name={icon} size={12} color={t.fg} style={{ marginRight: 4 }} /> : null}
      <Text style={[s.badgeText, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

const variants = {
  primary: { bg: colors.primary, fg: '#fff', border: colors.primary },
  navy: { bg: colors.navy, fg: '#fff', border: colors.navy },
  soft: { bg: colors.primarySoft, fg: colors.primary, border: colors.primarySoft },
  outline: { bg: '#fff', fg: colors.text, border: colors.border },
  danger: { bg: colors.dangerSoft, fg: colors.danger, border: colors.dangerSoft },
  whatsapp: { bg: colors.whatsapp, fg: '#fff', border: colors.whatsapp },
};

export function Button({ title, onPress, icon, variant = 'primary', loading, disabled, style, small }) {
  const v = variants[variant] || variants.primary;
  const off = disabled || loading;
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={(e) => { vibrarToque(); onPress?.(e); }}
      disabled={off}
      style={[
        s.btn,
        small ? s.btnSmall : null,
        { backgroundColor: v.bg, borderColor: v.border, opacity: off ? 0.6 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={small ? 16 : 19} color={v.fg} style={{ marginRight: 8 }} /> : null}
          <Text style={[s.btnText, small ? { fontSize: 13 } : null, { color: v.fg }]}>{title}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

export function InfoRow({ icon, label, value, last }) {
  return (
    <View style={[s.infoRow, last ? null : s.rowBorder]}>
      <View style={s.infoIcon}>
        <Ionicons name={icon} size={18} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.infoLabel}>{label}</Text>
        <Text style={s.infoValue}>{value || '—'}</Text>
      </View>
    </View>
  );
}

export function ListItem({ icon, title, subtitle, onPress, tone = 'primary', last, right }) {
  const t = tones[tone] || tones.primary;
  return (
    <TouchableOpacity activeOpacity={0.7} onPress={onPress} style={[s.listItem, last ? null : s.rowBorder]}>
      <View style={[s.listIcon, { backgroundColor: t.bg }]}>
        <Ionicons name={icon} size={20} color={t.fg} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.listTitle}>{title}</Text>
        {subtitle ? <Text style={s.listSub}>{subtitle}</Text> : null}
      </View>
      {right || <Ionicons name="chevron-forward" size={18} color={colors.textLight} />}
    </TouchableOpacity>
  );
}

export function EmptyState({ icon = 'file-tray-outline', title, subtitle }) {
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}>
        <Ionicons name={icon} size={34} color={colors.textLight} />
      </View>
      <Text style={s.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={s.emptySub}>{subtitle}</Text> : null}
    </View>
  );
}

/** Bloque gris que "respira" mientras carga el contenido */
export function Skeleton({ width = '100%', height = 14, radius: r = 8, style, oscuro }) {
  const opacidad = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const anim = Animated.loop(Animated.sequence([
      Animated.timing(opacidad, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(opacidad, { toValue: 0.5, duration: 700, useNativeDriver: true }),
    ]));
    anim.start();
    return () => anim.stop();
  }, [opacidad]);
  return (
    <Animated.View
      style={[{
        width, height, borderRadius: r, opacity: opacidad,
        backgroundColor: oscuro ? 'rgba(255,255,255,0.18)' : '#E3E8F0',
      }, style]}
    />
  );
}

/** Pantalla de carga con la forma de la pantalla real (encabezado + tarjetas) */
export function Loader() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[s.header, { paddingTop: insets.top + 16 }]}>
        <Skeleton oscuro width="40%" height={12} />
        <Skeleton oscuro width="65%" height={26} style={{ marginTop: 10 }} />
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <View style={[s.card, { marginTop: -28, gap: 12 }]}>
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
            <Skeleton width={56} height={56} radius={18} />
            <View style={{ flex: 1, gap: 8 }}>
              <Skeleton width="40%" />
              <Skeleton width="70%" height={24} />
            </View>
          </View>
          <Skeleton height={44} radius={14} />
        </View>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[s.card, { marginTop: 14, flexDirection: 'row', gap: 12, alignItems: 'center' }]}>
            <Skeleton width={44} height={44} radius={14} />
            <View style={{ flex: 1, gap: 8 }}>
              <Skeleton width="55%" />
              <Skeleton width="85%" height={10} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

export function Input({ label, icon, secure, error, ...props }) {
  const [show, setShow] = useState(false);
  const [focus, setFocus] = useState(false);
  const { escala } = usePreferencias();
  return (
    <View style={{ marginBottom: 16 }}>
      {label ? <Text style={s.inputLabel}>{label}</Text> : null}
      <View style={[s.inputBox, focus ? s.inputFocus : null, error ? s.inputError : null]}>
        {icon ? (
          <Ionicons name={icon} size={20} color={focus ? colors.primary : colors.textLight} style={{ marginRight: 10 }} />
        ) : null}
        <TextInput
          {...props}
          secureTextEntry={secure && !show}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          placeholderTextColor={colors.textLight}
          style={[s.input, { fontSize: Math.round(15 * escala) }]}
        />
        {secure ? (
          <TouchableOpacity onPress={() => setShow(!show)} hitSlop={10}>
            <Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>
      {error ? <Text style={s.errorText}>{error}</Text> : null}
    </View>
  );
}

export function BottomSheet({ visible, onClose, title, children }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1, justifyContent: 'flex-end' }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10,37,64,0.5)' }]} onPress={onClose} />
        <View style={s.sheet}>
          <View style={s.sheetHandle} />
          <Text style={s.sheetTitle}>{title}</Text>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Segmented({ options, value, onChange }) {
  return (
    <View style={s.seg}>
      {options.map((o) => (
        <TouchableOpacity
          key={o.key}
          onPress={() => { vibrarToque(); onChange(o.key); }}
          style={[s.segItem, value === o.key ? s.segActive : null]}
          activeOpacity={0.8}
        >
          <Text style={[s.segText, value === o.key ? s.segTextActive : null]}>{o.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  header: {
    backgroundColor: colors.navy,
    paddingHorizontal: 20,
    paddingBottom: 44,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    overflow: 'hidden',
  },
  circleA: {
    position: 'absolute', top: -70, right: -50, width: 200, height: 200,
    borderRadius: 100, backgroundColor: 'rgba(255,255,255,0.05)',
  },
  circleB: {
    position: 'absolute', bottom: -50, left: -40, width: 140, height: 140,
    borderRadius: 70, backgroundColor: 'rgba(29,78,216,0.25)',
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerTitle: { color: '#fff', fontSize: 24, fontWeight: '800', letterSpacing: 0.2 },
  headerSub: { color: 'rgba(255,255,255,0.7)', fontSize: 13, marginTop: 2 },
  iconBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center', justifyContent: 'center',
  },
  card: {
    backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, ...shadow,
  },
  sectionRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginTop: 24, marginBottom: 10,
  },
  sectionTitle: { fontSize: 13, fontWeight: '800', color: colors.textMuted, letterSpacing: 0.8, textTransform: 'uppercase' },
  badge: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start',
    borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4,
  },
  badgeText: { fontSize: 12, fontWeight: '700' },
  btn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    borderRadius: radius.md, borderWidth: 1, paddingVertical: 14, paddingHorizontal: 18,
  },
  btnSmall: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: radius.sm },
  btnText: { fontSize: 15, fontWeight: '700' },
  infoRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 12 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  infoIcon: {
    width: 36, height: 36, borderRadius: 12, backgroundColor: colors.primarySoft,
    alignItems: 'center', justifyContent: 'center',
  },
  infoLabel: { fontSize: 12, color: colors.textMuted, marginBottom: 1 },
  infoValue: { fontSize: 15, color: colors.text, fontWeight: '600' },
  listItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 12 },
  listIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  listTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  listSub: { fontSize: 12, color: colors.textMuted, marginTop: 1 },
  empty: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 },
  emptyIcon: {
    width: 72, height: 72, borderRadius: 36, backgroundColor: '#EEF1F6',
    alignItems: 'center', justifyContent: 'center', marginBottom: 14,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: colors.text, marginBottom: 4 },
  emptySub: { fontSize: 13, color: colors.textMuted, textAlign: 'center', lineHeight: 19 },
  inputLabel: { fontSize: 13, fontWeight: '700', color: colors.text, marginBottom: 8 },
  inputBox: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#F8FAFC',
    borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14,
  },
  inputFocus: { borderColor: colors.primary, backgroundColor: '#fff' },
  inputError: { borderColor: colors.danger },
  input: { flex: 1, paddingVertical: 14, fontSize: 15, color: colors.text },
  errorText: { color: colors.danger, fontSize: 12, marginTop: 6 },
  sheet: {
    backgroundColor: '#fff', borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
    padding: 24, paddingBottom: 32,
  },
  sheetHandle: {
    alignSelf: 'center', width: 44, height: 5, borderRadius: 3,
    backgroundColor: colors.border, marginBottom: 16,
  },
  sheetTitle: { fontSize: 19, fontWeight: '800', color: colors.text, marginBottom: 18 },
  seg: { flexDirection: 'row', backgroundColor: '#E8ECF3', borderRadius: radius.md, padding: 4 },
  segItem: { flex: 1, paddingVertical: 9, alignItems: 'center', borderRadius: 11 },
  segActive: { backgroundColor: '#fff', ...shadow },
  segText: { fontSize: 13, fontWeight: '700', color: colors.textMuted },
  segTextActive: { color: colors.navy },
});
