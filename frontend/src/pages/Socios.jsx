import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Table, Button, Modal, Form, Input, InputNumber, Select, DatePicker,
  Card, message, Row, Col, Empty, Segmented, Tooltip,
} from 'antd';
import {
  PlusOutlined, SearchOutlined, UserAddOutlined, PhoneOutlined, TeamOutlined,
  WhatsAppOutlined, RightOutlined, FileExcelOutlined, MobileOutlined, CheckCircleOutlined, CloudUploadOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { getSocios, crearSocio, getSociosPorCategoria, getSiguienteNumeroSocio } from '../services/servicios.js';
import Layout from '../components/Layout.jsx';
import ImportarSociosModal from '../components/ImportarSociosModal.jsx';
import { PageHeader, Pill, Person, ModalTitle, StatCard, StatGrid } from '../components/ui.jsx';
import { formatFecha, money } from '../theme.js';
import { abrirWhatsApp, exportarExcel, primerNombre } from '../utils.js';
import { firmaOrg } from '../org.js';

const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function Socios() {
  const navigate = useNavigate();
  const [socios, setSocios]           = useState([]);
  const [categorias, setCategorias]   = useState([]);
  const [cargando, setCargando]       = useState(true);
  const [modalRegistro, setModalReg]  = useState(false);
  const [modalImportar, setModalImportar] = useState(false);
  const [filtroEstado, setFiltroEstado] = useState('Activo');
  const [filtroCategoria, setFiltroCategoria] = useState();
  const [busqueda, setBusqueda]       = useState('');
  const [form]     = Form.useForm();
  const [guardando, setGuardando]     = useState(false);

  useEffect(() => { cargarDatos(); }, [filtroEstado]);

  async function cargarDatos() {
    setCargando(true);
    try {
      const [sociosRes, catRes] = await Promise.all([
        getSocios(filtroEstado === 'Todos' ? {} : { estado: filtroEstado }),
        getSociosPorCategoria(),
      ]);
      setSocios(sociosRes.data);
      setCategorias(catRes.data);
    } finally {
      setCargando(false);
    }
  }

  async function handleSubmit(valores) {
    setGuardando(true);
    try {
      const { data } = await crearSocio({
        ...valores,
        fecha_nacimiento: valores.fecha_nacimiento?.format('YYYY-MM-DD'),
        fecha_ingreso: valores.fecha_ingreso?.format('YYYY-MM-DD'),
      });
      message.success(data?.mensaje || 'Socio registrado correctamente');
      setModalReg(false);
      form.resetFields();
      if (data?.id_socio) navigate(`/socios/${data.id_socio}`);
      else cargarDatos();
    } catch (err) {
      const errores = err.response?.data?.errors;
      message.error(errores ? Object.values(errores)[0][0] : (err.response?.data?.mensaje || 'Error al registrar socio'));
    } finally {
      setGuardando(false);
    }
  }

  function abrirRegistro() {
    form.resetFields();
    setModalReg(true);
    getSiguienteNumeroSocio().then(({ data }) => form.setFieldsValue({ numero_socio: data.numero_socio })).catch(() => {});
  }

  const n = normalizar(busqueda.trim());
  const numBuscado = n.replace(/^n[°º]?\s*/, '');
  const sociosFiltrados = socios.filter((s) =>
    (!filtroCategoria || (filtroCategoria === 'confirmar' ? s.categoria_por_confirmar : s.id_categoria_actual === filtroCategoria && !s.categoria_por_confirmar)) &&
    (!n || normalizar(s.nombres_completos).includes(n) || String(s.cedula ?? '').includes(n)
      || String(s.numero_socio ?? '') === numBuscado || String(s.numero_jubilado ?? '') === numBuscado.replace(/^j/, '')
      || String(s.numero_afiliacion ?? '').includes(n))
  );
  const porConfirmar = socios.filter((s) => s.categoria_por_confirmar).length;
  const conApp = socios.filter((s) => s.tiene_cuenta).length;
  const activos = socios.filter((s) => s.estado_actividad === 'Activo').length;

  function exportar() {
    exportarExcel('socios', [
      { titulo: 'Nº socio', valor: (s) => s.numero_socio },
      { titulo: 'Nº afiliación', valor: (s) => s.numero_afiliacion },
      { titulo: 'Nº jubilado', valor: (s) => s.numero_jubilado },
      { titulo: 'Nº carpeta', valor: (s) => s.numero_carpeta },
      { titulo: 'Cédula', valor: (s) => s.cedula },
      { titulo: 'Nombres', valor: (s) => s.nombres_completos },
      { titulo: 'Categoría', valor: (s) => (s.categoria_por_confirmar ? 'Por confirmar' : s.nombre_categoria) },
      { titulo: 'Observación del padrón', valor: (s) => s.observacion },
      { titulo: 'Cuota mensual', valor: (s) => s.cuota_mensual },
      { titulo: 'Celular', valor: (s) => s.telefono },
      { titulo: 'Correo', valor: (s) => s.correo_personal },
      { titulo: 'Dirección', valor: (s) => s.direccion },
      { titulo: 'Fecha de nacimiento', valor: (s) => s.fecha_nacimiento },
      { titulo: 'Género', valor: (s) => s.genero },
      { titulo: 'Lugar de nacimiento', valor: (s) => s.lugar_nacimiento },
      { titulo: 'Fecha de ingreso', valor: (s) => s.fecha_ingreso },
      { titulo: 'Estado', valor: (s) => s.estado_actividad },
      { titulo: 'Usa la app', valor: (s) => (s.tiene_cuenta ? 'Sí' : 'No') },
    ], sociosFiltrados);
  }

  const columnas = [
    {
      title: 'Nº', dataIndex: 'numero_socio', key: 'numero_socio', width: 70, align: 'center',
      sorter: (a, b) => (a.numero_socio ?? Infinity) - (b.numero_socio ?? Infinity),
      render: (v, r) => (v ? <b className="num">{v}</b>
        : r.numero_jubilado ? <Tooltip title="Nº de jubilado"><span className="num" style={{ color: '#64748B' }}>J{r.numero_jubilado}</span></Tooltip>
        : <span style={{ color: '#CBD5E1' }}>—</span>),
    },
    {
      title: 'Socio', dataIndex: 'nombres_completos', key: 'nombres_completos',
      sorter: (a, b) => a.nombres_completos.localeCompare(b.nombres_completos),
      render: (v, r) => <div className="link-socio"><Person name={v} sub={`${r.cedula ? `C.I. ${r.cedula}` : 'Sin cédula'}`} seed={r.id_socio} /></div>,
    },
    {
      title: 'Categoría', dataIndex: 'nombre_categoria', key: 'nombre_categoria', responsive: ['md'],
      render: (v, r) => (r.categoria_por_confirmar
        ? <Tooltip title="Viene del padrón: confírmala en su ficha. Mientras tanto no se le generan cuotas."><span><Pill tone="warning" dot={false}>Por confirmar</Pill></span></Tooltip>
        : (
          <div>
            <div style={{ fontWeight: 500 }}>{v}</div>
            <div style={{ fontSize: 12, color: '#94A3B8' }}>{money(r.cuota_mensual)}/mes</div>
          </div>
        )),
    },
    {
      title: 'Celular', dataIndex: 'telefono', key: 'telefono', responsive: ['lg'],
      render: (v) => v ? <span><PhoneOutlined style={{ color: '#94A3B8', marginRight: 6 }} />{v}</span> : <span style={{ color: '#94A3B8' }}>—</span>,
    },
    {
      title: 'Ingreso', dataIndex: 'fecha_ingreso', key: 'fecha_ingreso', responsive: ['xl'], render: formatFecha,
      sorter: (a, b) => String(a.fecha_ingreso).localeCompare(String(b.fecha_ingreso)),
    },
    {
      title: 'App', dataIndex: 'tiene_cuenta', key: 'app', responsive: ['lg'], align: 'center',
      render: (v) => v
        ? <Tooltip title="Tiene cuenta en la app"><MobileOutlined style={{ color: '#15803D', fontSize: 16 }} /></Tooltip>
        : <span style={{ color: '#CBD5E1' }}>—</span>,
    },
    { title: 'Estado', dataIndex: 'estado_actividad', key: 'estado_actividad', render: (v) => <Pill estado={v} /> },
    {
      title: '', key: 'acciones', align: 'right', width: 110,
      render: (_, r) => (
        <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }} onClick={(e) => e.stopPropagation()}>
          <Tooltip title={r.telefono ? 'Escribir por WhatsApp' : 'Sin celular registrado'}>
            <Button
              shape="circle" type="text" icon={<WhatsAppOutlined />} disabled={!r.telefono}
              style={{ color: r.telefono ? '#15803D' : undefined }}
              onClick={() => abrirWhatsApp(r.telefono, `Hola ${primerNombre(r.nombres_completos)}, le saluda la secretaría del ${firmaOrg()}.`)}
            />
          </Tooltip>
          <Tooltip title="Abrir ficha">
            <Button shape="circle" icon={<RightOutlined />} onClick={() => navigate(`/socios/${r.id_socio}`)} />
          </Tooltip>
        </div>
      ),
    },
  ];

  return (
    <Layout>
      <PageHeader
        eyebrow={<><TeamOutlined /> Gestión</>}
        title="Socios"
        subtitle="Haz clic en un socio para ver su ficha: estado de cuenta, recibos, avisos y datos."
        actions={<>
          <Button icon={<FileExcelOutlined />} onClick={exportar}>Exportar</Button>
          <Button icon={<CloudUploadOutlined />} onClick={() => setModalImportar(true)}>Importar</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={abrirRegistro}>Registrar socio</Button>
        </>}
      />

      <StatGrid>
        <StatCard label={filtroEstado === 'Todos' ? 'Socios registrados' : `Socios ${filtroEstado.toLowerCase()}s`} value={socios.length} icon={<TeamOutlined />} tone="primary" loading={cargando} />
        <StatCard label="Activos" value={activos} icon={<CheckCircleOutlined />} tone="success" loading={cargando}
          hint={porConfirmar ? `${porConfirmar} con la categoría por confirmar (sin cuotas)` : 'Se les generan cuotas cada mes'} />
        <StatCard label="Usan la app" value={`${conApp} / ${socios.length}`} icon={<MobileOutlined />} tone="violet" loading={cargando}
          hint={socios.length ? `${Math.round((conApp / socios.length) * 100)}% reciben avisos en el celular` : undefined} />
      </StatGrid>

      <div className="toolbar">
        <Input
          className="grow"
          placeholder="Buscar por nombre, cédula, Nº de socio (o J12 para jubilados) o afiliación…"
          prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          allowClear
        />
        <Select
          allowClear
          placeholder="Todas las categorías"
          value={filtroCategoria}
          onChange={setFiltroCategoria}
          style={{ width: 230 }}
          options={[...(porConfirmar ? [{ value: 'confirmar', label: `⚠ Categoría por confirmar (${porConfirmar})` }] : []), ...categorias.map((c) => ({ value: c.id_categoria, label: c.nombre_categoria }))]}
        />
        <Segmented
          value={filtroEstado}
          onChange={setFiltroEstado}
          options={[
            { label: 'Activos', value: 'Activo' },
            { label: 'Inactivos', value: 'Inactivo' },
            { label: 'Retirados', value: 'Retirado' },
            { label: 'Fallecidos', value: 'Fallecido' },
            { label: 'Todos', value: 'Todos' },
          ]}
        />
      </div>

      <Card className="table-card">
        <Table
          columns={columnas}
          dataSource={sociosFiltrados}
          rowKey="id_socio"
          loading={cargando}
          rowClassName={(r) => `fila-clic${r.color_listado ? ` fila-${r.color_listado}` : ''}`}
          pagination={{ pageSize: 10, showTotal: (t) => `${t} socios`, showSizeChanger: false }}
          onRow={(r) => ({ onClick: () => navigate(`/socios/${r.id_socio}`) })}
          locale={{ emptyText: <Empty description="No se encontraron socios" /> }}
        />
      </Card>

      <ImportarSociosModal
        open={modalImportar}
        onClose={() => setModalImportar(false)}
        onImportados={cargarDatos}
        categorias={categorias}
      />

      {/* Modal registro */}
      <Modal
        title={<ModalTitle icon={<UserAddOutlined />} title="Registrar nuevo socio" sub="Completa los datos de afiliación" />}
        open={modalRegistro}
        onCancel={() => { setModalReg(false); form.resetFields(); }}
        onOk={() => form.submit()}
        okText="Registrar socio"
        cancelText="Cancelar"
        confirmLoading={guardando}
        width={640}
      >
        <Form form={form} onFinish={handleSubmit} layout="vertical" style={{ marginTop: 20 }}>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="numero_socio" label="Nº de socio" extra="Se sugiere el siguiente libre. Es de la persona para siempre: no se reutiliza."
                rules={[{ required: true, message: 'Ingrese el número' }]}>
                <InputNumber min={1} max={999999} precision={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="numero_afiliacion" label="Nº de afiliación" extra="Número de afiliación del IESS (si lo tiene)"
                rules={[{ pattern: /^\d{1,20}$/, message: 'Solo números' }]}>
                <Input placeholder="1600682" maxLength={20} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="cedula" label="Cédula" rules={[{ required: true, message: 'Ingrese la cédula' }, { len: 10, message: 'Debe tener 10 dígitos' }]}>
                <Input placeholder="1312345678" maxLength={10} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="telefono" label="Celular" extra="Para escribirle por WhatsApp">
                <Input placeholder="0991234567" maxLength={10} />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="nombres_completos" label="Nombres completos" rules={[{ required: true, message: 'Ingrese los nombres' }]}>
                <Input placeholder="Juan Pérez Macías" />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="direccion" label="Dirección">
                <Input placeholder="Sector Estancia Vieja" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="correo_personal" label="Correo personal" rules={[{ type: 'email', message: 'Correo no válido' }]}>
                <Input placeholder="correo@ejemplo.com" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="fecha_nacimiento" label="Fecha de nacimiento">
                <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="genero" label="Género">
                <Select allowClear placeholder="Seleccionar" options={[{ value: 'Masculino' }, { value: 'Femenino' }]} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="lugar_nacimiento" label="Lugar de nacimiento">
                <Input placeholder="Portoviejo" maxLength={100} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="fecha_ingreso" label="Fecha de ingreso" extra="Déjala en blanco si el socio no la sabe; se completa después en su ficha.">
                <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="id_categoria_actual" label="Categoría" rules={[{ required: true, message: 'Seleccione la categoría' }]}>
                <Select
                  placeholder="Seleccionar categoría"
                  options={categorias.filter((c) => c.estado_activo !== false).map((c) => ({ value: c.id_categoria, label: `${c.nombre_categoria} (${money(c.cuota_mensual)}/mes)` }))}
                />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </Layout>
  );
}
