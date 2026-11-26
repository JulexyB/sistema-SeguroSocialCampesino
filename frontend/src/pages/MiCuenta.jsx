import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Form, Input, Button, Alert, message } from 'antd';
import {
  UserOutlined, LockOutlined, KeyOutlined, CheckCircleFilled, MinusCircleOutlined,
  SafetyCertificateOutlined, QuestionCircleOutlined,
} from '@ant-design/icons';
import { cambiarMiPassword } from '../services/servicios.js';
import { useAuth } from '../context/AuthContext.jsx';
import { rutaInicio } from '../navegacion.jsx';
import Layout from '../components/Layout.jsx';
import { PageHeader, Pill } from '../components/ui.jsx';
import { iniciales } from '../theme.js';

function Requisito({ ok, children }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: ok ? '#15803D' : '#64748B', fontWeight: ok ? 600 : 400 }}>
      {ok ? <CheckCircleFilled /> : <MinusCircleOutlined style={{ color: '#CBD5E1' }} />}
      {children}
    </div>
  );
}

export default function MiCuenta() {
  const navigate = useNavigate();
  const { usuario, actualizarUsuario } = useAuth();
  const [form] = Form.useForm();
  const [guardando, setGuardando] = useState(false);
  const nueva = Form.useWatch('nueva_password', form) || '';
  const confirmar = Form.useWatch('confirmar', form) || '';
  const obligatorio = !!usuario?.debe_cambiar_password;

  const requisitos = {
    largo: nueva.length >= 8,
    numero: /\d/.test(nueva),
    letra: /[a-záéíóúñ]/i.test(nueva),
    coincide: nueva.length > 0 && nueva === confirmar,
  };

  async function guardar(v) {
    setGuardando(true);
    try {
      await cambiarMiPassword({ password_actual: v.password_actual, nueva_password: v.nueva_password });
      actualizarUsuario({ debe_cambiar_password: false });
      form.resetFields();
      message.success('Tu contraseña fue actualizada');
      if (obligatorio) navigate(rutaInicio(usuario.rol), { replace: true });
    } catch (err) {
      const errores = err.response?.data?.errors;
      message.error(errores ? Object.values(errores)[0][0] : (err.response?.data?.mensaje || 'No se pudo cambiar la contraseña'));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Layout>
      <PageHeader
        eyebrow={<><UserOutlined /> Mi cuenta</>}
        title={obligatorio ? 'Crea tu nueva contraseña' : 'Mi cuenta'}
        subtitle={obligatorio ? 'Ingresaste con una clave temporal. Para continuar, crea una contraseña que solo tú conozcas.' : 'Tus datos de acceso y seguridad.'}
      />

      {obligatorio && (
        <Alert
          type="warning" showIcon style={{ marginBottom: 20, borderRadius: 12 }}
          title="Tu contraseña fue restablecida"
          description='En "Contraseña actual" escribe la clave temporal que te entregaron. Después podrás usar el sistema con normalidad.'
        />
      )}

      <div className="dash-grid">
        <Card title={<span><KeyOutlined style={{ color: '#1D4ED8', marginRight: 8 }} />Cambiar contraseña</span>}>
          <Form form={form} layout="vertical" onFinish={guardar} requiredMark={false} style={{ maxWidth: 460 }}>
            <Form.Item
              name="password_actual"
              label={obligatorio ? 'Clave temporal' : 'Contraseña actual'}
              rules={[{ required: true, message: obligatorio ? 'Escribe la clave temporal' : 'Escribe tu contraseña actual' }]}
            >
              <Input.Password prefix={<LockOutlined style={{ color: '#94A3B8' }} />} autoComplete="current-password" autoFocus />
            </Form.Item>
            <Form.Item
              name="nueva_password"
              label="Nueva contraseña"
              rules={[
                { required: true, message: 'Escribe la nueva contraseña' },
                { min: 8, message: 'Mínimo 8 caracteres' },
                { pattern: /\d/, message: 'Incluye al menos un número' },
                { pattern: /[a-záéíóúñ]/i, message: 'Incluye al menos una letra' },
              ]}
            >
              <Input.Password prefix={<KeyOutlined style={{ color: '#94A3B8' }} />} autoComplete="new-password" />
            </Form.Item>
            <Form.Item
              name="confirmar"
              label="Repite la nueva contraseña"
              dependencies={['nueva_password']}
              rules={[
                { required: true, message: 'Repite la contraseña' },
                ({ getFieldValue }) => ({
                  validator: (_, value) => (!value || getFieldValue('nueva_password') === value
                    ? Promise.resolve()
                    : Promise.reject(new Error('Las contraseñas no coinciden'))),
                }),
              ]}
            >
              <Input.Password prefix={<KeyOutlined style={{ color: '#94A3B8' }} />} autoComplete="new-password" />
            </Form.Item>

            <div style={{ display: 'grid', gap: 6, padding: 14, borderRadius: 12, background: '#F8FAFC', marginBottom: 20 }}>
              <Requisito ok={requisitos.largo}>Al menos 8 caracteres</Requisito>
              <Requisito ok={requisitos.letra}>Al menos una letra</Requisito>
              <Requisito ok={requisitos.numero}>Al menos un número</Requisito>
              <Requisito ok={requisitos.coincide}>Las dos contraseñas coinciden</Requisito>
            </div>

            <Button type="primary" htmlType="submit" icon={<SafetyCertificateOutlined />} loading={guardando} size="large">
              {obligatorio ? 'Guardar y continuar' : 'Actualizar contraseña'}
            </Button>
          </Form>
        </Card>

        <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
          <Card>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div className="ficha-avatar" style={{ width: 56, height: 56, fontSize: 18, borderRadius: 16 }}>{iniciales(usuario?.correo)}</div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis' }}>{usuario?.correo}</div>
                <div style={{ marginTop: 6 }}><Pill estado={usuario?.rol} /></div>
              </div>
            </div>
          </Card>
          <Card>
            <div style={{ display: 'flex', gap: 12 }}>
              <QuestionCircleOutlined style={{ fontSize: 20, color: '#1D4ED8', marginTop: 2 }} />
              <div style={{ fontSize: 13.5, color: '#475569', lineHeight: 1.6 }}>
                <b style={{ color: '#0F172A' }}>¿Alguien olvidó su contraseña?</b><br />
                La <b>Secretaría</b> puede generarle una <b>clave temporal</b> desde <i>Usuarios</i>. Al ingresar con ella, el sistema le pedirá crear una nueva.
                Cada restablecimiento queda registrado en la bitácora.
              </div>
            </div>
          </Card>
          <div style={{ marginTop: 12, fontSize: 13 }}>
            <a href="/privacidad" onClick={(e) => { e.preventDefault(); navigate('/privacidad'); }}>Aviso de privacidad</a>
            <span style={{ color: '#94A3B8' }}> · cómo se protegen los datos de los socios</span>
          </div>
        </div>
      </div>
    </Layout>
  );
}
