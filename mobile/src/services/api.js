import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

// Dirección del servidor Laravel (puerto 8000).
//  - Si se define EXPO_PUBLIC_API_URL (por ejemplo en mobile/.env o al generar el APK
//    con un servidor en internet), se usa esa.
//  - En desarrollo se usa automáticamente la misma IP de la PC que muestra Expo
//    (la del código QR), así no hay que cambiarla cada vez que el router asigna otra.
const IP_RESPALDO = '192.168.90.19'; // IP de la PC en el WiFi (cámbiala si el router asigna otra)

function resolverBaseUrl() {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, '');
  // Solo sirve si Expo se abrió por IP de la red local (no en modo túnel ni emulador)
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  const esIpLocal = /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))\.?\d*\.\d+\.\d+$/.test(host || '')
    && !host.startsWith('192.168.56.'); // 192.168.56.x es el adaptador virtual de VirtualBox
  return `http://${esIpLocal ? host : IP_RESPALDO}:8000/api`;
}

export const BASE_URL = resolverBaseUrl();
console.log('[api] Servidor:', BASE_URL);
let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };
let onCambioPassword = null;
export const setCambioPasswordHandler = (fn) => { onCambioPassword = fn; };

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
});

api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ── Estado de conexión (para el aviso "Sin conexión") ───────────────────────
const oyentesConexion = new Set();
let sinConexion = false;
function marcarConexion(valor) {
  if (sinConexion === valor) return;
  sinConexion = valor;
  oyentesConexion.forEach((fn) => fn(valor));
}
export function escucharConexion(fn) {
  oyentesConexion.add(fn);
  fn(sinConexion);
  return () => oyentesConexion.delete(fn);
}

// ── Copia local de los datos (para usar la app sin internet) ────────────────
const PREFIJO_CACHE = 'cache:';
const claveCache = (config) => PREFIJO_CACHE + (config.url || '') + JSON.stringify(config.params || {});

export async function borrarCache() {
  try {
    const claves = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIJO_CACHE));
    if (claves.length) await AsyncStorage.multiRemove(claves);
  } catch { /* ignorar */ }
}

// ── Renovación automática de la sesión ──────────────────────────────────────
// El token dura 60 min; se renueva sin pedir contraseña (hasta 14 días).
// Si varias peticiones fallan a la vez, se renueva una sola vez.
let renovando = null;
async function renovarToken() {
  if (!renovando) {
    renovando = (async () => {
      const actual = await AsyncStorage.getItem('token');
      if (!actual) throw new Error('sin token');
      const { data } = await axios.post(`${BASE_URL}/auth/refresh`, null, {
        headers: { Authorization: `Bearer ${actual}` },
        timeout: 10000,
      });
      await AsyncStorage.setItem('token', data.token);
      return data.token;
    })().finally(() => { renovando = null; });
  }
  return renovando;
}

api.interceptors.response.use(
  (response) => {
    marcarConexion(false);
    if (response.config.method === 'get') {
      AsyncStorage.setItem(claveCache(response.config), JSON.stringify(response.data)).catch(() => {});
    }
    return response;
  },
  async (error) => {
    const config = error.config || {};

    // Sin respuesta del servidor: usar la última copia guardada, si existe
    if (!error.response) {
      marcarConexion(true);
      if (config.method === 'get') {
        try {
          const guardado = await AsyncStorage.getItem(claveCache(config));
          if (guardado) return { data: JSON.parse(guardado), status: 200, headers: {}, config, desdeCache: true };
        } catch { /* sin copia */ }
      }
      return Promise.reject(error);
    }
    marcarConexion(false);

    // Cuenta con clave temporal: hay que crear la contraseña propia antes de continuar
    if (error.response.status === 403 && error.response.data?.codigo === 'CAMBIAR_PASSWORD') {
      if (onCambioPassword) onCambioPassword();
      return Promise.reject(error);
    }

    // Sesión vencida: renovar y repetir la petición una vez
    const esAuth = /\/auth\/(login|refresh)/.test(config.url || '');
    if (error.response.status === 401 && !esAuth && !config._reintento) {
      try {
        const nuevo = await renovarToken();
        config._reintento = true;
        config.headers = { ...config.headers, Authorization: `Bearer ${nuevo}` };
        return api(config);
      } catch { /* no se pudo renovar: cerrar sesión */ }
    }

    if (error.response.status === 401 && !esAuth) {
      await AsyncStorage.multiRemove(['token', 'usuario']);
      await borrarCache();
      if (onUnauthorized) onUnauthorized();
    }
    return Promise.reject(error);
  }
);

export default api;
