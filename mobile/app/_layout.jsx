import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '../src/context/AuthContext.js';
import { PreferenciasProvider } from '../src/context/PreferenciasContext.js';
import { cargarConfigOrganizacion } from '../src/config.js';

export default function RootLayout() {
  // Datos de contacto y de pago configurados por la Directiva en la web
  useEffect(() => { cargarConfigOrganizacion(); }, []);

  return (
    <PreferenciasProvider>
      <AuthProvider>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false }} />
      </AuthProvider>
    </PreferenciasProvider>
  );
}
