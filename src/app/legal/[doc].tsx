import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { LegalView } from '@/components/LegalView';
import { Screen, Segmented } from '@/components/ui';
import { getLang, tr } from '@/i18n';
import { PRIVACY, TERMS } from '@/legal/content';
import { space } from '@/theme';
import { View } from 'react-native';

export default function LegalPage() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const [lang, setLang] = useState<'en' | 'ar'>(getLang());
  const set = doc === 'privacy' ? PRIVACY : TERMS;
  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: tr(doc === 'privacy' ? 'Privacy Policy' : 'Terms of Use') }} />
      <Segmented options={[{ key: 'en', label: 'English' }, { key: 'ar', label: 'العربية' }]} value={lang} onChange={setLang} />
      <View style={{ height: space(4) }} />
      <LegalView doc={set[lang]} rtl={lang === 'ar'} />
    </Screen>
  );
}
