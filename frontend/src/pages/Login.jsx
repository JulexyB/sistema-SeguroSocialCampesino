import logoSimbolo from '../assets/logo-simbolo.png';
import logoHorizontal from '../assets/logo-horizontal.png';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Form, Input, Button, Alert } from 'antd';
import {
  MailOutlined, LockOutlined, ArrowRightOutlined,
  TeamOutlined, WalletOutlined, FileProtectOutlined,
} from '@ant-design/icons';
import { useAuth } from '../context/AuthContext.jsx';
import { login } from '../services/servicios.js';
import { rutaInicio } from '../navegacion.jsx';
import { useOrg, firmaOrg } from '../org.js';

const features = [
  { icon: <TeamOutlined />, title: 'Gestión de socios', text: 'Registro, categorías y seguimiento de cada afiliado.' },
  { icon: <WalletOutlined />, title: 'Cobro de cuotas', text: 'Pagos, comprobantes y control de morosidad al instante.' },
  { icon: <FileProtectOutlined />, title: 'Transparencia', text: 'Balance de ingresos y egresos listo para exportar.' },
];

export default function Login() {
  const org = useOrg();
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const { iniciarSesion } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit({ correo, password }) {
    setError('');
    setCargando(true);
    try {
      const { data } = await login(correo, password);
      iniciarSesion(data.token, data.usuario);
      // Con clave temporal, primero debe crear su propia contraseña
      navigate(data.usuario.debe_cambiar_password ? '/mi-cuenta' : rutaInicio(data.usuario.rol));
    } catch (err) {
      setError(err.response?.data?.mensaje || 'No se pudo iniciar sesión. Verifica tus datos.');
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="login">
      {/* Panel informativo */}
      <section className="login-hero">
        <div className="grid-bg" />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="brand-mark brand-logo"><img src={logoSimbolo} alt="Seguro Social Campesino" /></div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>{org.org_nombre}</div>
            <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.6)' }}>{[org.org_sector, org.org_parroquia].filter(Boolean).join(' · ')}</div>
          </div>
        </div>

        <div style={{ position: 'relative' }}>
          <h2>La gestión de tu organización, clara y en un solo lugar.</h2>
          <p>Administra socios, cuotas, pagos y reportes financieros con una plataforma pensada para la directiva y la secretaría.</p>
          <div style={{ display: 'grid', gap: 10, marginTop: 32, maxWidth: 460 }}>
            {features.map((f) => (
              <div key={f.title} className="login-feat">
                <span className="ico">{f.icon}</span>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{f.title}</div>
                  <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.62)' }}>{f.text}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ position: 'relative', fontSize: 12, color: 'rgba(255,255,255,0.45)' }}>
          © {new Date().getFullYear()} {firmaOrg(org)}
        </div>
      </section>

      {/* Formulario */}
      <section className="login-panel">
        <div className="login-form page-enter">
          <img src={logoHorizontal} alt="IESS · Seguro Social Campesino" style={{ width: 260, maxWidth: '100%', height: 'auto', display: 'block', marginBottom: 28 }} />
          <h1 style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em', margin: 0 }}>Bienvenido de nuevo</h1>
          <p style={{ color: '#64748B', margin: '8px 0 28px', fontSize: 14.5 }}>
            Ingresa con tu correo institucional para continuar.
          </p>

          {error && (
            <Alert type="error" showIcon title={error} style={{ marginBottom: 20, borderRadius: 12 }} />
          )}

          <Form layout="vertical" onFinish={handleSubmit} requiredMark={false} size="large">
            <Form.Item
              name="correo"
              label="Correo electrónico"
              rules={[
                { required: true, message: 'Ingresa tu correo' },
                { type: 'email', message: 'Correo no válido' },
              ]}
            >
              <Input prefix={<MailOutlined style={{ color: '#94A3B8' }} />} placeholder="correo@ejemplo.com" autoComplete="email" autoFocus />
            </Form.Item>

            <Form.Item
              name="password"
              label="Contraseña"
              rules={[{ required: true, message: 'Ingresa tu contraseña' }]}
            >
              <Input.Password prefix={<LockOutlined style={{ color: '#94A3B8' }} />} placeholder="••••••••" autoComplete="current-password" />
            </Form.Item>

            <Button
              type="primary"
              htmlType="submit"
              block
              loading={cargando}
              style={{ height: 50, marginTop: 8, fontSize: 15 }}
              iconPlacement="end"
              icon={!cargando && <ArrowRightOutlined />}
            >
              {cargando ? 'Ingresando…' : 'Ingresar al sistema'}
            </Button>
          </Form>

          <div style={{ marginTop: 28, padding: 14, borderRadius: 12, background: '#F8FAFC', border: '1px solid #EEF1F6', fontSize: 12.5, color: '#64748B' }}>
            ¿Olvidaste tu contraseña? Comunícate con la secretaría de la organización para restablecerla.
          </div>
          <div style={{ marginTop: 16, textAlign: 'center', fontSize: 12.5 }}>
            <a href="/privacidad" onClick={(e) => { e.preventDefault(); navigate('/privacidad'); }}>Aviso de privacidad</a>
          </div>
        </div>
      </section>
    </div>
  );
}
