import { Platform, StyleSheet, TextStyle } from 'react-native';
import {
  IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold,
} from '@expo-google-fonts/ibm-plex-sans-arabic';

/**
 * Brand fonts: Helvetica Neue for English, IBM Plex Sans Arabic for Arabic.
 * Helvetica Neue is built into iPhones, iPads and Macs, so the web app uses the real one there.
 * It can't be shipped inside the Android app (it's a paid font), so Android uses Liberation Sans,
 * a free font in the same Helvetica style.
 */
export const FONT_FILES = {
  HelveticaSub_400: require('../../assets/fonts/LiberationSans-Regular.ttf'),
  HelveticaSub_700: require('../../assets/fonts/LiberationSans-Bold.ttf'),
  IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold,
};

const LATIN: Record<number, string> = { 400: 'HelveticaSub_400', 500: 'HelveticaSub_400', 600: 'HelveticaSub_700', 700: 'HelveticaSub_700', 800: 'HelveticaSub_700', 900: 'HelveticaSub_700' };
/** On the web the real Helvetica Neue is used where the device has it (Apple), else the bundled lookalike. */
const webLatin = (w: number) => `"Helvetica Neue", Helvetica, ${LATIN[w]}, Arial, sans-serif`;
/** Letters sit 2% closer together (English only: spacing would break joined Arabic letters). */
export const TRACKING = -0.02;
const ARABIC: Record<number, string> = { 400: 'IBMPlexSansArabic_400Regular', 500: 'IBMPlexSansArabic_500Medium', 600: 'IBMPlexSansArabic_600SemiBold', 700: 'IBMPlexSansArabic_700Bold', 800: 'IBMPlexSansArabic_700Bold', 900: 'IBMPlexSansArabic_700Bold' };

const weightNum = (w: TextStyle['fontWeight']) => {
  if (w === 'bold') return 700;
  const n = Number(w ?? 400);
  return Number.isFinite(n) ? Math.min(900, Math.max(400, Math.round(n / 100) * 100)) : 400;
};

/** The brand font family for a weight; Arabic text gets the Arabic family. */
export function brandFamily(weight: TextStyle['fontWeight'], arabic: boolean) {
  const w = weightNum(weight);
  if (arabic) return ARABIC[w];
  return Platform.OS === 'web' ? webLatin(w) : LATIN[w];
}

const ARABIC_RE = /[؀-ۿ]/;
export const hasArabic = (s: unknown) => typeof s === 'string' && ARABIC_RE.test(s);

/**
 * Adds the brand font to a text style. Each weight is its own font file, so on phones
 * the weight is carried by the family name (a fontWeight on top would fake-bold it).
 */
export function withBrandFont(style: unknown, arabic: boolean): TextStyle {
  const flat = (StyleSheet.flatten(style as TextStyle) ?? {}) as TextStyle;
  if (flat.fontFamily && !/^(Inter|IBMPlex|HelveticaSub|"Helvetica)/.test(flat.fontFamily)) return flat; // explicit other font (e.g. monospace)
  const fontFamily = brandFamily(flat.fontWeight, arabic);
  const letterSpacing = arabic ? flat.letterSpacing : (flat.letterSpacing ?? 0) + TRACKING * (flat.fontSize ?? 14);
  if (Platform.OS === 'web') return { ...flat, fontFamily, letterSpacing };
  const { fontWeight: _w, ...rest } = flat;
  return { ...rest, fontFamily, letterSpacing };
}
