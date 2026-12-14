import { Platform, StyleSheet, TextStyle } from 'react-native';
import {
  Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, Inter_900Black,
} from '@expo-google-fonts/inter';
import {
  IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold,
} from '@expo-google-fonts/ibm-plex-sans-arabic';

/** Brand fonts: Inter (the clean grotesque of the Salon24/7 posters) and IBM Plex Sans Arabic for Arabic. */
export const FONT_FILES = {
  Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, Inter_900Black,
  IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold,
};

const LATIN: Record<number, string> = { 400: 'Inter_400Regular', 500: 'Inter_500Medium', 600: 'Inter_600SemiBold', 700: 'Inter_700Bold', 800: 'Inter_800ExtraBold', 900: 'Inter_900Black' };
const ARABIC: Record<number, string> = { 400: 'IBMPlexSansArabic_400Regular', 500: 'IBMPlexSansArabic_500Medium', 600: 'IBMPlexSansArabic_600SemiBold', 700: 'IBMPlexSansArabic_700Bold', 800: 'IBMPlexSansArabic_700Bold', 900: 'IBMPlexSansArabic_700Bold' };

const weightNum = (w: TextStyle['fontWeight']) => {
  if (w === 'bold') return 700;
  const n = Number(w ?? 400);
  return Number.isFinite(n) ? Math.min(900, Math.max(400, Math.round(n / 100) * 100)) : 400;
};

/** The brand font family for a weight; Arabic text gets the Arabic family. */
export function brandFamily(weight: TextStyle['fontWeight'], arabic: boolean) {
  return (arabic ? ARABIC : LATIN)[weightNum(weight)];
}

const ARABIC_RE = /[؀-ۿ]/;
export const hasArabic = (s: unknown) => typeof s === 'string' && ARABIC_RE.test(s);

/**
 * Adds the brand font to a text style. Each weight is its own font file, so on phones
 * the weight is carried by the family name (a fontWeight on top would fake-bold it).
 */
export function withBrandFont(style: unknown, arabic: boolean): TextStyle {
  const flat = (StyleSheet.flatten(style as TextStyle) ?? {}) as TextStyle;
  if (flat.fontFamily && !/^(Inter|IBMPlex)/.test(flat.fontFamily)) return flat; // explicit other font (e.g. monospace)
  const fontFamily = brandFamily(flat.fontWeight, arabic);
  if (Platform.OS === 'web') return { ...flat, fontFamily };
  const { fontWeight: _w, ...rest } = flat;
  return { ...rest, fontFamily };
}
