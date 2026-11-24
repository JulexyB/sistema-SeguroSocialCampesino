import { useEffect, useState } from 'react';
import { Drawer, Grid, Dropdown, Button } from 'antd';
import { MenuOutlined, LogoutOutlined, DownOutlined, UserOutlined, SearchOutlined, KeyOutlined } from '@ant-design/icons';
import BuscadorGlobal from './BuscadorGlobal.jsx';
import { useLocation, useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar.jsx';
import { RUTAS } from '../navegacion.jsx';
import NotificacionesBell from './NotificacionesBell.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { iniciales } from '../theme.js';

const { useBreakpoint } = Grid;

function leerColapsado() {
  try { return localStorage.getItem('sidebar_colapsado') === '1'; } catch { return false; }
}

function saludo() {
  const h = new Date().getHours();
  if (h < 12) return 'Buenos días';
  if (h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

export default function Layout({ children }) {
  const { usuario, cerrarSesion } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const screens = useBreakpoint();
  const esMovil = !screens.lg;

  const [collapsed, setCollapsed] = useState(leerColapsado);
  const [drawer, setDrawer] = useState(false);
  const [buscador, setBuscador] = useState(false);
  const esPersonal = usuario?.rol === 'Directiva' || usuario?.rol === 'Secretaria';

  // Atajo Ctrl + K (o ⌘ + K) para el buscador global
  useEffect(() => {
    if (!esPersonal) return;
    const tecla = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setBuscador(true); }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [esPersonal]);

  function toggle() {
    setCollapsed((c) => {
      try { localStorage.setItem('sidebar_colapsado', c ? '0' : '1'); } catch { /* sin almacenamiento */ }
      return !c;
    });
  }

  const ancho = collapsed ? 84 : 264;
  const ruta = RUTAS[location.pathname]
    || (location.pathname.startsWith('/socios/') ? { label: 'Ficha del socio' }
      : location.pathname.startsWith('/reuniones/') ? { label: 'Asistencia de la reunión' } : null);
  const fecha = new Date().toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long' });

  const menuUsuario = {
    items: [
      {
        key: 'info',
        disabled: true,
        label: (
          <div style={{ padding: '4px 0', cursor: 'default' }}>
            <div style={{ fontWeight: 600, color: '#0F172A' }}>{usuario?.correo}</div>
            <div style={{ fontSize: 12, color: '#64748B' }}>Rol: {usuario?.rol}</div>
          </div>
        ),
      },
      { type: 'divider' },
      usuario?.rol === 'Socio' && { key: 'perfil', icon: <UserOutlined />, label: 'Mi perfil' },
      { key: 'cuenta', icon: <KeyOutlined />, label: 'Mi cuenta y contraseña' },
      { key: 'salir', icon: <LogoutOutlined />, label: 'Cerrar sesión', danger: true },
    ].filter(Boolean),
    onClick: ({ key }) => {
      if (key === 'salir') { cerrarSesion(); navigate('/login'); }
      if (key === 'perfil') navigate('/mi-perfil');
      if (key === 'cuenta') navigate('/mi-cuenta');
    },
  };

  return (
    <div className="app-shell">
      {esMovil ? (
        <Drawer
          open={drawer}
          onClose={() => setDrawer(false)}
          placement="left"
          size={280}
          closable={false}
          styles={{ body: { padding: 0 }, section: { background: '#0A2540' } }}
        >
          <Sidebar collapsed={false} width="100%" showToggle={false} onNavigate={() => setDrawer(false)} />
        </Drawer>
      ) : (
        <Sidebar collapsed={collapsed} onToggle={toggle} width={ancho} />
      )}

      <div className="app-main" style={{ marginLeft: esMovil ? 0 : ancho }}>
        <header className="app-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            {esMovil && (
              <Button type="text" icon={<MenuOutlined />} onClick={() => setDrawer(true)} aria-label="Abrir menú" />
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12, color: '#64748B', textTransform: 'capitalize', whiteSpace: 'nowrap' }}>
                {saludo()} · {fecha}
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {ruta?.label || 'SSC Estancia Vieja'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {esPersonal && (
              <button type="button" className="buscador-btn" onClick={() => setBuscador(true)} aria-label="Buscar">
                <SearchOutlined />
                <span className="txt">Buscar socio, recibo…</span>
                <kbd>Ctrl K</kbd>
              </button>
            )}
            <NotificacionesBell />
            <Dropdown menu={menuUsuario} trigger={['click']} placement="bottomRight">
              <button type="button" style={styles.userBtn}>
                <span style={styles.avatar}>{iniciales(usuario?.correo)}</span>
                {screens.md && (
                  <span style={{ textAlign: 'left', lineHeight: 1.2 }}>
                    <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#0F172A', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {usuario?.correo}
                    </span>
                    <span style={{ display: 'block', fontSize: 11.5, color: '#64748B' }}>{usuario?.rol}</span>
                  </span>
                )}
                <DownOutlined style={{ fontSize: 10, color: '#94A3B8' }} />
              </button>
            </Dropdown>
          </div>
        </header>

        <main className="app-content page-enter" key={location.pathname}>
          {children}
        </main>
      </div>
      {esPersonal && <BuscadorGlobal open={buscador} onClose={() => setBuscador(false)} />}
    </div>
  );
}

const styles = {
  userBtn: {
    display: 'flex', alignItems: 'center', gap: 10,
    padding: '5px 10px 5px 5px', borderRadius: 12,
    border: '1px solid #E6EAF1', background: '#fff', cursor: 'pointer',
  },
  avatar: {
    width: 32, height: 32, borderRadius: 9,
    display: 'grid', placeItems: 'center',
    background: 'linear-gradient(135deg, #3B82F6, #1D4ED8)', color: '#fff',
    fontWeight: 700, fontSize: 12,
  },
};
