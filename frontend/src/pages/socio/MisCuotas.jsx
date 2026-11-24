import { useEffect, useState } from 'react';
import { Table, Card, message, Empty, Segmented, Alert } from 'antd';
import { WalletOutlined, CheckCircleOutlined, ClockCircleOutlined, DollarOutlined } from '@ant-design/icons';
import Layout from '../../components/Layout.jsx';
import ReciboBtn from '../../components/ReciboBtn.jsx';
import api from '../../services/api.js';
import { PageHeader, StatCard, StatGrid, Pill, Money } from '../../components/ui.jsx';
import { MESES as meses, money, formatFecha, colors } from '../../theme.js';

export default function MisCuotas() {
  const [cuotas, setCuotas]     = useState([]);
  const [cargando, setCargando] = useState(true);
  const [filtro, setFiltro]     = useState('Todas');

  useEffect(() => { cargar(); }, []);

  async function cargar() {
    setCargando(true);
    try {
      const { data } = await api.get('/cuotas/mis-cuotas');
      setCuotas(data);
    } catch {
      message.error('Error al cargar cuotas');
    } finally {
      setCargando(false);
    }
  }

  const pagadas    = cuotas.filter(c => c.estado_cobro === 'Pagado').length;
  const pendientes = cuotas.filter(c => c.estado_cobro !== 'Pagado').length;
  const totalPagado = cuotas
    .filter(c => c.estado_cobro === 'Pagado')
    .reduce((acc, c) => acc + parseFloat(c.monto_generado), 0);
  const deuda = cuotas.reduce((acc, c) => acc + parseFloat(c.saldo_pendiente || 0), 0);

  const lista = cuotas.filter((c) =>
    filtro === 'Todas' || (filtro === 'Pendientes' ? c.estado_cobro !== 'Pagado' : c.estado_cobro === 'Pagado')
  );

  const columnas = [
    {
      title: 'Período', key: 'periodo',
      render: (_, r) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={styles.mesBox}>
            <span style={{ fontSize: 10, textTransform: 'uppercase', fontWeight: 700, color: '#64748B' }}>{meses[r.mes - 1]?.slice(0, 3)}</span>
            <span style={{ fontSize: 12, fontWeight: 800 }}>{String(r.anio).slice(-2)}</span>
          </span>
          <span style={{ fontWeight: 600 }}>{meses[r.mes - 1]} {r.anio}</span>
        </div>
      ),
    },
    { title: 'Monto', dataIndex: 'monto_generado', key: 'monto_generado', align: 'right', render: (v) => <Money value={v} strong={false} /> },
    {
      title: 'Saldo', dataIndex: 'saldo_pendiente', key: 'saldo_pendiente', align: 'right',
      render: (v) => <Money value={v} tone={parseFloat(v) > 0 ? 'danger' : 'success'} />,
    },
    { title: 'Estado', dataIndex: 'estado_cobro', key: 'estado_cobro', render: (v) => <Pill estado={v} /> },
    { title: 'Vencimiento', dataIndex: 'fecha_vencimiento', key: 'fecha_vencimiento', responsive: ['sm'], render: formatFecha },
    { title: '', key: 'recibo', align: 'right', render: (_, r) => <ReciboBtn comprobantes={r.comprobantes} /> },
  ];

  return (
    <Layout>
      <PageHeader
        eyebrow={<><WalletOutlined /> Mi cuenta</>}
        title="Mis cuotas"
        subtitle="Historial de tus cuotas mensuales y su estado de pago."
      />

      {!cargando && deuda > 0 && (
        <Alert
          type="warning"
          showIcon
          title={`Tienes ${money(deuda)} pendientes de pago`}
          description="Acércate a la secretaría de la organización para ponerte al día y evitar recargos."
          style={{ marginBottom: 20, borderRadius: 14 }}
        />
      )}

      <StatGrid>
        <StatCard featured label="Total pagado" value={money(totalPagado)} icon={<CheckCircleOutlined />} loading={cargando} />
        <StatCard label="Cuotas al día" value={pagadas} icon={<WalletOutlined />} tone="success" loading={cargando} />
        <StatCard label="Cuotas pendientes" value={pendientes} icon={<ClockCircleOutlined />} tone={pendientes > 0 ? 'danger' : 'success'}
          valueColor={pendientes > 0 ? colors.danger : colors.success} loading={cargando} />
        <StatCard label="Saldo por pagar" value={money(deuda)} icon={<DollarOutlined />} tone="warning" loading={cargando} />
      </StatGrid>

      <div className="toolbar">
        <Segmented value={filtro} onChange={setFiltro} options={['Todas', 'Pendientes', 'Pagadas']} />
      </div>

      <Card className="table-card">
        <Table
          columns={columnas}
          dataSource={lista}
          rowKey="id_cuota"
          loading={cargando}
          pagination={{ pageSize: 10, showSizeChanger: false }}
          locale={{ emptyText: <Empty description="No hay cuotas registradas" /> }}
        />
      </Card>
    </Layout>
  );
}

const styles = {
  mesBox: {
    width: 42, height: 42, borderRadius: 11, background: '#F1F5F9', border: '1px solid #E6EAF1',
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', lineHeight: 1.1, flexShrink: 0,
  },
};
