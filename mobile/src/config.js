// ─────────────────────────────────────────────────────────────────────────
//  DATOS DE LA ORGANIZACIÓN — revisar y cambiar por los reales antes de entregar
// ─────────────────────────────────────────────────────────────────────────

// Datos de pago (pantalla "Pagar")
export const PAGO = {
  banco: 'Banco Pichincha',
  tipoCuenta: 'Cuenta de Ahorros',
  numero: '2200123456789',
  beneficiario: 'SSC Sector Estancia Vieja',
  whatsapp: '593960228007',
};

// Contacto de la secretaría (pantalla "Ayuda" y "¿Olvidaste tu contraseña?")
export const CONTACTO = {
  whatsapp: PAGO.whatsapp,          // con código de país, sin + ni espacios
  telefono: '+593960228007',        // para el botón "Llamar"
  horario: 'Lunes a viernes, de 08:00 a 16:00',
  direccion: 'Oficina del Seguro Social Campesino, Sector Estancia Vieja, Parroquia Colón',
};

// Preguntas frecuentes (pantalla "Ayuda")
export const PREGUNTAS = [
  {
    p: '¿Cómo pago mi cuota?',
    r: 'Puedes pagar en efectivo en la oficina, o por transferencia o depósito a la cuenta de la organización. En "Mis cuotas" toca "Pagar ahora" para ver los datos de la cuenta. Después de transferir, avisa a la secretaría por WhatsApp.',
  },
  {
    p: '¿Cuándo vence mi cuota?',
    r: 'Cada cuota vence el día 28 del mes. En la pantalla de Inicio verás cuántos días te quedan.',
  },
  {
    p: '¿Dónde veo mis recibos?',
    r: 'En la pestaña "Recibos" están todos tus comprobantes de pago. Puedes abrirlos e imprimirlos cuando quieras.',
  },
  {
    p: 'Pagué pero todavía aparece pendiente',
    r: 'La secretaría debe registrar tu pago en el sistema. Si pagaste por transferencia, envíale el comprobante por WhatsApp. Cuando lo registre, te llegará un aviso.',
  },
  {
    p: 'Olvidé mi contraseña',
    r: 'Escribe a la secretaría por WhatsApp. Ella te asignará una contraseña nueva desde el sistema.',
  },
  {
    p: 'Las letras se ven muy pequeñas',
    r: 'Activa "Letra grande" más abajo en esta pantalla, o en Perfil → Mi cuenta.',
  },
];

/**
 * Actualiza PAGO y CONTACTO con los datos que la Directiva configuró en la web
 * (Configuración → Organización). Si no hay conexión, se quedan los valores de arriba
 * o la última copia guardada.
 */
export async function cargarConfigOrganizacion() {
  try {
    const { default: api } = await import('./services/api.js');
    const { data: c } = await api.get('/config/publica');
    const v = (clave, actual) => (c[clave] ? String(c[clave]) : actual);
    Object.assign(CONTACTO, {
      whatsapp: v('org_whatsapp', CONTACTO.whatsapp),
      telefono: v('org_telefono', CONTACTO.telefono),
      horario: v('org_horario', CONTACTO.horario),
      direccion: v('org_direccion', CONTACTO.direccion),
    });
    Object.assign(PAGO, {
      banco: v('pago_banco', PAGO.banco),
      tipoCuenta: v('pago_tipo_cuenta', PAGO.tipoCuenta),
      numero: v('pago_numero_cuenta', PAGO.numero),
      beneficiario: v('pago_beneficiario', PAGO.beneficiario),
      whatsapp: v('org_whatsapp', PAGO.whatsapp),
    });
    Object.assign(ORGANIZACION, {
      nombre: v('org_nombre', ORGANIZACION.nombre),
      sector: v('org_sector', ORGANIZACION.sector),
      parroquia: v('org_parroquia', ORGANIZACION.parroquia),
    });
  } catch { /* sin conexión: se usan los valores guardados */ }
}

export const ORGANIZACION = {
  nombre: 'Seguro Social Campesino',
  sector: 'Sector Estancia Vieja',
  parroquia: 'Parroquia Colón',
};

/** Abre WhatsApp con la secretaría y un mensaje ya escrito */
export function urlWhatsApp(mensaje) {
  return `https://wa.me/${CONTACTO.whatsapp}?text=${encodeURIComponent(mensaje)}`;
}
