import { useEffect, useState } from 'react';
import { Table, Card, Button, Empty } from 'antd';
import { FileTextOutlined, FilePdfOutlined, CheckCircleOutlined, CalendarOutlined } from '@ant-design/icons';
import { getMisComprobantes, abrirRecibo } from '../../services/servicios.js';
import Layout from '../../components/Layout.jsx';
import { PageHeader, StatCard, StatGrid, Pill, Money } from '../../components/ui.jsx';
import { money, formatFecha } from '../../theme.js';

export default function MisComprobantes() {
  const [comprobantes, setComprobantes] = useState([]);
  const [cargando, setCargando]         = useState(true);

  useEffect(() => { cargar(); }, []);

  async function cargar() {
    setCargando(true);
    try {
      const { data } = await getMisComprobantes();
      setComprobantes(data);
    } finally {
      setCargando(false);
    }
  }

  const totalPagado = comprobantes.reduce((acc, c) => acc + parseFloat(c.monto_total), 0);
  const ultimo = comprobantes[0];

  const columnas = [
    {
      title: 'Comprobante', dataIndex: 'numero_comprobante', key: 'numero_comprobante',
      render: (v) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={styles.docIco}><FileTextOutlined /></span>
          <span className="num" style={{ fontWeight: 700 }}>{v}</span>
        </div>
      ),
    },
    { title: 'Fecha de pago', dataIndex: 'fecha_pago', key: 'fecha_pago', responsive: ['sm'], render: formatFecha },
    { title: 'Total', dataIndex: 'monto_total', key: 'monto_total', align: 'right', render: (v) => <Money value={v} tone="success" /> },
    { title: 'Estado', dataIndex: 'estado', key: 'estado', responsive: ['md'], render: (v) => <Pill estado={v} /> },
    {
      title: '', key: 'pdf', align: 'right',
      render: (_, r) => (
        <Button icon={<FilePdfOutlined />} onClick={() => abrirRecibo(r.id ?? r.id_comprobante)}>
          Descargar
        </Button>
      ),
    },
  ];

  return (
    <Layout>
      <PageHeader
        eyebrow={<><FileTextOutlined /> Mi cuenta</>}
        title="Mis comprobantes"
        subtitle="Historial de pagos y recibos descargables en PDF."
      />

      <StatGrid>
        <StatCard featured label="Total pagado" value={money(totalPagado)} icon={<CheckCircleOutlined />} loading={cargando} />
        <StatCard label="Comprobantes emitidos" value={comprobantes.length} icon={<FileTextOutlined />} tone="primary" loading={cargando} />
        <StatCard label="Último pago" value={ultimo ? formatFecha(ultimo.fecha_pago) : '—'} icon={<CalendarOutlined />} tone="violet" loading={cargando}
          hint={ultimo ? money(ultimo.monto_total) : undefined} />
      </StatGrid>

      <Card className="table-card">
        <Table
          columns={columnas}
          dataSource={comprobantes}
          rowKey="id"
          loading={cargando}
          pagination={{ pageSize: 10, showSizeChanger: false }}
          locale={{ emptyText: <Empty description="Sin comprobantes de pago" /> }}
        />
      </Card>
    </Layout>
  );
}

const styles = {
  docIco: {
    width: 36, height: 36, borderRadius: 10, display: 'grid', placeItems: 'center',
    background: '#DCFCE7', color: '#15803D', fontSize: 16, flexShrink: 0,
  },
};
