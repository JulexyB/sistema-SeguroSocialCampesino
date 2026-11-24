// Sistema de diseño compartido con la app móvil (mobile/src/theme.js)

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
  violet: '#6D28D9',
  violetSoft: '#EDE9FE',
  bg: '#F3F5F9',
  card: '#FFFFFF',
  text: '#0F172A',
  textMuted: '#64748B',
  textLight: '#94A3B8',
  border: '#E6EAF1',
};

export const tones = {
  primary: { bg: colors.primarySoft, fg: colors.primary },
  success: { bg: colors.successSoft, fg: colors.success },
  warning: { bg: colors.warningSoft, fg: colors.warning },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
  violet: { bg: colors.violetSoft, fg: colors.violet },
  neutral: { bg: '#EEF1F6', fg: colors.textMuted },
};

export const antdTheme = {
  token: {
    colorPrimary: colors.primary,
    colorSuccess: colors.success,
    colorWarning: '#D97706',
    colorError: '#DC2626',
    colorInfo: colors.primary,
    colorText: colors.text,
    colorTextSecondary: colors.textMuted,
    colorBorder: '#DCE2EB',
    colorBorderSecondary: colors.border,
    colorBgLayout: colors.bg,
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    fontSize: 14,
    borderRadius: 10,
    borderRadiusLG: 16,
    borderRadiusSM: 6,
    controlHeight: 38,
    controlHeightLG: 46,
    boxShadowTertiary: '0 1px 2px rgba(10,37,64,0.04), 0 1px 3px rgba(10,37,64,0.06)',
  },
  components: {
    Button: { fontWeight: 600, primaryShadow: '0 4px 12px rgba(29,78,216,0.25)', defaultShadow: 'none' },
    Card: { headerFontSize: 15, paddingLG: 22 },
    Table: {
      headerBg: '#F8FAFC',
      headerColor: colors.textMuted,
      headerSplitColor: 'transparent',
      rowHoverBg: '#F5F8FF',
      borderColor: '#EEF1F6',
      cellPaddingBlock: 14,
    },
    Modal: { titleFontSize: 17 },
    Tag: { defaultBg: '#EEF1F6' },
    Menu: {
      darkItemBg: 'transparent',
      darkSubMenuItemBg: 'transparent',
      darkItemSelectedBg: 'rgba(255,255,255,0.12)',
      darkItemHoverBg: 'rgba(255,255,255,0.06)',
      darkItemColor: '#A9B8CC',
      darkItemSelectedColor: '#FFFFFF',
      itemHeight: 44,
      itemBorderRadius: 10,
      itemMarginInline: 0,
      iconSize: 17,
      collapsedIconSize: 18,
    },
    Tabs: { titleFontSize: 14 },
  },
};

export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun',
  'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export const money = (n) =>
  `$${parseFloat(n || 0).toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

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

export function iniciales(texto = '') {
  const partes = String(texto).split(/[\s@._-]+/).filter(Boolean);
  return ((partes[0]?.[0] || '') + (partes[1]?.[0] || '')).toUpperCase() || '?';
}
