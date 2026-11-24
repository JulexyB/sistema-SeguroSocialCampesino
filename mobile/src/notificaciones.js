// Notificaciones del celular para los avisos de la organización.
//
// Funciona en dos niveles:
//  1. Push reales (Expo Push): llegan aunque la app esté cerrada. Solo en un
//     APK/compilación propia con Firebase configurado (no en Expo Go).
//  2. Respaldo local: mientras la app está abierta o en segundo plano, revisa
//     avisos nuevos cada pocos segundos y muestra la notificación en el celular.
//     Funciona en Expo Go. Se desactiva solo cuando los push reales están activos
//     para no mostrar el mismo aviso dos veces.
//
// El módulo nativo se carga de forma protegida: si falla, la app sigue
// funcionando (lista de avisos y contador) y el botón "Probar" muestra el error.

import { Platform } from 'react-native';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from './services/api.js';

export const CANAL = 'avisos';
const CLAVE_VISTOS = 'avisos_notificados';
const esExpoGo = Constants.executionEnvironment === 'storeClient';

let Notifications = null;
let errorCarga = null;
try {
  Notifications = require('expo-notifications');
  // Mostrar la notificación incluso si la app está en primer plano
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
} catch (e) {
  Notifications = null;
  errorCarga = e?.message || String(e);
  console.warn('[avisos] No se pudo cargar expo-notifications:', errorCarga);
}

let pushActivo = false;

/**
 * Crea el canal "Avisos de la organización" en Android.
 * - Sin "sound": Android usa el sonido de notificación del celular.
 * - Con descripción y grupo: si quedan vacíos, algunas versiones de Expo Go fallan
 *   (NullPointerException) al devolver el canal a la app. Como el canal ya se creó
 *   antes de ese paso, si aun así falla al devolverlo, se ignora.
 */
async function crearCanal() {
  try {
    await Notifications.setNotificationChannelGroupAsync?.('ssc', { name: 'SSC Estancia Vieja' });
  } catch { /* el grupo es opcional */ }
  try {
    await Notifications.setNotificationChannelAsync(CANAL, {
      name: 'Avisos de la organización',
      description: 'Avisos, recordatorios de pago y confirmaciones de la organización',
      groupId: 'ssc',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#1D4ED8',
      showBadge: true,
    });
  } catch (e) {
    console.warn('[avisos] Aviso al crear el canal (se continúa):', e?.message);
  }
}

/** Pide permiso y crea el canal de Android. Devuelve true si hay permiso. */
export async function prepararNotificaciones() {
  if (!Notifications) return false;

  if (Platform.OS === 'android') {
    await crearCanal();
  }

  const actual = await Notifications.getPermissionsAsync();
  let estado = actual.status;
  if (estado !== 'granted') {
    const pedido = await Notifications.requestPermissionsAsync();
    estado = pedido.status;
  }
  return estado === 'granted';
}

/** Estado del permiso: 'granted' | 'denied' | 'undetermined' | 'no-disponible' */
export async function estadoPermiso() {
  if (!Notifications) return { estado: 'no-disponible', puedePedir: false };
  const p = await Notifications.getPermissionsAsync();
  return { estado: p.status, puedePedir: p.canAskAgain !== false };
}

/**
 * Muestra una notificación de prueba al instante.
 * Devuelve { ok: true } o { ok: false, motivo, detalle } explicando qué falla.
 */
export async function probarNotificacion() {
  if (!Notifications) return { ok: false, motivo: 'error', detalle: `No se pudo cargar el módulo de notificaciones: ${errorCarga}` };
  try {
    const permitido = await prepararNotificaciones();
    if (!permitido) {
      const { puedePedir } = await estadoPermiso();
      return { ok: false, motivo: puedePedir ? 'permiso' : 'permiso-bloqueado' };
    }
    await mostrarLocal('Prueba de avisos ✅', 'Si ves este mensaje, las notificaciones funcionan en este celular.');
    return { ok: true };
  } catch (e) {
    return { ok: false, motivo: 'error', detalle: e?.message || String(e) };
  }
}

