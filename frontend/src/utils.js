import { message } from 'antd';

/**
 * Descarga una tabla como archivo para Excel (CSV con separador ";" y acentos correctos).
 * columnas: [{ titulo: 'Nombre', valor: (fila) => fila.nombre }]
 */
export function exportarExcel(nombreArchivo, columnas, filas) {
  if (!filas?.length) {
    message.info('No hay datos para exportar');
    return;
  }
  const celda = (v) => {
    if (v === null || v === undefined) return '';
    const s = String(v).replace(/"/g, '""');
    return /[;"\n\r]/.test(s) ? `"${s}"` : s;
  };
  const lineas = [
    columnas.map((c) => celda(c.titulo)).join(';'),
    ...filas.map((f) => columnas.map((c) => celda(c.valor(f))).join(';')),
  ];
  // BOM (\uFEFF) para que Excel reconozca las tildes y la ñ
  const blob = new Blob(['\uFEFF' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const fecha = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `${nombreArchivo}-${fecha}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  message.success(`Se descargó ${filas.length} ${filas.length === 1 ? 'registro' : 'registros'}`);
}

/** Número para WhatsApp en formato internacional de Ecuador (0991234567 → 593991234567) */
export function numeroWhatsApp(telefono) {
  const d = String(telefono || '').replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('593')) return d;
  if (d.startsWith('0') && d.length === 10) return '593' + d.slice(1);
  if (d.length === 9) return '593' + d;
  return null;
}

/** Abre WhatsApp Web/App con un mensaje ya escrito */
export function abrirWhatsApp(telefono, mensaje) {
  const n = numeroWhatsApp(telefono);
  if (!n) {
    message.warning('El socio no tiene un número de celular válido registrado');
    return;
  }
  window.open(`https://wa.me/${n}?text=${encodeURIComponent(mensaje)}`, '_blank');
}

export const primerNombre = (n = '') => String(n).trim().split(/\s+/)[0] || '';
