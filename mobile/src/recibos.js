// Recibos en PDF: verlos dentro del celular y compartirlos (WhatsApp, correo, etc.)
import { Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api, { BASE_URL } from './services/api.js';

// Módulos nativos cargados de forma protegida: si faltan (versión antigua de la app),
// se usa el navegador como antes.
let FS = null;
let Sharing = null;
try { FS = require('expo-file-system'); } catch { FS = null; }
try { Sharing = require('expo-sharing'); } catch { Sharing = null; }

async function urlRecibo(id) {
  // Una petición previa asegura que el token esté vigente (se renueva solo si venció)
  try { await api.get('/auth/me'); } catch { /* si falla, se intenta igual */ }
  const token = await AsyncStorage.getItem('token');
  return `${BASE_URL}/comprobantes/${id}/pdf?token=${token}`;
}

/** Descarga el recibo a la memoria temporal del celular y devuelve el archivo */
async function descargar(id, numero) {
  const { File, Directory, Paths } = FS;
  const carpeta = new Directory(Paths.cache, 'recibos');
  if (!carpeta.exists) carpeta.create({ intermediates: true, idempotent: true });
  const destino = new File(carpeta, `recibo-${numero || id}.pdf`);
  return File.downloadFileAsync(await urlRecibo(id), destino, { idempotent: true });
}

/** Abre el recibo en el visor de PDF del celular */
export async function verRecibo(id, numero) {
  if (FS?.File?.preview) {
    try {
      const archivo = await descargar(id, numero);
      if (await FS.File.canPreview(archivo)) {
        await FS.File.preview(archivo);
        return;
      }
      if (Sharing && (await Sharing.isAvailableAsync())) {
        await Sharing.shareAsync(archivo.uri, { mimeType: 'application/pdf', dialogTitle: 'Abrir recibo' });
        return;
      }
    } catch (e) {
      console.warn('[recibos] Vista previa no disponible, se abre en el navegador:', e?.message);
    }
  }
  await Linking.openURL(await urlRecibo(id));
}

/**
 * Descarga y muestra el certificado de no adeudar de la socia.
 * Lanza Error('DEUDA') si tiene cuotas o multas pendientes (el servidor responde 422).
 */
export async function verCertificado() {
  try { await api.get('/auth/me'); } catch { /* se intenta igual */ }
  const token = await AsyncStorage.getItem('token');
  const url = `${BASE_URL}/usuarios/mi-certificado?token=${token}`;

  if (!FS?.File?.downloadFileAsync) {
    await Linking.openURL(url);
    return;
  }
  const { File, Directory, Paths } = FS;
  const carpeta = new Directory(Paths.cache, 'recibos');
  if (!carpeta.exists) carpeta.create({ intermediates: true, idempotent: true });
  let archivo;
  try {
    archivo = await File.downloadFileAsync(url, new File(carpeta, 'certificado-no-adeudar.pdf'), { idempotent: true });
  } catch (e) {
    if (String(e?.message).includes('422')) throw new Error('DEUDA');
    throw e;
  }
  if (await File.canPreview(archivo)) return File.preview(archivo);
  if (Sharing && (await Sharing.isAvailableAsync())) {
    return Sharing.shareAsync(archivo.uri, { mimeType: 'application/pdf', dialogTitle: 'Certificado de no adeudar' });
  }
  await Linking.openURL(url);
}

/** Comparte el PDF del recibo (WhatsApp, correo, guardar en archivos…) */
export async function compartirRecibo(id, numero) {
  if (!FS || !Sharing || !(await Sharing.isAvailableAsync())) {
    throw new Error('Compartir no está disponible en este celular');
  }
  const archivo = await descargar(id, numero);
  await Sharing.shareAsync(archivo.uri, {
    mimeType: 'application/pdf',
    dialogTitle: `Recibo ${numero || ''}`.trim(),
    UTI: 'com.adobe.pdf',
  });
}
