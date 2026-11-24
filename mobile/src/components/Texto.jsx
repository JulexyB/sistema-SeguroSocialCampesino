import { Text as RNText, StyleSheet } from 'react-native';
import { usePreferencias } from '../context/PreferenciasContext.js';

/**
 * Reemplazo de <Text> que respeta la opción "Letra grande".
 * Multiplica el tamaño de letra (y el interlineado) por la escala elegida.
 * Todas las pantallas importan Text desde aquí en lugar de 'react-native'.
 */
export function Text({ style, ...props }) {
  const { escala } = usePreferencias();
  if (escala === 1) return <RNText style={style} maxFontSizeMultiplier={1.6} {...props} />;

  const plano = StyleSheet.flatten(style) || {};
  const ajustado = {
    ...plano,
    fontSize: Math.round((plano.fontSize || 14) * escala),
    ...(plano.lineHeight ? { lineHeight: Math.round(plano.lineHeight * escala) } : null),
  };
  return <RNText style={ajustado} maxFontSizeMultiplier={1.4} {...props} />;
}
