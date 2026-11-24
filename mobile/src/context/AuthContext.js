import { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setUnauthorizedHandler, setCambioPasswordHandler, borrarCache } from '../services/api.js';
import { quitarPush, limpiarAvisosLocales } from '../notificaciones.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    setUnauthorizedHandler(() => setUsuario(null));
    // El servidor indica que la cuenta tiene una clave temporal: marcarlo para pedir el cambio
    setCambioPasswordHandler(() => actualizarUsuario({ debe_cambiar_password: true }));
  }, []);

  useEffect(() => {
    async function cargarSesion() {
      try {
        const stored = await AsyncStorage.getItem('usuario');
        if (stored) setUsuario(JSON.parse(stored));
      } finally {
        setCargando(false);
      }
    }
    cargarSesion();
  }, []);

  async function iniciarSesion(token, datosUsuario) {
    await AsyncStorage.setItem('token', token);
    await AsyncStorage.setItem('usuario', JSON.stringify(datosUsuario));
    setUsuario(datosUsuario);
  }

  /** Actualiza datos del usuario de la sesión (por ejemplo, tras cambiar la clave temporal) */
  async function actualizarUsuario(cambios) {
    let nuevo = null;
    setUsuario((u) => (nuevo = u ? { ...u, ...cambios } : u));
    try {
      const stored = JSON.parse((await AsyncStorage.getItem('usuario')) || 'null');
      if (stored) await AsyncStorage.setItem('usuario', JSON.stringify({ ...stored, ...cambios }));
    } catch { /* sin almacenamiento */ }
    return nuevo;
  }

  async function cerrarSesion() {
    // Dejar de recibir avisos de esta cuenta en este celular (antes de borrar el token)
    await quitarPush();
    await limpiarAvisosLocales();
    await borrarCache();
    await AsyncStorage.removeItem('token');
    await AsyncStorage.removeItem('usuario');
    setUsuario(null);
  }

  return (
    <AuthContext.Provider value={{ usuario, cargando, iniciarSesion, actualizarUsuario, cerrarSesion }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
