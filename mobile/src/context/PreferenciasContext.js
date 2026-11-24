import { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Preferencias de la socia guardadas en el celular.
const CLAVES = { letraGrande: 'pref_letra_grande', huella: 'pref_bloqueo_huella' };
export const ESCALA_GRANDE = 1.2;

const PreferenciasContext = createContext({
  letraGrande: false, escala: 1, setLetraGrande: () => {},
  bloqueoHuella: false, setBloqueoHuella: () => {}, listo: false,
});

export function PreferenciasProvider({ children }) {
  const [letraGrande, setLetra] = useState(false);
  const [bloqueoHuella, setHuella] = useState(false);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    AsyncStorage.multiGet([CLAVES.letraGrande, CLAVES.huella])
      .then(([[, letra], [, huella]]) => { setLetra(letra === '1'); setHuella(huella === '1'); })
      .catch(() => {})
      .finally(() => setListo(true));
  }, []);

  const guardar = (clave, valor) => AsyncStorage.setItem(clave, valor ? '1' : '0').catch(() => {});

  function setLetraGrande(valor) { setLetra(valor); guardar(CLAVES.letraGrande, valor); }
  function setBloqueoHuella(valor) { setHuella(valor); guardar(CLAVES.huella, valor); }

  return (
    <PreferenciasContext.Provider value={{
      letraGrande, escala: letraGrande ? ESCALA_GRANDE : 1, setLetraGrande,
      bloqueoHuella, setBloqueoHuella, listo,
    }}>
      {children}
    </PreferenciasContext.Provider>
  );
}

export function usePreferencias() {
  return useContext(PreferenciasContext);
}
