import { useEffect, useState } from 'react';
import {
  Card, Tabs, Form, Input, InputNumber, Button, Table, Modal, Switch, Alert, Empty, Tooltip, message, Row, Col, Skeleton, Select,
} from 'antd';
import {
  SettingOutlined, BankOutlined, ShopOutlined, SaveOutlined, PlusOutlined, EditOutlined,
  CloudDownloadOutlined, CloudUploadOutlined, DatabaseOutlined, TagsOutlined, ClockCircleOutlined,
  SafetyOutlined, ThunderboltOutlined, TeamOutlined,
} from '@ant-design/icons';
import {
  getConfiguracion, guardarConfiguracion, getCategorias, guardarCategoria,
  getRespaldos, crearRespaldo, descargarRespaldo,
} from '../services/servicios.js';
import Layout from '../components/Layout.jsx';
import { cargarOrg } from '../org.js';
import { PageHeader, Pill, ModalTitle, StatCard, StatGrid } from '../components/ui.jsx';
import { money, formatFechaHora } from '../theme.js';

function tamano(bytes) {
  if (bytes > 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

const errorDe = (err, defecto) => {
  const errores = err.response?.data?.errors;
  return errores ? Object.values(errores)[0][0] : (err.response?.data?.mensaje || defecto);
};

// ── Organización ──────────────────────────────────────────────────────────
function Organizacion() {
  const [form] = Form.useForm();
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [cambiado, setCambiado] = useState(false);

  useEffect(() => {
    getConfiguracion()
      .then(({ data }) => form.setFieldsValue({
        ...data,
        cuota_dia_vencimiento: Number(data.cuota_dia_vencimiento || 28),
        cuota_vencimiento_modo: data.cuota_vencimiento_modo || 'dia',
      }))
      .finally(() => setCargando(false));
  }, [form]);
  const modoVencimiento = Form.useWatch('cuota_vencimiento_modo', form);

  async function guardar(v) {
    setGuardando(true);
    try {
      await guardarConfiguracion(v);
      await cargarOrg(true); // la web también toma los datos nuevos
      message.success('Configuración guardada. Los recibos y la app móvil ya muestran los datos nuevos.');
      setCambiado(false);
    } catch (err) {
      message.error(errorDe(err, 'No se pudo guardar'));
    } finally {
      setGuardando(false);
    }
  }

  if (cargando) return <Skeleton active paragraph={{ rows: 8 }} />;

  return (
    <Form form={form} layout="vertical" onFinish={guardar} onValuesChange={() => setCambiado(true)} requiredMark={false}>
      <Alert
        type="info" showIcon style={{ marginBottom: 20, borderRadius: 12 }}
        title="Estos datos aparecen en los recibos, el balance, el cierre de caja y la app móvil de las socias."
      />
      <h3 className="cfg-titulo"><ShopOutlined /> Organización</h3>
      <Row gutter={16}>
        <Col xs={24} md={12}><Form.Item name="org_nombre" label="Nombre" rules={[{ required: true, message: 'Ingrese el nombre' }]}><Input /></Form.Item></Col>
        <Col xs={24} md={6}><Form.Item name="org_sector" label="Sector"><Input /></Form.Item></Col>
        <Col xs={24} md={6}><Form.Item name="org_parroquia" label="Parroquia"><Input /></Form.Item></Col>
        <Col xs={24}><Form.Item name="org_direccion" label="Dirección de la oficina"><Input /></Form.Item></Col>
        <Col xs={24} md={8}><Form.Item name="org_telefono" label="Teléfono (botón Llamar)"><Input placeholder="+593991234567" /></Form.Item></Col>
        <Col xs={24} md={8}>
          <Form.Item name="org_whatsapp" label="WhatsApp de la secretaría" extra="Con código de país: 5939XXXXXXXX"
            rules={[{ pattern: /^593\d{9}$/, message: 'Formato: 593 seguido de 9 dígitos' }]}>
            <Input placeholder="593991234567" />
          </Form.Item>
        </Col>
        <Col xs={24} md={8}><Form.Item name="org_correo" label="Correo" rules={[{ type: 'email', message: 'Correo no válido' }]}><Input /></Form.Item></Col>
        <Col xs={24} md={12}><Form.Item name="org_horario" label="Horario de atención"><Input placeholder="Lunes a viernes, de 08:00 a 16:00" /></Form.Item></Col>
      </Row>

      <h3 className="cfg-titulo"><BankOutlined /> Cuenta para transferencias</h3>
      <Row gutter={16}>
        <Col xs={24} md={6}><Form.Item name="pago_banco" label="Banco"><Input /></Form.Item></Col>
        <Col xs={24} md={6}><Form.Item name="pago_tipo_cuenta" label="Tipo de cuenta"><Input placeholder="Cuenta de Ahorros" /></Form.Item></Col>
        <Col xs={24} md={6}><Form.Item name="pago_numero_cuenta" label="Número de cuenta"><Input /></Form.Item></Col>
        <Col xs={24} md={6}><Form.Item name="pago_beneficiario" label="Beneficiario"><Input /></Form.Item></Col>
      </Row>

      <h3 className="cfg-titulo"><ClockCircleOutlined /> Cuotas y recibos</h3>
      <Row gutter={16}>
        <Col xs={24} md={8}>
          <Form.Item name="cuota_vencimiento_modo" label="Las cuotas vencen" extra="Se aplica a las cuotas que se generen desde ahora">
            <Select options={[
              { value: 'ultimo_sabado', label: 'El último sábado del mes' },
              { value: 'dia', label: 'Un día fijo del mes' },
            ]} />
          </Form.Item>
        </Col>
        <Col xs={24} md={6}>
          <Form.Item name="cuota_dia_vencimiento" label="Día de vencimiento"
            extra={modoVencimiento === 'ultimo_sabado' ? 'No se usa: vence el último sábado' : undefined}
            rules={[{ required: true, message: 'Requerido' }]}>
            <InputNumber min={1} max={28} style={{ width: '100%' }} suffix="de cada mes" disabled={modoVencimiento === 'ultimo_sabado'} />
          </Form.Item>
        </Col>
        <Col xs={24} md={10}>
          <Form.Item name="recibo_mensaje" label="Mensaje al pie del recibo"><Input maxLength={120} showCount /></Form.Item>
        </Col>
      </Row>

      <h3 className="cfg-titulo"><ClockCircleOutlined /> Textos del comprobante de pago</h3>
      <Row gutter={16}>
        <Col xs={24} md={12}>
          <Form.Item name="recibo_unidad" label="Encabezado" extra="Va debajo de «Instituto Ecuatoriano de Seguridad Social»">
            <Input maxLength={80} placeholder="SEGURO SOCIAL CAMPESINO ESTANCIA VIEJA" />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item name="recibo_comuna" label="Comuna (recibo de jubilados)" extra="Primera línea del recibo del fondo mortuorio para jubilados">
            <Input maxLength={80} placeholder="COMUNA ESTANCIA VIEJA" />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item name="recibo_organizacion" label="Organización" extra="Punto «2. Organización» del recibo">
            <Input maxLength={80} placeholder="Estancia Vieja" />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item name="recibo_agendamiento" label="Agendamiento" extra="Último punto del recibo: celular y horario para agendar citas">
            <Input maxLength={80} placeholder="Cel.: 0991234567 – 10 a.m. a 11 a.m." />
          </Form.Item>
        </Col>
      </Row>

      <div className="cfg-guardar">
        <span style={{ color: cambiado ? '#B45309' : '#94A3B8', fontSize: 13 }}>{cambiado ? 'Tienes cambios sin guardar' : 'Sin cambios pendientes'}</span>
        <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={guardando} disabled={!cambiado}>Guardar cambios</Button>
      </div>
    </Form>
  );
}

// ── Automatización y multas ───────────────────────────────────────────────
function Fila({ titulo, texto, children }) {
  return (
    <div className="auto-fila">
      <div style={{ flex: 1, minWidth: 220 }}>
        <div style={{ fontWeight: 700 }}>{titulo}</div>
        <div style={{ color: '#64748B', fontSize: 13, marginTop: 2 }}>{texto}</div>
      </div>
      {children}
    </div>
  );
}

function Automatizacion() {
  const [form] = Form.useForm();
  const [cfg, setCfg] = useState(null);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => {
    getConfiguracion().then(({ data }) => {
      setCfg(data);
      form.setFieldsValue({
        auto_generar_cuotas: data.auto_generar_cuotas !== '0',
        auto_recordatorio_dias: Number(data.auto_recordatorio_dias ?? 3),
        auto_marcar_mora: data.auto_marcar_mora !== '0',
      });
    });
  }, [form]);

  async function guardar(v) {
    setGuardando(true);
    try {
      await guardarConfiguracion({
        auto_generar_cuotas: v.auto_generar_cuotas ? '1' : '0',
        auto_recordatorio_dias: v.auto_recordatorio_dias ?? 0,
        auto_marcar_mora: v.auto_marcar_mora ? '1' : '0',
      });
      message.success('Ajustes guardados');
    } catch (err) {
      message.error(errorDe(err, 'No se pudo guardar'));
    } finally {
      setGuardando(false);
    }
  }

  if (!cfg) return <Skeleton active paragraph={{ rows: 6 }} />;

  return (
    <Form form={form} onFinish={guardar}>
      <h3 className="cfg-titulo"><ThunderboltOutlined /> Ciclo mensual automático</h3>
      <Fila titulo="Generar las cuotas cada mes" texto="El día 1 se crea el período y se generan las cuotas de los socios activos. Cada socio recibe un aviso en el celular.">
        <Form.Item name="auto_generar_cuotas" valuePropName="checked" noStyle><Switch /></Form.Item>
      </Fila>
      <Fila titulo="Recordatorio antes del vencimiento" texto="Aviso automático a quienes no han pagado. Pon 0 para desactivarlo.">
        <Form.Item name="auto_recordatorio_dias" noStyle><InputNumber min={0} max={15} suffix="días antes" style={{ width: 150 }} /></Form.Item>
      </Fila>
      <Fila titulo="Marcar la mora automáticamente" texto="Al pasar la fecha de vencimiento, la cuota cambia a «Mora» y el socio recibe un aviso.">
        <Form.Item name="auto_marcar_mora" valuePropName="checked" noStyle><Switch /></Form.Item>
      </Fila>
      <div style={{ fontSize: 12.5, color: '#94A3B8', margin: '6px 0 20px' }}>
        Última revisión automática: {cfg.auto_ultimo_ciclo || 'aún no se ha ejecutado'} · se revisa cada hora mientras el servidor esté encendido.
      </div>

      <h3 className="cfg-titulo"><TeamOutlined /> Multas por inasistencia a reuniones</h3>
      <Alert type="info" showIcon style={{ borderRadius: 10, marginTop: 8 }}
        title="La multa se define en cada categoría"
        description="Ve a la pestaña de categorías y edita la que corresponda. Al cerrar una reunión, cada ausente recibe la multa de su categoría; las categorías con $0.00 no pagan multa." />

      <div className="cfg-guardar">
        <span style={{ color: '#94A3B8', fontSize: 13 }}>Los cambios se aplican desde la próxima revisión automática</span>
        <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={guardando}>Guardar</Button>
      </div>
    </Form>
  );
}

// ── Categorías ────────────────────────────────────────────────────────────
function Categorias() {
  const [lista, setLista] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [editando, setEditando] = useState(null); // {} = nueva
  const [guardando, setGuardando] = useState(false);
  const [form] = Form.useForm();

  useEffect(() => { cargar(); }, []);

  async function cargar() {
    setCargando(true);
    try { setLista((await getCategorias()).data); } finally { setCargando(false); }
  }

  function abrir(cat) {
    setEditando(cat || {});
    form.setFieldsValue(cat
      ? { ...cat, cuota_mensual: Number(cat.cuota_mensual), multa_inasistencia: Number(cat.multa_inasistencia || 0) }
      : { nombre_categoria: '', descripcion: '', cuota_mensual: 0, multa_inasistencia: 0, estado_activo: true });
  }

  async function guardar(v) {
    setGuardando(true);
    try {
      const { data } = await guardarCategoria(editando.id_categoria, v);
      message.success(data.mensaje);
      setEditando(null);
      cargar();
    } catch (err) {
      message.error(errorDe(err, 'No se pudo guardar la categoría'));
    } finally {
      setGuardando(false);
    }
  }

  const columnas = [
    {
      title: 'Categoría', dataIndex: 'nombre_categoria', key: 'n',
      render: (v, r) => (
        <div>
          <div style={{ fontWeight: 700 }}>{v}</div>
          {r.descripcion && <div style={{ fontSize: 12, color: '#94A3B8' }}>{r.descripcion}</div>}
        </div>
      ),
    },
    {
      title: 'Cuota mensual', dataIndex: 'cuota_mensual', key: 'c', align: 'right',
      render: (v) => (Number(v) > 0
        ? <b className="num">{money(v)}</b>
        : <Tooltip title="Sin monto: los socios de esta categoría no generan deuda"><span><Pill tone="warning" dot={false}>Sin definir</Pill></span></Tooltip>),
    },
    {
      title: 'Multa por inasistencia', dataIndex: 'multa_inasistencia', key: 'm', align: 'right',
      render: (v) => (Number(v) > 0 ? <b className="num">{money(v)}</b> : <span style={{ color: '#94A3B8' }}>No aplica</span>),
    },
    { title: 'Socios activos', dataIndex: 'total_socios_activos', key: 's', align: 'center', render: (v, r) => <span>{v} <span style={{ color: '#94A3B8' }}>/ {r.total_socios}</span></span> },
    { title: 'Estado', dataIndex: 'estado_activo', key: 'e', render: (v) => (v ? <Pill tone="success">Disponible</Pill> : <Pill tone="neutral">Oculta</Pill>) },
    { title: '', key: 'a', align: 'right', render: (_, r) => <Button icon={<EditOutlined />} onClick={() => abrir(r)}>Editar</Button> },
  ];

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <div style={{ color: '#64748B', maxWidth: 620 }}>
          Define cuánto paga cada tipo de socio al mes y la multa si falta a una reunión. Un cambio de monto se aplica a las <b>próximas</b> cuotas que se generen; las ya generadas no cambian.
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => abrir(null)}>Nueva categoría</Button>
      </div>
      <Table className="table-card" columns={columnas} dataSource={lista} rowKey="id_categoria" loading={cargando} pagination={false} />

      <Modal
        title={<ModalTitle icon={<TagsOutlined />} tone="violet" title={editando?.id_categoria ? 'Editar categoría' : 'Nueva categoría'} />}
        open={!!editando}
        onCancel={() => setEditando(null)}
        onOk={() => form.submit()}
        okText="Guardar"
        cancelText="Cancelar"
        confirmLoading={guardando}
      >
        <Form form={form} layout="vertical" onFinish={guardar} style={{ marginTop: 20 }}>
          <Form.Item name="nombre_categoria" label="Nombre" rules={[{ required: true, message: 'Ingrese el nombre' }]}><Input maxLength={100} /></Form.Item>
          <Form.Item name="descripcion" label="Descripción"><Input maxLength={250} /></Form.Item>
          <Form.Item name="cuota_mensual" label="Cuota mensual" rules={[{ required: true, message: 'Ingrese el monto' }]}>
            <InputNumber min={0} max={9999} step={0.25} precision={2} prefix="$" style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="multa_inasistencia" label="Multa por faltar a una reunión"
            extra="Se cobra a los socios de esta categoría que falten sin justificación. Deja $0.00 si no aplica.">
            <InputNumber min={0} max={999} step={0.5} precision={2} prefix="$" style={{ width: '100%' }} />
          </Form.Item>
          {editando?.id_categoria && Number(editando.total_socios_activos) > 0 && (
            <Alert type="warning" showIcon style={{ marginBottom: 16, borderRadius: 10 }}
              title={`${editando.total_socios_activos} socios activos tienen esta categoría`}
              description="Si cambias el monto, sus próximas cuotas usarán el valor nuevo." />
          )}
          <Form.Item name="estado_activo" label="Disponible para nuevos socios" valuePropName="checked"
            extra="Si la ocultas, no aparecerá al registrar socios; los que ya la tienen no se ven afectados.">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}