async function mostrarLocal(titulo, cuerpo, id) {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: titulo,
      body: cuerpo,
      data: { pantalla: 'notificaciones', id },
      sound: true, // sonido del canal (el predeterminado del celular)
    },
    trigger: Platform.OS === 'android' ? { channelId: CANAL } : null,
  });
}

/**
 * Registra el celular para recibir push reales y envía el token al servidor.
 * En Expo Go o sin projectId de EAS no hace nada (se usa el respaldo local).
 */
export async function registrarPush() {
  pushActivo = false;
  if (!Notifications || esExpoGo) return false;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return false;

  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api.post('/usuarios/push-token', { token });
    pushActivo = true;
  } catch {
    pushActivo = false;
  }
  return pushActivo;
}

/** Quita el token del servidor (al cerrar sesión) */
export async function quitarPush() {
  if (!pushActivo) return;
  try { await api.delete('/usuarios/push-token'); } catch { /* sin conexión */ }
  pushActivo = false;
}

/** Al tocar una notificación, ejecuta `fn` (también si la app se abrió desde ella) */
export function alTocarNotificacion(fn) {
  if (!Notifications) return () => {};
  const abrir = (resp) => {
    if (resp?.notification?.request?.content?.data?.pantalla) fn(resp.notification.request.content.data);
  };
  try { abrir(Notifications.getLastNotificationResponse?.()); } catch { /* ignorar */ }
  const sub = Notifications.addNotificationResponseReceivedListener(abrir);
  return () => sub.remove();
}

// Devuelve null si nunca se revisó en este celular (para no notificar avisos antiguos)
async function leerVistos() {
  try {
    const raw = await AsyncStorage.getItem(CLAVE_VISTOS);
    return raw === null ? null : new Set(JSON.parse(raw));
  } catch { return null; }
}

async function guardarVistos(set) {
  // Guardar solo los últimos 200 para no crecer sin límite
  const lista = [...set].slice(-200);
  try { await AsyncStorage.setItem(CLAVE_VISTOS, JSON.stringify(lista)); } catch { /* ignorar */ }
}

/**
 * Revisa los avisos del socio. Muestra en el celular los nuevos (si no hay push
 * real) y devuelve la cantidad sin leer para el contador de la pestaña.
 * La primera vez solo marca los existentes como vistos, sin notificar.
 */
export async function revisarAvisos() {
  const { data } = await api.get('/notificaciones/mis-notificaciones');
  const lista = data.notificaciones || [];
  const guardados = await leerVistos();
  const primeraVez = guardados === null;
  const vistos = guardados ?? new Set();

  const nuevos = lista.filter((n) => !n.leida && !vistos.has(n.id ?? n.id_notificacion));
  lista.forEach((n) => vistos.add(n.id ?? n.id_notificacion));
  await guardarVistos(vistos);

  // El contador se actualiza siempre, aunque falle mostrar la notificación
  const noLeidas = data.total_no_leidas ?? lista.filter((n) => !n.leida).length;
  avisarContador(noLeidas);

  if (Notifications && !primeraVez && !pushActivo) {
    for (const n of nuevos.slice(0, 3)) {
      try {
        await mostrarLocal(n.asunto, n.mensaje, n.id ?? n.id_notificacion);
      } catch (e) {
        console.warn('[avisos] No se pudo mostrar la notificación:', e?.message);
      }
    }
  }

  if (Notifications) {
    try { await Notifications.setBadgeCountAsync(noLeidas); } catch { /* no soportado */ }
  }
  return noLeidas;
}

// ── Contador de avisos sin leer compartido entre pantallas ─────────────────
const oyentes = new Set();
let ultimoContador = 0;

function avisarContador(n) {
  ultimoContador = n;
  oyentes.forEach((fn) => fn(n));
}

export function escucharContador(fn) {
  oyentes.add(fn);
  fn(ultimoContador);
  return () => oyentes.delete(fn);
}

export async function limpiarAvisosLocales() {
  try { await AsyncStorage.removeItem(CLAVE_VISTOS); } catch { /* ignorar */ }
  if (Notifications) {
    try { await Notifications.setBadgeCountAsync(0); } catch { /* ignorar */ }
  }
  avisarContador(0);
}
