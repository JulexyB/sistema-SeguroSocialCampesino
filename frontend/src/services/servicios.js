import api from './api.js';

export const getPrivacidad = () => api.get('/privacidad');

// ── Auth ──────────────────────────────────────────────────────────────────
export const login = (correo, password) =>
  api.post('/auth/login', { correo, password });

// ── Socios ────────────────────────────────────────────────────────────────
export const getSocios = (params) => api.get('/socios', { params });
export const getSocio = (id) => api.get(`/socios/${id}`);
export const crearSocio = (data) => api.post('/socios', data);
export const getSiguienteNumeroSocio = () => api.get('/socios/siguiente-numero');
export const actualizarSocio = (id, data) => api.put(`/socios/${id}`, data);
export const getSociosPorCategoria = () => api.get('/socios/por-categoria');
export const cambiarCategoria = (id, data) => api.patch(`/socios/${id}/categoria`, data);
export const confirmarCategoria = (id, id_categoria) => api.patch(`/socios/${id}/confirmar-categoria`, { id_categoria });
export const importarSocios = (formData) => api.post('/socios/importar', formData);
export const descargarPlantillaSocios = () => api.get('/socios/plantilla', { responseType: 'blob' });

// ── Períodos ──────────────────────────────────────────────────────────────
export const getPeriodos = () => api.get('/cuotas');
export const crearPeriodo = (data) => api.post('/cuotas', data);

// ── Cuotas ────────────────────────────────────────────────────────────────
export const getCuotasPeriodo = (id, params) =>
  api.get(`/cuotas/${id}/cuotas`, { params });
export const generarCuotas = (id) => api.post(`/cuotas/${id}/generar`);
export const pagarCuota = (id, data) => api.post(`/cuotas/pagar/${id}`, data);
export const pagarVariasCuotas = (data) => api.post('/cuotas/pagar-varias', data);

// ── Comprobantes ──────────────────────────────────────────────────────────
export const getComprobantes = (params) => api.get('/comprobantes', { params });
export const anularComprobante = (id, motivo) => api.post(`/comprobantes/${id}/anular`, { motivo });
export const abrirCierreCaja = (fecha) => {
  const q = new URLSearchParams({ token: localStorage.getItem('token') || '', fecha });
  window.open(`${api.defaults.baseURL}/comprobantes/cierre-caja?${q}`, '_blank');
};
export const getFichaSocio = (id) => api.get(`/socios/${id}/ficha`);

// ── Reuniones y multas ───────────────────────────────────────────────────
export const getReuniones = () => api.get('/reuniones');
export const crearReunion = (data) => api.post('/reuniones', data);
export const getReunion = (id) => api.get(`/reuniones/${id}`);
export const guardarAsistencia = (id, asistencias) => api.put(`/reuniones/${id}/asistencia`, { asistencias });
export const cerrarReunion = (id) => api.post(`/reuniones/${id}/cerrar`);
export const cancelarReunion = (id) => api.post(`/reuniones/${id}/cancelar`);
export const anularMulta = (id, motivo) => api.post(`/multas/${id}/anular`, { motivo });

// ── Saldos anteriores (deudas del cuaderno) ─────────────────────────────
export const getSaldosAnteriores = () => api.get('/saldos-anteriores');
export const guardarSaldosAnteriores = (data) => api.post('/saldos-anteriores', data);
export const anularSaldoAnterior = (id, motivo) => api.post(`/saldos-anteriores/${id}/anular`, { motivo });
export const abrirCertificado = (id) => {
  const q = new URLSearchParams({ token: localStorage.getItem('token') || '' });
  window.open(`${api.defaults.baseURL}/socios/${id}/certificado?${q}`, '_blank');
};
export const abrirMiCertificado = () => {
  const q = new URLSearchParams({ token: localStorage.getItem('token') || '' });
  window.open(`${api.defaults.baseURL}/usuarios/mi-certificado?${q}`, '_blank');
};

