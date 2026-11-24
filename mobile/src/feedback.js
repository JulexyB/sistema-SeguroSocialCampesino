// Vibración leve al tocar y al confirmar (sensación de app profesional).
// Carga protegida: si el módulo no existe, simplemente no vibra.
let Haptics = null;
try { Haptics = require('expo-haptics'); } catch { Haptics = null; }

/** Toque leve: botones y selecciones */
export function vibrarToque() {
  Haptics?.selectionAsync?.().catch(() => {});
}

/** Confirmación: acción completada con éxito */
export function vibrarExito() {
  Haptics?.notificationAsync?.(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

/** Error o advertencia */
export function vibrarError() {
  Haptics?.notificationAsync?.(Haptics.NotificationFeedbackType.Error).catch(() => {});
}
