import { Platform } from 'react-native';

export const colors = {
  navy: '#0A2540',
  navySoft: '#143A63',
  primary: '#1D4ED8',
  primarySoft: '#E6EEFF',
  success: '#15803D',
  successSoft: '#DCFCE7',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  danger: '#B91C1C',
  dangerSoft: '#FEE2E2',
  bg: '#F3F5F9',
  card: '#FFFFFF',
  text: '#0F172A',
  textMuted: '#64748B',
  textLight: '#94A3B8',
  border: '#E6EAF1',
  whatsapp: '#25D366',
};

export const tones = {
  primary: { bg: colors.primarySoft, fg: colors.primary },
  info: { bg: colors.primarySoft, fg: colors.primary },
  success: { bg: colors.successSoft, fg: colors.success },
  warning: { bg: colors.warningSoft, fg: colors.warning },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
  neutral: { bg: '#EEF1F6', fg: colors.textMuted },
};

export const radius = { sm: 10, md: 14, lg: 20, xl: 28 };

export const shadow = Platform.select({
  ios: {
    shadowColor: '#0A2540',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  android: { elevation: 3 },
  default: {},
});

export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun',
  'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export const estadoCuota = {
  Pendiente: { tone: 'warning', icon: 'time-outline' },
  Parcial: { tone: 'info', icon: 'pie-chart-outline' },
  Pagado: { tone: 'success', icon: 'checkmark-circle' },
  Mora: { tone: 'danger', icon: 'alert-circle' },
};

export const money = (n) => `$${parseFloat(n || 0).toFixed(2)}`;

// Acepta "2026-10-28", "2026-10-28T00:00:00.000000Z" o similares
export function formatFecha(valor) {
  if (!valor) return '—';
  const m = String(valor).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(valor);
  return `${parseInt(m[3], 10)} ${MESES_CORTOS[parseInt(m[2], 10) - 1]} ${m[1]}`;
}

export function formatFechaHora(valor) {
  if (!valor) return '';
  const limpio = String(valor).replace(/\.(\d{3})\d*Z$/, '.$1Z');
  const d = new Date(limpio);
  if (isNaN(d.getTime())) return formatFecha(valor);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${MESES_CORTOS[d.getMonth()]} ${d.getFullYear()} · ${hh}:${mm}`;
}

// Fecha de hoy en hora local del celular, como "AAAA-MM-DD"
// (no usar toISOString(): devuelve la fecha en UTC y después de las 19:00 en Ecuador ya es "mañana")
export function hoyISO() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Días que faltan hasta una fecha "AAAA-MM-DD..." (negativo si ya pasó)
export function diasHasta(valor) {
  const m = String(valor || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const objetivo = new Date(+m[1], +m[2] - 1, +m[3]);
  const h = new Date();
  const hoy = new Date(h.getFullYear(), h.getMonth(), h.getDate());
  return Math.round((objetivo - hoy) / 86400000);
}
