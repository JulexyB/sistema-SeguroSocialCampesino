import logoSimbolo from '../assets/logo-simbolo.png';
import { Menu, Tooltip } from 'antd';
import { LogoutOutlined, MenuFoldOutlined, MenuUnfoldOutlined } from '@ant-design/icons';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { iniciales } from '../theme.js';
import { RUTAS } from '../navegacion.jsx';
import { useOrg } from '../org.js';

export default function Sidebar({ collapsed, onToggle, onNavigate, width, showToggle = true }) {
  const { usuario, cerrarSesion } = useAuth();
  const org = useOrg();
  const navigate = useNavigate();
  const location = useLocation();

  function handleLogout() {
    cerrarSesion();
    navigate('/login');
  }

  // Agrupar rutas visibles por sección
  const grupos = {};
  Object.entries(RUTAS).forEach(([key, r]) => {
    if (!r.roles.includes(usuario?.rol)) return;
    (grupos[r.grupo] ||= []).push({ key, icon: r.icon, label: r.label });
  });
  const items = Object.entries(grupos).map(([grupo, children]) =>
    collapsed
      ? { type: 'group', key: grupo, label: null, children }
      : { type: 'group', key: grupo, label: <span style={styles.groupLabel}>{grupo}</span>, children }
  );

  return (
    <aside className="app-sidebar" style={{ width }}>
      {/* Marca */}
      <div style={{ ...styles.brandRow, justifyContent: collapsed ? 'center' : 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          <div className="brand-mark brand-logo"><img src={logoSimbolo} alt="Seguro Social Campesino" /></div>
          {!collapsed && (
            <div style={{ minWidth: 0 }}>
              <div style={styles.brandTitle}>{org.org_nombre}</div>
              <div style={styles.brandSub}>{org.org_sector}</div>
            </div>
          )}
        </div>
      </div>

      {/* Menú */}
      <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', margin: '0 -4px', padding: '0 4px' }}>
        <Menu
          mode="inline"
          theme="dark"
          selectedKeys={[location.pathname.replace(/^\/(socios|reuniones)\/.+$/, '/$1')]}
          onClick={({ key }) => { navigate(key); onNavigate?.(); }}
          items={items}
          inlineCollapsed={collapsed}
          style={{ background: 'transparent', border: 'none' }}
        />
      </div>

      {/* Usuario + salir */}
      <div style={styles.footer}>
        {!collapsed ? (
          <div style={styles.userCard}>
            <div style={styles.userAvatar}>{iniciales(usuario?.correo)}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={styles.userEmail} title={usuario?.correo}>{usuario?.correo}</div>
              <div style={styles.userRol}>{usuario?.rol}</div>
            </div>
            <Tooltip title="Cerrar sesión">
              <button type="button" onClick={handleLogout} style={styles.iconBtn} aria-label="Cerrar sesión">
                <LogoutOutlined />
              </button>
            </Tooltip>
          </div>
        ) : (
          <Tooltip title="Cerrar sesión" placement="right">
            <button type="button" onClick={handleLogout} style={{ ...styles.iconBtn, margin: '0 auto', display: 'grid' }} aria-label="Cerrar sesión">
              <LogoutOutlined />
            </button>
          </Tooltip>
        )}

        {showToggle && (
          <button type="button" onClick={onToggle} style={styles.collapseBtn}>
            {collapsed ? <MenuUnfoldOutlined /> : <><MenuFoldOutlined /> <span>Contraer menú</span></>}
          </button>
        )}
      </div>
    </aside>
  );
}

const styles = {
  brandRow: {
    display: 'flex', alignItems: 'center', gap: 8,
    padding: '2px 4px 18px', marginBottom: 10,
    borderBottom: '1px solid rgba(255,255,255,0.08)',
  },
  brandTitle: { color: '#fff', fontWeight: 700, fontSize: 14, lineHeight: 1.25, whiteSpace: 'nowrap' },
  brandSub: { color: '#7F93AE', fontSize: 12, marginTop: 2 },
  groupLabel: {
    color: '#5F7591', fontSize: 11, fontWeight: 700,
    letterSpacing: '0.08em', textTransform: 'uppercase',
  },
  footer: { borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 14, marginTop: 10, display: 'flex', flexDirection: 'column', gap: 10 },
  userCard: {
    display: 'flex', alignItems: 'center', gap: 10,
    padding: 10, borderRadius: 12,
    background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)',
  },
  userAvatar: {
    width: 34, height: 34, borderRadius: 10, flexShrink: 0,
    display: 'grid', placeItems: 'center',
    background: 'rgba(96,165,250,0.2)', color: '#BFDBFE', fontWeight: 700, fontSize: 13,
  },
  userEmail: { color: '#E2E8F0', fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  userRol: { color: '#60A5FA', fontSize: 11.5, fontWeight: 600, marginTop: 1 },
  iconBtn: {
    width: 34, height: 34, borderRadius: 10, border: 'none', cursor: 'pointer',
    background: 'transparent', color: '#94A3B8', fontSize: 15,
    placeItems: 'center',
  },
  collapseBtn: {
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
    height: 34, border: 'none', borderRadius: 10, cursor: 'pointer',
    background: 'transparent', color: '#7F93AE', fontSize: 13, fontWeight: 500,
  },
};