// ── Respaldos ─────────────────────────────────────────────────────────────
function Respaldos() {
  const [datos, setDatos] = useState(null);
  const [creando, setCreando] = useState(false);

  const cargar = () => getRespaldos().then(({ data }) => setDatos(data)).catch(() => setDatos({ respaldos: [] }));
  useEffect(() => { cargar(); }, []);

  async function crear() {
    setCreando(true);
    try {
      const { data } = await crearRespaldo();
      message.success(data.mensaje);
      cargar();
    } catch (err) {
      message.error(errorDe(err, 'No se pudo crear el respaldo'));
    } finally {
      setCreando(false);
    }
  }

  if (!datos) return <Skeleton active />;
  const ultimo = datos.respaldos[0];
  const total = datos.respaldos.reduce((a, r) => a + r.bytes, 0);

  return (
    <>
      <StatGrid>
        <StatCard featured label="Último respaldo" value={ultimo ? formatFechaHora(ultimo.fecha.replace(' ', 'T')) : 'Ninguno'} icon={<DatabaseOutlined />}
          hint={ultimo ? `${ultimo.origen} · ${tamano(ultimo.bytes)}` : 'Crea el primero con el botón'} />
        <StatCard label="Respaldo automático" value={`Diario, ${datos.hora_automatica}`} icon={<ClockCircleOutlined />} tone="primary"
          hint={datos.ultimo_automatico ? `Último: ${datos.ultimo_automatico}` : 'Aún no se ha ejecutado'} />
        <StatCard label="Copias guardadas" value={datos.respaldos.length} icon={<SafetyOutlined />} tone="success"
          hint={`Se conservan las últimas ${datos.conservar} · ${tamano(total || 0)}`} />
      </StatGrid>

      <Alert
        type="warning" showIcon style={{ marginBottom: 16, borderRadius: 12 }}
        title="Guarda copias fuera de esta computadora"
        description="Los respaldos se guardan en el servidor. Descarga uno cada semana y guárdalo en una memoria USB o en Google Drive: si el equipo se daña, esa copia es la que permite recuperar todo."
      />

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
        <Button type="primary" icon={<CloudUploadOutlined />} loading={creando} onClick={crear}>Crear respaldo ahora</Button>
      </div>

      <Table
        className="table-card"
        rowKey="nombre"
        dataSource={datos.respaldos}
        pagination={{ pageSize: 10, hideOnSinglePage: true }}
        locale={{ emptyText: <Empty description="Aún no hay respaldos" /> }}
        columns={[
          { title: 'Fecha', dataIndex: 'fecha', key: 'f', render: (v) => <b>{formatFechaHora(v.replace(' ', 'T'))}</b> },
          { title: 'Tipo', dataIndex: 'origen', key: 'o', render: (v) => <Pill tone={v === 'Automático' ? 'primary' : 'violet'} dot={false}>{v}</Pill> },
          { title: 'Tamaño', dataIndex: 'bytes', key: 'b', align: 'right', render: tamano },
          { title: 'Archivo', dataIndex: 'nombre', key: 'n', responsive: ['lg'], render: (v) => <span style={{ color: '#94A3B8', fontSize: 12.5 }}>{v}</span> },
          { title: '', key: 'd', align: 'right', render: (_, r) => <Button icon={<CloudDownloadOutlined />} onClick={() => descargarRespaldo(r.nombre)}>Descargar</Button> },
        ]}
      />
    </>
  );
}

export default function Configuracion() {
  return (
    <Layout>
      <PageHeader
        eyebrow={<><SettingOutlined /> Administración</>}
        title="Configuración"
        subtitle="Datos de la organización, categorías de socio y copias de seguridad."
      />
      <Card>
        <Tabs
          items={[
            { key: 'org', label: <span><ShopOutlined /> Organización</span>, children: <Organizacion /> },
            { key: 'cat', label: <span><TagsOutlined /> Categorías y cuotas</span>, children: <Categorias /> },
            { key: 'auto', label: <span><ThunderboltOutlined /> Automatización y multas</span>, children: <Automatizacion /> },
            { key: 'resp', label: <span><DatabaseOutlined /> Respaldos</span>, children: <Respaldos /> },
          ]}
        />
      </Card>
    </Layout>
  );
}
