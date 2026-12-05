import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { exportarExcel } from '../utils.js';
import {
  Table, Button, Modal, Form, Input, Select,
  Card, message, InputNumber, Empty, Popconfirm,
} from 'antd';
import {
  ThunderboltOutlined, PlusOutlined, DollarOutlined, SearchOutlined,
  WalletOutlined, CheckCircleOutlined, ClockCircleOutlined,
  CalendarOutlined, PercentageOutlined, FileExcelOutlined,
} from '@ant-design/icons';
import {
  getPeriodos, crearPeriodo, getCuotasPeriodo, generarCuotas,
} from '../services/servicios.js';
import Layout from '../components/Layout.jsx';
import CobroModal from '../components/CobroModal.jsx';
import ReciboBtn from '../components/ReciboBtn.jsx';
import { PageHeader, StatCard, StatGrid, Pill, Person, ModalTitle, Money } from '../components/ui.jsx';
import { MESES as meses, money, formatFecha, colors } from '../theme.js';

const { Option } = Select;

export default function Cuotas() {
  const [periodos, setPeriodos] = useState([]);
  const [periodoSeleccionado, setPeriodo] = useState('');
  const [cuotas, setCuotas] = useState([]);
  const [filtroEstado, setFiltroEstado] = useState('');
  const [cargando, setCargando] = useState(false);
  const [cobro, setCobro] = useState(null);
  const [modalPeriodo, setModalPeriodo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [formPeriodo] = Form.useForm();
  const [busqueda, setBusqueda] = useState('');
  const navigate = useNavigate();

  useEffect(() => { cargarPeriodos(); }, []);
  useEffect(() => { if (periodoSeleccionado) cargarCuotas(); }, [periodoSeleccionado, filtroEstado]);

  async function cargarPeriodos() {
    const { data } = await getPeriodos();
    setPeriodos(data);
    if (data.length > 0) setPeriodo(String(data[0].id_periodo));
  }

  async function cargarCuotas() {
    setCargando(true);
    try {
      const params = filtroEstado ? { estado: filtroEstado } : {};
      const { data } = await getCuotasPeriodo(periodoSeleccionado, params);
      setCuotas(data);
    } finally {
      setCargando(false);
    }
  }

  async function handleGenerarCuotas() {
    try {
      const { data } = await generarCuotas(periodoSeleccionado);
      message.success(`${data.generadas} cuotas generadas correctamente`);
      if (data.sin_monto) {
        message.warning(`${data.sin_monto} socios no recibieron cuota porque su categoría no tiene monto. Defínelo en Configuración → Categorías.`, 8);
      }
      if (data.por_confirmar) {
        message.info(`${data.por_confirmar} socios no recibieron cuota porque su categoría está por confirmar. Confírmala en su ficha y vuelve a pulsar «Generar cuotas».`, 10);
      }
      cargarCuotas();
    } catch (err) {
      message.error(err.response?.data?.mensaje || 'Error al generar cuotas');
    }
  }

  async function handleCrearPeriodo(valores) {
    setGuardando(true);
    try {
      const { data } = await crearPeriodo({ mes: valores.mes, anio: valores.anio });
      message.success(`Período ${meses[valores.mes - 1]} ${valores.anio} creado`);
      setModalPeriodo(false);
      formPeriodo.resetFields();
      await cargarPeriodos();
      setPeriodo(String(data.id_periodo));
    } catch (err) {
      message.error(err.response?.data?.mensaje || 'Error al crear período');
    } finally {
      setGuardando(false);
    }
  }

  // Resumen del período
  const totalGenerado = cuotas.reduce((a, c) => a + parseFloat(c.monto_generado || 0), 0);
  const totalPendiente = cuotas.reduce((a, c) => a + parseFloat(c.saldo_pendiente || 0), 0);
  const totalCobrado = totalGenerado - totalPendiente;
  const pagadas = cuotas.filter((c) => c.estado_cobro === 'Pagado').length;
  const pct = cuotas.length ? Math.round((pagadas / cuotas.length) * 100) : 0;
  const periodoActual = periodos.find((p) => String(p.id_periodo) === periodoSeleccionado);

  const columnas = [
    {
      title: 'Socio',
      dataIndex: 'nombres_completos',
      key: 'nombres_completos',
      render: (v, r) => (
        <div className="link-socio" onClick={() => navigate(`/socios/${r.id_socio}`)}>
          <Person name={v} sub={`${r.cedula ? `C.I. ${r.cedula}` : 'Sin cédula'}`} seed={r.id_socio} />
        </div>
      ),
    },
    { title: 'Categoría', dataIndex: 'nombre_categoria', key: 'nombre_categoria', responsive: ['lg'] },
    { title: 'Monto', dataIndex: 'monto_generado', key: 'monto_generado', align: 'right', render: (v) => <Money value={v} strong={false} /> },
    {
      title: 'Saldo', dataIndex: 'saldo_pendiente', key: 'saldo_pendiente', align: 'right',
      render: (v) => <Money value={v} tone={parseFloat(v) > 0 ? 'danger' : 'success'} />,
    },
    { title: 'Estado', dataIndex: 'estado_cobro', key: 'estado_cobro', render: (v) => <Pill estado={v} /> },
    { title: 'Vence', dataIndex: 'fecha_vencimiento', key: 'fecha_vencimiento', responsive: ['md'], render: formatFecha },
    {
      title: '', key: 'accion', align: 'right', width: 230,
      render: (_, record) => (
        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <ReciboBtn comprobantes={record.comprobantes} />
          {record.estado_cobro !== 'Pagado' && (
            <Button
              type="primary"
              icon={<DollarOutlined />}
              onClick={() => setCobro({
                socio: { id_socio: record.id_socio, nombres_completos: record.nombres_completos, cedula: record.cedula },
                cuota: record,
              })}
            >
              Cobrar
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <Layout>
      <PageHeader
        eyebrow={<><WalletOutlined /> Gestión de cobros</>}
        title="Cuotas mensuales"
        subtitle={periodoActual ? `Período ${meses[periodoActual.mes - 1]} ${periodoActual.anio}` : 'Selecciona o crea un período para comenzar.'}
        actions={<>
          <Button icon={<FileExcelOutlined />} disabled={!cuotas.length} onClick={() => exportarExcel(
            `cuotas-${periodoActual ? `${periodoActual.anio}-${String(periodoActual.mes).padStart(2, '0')}` : 'periodo'}`,
            [
              { titulo: 'Cédula', valor: (c) => c.cedula },
              { titulo: 'Socio', valor: (c) => c.nombres_completos },
              { titulo: 'Categoría', valor: (c) => c.nombre_categoria },
              { titulo: 'Período', valor: (c) => `${meses[c.mes - 1]} ${c.anio}` },
              { titulo: 'Monto', valor: (c) => c.monto_generado },
              { titulo: 'Saldo', valor: (c) => c.saldo_pendiente },
              { titulo: 'Estado', valor: (c) => c.estado_cobro },
              { titulo: 'Vence', valor: (c) => c.fecha_vencimiento },
              { titulo: 'Recibos', valor: (c) => (c.comprobantes || []).map((x) => x.numero_comprobante).join(', ') },
            ],
            cuotas,
          )}>Exportar</Button>
          <Button icon={<PlusOutlined />} onClick={() => setModalPeriodo(true)}>Nuevo período</Button>
          <Popconfirm
            title="Generar cuotas"
            description="Se crearán las cuotas de todos los socios activos para este período."
            onConfirm={handleGenerarCuotas}
            okText="Generar"
            cancelText="Cancelar"
            disabled={!periodoSeleccionado}
          >
            <Button type="primary" icon={<ThunderboltOutlined />} disabled={!periodoSeleccionado}>Generar cuotas</Button>
          </Popconfirm>
        </>}
      />

      <StatGrid>
        <StatCard featured label="Cobrado en el período" value={money(totalCobrado)} icon={<CheckCircleOutlined />} loading={cargando}
          hint={`de ${money(totalGenerado)} generados`} />
        <StatCard label="Saldo pendiente" value={money(totalPendiente)} icon={<ClockCircleOutlined />} tone="warning" loading={cargando} />
        <StatCard label="Cuotas pagadas" value={`${pagadas} / ${cuotas.length}`} icon={<WalletOutlined />} tone="success" loading={cargando} />
        <StatCard label="Cumplimiento" value={`${pct}%`} icon={<PercentageOutlined />} tone="primary" loading={cargando}
          valueColor={pct >= 80 ? colors.success : pct >= 50 ? colors.warning : colors.danger} />
      </StatGrid>

      {/* Filtros */}
      <div className="toolbar">
        <Select
          value={periodoSeleccionado || undefined}
          onChange={setPeriodo}
          style={{ width: 200 }}
          placeholder="Seleccionar período"
          suffixIcon={<CalendarOutlined />}
        >
          {periodos.map((p) => (
            <Option key={p.id_periodo} value={String(p.id_periodo)}>
              {meses[p.mes - 1]} {p.anio}
            </Option>
          ))}
        </Select>

        <Select
          value={filtroEstado || undefined}
          onChange={(v) => setFiltroEstado(v || '')}
          style={{ width: 180 }}
          allowClear
          placeholder="Todos los estados"
        >
          <Option value="Pendiente">Pendiente</Option>
          <Option value="Parcial">Parcial</Option>
          <Option value="Pagado">Pagado</Option>
          <Option value="Mora">Mora</Option>
        </Select>

        <Input
          className="grow"
          placeholder="Buscar por nombre, cédula o Nº de socio…"
          prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          allowClear
        />
      </div>

      <Card className="table-card">
        <Table
          columns={columnas}
          dataSource={cuotas.filter(c =>
            c.nombres_completos?.toLowerCase().includes(busqueda.toLowerCase()) ||
            c.cedula?.includes(busqueda) ||
            String(c.numero_socio ?? '') === busqueda.trim()
          )}
          rowKey="id_cuota"
          loading={cargando}
          pagination={{ pageSize: 10, showTotal: (t) => `${t} cuotas`, showSizeChanger: false }}
          locale={{ emptyText: <Empty description='No hay cuotas. Usa "Generar cuotas" para el período seleccionado.' /> }}
        />
      </Card>

      {/* Cobro: una o varias cuotas del socio */}
      <CobroModal
        open={!!cobro}
        socio={cobro?.socio}
        cuotaInicial={cobro?.cuota}
        onClose={() => setCobro(null)}
        onPagado={cargarCuotas}
      />

      {/* Modal nuevo período */}
      <Modal
        title={<ModalTitle icon={<CalendarOutlined />} title="Nuevo período" sub="Mes y año de facturación" />}
        open={modalPeriodo}
        onCancel={() => { setModalPeriodo(false); formPeriodo.resetFields(); }}
        onOk={() => formPeriodo.submit()}
        okText="Crear período"
        cancelText="Cancelar"
        confirmLoading={guardando}
        width={420}
      >
        <Form form={formPeriodo} onFinish={handleCrearPeriodo} layout="vertical" style={{ marginTop: 20 }}>
          <Form.Item name="mes" label="Mes" rules={[{ required: true, message: 'Seleccione el mes' }]}>
            <Select placeholder="Seleccionar mes">
              {meses.map((m, i) => (
                <Option key={i + 1} value={i + 1}>{m}</Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="anio" label="Año" rules={[{ required: true, message: 'Ingrese el año' }]}>
            <InputNumber style={{ width: '100%' }} min={2020} max={2099} placeholder={String(new Date().getFullYear())} />
          </Form.Item>
        </Form>
      </Modal>
    </Layout>
  );
}

