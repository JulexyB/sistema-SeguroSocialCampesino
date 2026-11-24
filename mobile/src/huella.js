// Desbloqueo con huella digital o rostro (o el PIN/patrón del celular como respaldo).
let LA = null;
try { LA = require('expo-local-authentication'); } catch { LA = null; }

/** ¿El celular tiene huella/rostro configurado? */
export async function huellaDisponible() {
  if (!LA) return false;
  try {
    return (await LA.hasHardwareAsync()) && (await LA.isEnrolledAsync());
  } catch {
    return false;
  }
}

/** Pide la huella. Devuelve true si la socia se identificó. */
export async function pedirHuella(mensaje = 'Desbloquea la app') {
  if (!LA) return true; // sin el módulo no se bloquea la app
  try {
    const r = await LA.authenticateAsync({
      promptMessage: mensaje,
      cancelLabel: 'Cancelar',
      fallbackLabel: 'Usar PIN',
      disableDeviceFallback: false, // permite usar el PIN o patrón del celular
    });
    return r.success;
  } catch {
    return false;
  }
}
