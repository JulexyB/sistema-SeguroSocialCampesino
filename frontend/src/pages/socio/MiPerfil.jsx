import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, Button, Modal, Form, Input, message, Skeleton, Empty } from 'antd';
import {
  EditOutlined, LockOutlined, CalendarOutlined, TagOutlined,
  WalletOutlined, IdcardOutlined, UserOutlined,
} from '@ant-design/icons';
import {
  getMiPerfil, actualizarMiPerfil, cambiarMiPassword,
  getMiHistorialCategorias
} from '../../services/servicios.js';
import Layout from '../../components/Layout.jsx';
import { StatCard, StatGrid, Pill, ModalTitle, InfoItem } from '../../components/ui.jsx';
import { money, formatFecha, iniciales } from '../../theme.js';

export default function MiPerfil() {
  const [socio, setSocio]         = useState(null);
  const [historial, setHistorial] = useState([]);
  const [cargando, setCargando]   = useState(true);
  const [modalEditar, setModalEditar]     = useState(false);
  const [modalPassword, setModalPassword] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [formEditar]   = Form.useForm();
  const [formPassword] = Form.useForm();

  useEffect(() => { cargar(); }, []);

  async function cargar() {
    setCargando(true);
    try {
      const [socioRes, histRes] = await Promise.all([
        getMiPerfil(),
        getMiHistorialCategorias(),
      ]);
      setSocio(socioRes.data);
      setHistorial(histRes.data);
      formEditar.setFieldsValue({
        telefono:        socioRes.data.telefono || '',
        direccion:       socioRes.data.direccion || '',
        correo_personal: socioRes.data.correo_personal || '',
      });
    } finally {
      setCargando(false);
    }
  }

  async function handleEditar(valores) {
    setGuardando(true);
    try {
      await actualizarMiPerfil(valores);
      message.success('Perfil actualizado correctamente');
      setModalEditar(false);
      cargar();
    } catch (err) {
      message.error(err.response?.data?.mensaje || 'Error al actualizar');
    } finally {
      setGuardando(false);
    }
  }

  async function handlePassword(valores) {
    setGuardando(true);
    try {
      await cambiarMiPassword(valores);
      message.success('Contraseña actualizada correctamente');
      setModalPassword(false);
      formPassword.resetFields();
    } catch (err) {
      message.error(err.response?.data?.mensaje || 'Error al cambiar contraseña');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Layout>
      {/* Tarjeta de bienvenida */}
      <div style={styles.hero}>
        <div style={styles.heroDeco} />
        {cargando ? <Skeleton active avatar paragraph={{ rows: 1 }} /> : (
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
            <div style={styles.heroAvatar}>{iniciales(socio?.nombres_completos)}</div>
            <div style={{ flex: 1, minWidth: 220 }}>
              <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.7)' }}>Hola,</div>
              <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>{socio?.nombres_completos}</div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                <span style={styles.heroChip}><IdcardOutlined /> C.I. {socio?.cedula}</span>
                <span style={styles.heroChip}><span style={{ width: 7, height: 7, borderRadius: 4, background: socio?.estado_actividad === 'Activo' ? '#4ADE80' : '#FBBF24' }} /> {socio?.estado_actividad}</span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button icon={<EditOutlined />} onClick={() => setModalEditar(true)} style={styles.heroBtn}>Editar datos</Button>
              <Button icon={<LockOutlined />} onClick={() => setModalPassword(true)} style={styles.heroBtnGhost}>Contraseña</Button>
            </div>
          </div>
        )}
      </div>

      <StatGrid>
        <StatCard label="Categoría actual" value={socio?.nombre_categoria || '—'} icon={<TagOutlined />} tone="primary" loading={cargando} />
        <StatCard label="Cuota mensual" value={socio ? money(socio.cuota_mensual) : '—'} icon={<WalletOutlined />} tone="success" loading={cargando} />
        <StatCard label="Miembro desde" value={socio ? formatFecha(socio.fecha_ingreso) : '—'} icon={<CalendarOutlined />} tone="violet" loading={cargando} />
      </StatGrid>

      <div className="dash-grid">
        <Card title={<span><UserOutlined style={{ marginRight: 8, color: '#1D4ED8' }} />Datos personales</span>} loading={cargando}
          extra={<Button type="link" icon={<EditOutlined />} onClick={() => setModalEditar(true)}>Editar</Button>}>
          {socio && (
            <div className="info-grid">
              <InfoItem label="Nombre completo">{socio.nombres_completos}</InfoItem>
              <InfoItem label="Cédula">{socio.cedula}</InfoItem>
              <InfoItem label="Teléfono">{socio.telefono}</InfoItem>
              <InfoItem label="Correo personal">{socio.correo_personal}</InfoItem>
              <InfoItem label="Dirección">{socio.direccion}</InfoItem>
              <InfoItem label="Fecha de nacimiento">{socio.fecha_nacimiento && formatFecha(socio.fecha_nacimiento)}</InfoItem>
              <InfoItem label="Género">{socio.genero}</InfoItem>
              <InfoItem label="Lugar de nacimiento">{socio.lugar_nacimiento}</InfoItem>
            </div>
          )}
        </Card>

        <Card title={<span><TagOutlined style={{ marginRight: 8, color: '#1D4ED8' }} />Historial de categorías</span>} loading={cargando}>
          {historial.length === 0
            ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Sin historial de cambios" />
            : (
              <div style={{ position: 'relative', paddingLeft: 22 }}>
                <div style={{ position: 'absolute', left: 6, top: 6, bottom: 6, width: 2, background: '#E6EAF1', borderRadius: 2 }} />
                {historial.map((h, i) => (
                  <div key={i} style={{ position: 'relative', paddingBottom: i === historial.length - 1 ? 0 : 18 }}>
                    <span style={{
                      position: 'absolute', left: -21, top: 4, width: 12, height: 12, borderRadius: 6,
                      background: h.fecha_fin ? '#CBD5E1' : '#1D4ED8', boxShadow: '0 0 0 4px #fff',
                    }} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                      <span style={{ fontWeight: 700 }}>{h.nombre_categoria}</span>
                      <Pill tone={h.fecha_fin ? 'neutral' : 'primary'} dot={false}>{money(h.cuota_mensual)}/mes</Pill>
                    </div>
                    <div style={{ fontSize: 12.5, color: '#64748B', marginTop: 2 }}>
                      {formatFecha(h.fecha_inicio)} — {h.fecha_fin ? formatFecha(h.fecha_fin) : 'Actualidad'}
                    </div>
                    {h.motivo_cambio && <div style={{ fontSize: 12.5, color: '#475569', marginTop: 4 }}>{h.motivo_cambio}</div>}
                  </div>
                ))}
              </div>
            )}
        </Card>
      </div>

      {/* Modal editar */}
      <Modal
        title={<ModalTitle icon={<EditOutlined />} title="Editar mis datos" sub="Mantén tu información de contacto al día" />}
        open={modalEditar}
        onCancel={() => setModalEditar(false)}
        onOk={() => formEditar.submit()}
        okText="Guardar cambios"
        cancelText="Cancelar"
        confirmLoading={guardando}
      >
        <Form form={formEditar} onFinish={handleEditar} layout="vertical" style={{ marginTop: 20 }}>
          <Form.Item name="telefono" label="Teléfono">
            <Input placeholder="0991234567" />
          </Form.Item>
          <Form.Item name="correo_personal" label="Correo personal">
            <Input type="email" placeholder="correo@ejemplo.com" />
          </Form.Item>
          <Form.Item name="direccion" label="Dirección">
            <Input placeholder="Sector Estancia Vieja" />
          </Form.Item>
        </Form>
      </Modal>

      {/* Modal contraseña */}
      <Modal
        title={<ModalTitle icon={<LockOutlined />} tone="warning" title="Cambiar contraseña" />}
        open={modalPassword}
        onCancel={() => { setModalPassword(false); formPassword.resetFields(); }}
        onOk={() => formPassword.submit()}
        okText="Actualizar"
        cancelText="Cancelar"
        confirmLoading={guardando}
        width={440}
      >
        <Form form={formPassword} onFinish={handlePassword} layout="vertical" style={{ marginTop: 20 }}>
          <Form.Item name="password_actual" label="Contraseña actual" rules={[{ required: true, message: 'Ingrese su contraseña actual' }]}>
            <Input.Password />
          </Form.Item>
          <Form.Item name="nueva_password" label="Nueva contraseña" rules={[{ required: true, message: 'Ingrese la nueva contraseña' }, { min: 8, message: 'Mínimo 8 caracteres' }, { pattern: /\d/, message: 'Incluye al menos un número' }, { pattern: /[a-záéíóúñ]/i, message: 'Incluye al menos una letra' }]}>
            <Input.Password />
          </Form.Item>
          <Form.Item
            name="confirmar"
            label="Confirmar nueva contraseña"
            dependencies={['nueva_password']}
            rules={[
              { required: true, message: 'Confirme la contraseña' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('nueva_password') === value) return Promise.resolve();
                  return Promise.reject(new Error('Las contraseñas no coinciden'));
                },
              }),
            ]}
          >
            <Input.Password />
          </Form.Item>
        </Form>
      </Modal>

      <div style={{ marginTop: 16, textAlign: 'center', fontSize: 13 }}>
        <Link to="/privacidad">Aviso de privacidad</Link>
        <span style={{ color: '#94A3B8' }}> · qué datos tuyos guardamos y cuáles son tus derechos</span>
      </div>
    </Layout>
  );
}

