import logoSimbolo from '../assets/logo-simbolo.png';
import logoHorizontal from '../assets/logo-horizontal.png';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Form, Input, Button, Alert } from 'antd';
import { MailOutlined, LockOutlined, ArrowRightOutlined } from '@ant-design/icons';
import { useAuth } from '../context/AuthContext.jsx';
import { login } from '../services/servicios.js';
import { rutaInicio } from '../navegacion.jsx';
import { useOrg, firmaOrg } from '../org.js';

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

  const lugar = [org.org_sector, org.org_parroquia].filter(Boolean).join(' · ');

  return (
    <div className="acceso">
      <div className="acceso-banda">
        <header className="acceso-barra">
          <div className="marca">
            <img src={logoSimbolo} alt="" />
            <div>
              <div className="nombre">{org.org_nombre}</div>
              <div className="lugar">{lugar}</div>
            </div>
          </div>
          <div className="sistema">Sistema de gestión administrativa y financiera</div>
        </header>
      </div>

      <main className="acceso-centro">
        <div className="acceso-tarjeta page-enter">
          <div className="franja-iess"><i /><i /><i /></div>
          <div className="acceso-contenido">
            <img className="acceso-logo" src={logoHorizontal} alt="IESS · Seguro Social Campesino" />
            {org.org_sector && <div className="acceso-sector">{org.org_sector}</div>}

            <h1 className="acceso-titulo">Iniciar sesión</h1>
            <p className="acceso-sub">Ingresa con tu correo y contraseña.</p>

          {error && (
            <Alert type="error" showIcon title={error} style={{ marginBottom: 20, borderRadius: 10 }} />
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
              style={{ height: 46, marginTop: 4, fontSize: 15 }}
              iconPlacement="end"
              icon={!cargando && <ArrowRightOutlined />}
            >
              {cargando ? 'Ingresando…' : 'Ingresar'}
            </Button>
          </Form>

            <div className="acceso-ayuda">
              ¿Olvidaste tu contraseña? Comunícate con la secretaría de la organización para restablecerla.
            </div>
          </div>
        </div>

        <footer className="acceso-pie">
          <span>© {new Date().getFullYear()} {firmaOrg(org)}</span>
          <span className="sep">·</span>
          <a href="/privacidad" onClick={(e) => { e.preventDefault(); navigate('/privacidad'); }}>Aviso de privacidad</a>
        </footer>
      </main>
    </div>
  );
}
