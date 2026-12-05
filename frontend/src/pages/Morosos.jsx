import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Table, Input, Result, Button, Tooltip } from 'antd';
import CobroModal from '../components/CobroModal.jsx';
import {
  WarningOutlined, DollarOutlined, SearchOutlined, PhoneOutlined, FileTextOutlined,
  WhatsAppOutlined, FileExcelOutlined,
} from '@ant-design/icons';
import { abrirWhatsApp, exportarExcel, primerNombre } from '../utils.js';
import { firmaOrg } from '../org.js';
import { getMorosos } from '../services/servicios.js';
import Layout from '../components/Layout.jsx';
import { PageHeader, StatCard, StatGrid, Person, Pill, Money } from '../components/ui.jsx';
import { money, colors } from '../theme.js';

export default function Morosos() {
  const [datos, setDatos] = useState({ total_morosos: 0, monto_total_pendiente: '0.00', morosos: [] });
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [cobro, setCobro] = useState(null);
  const navigate = useNavigate();

  useEffect(() => { cargar(); }, []);

  async function cargar() {
    setCargando(true);
    try {
      const { data } = await getMorosos();
      setDatos(data);
    } finally {
      setCargando(false);
    }
  }

  const lista = datos.morosos.filter((m) =>
    m.nombres_completos?.toLowerCase().includes(busqueda.toLowerCase()) || m.cedula?.includes(busqueda)
  );
  const totalCuotas = datos.morosos.reduce((a, m) => a + Number(m.total_cuotas_pendientes || 0), 0);
  const promedio = datos.total_morosos > 0 ? parseFloat(datos.monto_total_pendiente) / datos.total_morosos : 0;

  const columnas = [
    {
      title: 'Socio', dataIndex: 'nombres_completos', key: 'nombres_completos',
      render: (v, r) => <Person name={v} sub={`${r.cedula ? `C.I. ${r.cedula}` : 'Sin cédula'}`} seed={r.id_socio} />,
    },
    { title: 'Categoría', dataIndex: 'nombre_categoria', key: 'nombre_categoria', responsive: ['lg'] },
    {
      title: 'Teléfono', dataIndex: 'telefono', key: 'telefono', responsive: ['md'],
      render: (v) => v
        ? <a href={`tel:${v}`} style={{ color: '#334155' }}><PhoneOutlined style={{ color: '#94A3B8', marginRight: 6 }} />{v}</a>
        : <span style={{ color: '#94A3B8' }}>—</span>,
    },
    {
      title: 'Períodos adeudados', dataIndex: 'periodos_adeudados', key: 'periodos_adeudados', responsive: ['xl'],
      render: (v) => <span style={{ color: '#475569', fontSize: 13 }}>{v}</span>,
    },
    {
      title: 'Cuotas', dataIndex: 'total_cuotas_pendientes', key: 'total_cuotas_pendientes', align: 'center',
      sorter: (a, b) => a.total_cuotas_pendientes - b.total_cuotas_pendientes,
      render: (v) => <Pill tone={v >= 3 ? 'danger' : 'warning'} dot={false}>{v}</Pill>,
    },
    {
      title: 'Deuda total', dataIndex: 'total_deuda', key: 'total_deuda', align: 'right',
      defaultSortOrder: 'descend',
      sorter: (a, b) => parseFloat(a.total_deuda) - parseFloat(b.total_deuda),
      render: (v) => <Money value={v} tone="danger" />,
    },
    {
      title: '', key: 'cobrar', align: 'right', width: 170,
      render: (_, r) => (
        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }} onClick={(e) => e.stopPropagation()}>
          <Tooltip title={r.telefono ? 'Enviar recordatorio por WhatsApp' : 'Sin celular registrado'}>
            <Button
              icon={<WhatsAppOutlined />} disabled={!r.telefono}
              style={{ color: r.telefono ? '#15803D' : undefined }}
              onClick={() => recordar(r)}
            />
          </Tooltip>
          <Button type="primary" icon={<DollarOutlined />} onClick={() => setCobro({ socio: r })}>
            Cobrar
          </Button>
        </div>
      ),
    },
  ];

  function recordar(r) {
    abrirWhatsApp(r.telefono,
      `Hola ${primerNombre(r.nombres_completos)}, le saluda la secretaría del ${firmaOrg()}. `
      + `Le recordamos que tiene ${r.total_cuotas_pendientes} ${Number(r.total_cuotas_pendientes) === 1 ? 'cuota pendiente' : 'cuotas pendientes'} `
      + `(${r.periodos_adeudados}) por un total de ${money(r.total_deuda)}. Puede acercarse a la oficina o pagar por transferencia. ¡Gracias!`);
  }

  function exportar() {
    exportarExcel('morosos', [
      { titulo: 'Cédula', valor: (m) => m.cedula },
      { titulo: 'Nombres', valor: (m) => m.nombres_completos },
      { titulo: 'Categoría', valor: (m) => m.nombre_categoria },
      { titulo: 'Celular', valor: (m) => m.telefono },
      { titulo: 'Períodos adeudados', valor: (m) => m.periodos_adeudados },
      { titulo: 'Cuotas pendientes', valor: (m) => m.total_cuotas_pendientes },
      { titulo: 'Deuda total', valor: (m) => Number(m.total_deuda).toFixed(2) },
    ], lista);
  }

  return (
    <Layout>
      <PageHeader
        eyebrow={<><WarningOutlined /> Reporte</>}
        title="Socios morosos"
        subtitle="Socios con cuotas pendientes o en mora. Cobra, envía un recordatorio por WhatsApp o abre su ficha."
        actions={<Button icon={<FileExcelOutlined />} onClick={exportar} disabled={!datos.morosos.length}>Exportar</Button>}
      />

      <StatGrid>
        <StatCard label="Total morosos" value={datos.total_morosos} icon={<WarningOutlined />} tone="danger"
          valueColor={datos.total_morosos > 0 ? colors.danger : colors.success} loading={cargando} />
        <StatCard label="Monto total pendiente" value={money(datos.monto_total_pendiente)} icon={<DollarOutlined />} tone="warning" loading={cargando} />
        <StatCard label="Cuotas adeudadas" value={totalCuotas} icon={<FileTextOutlined />} tone="primary" loading={cargando}
          hint={`Promedio por socio: ${money(promedio)}`} />
      </StatGrid>

      {!cargando && datos.morosos.length === 0 ? (
        <Card>
          <Result status="success" title="¡No hay socios morosos!" subTitle="Todos los socios están al día con sus cuotas." />
        </Card>
      ) : (
        <>
          <div className="toolbar">
            <Input
              className="grow"
              placeholder="Buscar por nombre o cédula…"
              prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              allowClear
            />
          </div>
          <Card className="table-card">
            <Table
              columns={columnas}
              dataSource={lista}
              rowKey="id_socio"
              loading={cargando}
              rowClassName="fila-clic"
              onRow={(r) => ({ onClick: () => navigate(`/socios/${r.id_socio}`) })}
              pagination={{ pageSize: 10, showTotal: (t) => `${t} socios`, showSizeChanger: false }}
            />
          </Card>
        </>
      )}

      <CobroModal
        open={!!cobro}
        socio={cobro?.socio}
        onClose={() => setCobro(null)}
        onPagado={cargar}
      />
    </Layout>
  );
}
