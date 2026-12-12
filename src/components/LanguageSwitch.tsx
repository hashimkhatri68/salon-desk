import React from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { Segmented } from '@/components/ui';
import { Lang, setLang, useLang } from '@/i18n';
import { colors } from '@/theme';

/** English / Arabic switch for Settings and Profile. */
export function LanguageSwitch() {
  const lang = useLang();
  return <Segmented options={[{ key: 'en', label: 'English' }, { key: 'ar', label: 'العربية' }]} value={lang} onChange={(l: Lang) => setLang(l)} />;
}

/** Small pill for the top of the welcome screen. */
export function LanguagePill() {
  const lang = useLang();
  const other: Lang = lang === 'ar' ? 'en' : 'ar';
  return (
    <Pressable accessibilityRole="button" onPress={() => setLang(other)} hitSlop={10}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }, pressed && { opacity: 0.7 }]}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.gold }} />
      <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 14 }}>{other === 'ar' ? 'العربية' : 'English'}</Text>
    </Pressable>
  );
}