const styles = {
  hero: {
    position: 'relative', overflow: 'hidden', color: '#fff',
    padding: '26px 28px', borderRadius: 20, marginBottom: 24,
    background: 'radial-gradient(80% 120% at 100% 0%, rgba(96,165,250,0.45), transparent 60%), linear-gradient(135deg, #1D4ED8 0%, #0A2540 100%)',
    boxShadow: '0 14px 30px -14px rgba(10,37,64,0.5)',
  },
  heroDeco: { position: 'absolute', right: -60, bottom: -90, width: 240, height: 240, borderRadius: '50%', background: 'rgba(255,255,255,0.06)' },
  heroAvatar: {
    width: 68, height: 68, borderRadius: 20, display: 'grid', placeItems: 'center',
    fontSize: 22, fontWeight: 800, background: 'rgba(255,255,255,0.16)', border: '1px solid rgba(255,255,255,0.25)',
  },
  heroChip: {
    display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600,
    padding: '4px 10px', borderRadius: 999, background: 'rgba(255,255,255,0.12)',
  },
  heroBtn: { background: '#fff', color: '#0A2540', border: 'none' },
  heroBtnGhost: { background: 'rgba(255,255,255,0.12)', color: '#fff', border: '1px solid rgba(255,255,255,0.25)' },
};
