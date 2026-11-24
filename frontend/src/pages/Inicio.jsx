import { useEffect, useState } from 'react';
import { Card, Skeleton, Empty, Progress } from 'antd';
import {
  DollarOutlined, TeamOutlined, WarningOutlined, ClockCircleOutlined,
  FallOutlined, ArrowRightOutlined, WalletOutlined, BarChartOutlined, BellOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { getPanel, getSociosPorCategoria, getTendencia } from '../services/servicios.js';
import Layout from '../components/Layout.jsx';
import GraficoTendencia from '../components/GraficoTendencia.jsx';
import { PageHeader, StatCard, StatGrid } from '../components/ui.jsx';
import { money, MESES, colors } from '../theme.js';

const COLOR_BARRA = '#2a78d6'; // una sola serie → un solo color

export default function Inicio() {
  const navigate = useNavigate();
  const [panel, setPanel] = useState(null);
  const [categorias, setCategorias] = useState([]);
  const [tendencia, setTendencia] = useState([]);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    async function cargar() {
      try {
        const [panelRes, catRes, tendRes] = await Promise.all([getPanel(), getSociosPorCategoria(), getTendencia(12)]);
        setPanel(panelRes.data);
        setCategorias(catRes.data);
        setTendencia(tendRes.data);
      } finally {
        setCargando(false);
      }
    }
    cargar();
  }, []);

  const hoy = new Date();
  const recaudado = parseFloat(panel?.total_recaudado_mes || 0);
  const pendiente = parseFloat(panel?.monto_total_pendiente || 0);
  const egresos = parseFloat(panel?.total_egresos_mes || 0);
  const pctCobrado = recaudado + pendiente > 0 ? Math.round((recaudado / (recaudado + pendiente)) * 100) : 0;
  const neto = recaudado - egresos;

  const activos = Number(panel?.total_socios_activos || 0);
  const morosos = Number(panel?.total_morosos || 0);
  const pctAlDia = activos > 0 ? Math.max(0, Math.round(((activos - morosos) / activos) * 100)) : 0;

  const maxSocios = Math.max(1, ...categorias.map((c) => Number(c.total_socios_activos) || 0));
  const totalCat = categorias.reduce((a, c) => a + (Number(c.total_socios_activos) || 0), 0);

  const accesos = [
    { label: 'Registrar pago', desc: 'Cuotas del período', icon: <WalletOutlined />, to: '/cuotas', tone: colors.primary },
    { label: 'Ver morosos', desc: 'Cuotas atrasadas', icon: <WarningOutlined />, to: '/morosos', tone: colors.danger },
    { label: 'Notificar socios', desc: 'Recordatorios de pago', icon: <BellOutlined />, to: '/notificaciones', tone: colors.warning },
    { label: 'Balance', desc: 'Ingresos y egresos', icon: <BarChartOutlined />, to: '/balance', tone: colors.violet },
  ];

  return (
    <Layout>
      <PageHeader
        eyebrow={`${MESES[hoy.getMonth()]} ${hoy.getFullYear()}`}
        title="Panel de control"
        subtitle="Resumen financiero y de afiliación del mes en curso."
      />

      <StatGrid min={190}>
        <StatCard featured label="Recaudado este mes" value={money(recaudado)} icon={<DollarOutlined />} loading={cargando}
          hint={`${pctCobrado}% de lo esperado`} />
        <StatCard label="Socios activos" value={activos} icon={<TeamOutlined />} tone="primary" loading={cargando}
          hint={`${pctAlDia}% al día con sus pagos`} />
        <StatCard label="Socios morosos" value={morosos} icon={<WarningOutlined />} tone={morosos > 0 ? 'danger' : 'success'}
          valueColor={morosos > 0 ? colors.danger : colors.success} loading={cargando} hint="Con cuotas vencidas" />
        <StatCard label="Monto pendiente" value={money(pendiente)} icon={<ClockCircleOutlined />} tone="warning" loading={cargando}
          hint="Por cobrar" />
        <StatCard label="Egresos del mes" value={money(egresos)} icon={<FallOutlined />} tone="violet" loading={cargando}
          hint={`Neto: ${neto >= 0 ? '+' : '−'}${money(Math.abs(neto))}`} />
      </StatGrid>

      <Card
        title="Ingresos y egresos de los últimos 12 meses"
        extra={<span style={{ color: '#64748B', fontSize: 13 }}>Recibos vigentes vs. gastos registrados</span>}
        style={{ marginBottom: 16 }}
      >
        {cargando ? <Skeleton active paragraph={{ rows: 6 }} /> : <GraficoTendencia datos={tendencia} />}
      </Card>

      <div className="dash-grid">
        {/* Distribución por categoría */}
        <Card
          title="Socios activos por categoría"
          extra={<span style={{ color: '#64748B', fontSize: 13 }}>{totalCat} en total</span>}
          style={{ minWidth: 0 }}
        >
          {cargando ? <Skeleton active /> : categorias.length === 0 ? <Empty description="Sin categorías" /> : (
            <div style={{ display: 'grid', gap: 18 }}>
              {categorias.map((c) => {
                const n = Number(c.total_socios_activos) || 0;
                return (
                  <div key={c.id_categoria}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8, gap: 12 }}>
                      <div>
                        <span style={{ fontWeight: 600 }}>{c.nombre_categoria}</span>
                        <span style={{ color: '#94A3B8', fontSize: 12.5, marginLeft: 8 }}>{money(c.cuota_mensual)}/mes</span>
                      </div>
                      <span className="num" style={{ fontWeight: 700 }}>{n} <span style={{ color: '#94A3B8', fontWeight: 500, fontSize: 12.5 }}>socios</span></span>
                    </div>
                    <div style={{ height: 10, borderRadius: 6, background: '#EEF1F6', overflow: 'hidden' }}>
                      <div style={{
                        width: `${(n / maxSocios) * 100}%`, height: '100%', borderRadius: 6,
                        background: COLOR_BARRA, transition: 'width .6s ease',
                      }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Recaudación */}
        <Card title="Avance de recaudación">
          {cargando ? <Skeleton active /> : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20 }}>
              <Progress
                type="dashboard"
                percent={pctCobrado}
                size={170}
                strokeWidth={9}
                strokeColor={{ '0%': '#60A5FA', '100%': '#1D4ED8' }}
                railColor="#EEF1F6"
                format={(p) => (
                  <div>
                    <div style={{ fontSize: 30, fontWeight: 800, color: '#0F172A' }}>{p}%</div>
                    <div style={{ fontSize: 12, color: '#64748B' }}>cobrado</div>
                  </div>
                )}
              />
              <div style={{ width: '100%', display: 'grid', gap: 10 }}>
                <Fila color={colors.primary} label="Recaudado" value={money(recaudado)} />
                <Fila color="#CBD5E1" label="Pendiente" value={money(pendiente)} />
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Accesos rápidos */}
      <h3 style={{ fontSize: 15, fontWeight: 700, margin: '28px 0 12px' }}>Accesos rápidos</h3>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        {accesos.map((a) => (
          <button key={a.to} type="button" onClick={() => navigate(a.to)} className="stat-card" style={styles.quick}>
            <span style={{ ...styles.quickIco, color: a.tone, background: `${a.tone}14` }}>{a.icon}</span>
            <span style={{ flex: 1, textAlign: 'left' }}>
              <span style={{ display: 'block', fontWeight: 700, color: '#0F172A' }}>{a.label}</span>
              <span style={{ display: 'block', fontSize: 12.5, color: '#64748B' }}>{a.desc}</span>
            </span>
            <ArrowRightOutlined style={{ color: '#94A3B8' }} />
          </button>
        ))}
      </div>
    </Layout>
  );
}

function Fila({ color, label, value }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderRadius: 10, background: '#F8FAFC' }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#475569', fontSize: 13 }}>
        <span style={{ width: 10, height: 10, borderRadius: 3, background: color }} />{label}
      </span>
      <span className="num" style={{ fontWeight: 700 }}>{value}</span>
    </div>
  );
}

const styles = {
  quick: { display: 'flex', alignItems: 'center', gap: 14, cursor: 'pointer', font: 'inherit', padding: '16px 18px' },
  quickIco: { width: 42, height: 42, borderRadius: 12, display: 'grid', placeItems: 'center', fontSize: 18, flexShrink: 0 },
};
