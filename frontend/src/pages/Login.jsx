import logoSimbolo from '../assets/logo-simbolo.png';
import logoHorizontal from '../assets/logo-horizontal.png';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Form, Input, Button, Alert } from 'antd';
import {
  MailOutlined, LockOutlined, ArrowRightOutlined,
  CalendarOutlined, FileDoneOutlined, TeamOutlined,
} from '@ant-design/icons';
import { useAuth } from '../context/AuthContext.jsx';
import { login } from '../services/servicios.js';
import { rutaInicio } from '../navegacion.jsx';
import { useOrg, firmaOrg } from '../org.js';

const FUNCIONES = [
  { icono: <CalendarOutlined />, titulo: 'Cuotas al día', texto: 'Se generan cada mes y se marcan los atrasos.' },
  { icono: <FileDoneOutlined />, titulo: 'Recibos al instante', texto: 'Cada cobro entrega su comprobante en PDF.' },
  { icono: <TeamOutlined />, titulo: 'Reuniones y balances', texto: 'Asistencia, multas y reportes para la asamblea.' },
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

  const lugar = [org.org_sector, org.org_parroquia].filter(Boolean).join(' · ');

  return (
    <div className="acceso">
      <aside className="acceso-hero">
        <div className="hero-marca">
          <img src={logoSimbolo} alt="" />
          <div>
            <div className="nombre">{org.org_nombre}</div>
            <div className="lugar">{lugar}</div>
          </div>
        </div>

        <div className="hero-texto">
          <span className="hero-etiqueta">Sistema de gestión administrativa y financiera</span>
          <h2>Control de aportes y cobros del Seguro Social Campesino.</h2>
          <p>
            Cuotas, cobros, recibos y reuniones de los socios
            {org.org_sector ? ` del ${org.org_sector}` : ''}, en un solo lugar y al alcance de la Directiva.
          </p>
          <ul className="hero-lista">
            {FUNCIONES.map((f) => (
              <li key={f.titulo}>
                <span className="ico">{f.icono}</span>
                <div>
                  <strong>{f.titulo}</strong>
                  <span>{f.texto}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="franja-iess hero-franja"><i /><i /><i /></div>
      </aside>

      <main className="acceso-panel">
        <div className="acceso-form page-enter">
          <img className="acceso-logo" src={logoHorizontal} alt="IESS · Seguro Social Campesino" />

          <h1 className="acceso-titulo">Bienvenido(a)</h1>
          <p className="acceso-sub">Ingresa con el correo y la contraseña que te entregó la organización.</p>

          {error && (
            <Alert type="error" showIcon title={error} style={{ marginBottom: 20, borderRadius: 10 }} />
          )}

          <Form layout="vertical" onFinish={handleSubmit} requiredMark={false} size="large">
            <Form.Item
              name="correo"
              label="Correo"
              rules={[
                { required: true, message: 'Ingresa tu correo' },
                { type: 'email', message: 'Escribe el correo completo, tal como te lo entregaron' },
              ]}
            >
              <Input prefix={<MailOutlined style={{ color: '#94A3B8' }} />} placeholder="Correo asignado por la organización" autoComplete="username" autoFocus />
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
              style={{ height: 48, marginTop: 6, fontSize: 15, fontWeight: 600 }}
              iconPlacement="end"
              icon={!cargando && <ArrowRightOutlined />}
            >
              {cargando ? 'Ingresando…' : 'Ingresar'}
            </Button>
          </Form>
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
