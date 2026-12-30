import { useEffect, useState } from 'react';
import {
  Table, Button, Modal, Form, Input,
  DatePicker, Card, message, Row, Col,
  Popconfirm, InputNumber, Switch, Tooltip, Empty, Radio,
} from 'antd';
import {
  PlusOutlined, DeleteOutlined, FallOutlined, FileDoneOutlined,
  OrderedListOutlined, SearchOutlined, PaperClipOutlined, FileExcelOutlined,
} from '@ant-design/icons';
import { getEgresos, crearEgreso, eliminarEgreso } from '../services/servicios.js';
import { exportarExcel } from '../utils.js';
import { useAuth } from '../context/AuthContext.jsx';
import Layout from '../components/Layout.jsx';
import { PageHeader, StatCard, StatGrid, Pill, ModalTitle, Money } from '../components/ui.jsx';
import { money, formatFecha } from '../theme.js';

const { TextArea } = Input;

export default function Egresos() {
  const { usuario } = useAuth();
  const esDirectiva = usuario?.rol === 'Directiva';
  const [egresos, setEgresos]     = useState([]);
  const [cargando, setCargando]   = useState(true);
  const [modalAbierto, setModal]  = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [tieneFactura, setTieneFactura] = useState(false);
  const [busqueda, setBusqueda]   = useState('');
  const [form] = Form.useForm();

  useEffect(() => { cargarEgresos(); }, []);

  async function cargarEgresos() {
    setCargando(true);
    try {
      const { data } = await getEgresos();
      setEgresos(data);
    } finally {
      setCargando(false);
    }
  }

  async function handleSubmit(valores) {
    setGuardando(true);
    try {
      await crearEgreso({
        fecha:             valores.fecha.format('YYYY-MM-DD'),
        tiene_factura:     tieneFactura,
        numero_factura:    tieneFactura ? valores.numero_factura : null,
        monto:             valores.monto,
        pagado_de_caja:    valores.pagado_de_caja,
        responsable:       valores.responsable,
        concepto:          valores.concepto,
        documento_respaldo: valores.documento_respaldo,
      });
      message.success('Egreso registrado correctamente');
      setModal(false);
      setTieneFactura(false);
      form.resetFields();
      cargarEgresos();
    } catch (err) {
      message.error(err.response?.data?.mensaje || 'Error al registrar egreso');
    } finally {
      setGuardando(false);
    }
  }

  async function handleEliminar(id) {
    try {
      await eliminarEgreso(id);
      message.success('Egreso eliminado');
      cargarEgresos();
    } catch (err) {
      message.error(err.response?.data?.mensaje || 'Error al eliminar egreso');
    }
  }

  const totalEgresos = egresos.reduce((acc, e) => acc + parseFloat(e.monto), 0);
  const conFactura = egresos.filter((e) => e.tiene_factura).length;
  const lista = egresos.filter((e) =>
    `${e.concepto} ${e.responsable || ''}`.toLowerCase().includes(busqueda.toLowerCase())
  );

  const columnas = [
    { title: 'Fecha', dataIndex: 'fecha', key: 'fecha', width: 120, render: (v) => <span style={{ color: '#475569' }}>{formatFecha(v)}</span> },
    {
      title: 'Concepto', dataIndex: 'concepto', key: 'concepto',
      render: (v, r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{v}</div>
          {r.documento_respaldo && (
            <div style={{ fontSize: 12, color: '#94A3B8' }}><PaperClipOutlined /> {r.documento_respaldo}</div>
          )}
        </div>
      ),
    },
    { title: 'Responsable', dataIndex: 'responsable', key: 'responsable', responsive: ['md'], render: (v) => v || <span style={{ color: '#94A3B8' }}>—</span> },
    {
      title: 'Pagado con', key: 'pagado', responsive: ['md'],
      render: (_, r) => r.pagado_de_caja
        ? <Pill tone="warning">Efectivo de caja</Pill>
        : <Pill tone="neutral">Voucher / transferencia</Pill>,
    },
    {
      title: 'Factura', key: 'factura', responsive: ['sm'],
      render: (_, r) => r.tiene_factura
        ? <Pill tone="success">{r.numero_factura || 'S/N'}</Pill>
        : <Pill tone="neutral">Sin factura</Pill>,
    },
    { title: 'Monto', dataIndex: 'monto', key: 'monto', align: 'right', render: (v) => <Money value={v} tone="danger" /> },
    // Eliminar egresos: solo Directiva (queda copia en la bitácora)
    esDirectiva && {
      title: '', key: 'accion', width: 60, align: 'right',
      render: (_, record) => (
        <Popconfirm
          title="¿Eliminar este egreso?"
          description="Se eliminará del balance. Quedará una copia en la bitácora."
          onConfirm={() => handleEliminar(record.id)}
          okText="Eliminar"
          okButtonProps={{ danger: true }}
          cancelText="Cancelar"
        >
          <Tooltip title="Eliminar">
            <Button shape="circle" danger type="text" icon={<DeleteOutlined />} />
          </Tooltip>
        </Popconfirm>
      ),
    },
  ].filter(Boolean);

  return (
    <Layout>
      <PageHeader
        eyebrow={<><FallOutlined /> Finanzas</>}
        title="Egresos"
        subtitle="Registro de gastos institucionales y sus respaldos."
        actions={<>
          <Button icon={<FileExcelOutlined />} onClick={() => exportarExcel('egresos', [
            { titulo: 'Fecha', valor: (e) => e.fecha },
            { titulo: 'Concepto', valor: (e) => e.concepto },
            { titulo: 'Responsable', valor: (e) => e.responsable },
            { titulo: 'Pagado con', valor: (e) => (e.pagado_de_caja ? 'Efectivo de caja' : 'Voucher / transferencia') },
            { titulo: 'Factura', valor: (e) => (e.tiene_factura ? (e.numero_factura || 'S/N') : 'Sin factura') },
            { titulo: 'Documento de respaldo', valor: (e) => e.documento_respaldo },
            { titulo: 'Monto', valor: (e) => Number(e.monto).toFixed(2) },
          ], lista)}>Exportar</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setModal(true)}>
            Registrar egreso
          </Button>
        </>}
      />

      <StatGrid>
        <StatCard featured label="Total egresos" value={money(totalEgresos)} icon={<FallOutlined />} loading={cargando} />
        <StatCard label="Cantidad de egresos" value={egresos.length} icon={<OrderedListOutlined />} tone="primary" loading={cargando} />
        <StatCard label="Con factura" value={`${conFactura} / ${egresos.length}`} icon={<FileDoneOutlined />} tone="success" loading={cargando}
          hint={egresos.length ? `${Math.round((conFactura / egresos.length) * 100)}% respaldados` : undefined} />
      </StatGrid>

      <div className="toolbar">
        <Input
          className="grow"
          placeholder="Buscar por concepto o responsable…"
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
          rowKey="id"
          loading={cargando}
          pagination={{ pageSize: 10, showTotal: (t) => `${t} egresos`, showSizeChanger: false }}
          locale={{ emptyText: <Empty description="Sin egresos registrados" /> }}
        />
      </Card>

      {/* Modal registro */}
      <Modal
        title={<ModalTitle icon={<FallOutlined />} tone="danger" title="Registrar egreso" sub="Gasto institucional" />}
        open={modalAbierto}
        onCancel={() => { setModal(false); setTieneFactura(false); form.resetFields(); }}
        onOk={() => form.submit()}
        okText="Registrar"
        cancelText="Cancelar"
        confirmLoading={guardando}
        width={560}
      >
        <Form form={form} onFinish={handleSubmit} layout="vertical" style={{ marginTop: 20 }}>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="fecha" label="Fecha" rules={[{ required: true, message: 'Seleccione la fecha' }]}>
                <DatePicker style={{ width: '100%' }} format="YYYY-MM-DD" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="monto" label="Monto" rules={[{ required: true, message: 'Ingrese el monto' }]}>
                <InputNumber style={{ width: '100%' }} min={0.01} step={0.01} precision={2} prefix="$" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="concepto" label="Concepto" rules={[{ required: true, message: 'Ingrese el concepto' }]}>
            <TextArea rows={2} placeholder="Descripción del gasto" />
          </Form.Item>

          <Form.Item
            name="pagado_de_caja"
            label="¿Con qué se pagó?"
            rules={[{ required: true, message: 'Indique con qué se pagó' }]}
            extra="Si se pagó con lo cobrado hoy, se descuenta en el cierre de caja del día."
          >
            <Radio.Group>
              <Radio value={true}>Con el efectivo de caja</Radio>
              <Radio value={false}>Voucher o transferencia</Radio>
            </Radio.Group>
          </Form.Item>

          <Form.Item name="responsable" label="Responsable">
            <Input placeholder="Nombre del responsable" />
          </Form.Item>

          <div style={styles.facturaBox}>
            <div>
              <div style={{ fontWeight: 600 }}>¿Tiene factura?</div>
              <div style={{ fontSize: 12.5, color: '#64748B' }}>{tieneFactura ? 'Ingresa el número de factura' : 'Gasto sin factura'}</div>
            </div>
            <Switch checked={tieneFactura} onChange={setTieneFactura} />
          </div>

          {tieneFactura && (
            <Form.Item name="numero_factura" label="Número de factura">
              <Input placeholder="Ej: 001-001-000123456" />
            </Form.Item>
          )}

          <Form.Item name="documento_respaldo" label="Documento de respaldo">
            <Input prefix={<PaperClipOutlined style={{ color: '#94A3B8' }} />} placeholder="Nombre o referencia del documento" />
          </Form.Item>
        </Form>
      </Modal>
    </Layout>
  );
}

const styles = {
  facturaBox: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12,
    padding: '12px 14px', borderRadius: 12, background: '#F8FAFC', border: '1px solid #EEF1F6', marginBottom: 20,
  },
};
