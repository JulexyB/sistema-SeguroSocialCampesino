import { Skeleton } from 'antd';
import { tones, iniciales } from '../theme.js';

/** Encabezado de página: título, descripción y acciones */
export function PageHeader({ eyebrow, title, subtitle, actions }) {
  return (
    <div className="page-header">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="actions" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{actions}</div>}
    </div>
  );
}

/** Tarjeta de indicador */
export function StatCard({ label, value, icon, tone = 'primary', hint, loading, featured, valueColor }) {
  const t = tones[tone] || tones.primary;
  return (
    <div className={`stat-card${featured ? ' featured' : ''}`}>
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        {icon && <span className="stat-icon" style={{ background: t.bg, color: t.fg }}>{icon}</span>}
      </div>
      {loading
        ? <Skeleton.Input active size="small" style={{ width: 120 }} />
        : <div className="stat-value" style={{ color: featured ? '#fff' : (valueColor || '#0F172A') }}>{value}</div>}
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

export function StatGrid({ children, min }) {
  return (
    <div className="stat-grid" style={min ? { gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))` } : undefined}>
      {children}
    </div>
  );
}

const estadoTone = {
  Pendiente: 'warning', Parcial: 'primary', Pagado: 'success', Mora: 'danger',
  Activo: 'success', Inactivo: 'warning', Retirado: 'danger', Fallecido: 'neutral', Anulado: 'danger',
  Recordatorio: 'primary', Informacion: 'success',
  Directiva: 'violet', Secretaria: 'primary', Socio: 'success',
  vencida: 'danger', critica: 'warning', proxima: 'primary', normal: 'neutral',
};

/** Etiqueta de estado tipo "pill" */
export function Pill({ children, tone, estado, dot = true, style }) {
  const t = tones[tone || estadoTone[estado] || 'neutral'];
  return (
    <span className="pill" style={{ background: t.bg, color: t.fg, ...style }}>
      {dot && <span className="dot" />}
      {children ?? estado}
    </span>
  );
}

const avatarTones = ['primary', 'success', 'violet', 'warning'];

/** Celda con avatar + nombre + subtítulo */
export function Person({ name, sub, seed }) {
  const key = String(seed ?? name ?? '');
  const idx = [...key].reduce((a, c) => a + c.charCodeAt(0), 0) % avatarTones.length;
  const t = tones[avatarTones[idx]];
  return (
    <div className="person">
      <span className="avatar" style={{ background: t.bg, color: t.fg }}>{iniciales(name)}</span>
      <div style={{ minWidth: 0 }}>
        <div className="name">{name}</div>
        {sub && <div className="sub">{sub}</div>}
      </div>
    </div>
  );
}

/** Título de modal con icono */
export function ModalTitle({ icon, title, sub, tone = 'primary' }) {
  const t = tones[tone];
  return (
    <div className="modal-title">
      {icon && <span className="ico" style={{ background: t.bg, color: t.fg }}>{icon}</span>}
      <div>
        {title}
        {sub && <span className="sub">{sub}</span>}
      </div>
    </div>
  );
}

export function InfoItem({ label, children }) {
  return (
    <div className="info-item">
      <div className="k">{label}</div>
      <div className="v">{children || '—'}</div>
    </div>
  );
}

export function Money({ value, tone, strong = true }) {
  const color = tone ? tones[tone].fg : undefined;
  return (
    <span className="num" style={{ color, fontWeight: strong ? 700 : 500 }}>
      ${parseFloat(value || 0).toFixed(2)}
    </span>
  );
}
