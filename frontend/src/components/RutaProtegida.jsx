import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { rutaInicio } from '../navegacion.jsx';

export default function RutaProtegida({ children, roles }) {
  const { usuario } = useAuth();
  const location = useLocation();

  if (!usuario) return <Navigate to="/login" replace />;

  // Con una clave temporal, lo único disponible es crear la contraseña propia
  if (usuario.debe_cambiar_password && location.pathname !== '/mi-cuenta') {
    return <Navigate to="/mi-cuenta" replace />;
  }

  if (roles && !roles.includes(usuario.rol)) {
    return <Navigate to={rutaInicio(usuario.rol)} replace />;
  }

  return children;
}
