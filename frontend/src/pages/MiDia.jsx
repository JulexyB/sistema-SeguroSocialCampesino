import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Button, Empty, Skeleton, Progress, Tooltip } from 'antd';
import {
  DollarOutlined, ClockCircleOutlined, WarningOutlined, CalendarOutlined, ArrowRightOutlined,
  WalletOutlined, TeamOutlined, BellOutlined, AuditOutlined, WhatsAppOutlined, PrinterOutlined,
  UserAddOutlined, SearchOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { getMiDia, abrirRecibo, abrirCierreCaja } from '../services/servicios.js';
import Layout from '../components/Layout.jsx';
import { PageHeader, StatCard, StatGrid, Person, Pill, Money } from '../components/ui.jsx';
import { money, MESES, formatFecha, colors } from '../theme.js';
import { abrirWhatsApp, primerNombre } from '../utils.js';
import { firmaOrg } from '../org.js';

const NOMBRE_FORMA = { Efectivo: 'Efectivo', Transferencia: 'Transferencia', Deposito: 'Depósito' };

function diasHasta(fecha) {
  const d = dayjs(fecha).startOf('day').diff(dayjs().startOf('day'), 'day');
  return d === 0 ? 'Vence hoy' : d === 1 ? 'Vence mañana' : `Vence en ${d} días`;
}

/** Panel de trabajo diario de la Secretaría */
export default function MiDia() {
  const navigate = useNavigate();
  const [datos, setDatos] = useState(null);

  useEffect(() => {
    getMiDia().then(({ data }) => setDatos(data)).catch(() => setDatos({ error: true }));
  }, []);

  const hoyTexto = dayjs().format('dddd D [de] MMMM');
  const cargando = !datos;
  const d = datos || {};
  const p = d.periodo;
  const pctPeriodo = p?.cuotas ? Math.round((p.pagadas / p.cuotas) * 100) : 0;

  const accesos = [
    { label: 'Cobrar una cuota', desc: 'Buscar al socio y registrar el pago', icon: <WalletOutlined />, to: '/cuotas', tono: colors.primary },
    { label: 'Registrar socio', desc: 'Afiliar a un nuevo socio', icon: <UserAddOutlined />, to: '/socios', tono: colors.success },
    { label: 'Enviar aviso', desc: 'Recordatorios y comunicados', icon: <BellOutlined />, to: '/notificaciones', tono: colors.warning },
    { label: 'Ver morosos', desc: 'Cuotas vencidas por cobrar', icon: <WarningOutlined />, to: '/morosos', tono: colors.danger },
  ];

  return (
    <Layout>
      <PageHeader
        eyebrow={<><CalendarOutlined /> {hoyTexto}</>}
        title="Mi día"
        subtitle="Lo que necesitas para la jornada: cobros de hoy, cuotas por vencer y socios atrasados."
        actions={<>
          <Button icon={<SearchOutlined />} onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))}>
            Buscar socio
          </Button>
          <Button type="primary" icon={<AuditOutlined />} onClick={() => abrirCierreCaja(dayjs().format('YYYY-MM-DD'))}>
            Cierre de caja de hoy
          </Button>
        </>}
      />

      <StatGrid>
        <StatCard featured label="Cobrado hoy" value={money(d.hoy?.total)} icon={<DollarOutlined />} loading={cargando}
          hint={d.hoy ? `${d.hoy.recibos} ${d.hoy.recibos === 1 ? 'recibo' : 'recibos'}${d.hoy.anulados ? ` · ${d.hoy.anulados} anulado(s)` : ''}` : undefined} />
        <StatCard label="Vencen esta semana" value={d.por_vencer?.cantidad ?? 0} icon={<ClockCircleOutlined />} tone="warning" loading={cargando}
          hint={d.por_vencer ? `${money(d.por_vencer.total)} por cobrar` : undefined} />
        <StatCard label="Socios con cuotas vencidas" value={d.vencidas?.socios ?? 0} icon={<WarningOutlined />}
          tone={d.vencidas?.socios ? 'danger' : 'success'} valueColor={d.vencidas?.socios ? colors.danger : colors.success} loading={cargando}
          hint={d.vencidas ? `${d.vencidas.cuotas} cuotas · ${money(d.vencidas.total)}` : undefined} />
        <StatCard label={p ? `Avance de ${MESES[p.mes - 1]}` : 'Avance del mes'} value={`${pctPeriodo}%`} icon={<TeamOutlined />} tone="primary" loading={cargando}
          hint={p ? `${p.pagadas} de ${p.cuotas} cuotas pagadas` : 'Aún no hay período creado'} />
      </StatGrid>

      <div className="dash-grid">
        {/* Por vencer */}
        <Card
          title="Cuotas que vencen en los próximos 7 días"
          extra={<Button type="link" onClick={() => navigate('/cuotas')}>Ver cuotas <ArrowRightOutlined /></Button>}
          style={{ minWidth: 0 }}
        >
          {cargando ? <Skeleton active /> : !d.por_vencer?.lista?.length ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Ninguna cuota vence esta semana" />
          ) : d.por_vencer.lista.map((c) => (
            <div key={c.id_cuota} className="midia-fila">
              <div className="link-socio" style={{ flex: 1, minWidth: 0 }} onClick={() => navigate(`/socios/${c.id_socio}`)}>
                <Person name={c.nombres_completos} sub={`${MESES[c.mes - 1]} ${c.anio} · ${formatFecha(c.fecha_vencimiento)}`} seed={c.id_socio} />
              </div>
              <Pill tone={dayjs(c.fecha_vencimiento).diff(dayjs(), 'day') <= 1 ? 'danger' : 'warning'} dot={false}>{diasHasta(c.fecha_vencimiento)}</Pill>
              <Money value={c.saldo_pendiente} tone="danger" />
              <Tooltip title={c.telefono ? 'Recordar por WhatsApp' : 'Sin celular registrado'}>
                <Button
                  type="text" shape="circle" icon={<WhatsAppOutlined />} disabled={!c.telefono}
                  style={{ color: c.telefono ? '#15803D' : undefined }}
                  onClick={() => abrirWhatsApp(c.telefono,
                    `Hola ${primerNombre(c.nombres_completos)}, le saluda la secretaría del ${firmaOrg()}. Le recordamos que su cuota de ${MESES[c.mes - 1]} por ${money(c.saldo_pendiente)} ${diasHasta(c.fecha_vencimiento).toLowerCase()}. ¡Gracias!`)}
                />
              </Tooltip>
            </div>
          ))}
        </Card>

        {/* Avance del mes */}
        <Card title={p ? `Cuotas de ${MESES[p.mes - 1]} ${p.anio}` : 'Cuotas del mes'}>
          {cargando ? <Skeleton active /> : !p ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Crea el período del mes en Cuotas" /> : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
              <Progress
                type="dashboard" percent={pctPeriodo} size={160} strokeWidth={9}
                strokeColor={{ '0%': '#60A5FA', '100%': '#1D4ED8' }} railColor="#EEF1F6"
                format={(v) => (
                  <div>
                    <div style={{ fontSize: 28, fontWeight: 800, color: '#0F172A' }}>{v}%</div>
                    <div style={{ fontSize: 12, color: '#64748B' }}>pagadas</div>
                  </div>
                )}
              />
              <div style={{ width: '100%', display: 'grid', gap: 8 }}>
                <div className="midia-dato"><span>Cobrado</span><b>{money(p.cobrado)}</b></div>
                <div className="midia-dato"><span>Por cobrar</span><b>{money(p.generado - p.cobrado)}</b></div>
              </div>
            </div>
          )}
        </Card>
      </div>

      <div className="dash-grid" style={{ marginTop: 16 }}>
        {/* Recibos de hoy */}
        <Card
          title="Recibos emitidos hoy"
          extra={<Button type="link" onClick={() => navigate('/comprobantes')}>Todos los recibos <ArrowRightOutlined /></Button>}
          style={{ minWidth: 0 }}
        >
          {cargando ? <Skeleton active /> : !d.ultimos_recibos?.length ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Todavía no se ha cobrado nada hoy" />
          ) : d.ultimos_recibos.map((r) => (
            <div key={r.id} className="midia-fila">
              <span className="midia-hora">{r.hora}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>{r.nombres_completos}</div>
                <div style={{ fontSize: 12, color: '#94A3B8' }}>{r.numero_comprobante} · {NOMBRE_FORMA[r.forma_pago] || r.forma_pago}</div>
              </div>
              {r.estado === 'Anulado' ? <Pill estado="Anulado" /> : <Money value={r.monto_total} tone="success" />}
              <Button type="text" shape="circle" icon={<PrinterOutlined />} onClick={() => abrirRecibo(r.id)} />
            </div>
          ))}
          {d.hoy?.por_forma && Object.keys(d.hoy.por_forma).length > 0 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
              {Object.entries(d.hoy.por_forma).map(([f, v]) => (
                <Pill key={f} tone="neutral" dot={false}>{NOMBRE_FORMA[f] || f}: {money(v)}</Pill>
              ))}
            </div>
          )}
        </Card>

        {/* Accesos rápidos */}
        <Card title="Accesos rápidos">
          <div style={{ display: 'grid', gap: 10 }}>
            {accesos.map((a) => (
              <button key={a.to} type="button" className="midia-acceso" onClick={() => navigate(a.to)}>
                <span className="ico" style={{ color: a.tono, background: `${a.tono}14` }}>{a.icon}</span>
                <span style={{ flex: 1, textAlign: 'left' }}>
                  <b style={{ display: 'block', color: '#0F172A' }}>{a.label}</b>
                  <span style={{ fontSize: 12.5, color: '#64748B' }}>{a.desc}</span>
                </span>
                <ArrowRightOutlined style={{ color: '#94A3B8' }} />
              </button>
            ))}
          </div>
        </Card>
      </div>
    </Layout>
  );
}