// ── Configuración, bitácora y respaldos (Directiva) ──────────────────────
export const getConfigPublica = () => api.get('/config/publica');
export const getConfiguracion = () => api.get('/configuracion');
export const guardarConfiguracion = (data) => api.put('/configuracion', data);
export const getCategorias = () => api.get('/categorias');
export const guardarCategoria = (id, data) => (id ? api.put(`/categorias/${id}`, data) : api.post('/categorias', data));
export const getBitacora = (params) => api.get('/bitacora', { params });
export const getRespaldos = () => api.get('/respaldos');
export const crearRespaldo = () => api.post('/respaldos', null, { timeout: 300000 });
export const descargarRespaldo = (nombre) => {
  const q = new URLSearchParams({ token: localStorage.getItem('token') || '' });
  window.open(`${api.defaults.baseURL}/respaldos/${encodeURIComponent(nombre)}/descargar?${q}`, '_blank');
};
export const getTendencia = (meses = 12) => api.get('/reportes/tendencia', { params: { meses } });
export const getComprobante = (id) => api.get(`/comprobantes/${id}`);
export const getComprobantesSocio = (id) => api.get(`/comprobantes/socio/${id}`);
export const getMisComprobantes = () => api.get('/comprobantes/mis-comprobantes');
export const getPdfUrl = (id) =>
  `${api.defaults.baseURL}/comprobantes/${id}/pdf?hoja=a4&token=${localStorage.getItem('token')}`;
export const abrirRecibo = (id) => window.open(getPdfUrl(id), '_blank');

// ── Reportes ──────────────────────────────────────────────────────────────
export const getPanel = () => api.get('/reportes/panel');
export const getMorosos = (params) => api.get('/reportes/morosos', { params });
export const getMiDia = () => api.get('/reportes/mi-dia');

// ── Egresos ──────────────────────────────────────────────────────────────
export const getEgresos = (params) => api.get('/egresos', { params });
export const crearEgreso = (data) => api.post('/egresos', data);
export const eliminarEgreso = (id) => api.delete(`/egresos/${id}`);

// ── Balance ──────────────────────────────────────────────────────────────
export const getBalance = (params) => api.get('/balance', { params });
// params: { id_periodo } para un mes, { anio } para el acumulado del año, {} para todo
export const abrirBalancePdf = (params = {}) => {
  const q = new URLSearchParams({ token: localStorage.getItem('token') || '' });
  Object.entries(params).forEach(([k, v]) => { if (v) q.set(k, v); });
  window.open(`${api.defaults.baseURL}/balance/pdf?${q}`, '_blank');
};

// ── Usuarios ──────────────────────────────────────────────────────────────
export const getUsuarios = () => api.get('/usuarios');
export const getSociosSinUsuario = () => api.get('/usuarios/sin-usuario');
export const crearUsuario = (data) => api.post('/usuarios', data);
export const toggleEstadoUsuario = (id) => api.patch(`/usuarios/${id}/estado`);
export const cambiarPasswordUsuario = (id, data) => api.patch(`/usuarios/${id}/password`, data);
export const restablecerPasswordUsuario = (id) => api.post(`/usuarios/${id}/restablecer`);

// ── Notificaciones ───────────────────────────────────────────────────────
export const getMisNotificaciones  = ()     => api.get('/notificaciones/mis-notificaciones');
export const marcarNotifLeida      = (id)   => api.patch(`/notificaciones/${id}/leida`);
export const marcarTodasLeidas     = ()     => api.patch('/notificaciones/todas-leidas');
export const getProximosVencer     = ()     => api.get('/notificaciones/proximos-vencer');
export const enviarNotificacion    = (data) => api.post('/notificaciones/enviar', data);
export const enviarNotifMasiva     = (data) => api.post('/notificaciones/enviar-masiva', data);
export const generarNotifAuto      = ()     => api.post('/notificaciones/generar-automaticas');

// ── Mi Perfil (Socio) ─────────────────────────────────────────────────────
export const getMiPerfil            = ()     => api.get('/usuarios/mi-perfil');
export const actualizarMiPerfil     = (data) => api.put('/usuarios/mi-perfil', data);
export const cambiarMiPassword      = (data) => api.patch('/usuarios/mi-password', data);
export const getMiHistorialCategorias = ()   => api.get('/usuarios/mi-historial');