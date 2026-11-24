import axios from 'axios';

// Dirección del servidor Laravel. Se configura con la variable VITE_API_URL
// (ver frontend/.env.example). Si no está definida, se usa el servidor local.
export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000/api').replace(/\/$/, '');

const api = axios.create({
  baseURL: API_URL,
});

// Agrega el token automáticamente a cada petición
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Si el token expira redirige al login
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('usuario');
      window.location.href = '/login';
    }
    // La cuenta tiene una clave temporal: llevar a "Mi cuenta" para crear la contraseña propia
    if (error.response?.status === 403 && error.response.data?.codigo === 'CAMBIAR_PASSWORD'
      && window.location.pathname !== '/mi-cuenta') {
      try {
        const u = JSON.parse(localStorage.getItem('usuario') || '{}');
        localStorage.setItem('usuario', JSON.stringify({ ...u, debe_cambiar_password: true }));
      } catch { /* sin almacenamiento */ }
      window.location.href = '/mi-cuenta';
    }
    return Promise.reject(error);
  }
);

export default api;
