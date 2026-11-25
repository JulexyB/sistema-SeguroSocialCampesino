import {
  AppstoreOutlined, TeamOutlined, WalletOutlined, WarningOutlined,
  FallOutlined, BarChartOutlined, UserOutlined, SafetyCertificateOutlined,
  BellOutlined, FileTextOutlined, AlertOutlined, InfoCircleOutlined, ClockCircleOutlined,
  HistoryOutlined, SettingOutlined, CalendarOutlined, ScheduleOutlined, BookOutlined,
} from '@ant-design/icons';

// Rutas del menú lateral, agrupadas por sección y filtradas por rol
export const RUTAS = {
  '/inicio':             { label: 'Panel de control', icon: <AppstoreOutlined />, roles: ['Directiva'], grupo: 'Principal' },
  '/mi-dia':             { label: 'Mi día', icon: <CalendarOutlined />, roles: ['Secretaria'], grupo: 'Principal' },
  '/socios':             { label: 'Socios', icon: <TeamOutlined />, roles: ['Directiva', 'Secretaria'], grupo: 'Gestión' },
  '/cuotas':             { label: 'Cuotas', icon: <WalletOutlined />, roles: ['Directiva', 'Secretaria'], grupo: 'Gestión' },
  '/morosos':            { label: 'Morosos', icon: <WarningOutlined />, roles: ['Directiva', 'Secretaria'], grupo: 'Gestión' },
  '/reuniones':          { label: 'Reuniones', icon: <ScheduleOutlined />, roles: ['Directiva', 'Secretaria'], grupo: 'Gestión' },
  '/notificaciones':     { label: 'Notificaciones', icon: <BellOutlined />, roles: ['Directiva', 'Secretaria'], grupo: 'Gestión' },
  '/comprobantes':       { label: 'Comprobantes', icon: <FileTextOutlined />, roles: ['Directiva', 'Secretaria'], grupo: 'Finanzas' },
  '/saldos-anteriores':  { label: 'Saldos anteriores', icon: <BookOutlined />, roles: ['Directiva', 'Secretaria'], grupo: 'Finanzas' },
  '/egresos':            { label: 'Egresos', icon: <FallOutlined />, roles: ['Directiva', 'Secretaria'], grupo: 'Finanzas' },
  '/balance':            { label: 'Balance', icon: <BarChartOutlined />, roles: ['Directiva'], grupo: 'Finanzas' },
  '/usuarios':           { label: 'Usuarios', icon: <SafetyCertificateOutlined />, roles: ['Directiva', 'Secretaria'], grupo: 'Administración' },
  '/bitacora':           { label: 'Bitácora', icon: <HistoryOutlined />, roles: ['Directiva'], grupo: 'Administración' },
  '/configuracion':      { label: 'Configuración', icon: <SettingOutlined />, roles: ['Directiva'], grupo: 'Administración' },
  '/mi-perfil':          { label: 'Mi perfil', icon: <UserOutlined />, roles: ['Socio'], grupo: 'Mi cuenta' },
  '/mis-cuotas':         { label: 'Mis cuotas', icon: <WalletOutlined />, roles: ['Socio'], grupo: 'Mi cuenta' },
  '/mis-comprobantes':   { label: 'Mis comprobantes', icon: <FileTextOutlined />, roles: ['Socio'], grupo: 'Mi cuenta' },
  '/mis-notificaciones': { label: 'Notificaciones', icon: <BellOutlined />, roles: ['Socio'], grupo: 'Mi cuenta' },
};

// Página de inicio según el rol del usuario
export function rutaInicio(rol) {
  if (rol === 'Socio') return '/mi-perfil';
  if (rol === 'Secretaria') return '/mi-dia';
  return '/inicio';
}

// Apariencia de cada tipo de notificación
export const tipoNotif = {
  Recordatorio: { tone: 'primary', icon: <ClockCircleOutlined /> },
  Mora:         { tone: 'danger', icon: <AlertOutlined /> },
  Informacion:  { tone: 'success', icon: <InfoCircleOutlined /> },
};
