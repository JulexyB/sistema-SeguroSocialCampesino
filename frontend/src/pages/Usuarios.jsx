import { useEffect, useState } from 'react';
import {
  Table, Button, Modal, Form, Input, Select,
  Card, message, Switch, Tooltip, Row, Col, Segmented, Empty, Alert,
} from 'antd';
import { useAuth } from '../context/AuthContext.jsx';
import {
  PlusOutlined, KeyOutlined, SafetyCertificateOutlined, SearchOutlined, CopyOutlined,
  UserAddOutlined, TeamOutlined, CheckCircleOutlined, UserDeleteOutlined,
} from '@ant-design/icons';
import {
  getUsuarios, getSociosSinUsuario, crearUsuario,
  toggleEstadoUsuario, restablecerPasswordUsuario
} from '../services/servicios.js';
import Layout from '../components/Layout.jsx';
import { PageHeader, StatCard, StatGrid, Pill, Person, ModalTitle } from '../components/ui.jsx';
import { formatFechaHora } from '../theme.js';

const { Option } = Select;

export default function Usuarios() {
  const [usuarios, setUsuarios]           = useState([]);
  const [sociosSin, setSociosSin]         = useState([]);
  const [cargando, setCargando]           = useState(true);
  const [modalCrear, setModalCrear]       = useState(false);
  const [modalPassword, setModalPassword] = useState(null);
  const [guardando, setGuardando]         = useState(false);
  const [busqueda, setBusqueda]           = useState('');
  const [filtroRol, setFiltroRol]         = useState('Todos');
  const { usuario } = useAuth();
  const esDirectiva = usuario?.rol === 'Directiva';
  const [formCrear]    = Form.useForm();
  const [claveTemporal, setClaveTemporal] = useState(null); // { correo, temporal }
  const [cambiando, setCambiando] = useState(null);         // id del usuario cuyo estado se está guardando
  const rolElegido = Form.useWatch('id_rol', formCrear);

  useEffect(() => { cargarDatos(); }, []);

  async function cargarDatos() {
    setCargando(true);
    // Cada consulta por separado: si una falla, la otra igual se muestra
    const [usersRes, sociosRes] = await Promise.allSettled([getUsuarios(), getSociosSinUsuario()]);
    if (usersRes.status === 'fulfilled') setUsuarios(usersRes.value.data);
    if (sociosRes.status === 'fulfilled') setSociosSin(sociosRes.value.data);
    if (usersRes.status === 'rejected') message.error('No se pudo actualizar la lista de usuarios. Recarga la página.');
    setCargando(false);
  }

  async function handleCrear(valores) {
    setGuardando(true);
    try {
      await crearUsuario({
        id_socio: valores.id_socio || null,
        correo:   valores.correo,
        password: valores.password,
        id_rol:   valores.id_rol,
      });
      message.success('Usuario creado correctamente');
      setModalCrear(false);
      formCrear.resetFields();
      cargarDatos();
    } catch (err) {
      const errores = err.response?.data?.errors;
      message.error(errores ? Object.values(errores)[0][0] : (err.response?.data?.mensaje || 'Error al crear usuario'));
    } finally {
      setGuardando(false);
    }
  }

  async function handleToggle(id) {
    if (cambiando) return; // evita un segundo clic mientras se guarda (lo desharía)
    setCambiando(id);
    try {
      const { data } = await toggleEstadoUsuario(id);
      // Se muestra de inmediato el estado que confirmó el servidor
      setUsuarios((lista) => lista.map((u) => (u.id_usuario === id ? { ...u, estado_activo: data.estado_activo } : u)));
      message.success(data.mensaje || (data.estado_activo ? 'Usuario activado' : 'Usuario desactivado'));
    } catch (err) {
      message.error(err.response?.data?.mensaje || 'Error al cambiar estado');
    } finally {
      setCambiando(null);
    }
  }

  async function confirmarRestablecer() {
    setGuardando(true);
    try {
      const { data } = await restablecerPasswordUsuario(modalPassword.id_usuario);
      setModalPassword(null);
      setClaveTemporal(data);
    } catch (err) {
      message.error(err.response?.data?.mensaje || 'No se pudo restablecer la contraseña');
    } finally {
      setGuardando(false);
    }
  }

  function copiarClave() {
    navigator.clipboard?.writeText(claveTemporal.temporal)
      .then(() => message.success('Clave copiada'))
      .catch(() => message.info('Selecciona la clave y cópiala manualmente'));
  }

  const activos = usuarios.filter((u) => u.estado_activo).length;
  const lista = usuarios.filter((u) =>
    (filtroRol === 'Todos' || u.nombre_rol === filtroRol) &&
    `${u.correo} ${u.nombres_completos || ''} ${u.cedula || ''}`.toLowerCase().includes(busqueda.toLowerCase())
  );

  const columnas = [
    {
      title: 'Usuario', dataIndex: 'correo', key: 'correo',
      render: (v, r) => <Person name={v} sub={r.nombres_completos ? `${r.nombres_completos} · ${r.cedula}` : 'Sin socio vinculado'} seed={r.id_usuario} />,
    },
    { title: 'Rol', dataIndex: 'nombre_rol', key: 'nombre_rol', render: (v) => <Pill estado={v} /> },
    {
      title: 'Último acceso', dataIndex: 'ultimo_acceso', key: 'ultimo_acceso', responsive: ['md'],
      render: (v) => v ? <span style={{ color: '#475569' }}>{formatFechaHora(v)}</span> : <span style={{ color: '#94A3B8' }}>Nunca</span>,
    },
    {
      title: 'Estado', key: 'estado',
      render: (_, r) => (
        <Tooltip title={!r.gestionable ? sinPermiso(r) : (r.estado_activo ? 'Clic para desactivar' : 'Clic para activar')}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Switch size="small" checked={r.estado_activo} disabled={!r.gestionable || (cambiando && cambiando !== r.id_usuario)}
              loading={cambiando === r.id_usuario} onChange={() => handleToggle(r.id_usuario)} />
            <span style={{ fontSize: 13, color: r.estado_activo ? '#15803D' : '#94A3B8', fontWeight: 600 }}>
              {r.estado_activo ? 'Activo' : 'Inactivo'}
            </span>
          </span>
        </Tooltip>
      ),
    },
    {
      title: '', key: 'acciones', align: 'right', width: 150,
      render: (_, r) => {
        const propia = r.id_usuario === usuario?.id_usuario;
        return (
          <Tooltip title={propia ? 'Es tu cuenta: cámbiala en "Mi cuenta"' : 'Generar una clave temporal si olvidó su contraseña'}>
            <Button icon={<KeyOutlined />} disabled={propia} onClick={() => setModalPassword(r)}>Restablecer</Button>
          </Tooltip>
        );
      },
    },
  ];

  function sinPermiso(r) {
    if (r.id_usuario === usuario?.id_usuario) return 'Es tu propia cuenta: cámbiala desde "Mi cuenta"';
    return 'Solo la Directiva puede modificar cuentas de Directiva o Secretaría';
  }

  const reglaConfirmar = (campo) => [
    { required: true, message: 'Confirme la contraseña' },
    ({ getFieldValue }) => ({
      validator(_, value) {
        if (!value || getFieldValue(campo) === value) return Promise.resolve();
        return Promise.reject(new Error('Las contraseñas no coinciden'));
      },
    }),
  ];

  return (
    <Layout>
      <PageHeader
        eyebrow={<><SafetyCertificateOutlined /> Administración</>}
        title="Usuarios y accesos"
        subtitle="Controla quién puede ingresar al sistema y con qué permisos."
        actions={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalCrear(true)}>
            Crear usuario
          </Button>
        }
      />

      {!esDirectiva && (
        <Alert
          type="info" showIcon style={{ marginBottom: 16, borderRadius: 12 }}
          title="Puedes crear y gestionar las cuentas de los socios para la app."
          description="Las cuentas de Directiva y Secretaría solo las puede crear o modificar la Directiva."
        />
      )}

      <StatGrid>
        <StatCard label="Usuarios registrados" value={usuarios.length} icon={<TeamOutlined />} tone="primary" loading={cargando} />
        <StatCard label="Usuarios activos" value={activos} icon={<CheckCircleOutlined />} tone="success" loading={cargando} />
        <StatCard label="Socios sin acceso" value={sociosSin.length} icon={<UserDeleteOutlined />} tone="warning" loading={cargando}
          hint="Pueden recibir una cuenta" />
      </StatGrid>

      <div className="toolbar">
        <Input
          className="grow"
          placeholder="Buscar por correo, nombre o cédula…"
          prefix={<SearchOutlined style={{ color: '#94A3B8' }} />}
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          allowClear
        />
        <Segmented value={filtroRol} onChange={setFiltroRol} options={['Todos', 'Directiva', 'Secretaria', 'Socio']} />
      </div>

      <Card className="table-card">
        <Table
          columns={columnas}
          dataSource={lista}
          rowKey="id_usuario"
          loading={cargando}
          pagination={{ pageSize: 10, showTotal: (t) => `${t} usuarios`, showSizeChanger: false }}
          locale={{ emptyText: <Empty description="No se encontraron usuarios" /> }}
        />
      </Card>

      {/* Modal crear usuario */}
      <Modal
        title={<ModalTitle icon={<UserAddOutlined />} title="Crear nuevo usuario" sub="Asigna un rol y credenciales de acceso" />}
        open={modalCrear}
        onCancel={() => { setModalCrear(false); formCrear.resetFields(); }}
        onOk={() => formCrear.submit()}
        okText="Crear usuario"
        cancelText="Cancelar"
        confirmLoading={guardando}
        width={560}
      >
        <Form form={formCrear} onFinish={handleCrear} layout="vertical" style={{ marginTop: 20 }} initialValues={esDirectiva ? undefined : { id_rol: 3 }}>
          <Form.Item name="id_rol" label="Rol del usuario" rules={[{ required: true, message: 'Seleccione un rol' }]}>
            <Select placeholder="Seleccionar rol" disabled={!esDirectiva}>
              {esDirectiva && <Option value={1}>Directiva</Option>}
              {esDirectiva && <Option value={2}>Secretaria</Option>}
              <Option value={3}>Socio</Option>
            </Select>
          </Form.Item>

          <Form.Item
            name="id_socio"
            label="Vincular a un socio"
            extra={rolElegido === 3 ? 'Obligatorio: la cuenta mostrará los datos de este socio en la app.' : 'Opcional para Directiva y Secretaría.'}
            rules={[{ required: rolElegido === 3, message: 'Seleccione el socio' }]}
          >
            <Select
              placeholder="Buscar socio…"
              showSearch
              allowClear
              filterOption={(input, option) =>
                String(option?.children ?? '').toLowerCase().includes(input.toLowerCase())
              }
            >
              {sociosSin.map((s) => (
                <Option key={s.id_socio} value={s.id_socio}>
                  {`${s.nombres_completos} — ${s.cedula}`}
                </Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item
            name="correo"
            label="Correo electrónico"
            rules={[
              { required: true, message: 'Ingrese el correo' },
              { type: 'email', message: 'Ingrese un correo válido' }
            ]}
          >
            <Input placeholder="correo@ejemplo.com" />
          </Form.Item>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="password"
                label="Contraseña"
                rules={[
                  { required: true, message: 'Ingrese la contraseña' },
                  { min: 6, message: 'Mínimo 6 caracteres' }
                ]}
              >
                <Input.Password placeholder="Mínimo 6 caracteres" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="confirmar" label="Confirmar contraseña" dependencies={['password']} rules={reglaConfirmar('password')}>
                <Input.Password placeholder="Repetir contraseña" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      {/* Confirmar restablecimiento */}
      <Modal
        title={<ModalTitle icon={<KeyOutlined />} tone="warning" title="Restablecer contraseña" sub={modalPassword?.correo} />}
        open={!!modalPassword}
        onCancel={() => setModalPassword(null)}
        onOk={confirmarRestablecer}
        okText="Generar clave temporal"
        cancelText="Cancelar"
        confirmLoading={guardando}
        width={480}
      >
        <div style={{ margin: '16px 0 4px', color: '#475569', lineHeight: 1.6 }}>
          Úsalo cuando la persona <b>olvidó su contraseña</b>. Se generará una <b>clave temporal</b>:
          <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
            <li>Su contraseña anterior deja de funcionar.</li>
            <li>Al ingresar con la clave temporal, el sistema le pedirá crear una nueva.</li>
            <li>Quedará registrado en la bitácora que tú la restableciste.</li>
          </ul>
        </div>
        {modalPassword?.nombre_rol === 'Directiva' && (
          <Alert type="warning" showIcon style={{ marginTop: 12, borderRadius: 10 }}
            title="Es una cuenta de Directiva"
            description="Entrega la clave temporal directamente a esa persona. La Directiva puede revisar en la bitácora cuándo y quién la restableció." />
        )}
      </Modal>

      {/* Clave temporal generada (se muestra una sola vez) */}
      <Modal
        title={<ModalTitle icon={<CheckCircleOutlined />} tone="success" title="Clave temporal generada" sub={claveTemporal?.correo} />}
        open={!!claveTemporal}
        onCancel={() => setClaveTemporal(null)}
        footer={<Button type="primary" onClick={() => setClaveTemporal(null)}>Listo, ya la entregué</Button>}
        width={460}
        maskClosable={false}
      >
        <div className="clave-temporal">
          <span className="num">{claveTemporal?.temporal}</span>
          <Button icon={<CopyOutlined />} onClick={copiarClave}>Copiar</Button>
        </div>
        <Alert
          type="info" showIcon style={{ borderRadius: 10 }}
          title="Entrégala personalmente o por WhatsApp"
          description="Esta clave no se volverá a mostrar. La persona debe ingresar con su correo y esta clave; luego el sistema (web o app) le pedirá crear su contraseña definitiva."
        />
      </Modal>
    </Layout>
  );
}
