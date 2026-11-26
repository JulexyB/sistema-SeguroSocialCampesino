import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import RutaProtegida from './components/RutaProtegida.jsx';
import Login from './pages/Login.jsx';
import Inicio from './pages/Inicio.jsx';
import Socios from './pages/Socios.jsx';
import SocioFicha from './pages/SocioFicha.jsx';
import Cuotas from './pages/Cuotas.jsx';
import Morosos from './pages/Morosos.jsx';
import Egresos from './pages/Egresos.jsx';
import Balance from './pages/Balance.jsx';
import Comprobantes from './pages/Comprobantes.jsx';
import Bitacora from './pages/Bitacora.jsx';
import MiDia from './pages/MiDia.jsx';
import MiCuenta from './pages/MiCuenta.jsx';
import Reuniones from './pages/Reuniones.jsx';
import SaldosAnteriores from './pages/SaldosAnteriores.jsx';
import Privacidad from './pages/Privacidad.jsx';
import ReunionDetalle from './pages/ReunionDetalle.jsx';
import Configuracion from './pages/Configuracion.jsx';
import Usuarios from './pages/Usuarios.jsx';
import Notificaciones from './pages/Notificaciones.jsx';

import MiPerfil from './pages/socio/MiPerfil.jsx';
import MisCuotas from './pages/socio/MisCuotas.jsx';
import MisComprobantes from './pages/socio/MisComprobantes.jsx';
import MisNotificaciones from './pages/socio/MisNotificaciones.jsx';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/privacidad" element={<Privacidad />} />

          <Route path="/inicio" element={
            <RutaProtegida roles={['Directiva']}>
              <Inicio />
            </RutaProtegida>
          } />

          <Route path="/socios" element={
            <RutaProtegida roles={['Directiva', 'Secretaria']}>
              <Socios />
            </RutaProtegida>
          } />

          <Route path="/socios/:id" element={
            <RutaProtegida roles={['Directiva', 'Secretaria']}>
              <SocioFicha />
            </RutaProtegida>
          } />

          <Route path="/cuotas" element={
            <RutaProtegida roles={['Directiva', 'Secretaria']}>
              <Cuotas />
            </RutaProtegida>
          } />

          <Route path="/morosos" element={
            <RutaProtegida roles={['Directiva', 'Secretaria']}>
              <Morosos />
            </RutaProtegida>
          } />

          <Route path="/mi-cuenta" element={
            <RutaProtegida>
              <MiCuenta />
            </RutaProtegida>
          } />

          <Route path="/egresos" element={
            <RutaProtegida roles={['Directiva', 'Secretaria']}>
              <Egresos />
            </RutaProtegida>
          } />

          <Route path="/saldos-anteriores" element={
            <RutaProtegida roles={['Directiva', 'Secretaria']}>
              <SaldosAnteriores />
            </RutaProtegida>
          } />

          <Route path="/reuniones" element={
            <RutaProtegida roles={['Directiva', 'Secretaria']}>
              <Reuniones />
            </RutaProtegida>
          } />

          <Route path="/reuniones/:id" element={
            <RutaProtegida roles={['Directiva', 'Secretaria']}>
              <ReunionDetalle />
            </RutaProtegida>
          } />

          <Route path="/mi-dia" element={
            <RutaProtegida roles={['Secretaria']}>
              <MiDia />
            </RutaProtegida>
          } />

          <Route path="/bitacora" element={
            <RutaProtegida roles={['Directiva']}>
              <Bitacora />
            </RutaProtegida>
          } />

          <Route path="/configuracion" element={
            <RutaProtegida roles={['Directiva']}>
              <Configuracion />
            </RutaProtegida>
          } />

          <Route path="/comprobantes" element={
            <RutaProtegida roles={['Directiva', 'Secretaria']}>
              <Comprobantes />
            </RutaProtegida>
          } />

          <Route path="/balance" element={
            <RutaProtegida roles={['Directiva']}>
              <Balance />
            </RutaProtegida>
          } />

          <Route path="/usuarios" element={
            <RutaProtegida roles={['Directiva', 'Secretaria']}>
              <Usuarios />
            </RutaProtegida>
          } />

          <Route path="/notificaciones" element={
            <RutaProtegida roles={['Directiva', 'Secretaria']}>
              <Notificaciones />
            </RutaProtegida>
          } />

          <Route path="/mi-perfil" element={
            <RutaProtegida roles={['Socio']}>
              <MiPerfil />
            </RutaProtegida>
          } />
          <Route path="/mis-cuotas" element={
            <RutaProtegida roles={['Socio']}>
              <MisCuotas />
            </RutaProtegida>
          } />
          <Route path="/mis-comprobantes" element={
            <RutaProtegida roles={['Socio']}>
              <MisComprobantes />
            </RutaProtegida>
          } />
          <Route path="/mis-notificaciones" element={
            <RutaProtegida roles={['Socio']}>
              <MisNotificaciones />
            </RutaProtegida>
          } />

          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
