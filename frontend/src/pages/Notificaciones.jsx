import { useEffect, useState } from 'react';
import {
  Table, Button, Modal, Form, Input, Select,
  Card, message, Tabs, Empty, Popconfirm, Alert, Segmented,
} from 'antd';
import {
  BellOutlined, SendOutlined, ThunderboltOutlined, AlertOutlined,
  ClockCircleOutlined, CalendarOutlined, NotificationOutlined, TeamOutlined,
  EditOutlined, MobileOutlined,
} from '@ant-design/icons';
import {
  getProximosVencer, enviarNotificacion,
  enviarNotifMasiva, generarNotifAuto, getSocios,
} from '../services/servicios.js';
import Layout from '../components/Layout.jsx';
import { PageHeader, StatCard, StatGrid, Pill, Person, ModalTitle, Money } from '../components/ui.jsx';
import { formatFecha, colors } from '../theme.js';

const { Option } = Select;
const { TextArea } = Input;

const labelUrgencia = {
  vencida: 'Vencida',
  critica: 'Vence pronto',
  proxima: 'Próxima',
  normal:  'Normal',
};

export default function Notificaciones() {
  const [socios, setSocios]         = useState([]);
  const [cargando, setCargando]     = useState(true);
  const [modalEnviar, setModal]     = useState(null);
  const [guardando, setGuardando]   = useState(false);
  const [formIndividual] = Form.useForm();
  const [formMasiva]     = Form.useForm();

  const [todosSocios, setTodosSocios] = useState([]);
  const [pestana, setPestana]         = useState('1');
  const destino = Form.useWatch('destino', formMasiva);

  useEffect(() => {
    cargar();
    getSocios({ estado: 'Activo' }).then(({ data }) => setTodosSocios(data)).catch(() => {});
  }, []);

  async function cargar() {
    setCargando(true);
    try {
      const { data } = await getProximosVencer();
      setSocios(data);
    } finally {
      setCargando(false);
    }
  }

  const conApp = todosSocios.filter((s) => s.tiene_cuenta).length;

  async function handleEnviarIndividual(valores) {
    setGuardando(true);
    try {
      await enviarNotificacion({
        id_socio: modalEnviar.id_socio,
        tipo:     valores.tipo,
        asunto:   valores.asunto,
        mensaje:  valores.mensaje,
      });
      message.success('Notificación enviada correctamente');
      setModal(null);
      formIndividual.resetFields();
    } catch {
      message.error('Error al enviar notificación');
    } finally {
      setGuardando(false);
    }
  }

  async function handleRedactar(valores) {
    setGuardando(true);
    try {
      if (valores.destino === 'socio') {
        await enviarNotificacion({
          id_socio: valores.id_socio,
          tipo:     valores.tipo,
          asunto:   valores.asunto,
          mensaje:  valores.mensaje,
        });
        const s = todosSocios.find((x) => x.id_socio === valores.id_socio);
        message.success(`Aviso enviado a ${s?.nombres_completos || 'el socio'}`);
      } else {
        const { data } = await enviarNotifMasiva({
          destino: valores.destino,
          tipo:    valores.tipo,
          asunto:  valores.asunto,
          mensaje: valores.mensaje,
        });
        message.success(data.mensaje);
      }
      formMasiva.resetFields(['asunto', 'mensaje']);
    } catch (err) {
      message.error(err.response?.data?.mensaje || 'Error al enviar el aviso');
    } finally {
      setGuardando(false);
    }
  }

  async function handleGenerarAuto() {
    try {
      const { data } = await generarNotifAuto();
      message.success(data.mensaje);
      cargar();
    } catch (err) {
      message.warning(err.response?.data?.mensaje || 'Error al generar notificaciones automáticas');
    }
  }

  function abrirEnvio(r) {
    setModal(r);
    formIndividual.setFieldsValue({
      tipo: r.urgencia === 'vencida' ? 'Mora' : 'Recordatorio',
      asunto: r.urgencia === 'vencida'
        ? `Cuota vencida — ${r.mes}/${r.anio}`
        : `Recordatorio de pago — ${r.mes}/${r.anio}`,
      mensaje: r.urgencia === 'vencida'
        ? `Estimado/a ${r.nombres_completos}, su cuota por $${parseFloat(r.saldo_pendiente).toFixed(2)} se encuentra VENCIDA. Le solicitamos regularizar su situación a la brevedad.`
        : `Estimado/a ${r.nombres_completos}, le recordamos que su cuota por $${parseFloat(r.saldo_pendiente).toFixed(2)} vence el ${r.fecha_vencimiento}. Por favor acérquese a cancelar a tiempo.`,
    });
  }

  const vencidas  = socios.filter(s => s.urgencia === 'vencida').length;
  const criticas  = socios.filter(s => s.urgencia === 'critica').length;
  const proximas  = socios.filter(s => s.urgencia === 'proxima').length;

  const textoDias = (d) => d < 0 ? `hace ${Math.abs(d)} días` : d === 0 ? 'hoy' : `en ${d} días`;

  const columnas = [
    {
      title: 'Socio', dataIndex: 'nombres_completos', key: 'nombres_completos',
      render: (v, r) => <Person name={v} sub={`${r.cedula ? `C.I. ${r.cedula}` : 'Sin cédula'}`} seed={r.id_socio} />,
    },
    { title: 'Categoría', dataIndex: 'nombre_categoria', key: 'nombre_categoria', responsive: ['lg'] },
    { title: 'Saldo', dataIndex: 'saldo_pendiente', key: 'saldo_pendiente', align: 'right', render: (v) => <Money value={v} tone="danger" /> },
    {
      title: 'Vencimiento', dataIndex: 'fecha_vencimiento', key: 'fecha_vencimiento', responsive: ['md'],
      render: (v, r) => (
        <div>
          <div>{formatFecha(v)}</div>
          <div style={{ fontSize: 12, color: '#94A3B8' }}>{textoDias(r.dias_restantes)}</div>
        </div>
      ),
    },
    { title: 'Urgencia', dataIndex: 'urgencia', key: 'urgencia', render: (v) => <Pill estado={v}>{labelUrgencia[v]}</Pill> },
    {
      title: '', key: 'accion', align: 'right', width: 110,
      render: (_, r) => <Button icon={<SendOutlined />} onClick={() => abrirEnvio(r)}>Notificar</Button>,
    },
  ];

  return (
    <Layout>
      <PageHeader
        eyebrow={<><BellOutlined /> Comunicación</>}
        title="Notificaciones"
        subtitle="Avisos y recordatorios de pago para los socios."
        actions={<>
          <Popconfirm
            title="Generar notificaciones automáticas"
            description="Se enviarán recordatorios a los socios con cuotas que vencen en los próximos 5 días."
            onConfirm={handleGenerarAuto}
            okText="Generar"
            cancelText="Cancelar"
          >
            <Button icon={<ThunderboltOutlined />}>Generar automáticas</Button>
          </Popconfirm>
          <Button type="primary" icon={<EditOutlined />} onClick={() => setPestana('2')}>Redactar aviso</Button>
        </>}
      />

      <StatGrid>
        <StatCard label="Cuotas vencidas" value={vencidas} icon={<AlertOutlined />} tone="danger" valueColor={colors.danger} loading={cargando} />
        <StatCard label="Vencen pronto" value={criticas} icon={<ClockCircleOutlined />} tone="warning" loading={cargando} hint="En 5 días o menos" />
        <StatCard label="Próximas" value={proximas} icon={<CalendarOutlined />} tone="primary" loading={cargando} hint="En 10 días o menos" />
      </StatGrid>

      <Tabs
        activeKey={pestana}
        onChange={setPestana}
        items={[
          {
            key: '1',
            label: <span><TeamOutlined /> Socios pendientes <Pill tone="primary" dot={false} style={{ marginLeft: 6, padding: '0 8px' }}>{socios.length}</Pill></span>,
            children: (
              <Card className="table-card">
                <Table
                  columns={columnas}
                  dataSource={socios}
                  rowKey="id_cuota"
                  loading={cargando}
                  pagination={{ pageSize: 10, showSizeChanger: false }}
                  locale={{ emptyText: <Empty description="No hay socios con cuotas pendientes" /> }}
                />
              </Card>
            ),
          },
          {
            key: '2',
            label: <span><NotificationOutlined /> Redactar aviso</span>,
            children: (
              <Card>
                <div style={{ maxWidth: 680 }}>
                  <h3 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>Nuevo aviso</h3>
                  <p style={{ color: '#64748B', margin: '4px 0 20px' }}>
                    Llega a la bandeja de avisos del socio en la web y en la app del celular.
                    {' '}{conApp} {conApp === 1 ? 'socio tiene' : 'socios tienen'} cuenta para usar la app.
                  </p>
                  <Form
                    form={formMasiva}
                    onFinish={handleRedactar}
                    layout="vertical"
                    initialValues={{ destino: 'socio', tipo: 'Informacion' }}
                  >
                    <Form.Item name="destino" label="¿A quién?">
                      <Segmented
                        block
                        options={[
                          { label: 'Un socio', value: 'socio' },
                          { label: 'Todos los socios activos', value: 'todos' },
                          { label: 'Solo morosos', value: 'morosos' },
                        ]}
                      />
                    </Form.Item>

                    {destino === 'socio' && (
                      <Form.Item name="id_socio" label="Socio" rules={[{ required: true, message: 'Seleccione el socio' }]}>
                        <Select
                          showSearch
                          placeholder="Buscar por nombre o cédula…"
                          optionFilterProp="buscar"
                          options={todosSocios.map((s) => ({
                            value: s.id_socio,
                            buscar: `${s.nombres_completos} ${s.cedula}`,
                            label: (
                              <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                                <span>{s.nombres_completos} <span style={{ color: '#94A3B8' }}>· {s.cedula}</span></span>
                                {s.tiene_cuenta
                                  ? <Pill tone="success" dot={false}><MobileOutlined /> Tiene app</Pill>
                                  : <Pill tone="neutral" dot={false}>Sin cuenta</Pill>}
                              </span>
                            ),
                          }))}
                        />
                      </Form.Item>
                    )}

                    <Form.Item name="tipo" label="Tipo de aviso">
                      <Segmented
                        options={[
                          { label: 'Información', value: 'Informacion' },
                          { label: 'Recordatorio', value: 'Recordatorio' },
                          { label: 'Mora', value: 'Mora' },
                        ]}
                      />
                    </Form.Item>
                    <Form.Item name="asunto" label="Asunto" rules={[{ required: true, message: 'Ingrese el asunto' }]}>
                      <Input placeholder="Ej: Reunión general el sábado" maxLength={200} />
                    </Form.Item>
                    <Form.Item name="mensaje" label="Mensaje" rules={[{ required: true, message: 'Ingrese el mensaje' }]}>
                      <TextArea rows={5} showCount maxLength={500} placeholder="Escribe el mensaje para el socio…" />
                    </Form.Item>
                    <Alert type="info" showIcon title="Revisa el mensaje antes de enviarlo; no se puede deshacer." style={{ marginBottom: 16, borderRadius: 10 }} />
                    <Button type="primary" htmlType="submit" icon={<SendOutlined />} loading={guardando} size="large">
                      {destino === 'todos' ? `Enviar a ${todosSocios.length} socios` : destino === 'morosos' ? 'Enviar a los morosos' : 'Enviar aviso'}
                    </Button>
                  </Form>
                </div>
              </Card>
            ),
          },
        ]}
      />

      {/* Modal notificación individual */}
      <Modal
        title={<ModalTitle icon={<SendOutlined />} title="Enviar notificación" sub={modalEnviar?.nombres_completos} />}
        open={!!modalEnviar}
        onCancel={() => { setModal(null); formIndividual.resetFields(); }}
        onOk={() => formIndividual.submit()}
        okText="Enviar notificación"
        cancelText="Cancelar"
        confirmLoading={guardando}
        width={560}
      >
        <Form form={formIndividual} onFinish={handleEnviarIndividual} layout="vertical" style={{ marginTop: 20 }}>
          <Form.Item name="tipo" label="Tipo" rules={[{ required: true }]}>
            <Select>
              <Option value="Recordatorio">Recordatorio</Option>
              <Option value="Mora">Mora</Option>
              <Option value="Informacion">Información</Option>
            </Select>
          </Form.Item>
          <Form.Item name="asunto" label="Asunto" rules={[{ required: true, message: 'Ingrese el asunto' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="mensaje" label="Mensaje" rules={[{ required: true, message: 'Ingrese el mensaje' }]}>
            <TextArea rows={5} />
          </Form.Item>
        </Form>
      </Modal>
    </Layout>
  );
}
