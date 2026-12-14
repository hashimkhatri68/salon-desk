import { Ionicons } from '@expo/vector-icons';
import { router, Stack } from 'expo-router';
import React, { useState } from 'react';
import { Image, Linking, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { SUPPORT_PHONE, SUPPORT_WHATSAPP } from '@/components/SubscriptionBanner';
import { Button, Card, Row, Screen, Segmented } from '@/components/ui';
import { HELP } from '@/help/content';
import { getLang, tr } from '@/i18n';
import { APP_VERSION } from '@/lib/version';
import { colors, space } from '@/theme';

/** Help: how to use Salon24/7, plus contact and app details. Opened from the gold S logo. */
export default function HelpPage() {
  const [lang, setLang] = useState<'en' | 'ar'>(getLang());
  const ar = lang === 'ar';
  const doc = HELP[lang];
  const align = { textAlign: ar ? 'right' : 'left', writingDirection: ar ? 'rtl' : 'ltr' } as const;
  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: tr('Help') }} />
      <View style={{ alignItems: 'center', backgroundColor: '#03062F', borderRadius: 20, paddingVertical: space(5), paddingHorizontal: space(4), marginBottom: space(4), borderWidth: 1, borderColor: colors.gold }}>
        <Image source={require('../../assets/salon247-monogram-gold.png')} style={{ width: 44, height: 50 }} resizeMode="contain" accessible={false} />
        <Image source={require('../../assets/salon247-wordmark.png')} style={{ width: 170, height: 36, marginTop: space(2) }} resizeMode="contain" accessibilityLabel="Salon24/7" />
        <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 14, lineHeight: 21, marginTop: space(3), textAlign: 'center', writingDirection: ar ? 'rtl' : 'ltr' }}>{doc.intro}</Text>
      </View>
      <Segmented options={[{ key: 'en', label: 'English' }, { key: 'ar', label: 'العربية' }]} value={lang} onChange={setLang} />
      <View style={{ height: space(4) }} />
      <View style={{ direction: ar ? 'rtl' : 'ltr' }}>
      {doc.sections.map((s) => (
        <Card key={s.title} style={{ marginBottom: space(3) }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: space(2) }}>
            <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={s.icon as React.ComponentProps<typeof Ionicons>['name']} size={19} color={colors.gold} />
            </View>
            <Text style={[{ flex: 1, fontSize: 17, fontWeight: '700', color: colors.ink }, align]}>{s.title}</Text>
          </View>
          {s.points.map((p, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.gold, marginTop: 8 }} />
              <Text style={[{ flex: 1, fontSize: 14.5, lineHeight: 22, color: colors.inkSoft }, align]}>{p}</Text>
            </View>
          ))}
        </Card>
      ))}
      </View>
      <Card style={{ marginBottom: space(3), alignItems: 'center' }}>
        <Text style={{ fontSize: 17, fontWeight: '700', color: colors.ink }}>{ar ? 'تحتاج مساعدة إضافية؟' : 'Need more help?'}</Text>
        <Text style={{ fontSize: 14, color: colors.inkSoft, marginTop: 4, textAlign: 'center' }}>{ar ? 'اتصل أو راسلنا على واتساب' : 'Call or WhatsApp MHK Digital Solutions'}</Text>
        <Text style={{ fontSize: 20, fontWeight: '800', color: colors.goldDeep, marginTop: 6 }}>{SUPPORT_PHONE}</Text>
        <Row gap={10} style={{ marginTop: space(3) }}>
          <Button title={ar ? 'اتصال' : 'Call'} icon="call-outline" variant="secondary" size="md" onPress={() => Linking.openURL('tel:+97466443939')} />
          <Button title="WhatsApp" icon="logo-whatsapp" variant="success" size="md" onPress={() => Linking.openURL(SUPPORT_WHATSAPP)} />
        </Row>
      </Card>
      <View style={{ alignItems: 'center', paddingVertical: space(3) }}>
        <Text style={{ fontSize: 13, color: colors.inkSoft }}>Salon24/7 Ver. {APP_VERSION}</Text>
        <Row gap={14} style={{ marginTop: space(2) }}>
          <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push('/legal/terms')}><Text style={{ color: colors.primary, fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' }}>{tr('Terms of Use')}</Text></Pressable>
          <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push('/legal/privacy')}><Text style={{ color: colors.primary, fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' }}>{tr('Privacy Policy')}</Text></Pressable>
        </Row>
      </View>
    </Screen>
  );
}
