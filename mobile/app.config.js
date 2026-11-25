// Ajustes de la app que dependen de dónde está el servidor (se combinan con app.json).
// - Con un servidor https (producción) se bloquea el tráfico sin cifrar.
// - En pruebas con la PC (http://192.168…) se permite, porque no hay certificado.
module.exports = ({ config }) => {
  const url = process.env.EXPO_PUBLIC_API_URL || '';
  const segura = url.startsWith('https://');

  return {
    ...config,
    plugins: config.plugins.map((p) =>
      Array.isArray(p) && p[0] === 'expo-build-properties'
        ? [p[0], { ...p[1], android: { ...(p[1]?.android || {}), usesCleartextTraffic: !segura } }]
        : p),
  };
};
