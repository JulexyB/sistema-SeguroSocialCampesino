import { createContext, useContext, useState } from 'react';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(() => {
    const stored = localStorage.getItem('usuario');
    return stored ? JSON.parse(stored) : null;
  });

  function iniciarSesion(token, datosUsuario) {
    localStorage.setItem('token', token);
    localStorage.setItem('usuario', JSON.stringify(datosUsuario));
    setUsuario(datosUsuario);
  }

  /** Actualiza datos del usuario de la sesión (por ejemplo, tras cambiar la clave temporal) */
  function actualizarUsuario(cambios) {
    setUsuario((u) => {
      const nuevo = { ...u, ...cambios };
      localStorage.setItem('usuario', JSON.stringify(nuevo));
      return nuevo;
    });
  }

  function cerrarSesion() {
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');
    setUsuario(null);
  }

  function tieneRol(...roles) {
    return roles.includes(usuario?.rol);
  }

  return (
    <AuthContext.Provider value={{ usuario, iniciarSesion, actualizarUsuario, cerrarSesion, tieneRol }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
