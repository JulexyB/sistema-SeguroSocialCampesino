import { useEffect, useState } from 'react';
import { getConfigPublica } from './services/servicios.js';

// Datos de la organización (editables en Configuración). Valores por defecto mientras cargan.
const PREDETERMINADO = {
  org_nombre: 'Seguro Social Campesino',
  org_sector: 'Sector Estancia Vieja',
  org_parroquia: 'Parroquia Colón',
};

let cache = null;
let pendiente = null;

export function cargarOrg(forzar = false) {
  if (cache && !forzar) return Promise.resolve(cache);
  if (!pendiente || forzar) {
    pendiente = getConfigPublica()
      .then(({ data }) => (cache = { ...PREDETERMINADO, ...data }))
      .catch(() => (cache = { ...PREDETERMINADO }))
      .finally(() => { pendiente = null; });
  }
  return pendiente;
}

/** Hook: datos de la organización (se cargan una sola vez por sesión del navegador) */
export function useOrg() {
  const [org, setOrg] = useState(cache || PREDETERMINADO);
  useEffect(() => { cargarOrg().then(setOrg); }, []);
  return org;
}

/** "Seguro Social Campesino – Sector Estancia Vieja" (para firmar mensajes) */
export const firmaOrg = (org = cache || PREDETERMINADO) => [org.org_nombre, org.org_sector].filter(Boolean).join(' – ');
