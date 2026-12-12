import React, { useState } from 'react';
import { BackHandler, Platform } from 'react-native';
import { Text } from '@/components/Text';
import { Button, Segmented } from '@/components/ui';
import { Lang, setLang, useLang } from '@/i18n';
import { colors, space } from '@/theme';

/** English / Arabic switch. Arabic also turns the layout right to left after the app restarts. */
export function LanguageSwitch() {
  const lang = useLang();
  const [restart, setRestart] = useState(false);
  const change = async (l: Lang) => {
    const r = await setLang(l);
    setRestart(r.needsRestart);
  };
  return (
    <>
      <Segmented options={[{ key: 'en', label: 'English' }, { key: 'ar', label: 'العربية' }]} value={lang} onChange={change} />
      {restart && (
        <>
          <Text style={{ color: colors.inkSoft, fontSize: 13, marginTop: space(2) }}>Close and reopen SalonQA to finish switching the layout direction.</Text>
          {Platform.OS === 'android' && (
            <Button title="Close SalonQA now" variant="secondary" size="md" style={{ marginTop: space(2) }} onPress={() => BackHandler.exitApp()} />
          )}
        </>
      )}
    </>
  );
}
