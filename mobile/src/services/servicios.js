import api from './api.js';

export const login = (correo, password) => api.post('/auth/login', { correo, password });
export const getPrivacidad = () => api.get('/privacidad');

export const getMiPerfil = () => api.get('/usuarios/mi-perfil');
export const actualizarMiPerfil = (data) => api.put('/usuarios/mi-perfil', data);
export const cambiarMiPassword = (data) => api.patch('/usuarios/mi-password', data);
export const getMiHistorial = () => api.get('/usuarios/mi-historial');

export const getMisCuotas = () => api.get('/cuotas/mis-cuotas');
export const getMisComprobantes = () => api.get('/comprobantes/mis-comprobantes');
export const getMisMultas = () => api.get('/multas/mias');
export const getMiSaldoAnterior = () => api.get('/saldos-anteriores/mio');

export const getMisNotificaciones = () => api.get('/notificaciones/mis-notificaciones');
export const marcarNotifLeida = (id) => api.patch(`/notificaciones/${id}/leida`);
export const marcarTodasLeidas = () => api.patch('/notificaciones/todas-leidas');

export const enviarMensaje = (data) => api.post('/mensajes', data);
export const getMisMensajes = () => api.get('/mensajes/mis-mensajes');
