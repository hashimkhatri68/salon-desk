import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { Image, Pressable, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { tr } from '@/i18n';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LanguagePill } from '@/components/LanguageSwitch';
import { Body, Button, Muted, PoweredBy, Screen } from '@/components/ui';
import { colors, space } from '@/theme';

const NAVY = '#02072F'; // same navy as the logo

/** Sized from the screen so everything fits without scrolling on small and large phones. */
export default function Welcome() {
  const { width, height: windowH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // Usable height: minus the status bar, the navigation bar and the page padding.
  const height = windowH - insets.top - insets.bottom;
  const small = height < 700;
  // Logo gets about a third of the screen height, never wider than the content.
  const logoW = Math.min(440, width - space(16) - 4, Math.round(height * (small ? 0.26 : 0.3) * 2));
  const gap = small ? space(3) : space(5);
  return (
    <Screen edges={['top', 'bottom']} dark={NAVY}>
      <StatusBar style="light" />
      {/* Gold frame around the whole landing page. */}
      <View style={{ maxWidth: 480, width: '100%', alignSelf: 'center', minHeight: height - space(8) - space(6),
        borderWidth: 2, borderColor: colors.gold, borderRadius: 28, padding: space(4), backgroundColor: NAVY,
        shadowColor: colors.gold, shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 4 }}>
        <View pointerEvents="none" style={{ position: 'absolute', top: 5, left: 5, right: 5, bottom: 5, borderWidth: 1, borderColor: colors.gold, opacity: 0.45, borderRadius: 23 }} />
        <View style={{ alignItems: 'flex-end', marginBottom: small ? space(2) : space(4) }}>
          <LanguagePill />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={tr('Help')} onPress={() => router.push('/help')} hitSlop={10}
          style={({ pressed }) => [{ alignSelf: 'center', alignItems: 'center', marginBottom: small ? space(1) : space(2) }, pressed && { opacity: 0.6 }]}>
          <Image source={require("../../../assets/salon247-monogram-gold.png")} accessible={false}
            style={{ width: small ? 46 : 58, height: (small ? 46 : 58) * 273 / 240 }} resizeMode="contain" />
          <Text style={{ color: colors.gold, fontSize: 11, fontWeight: '700', marginTop: 4, letterSpacing: 0.5 }}>{tr('Help')}</Text>
        </Pressable>
        <Image source={require('../../../assets/logo-banner.jpg')} accessibilityLabel="Salon24/7, salon management app"
          style={{ width: logoW, height: logoW / 2, alignSelf: 'center' }} resizeMode="cover" />
        <Body style={{ color: '#fff', marginTop: gap, fontSize: small ? 15 : 17, fontWeight: '600', textAlign: 'center', lineHeight: small ? 22 : 26 }}>
          {'Manage Every Service.\nMonitor Every Payment.\nStay in Control.\nAnytime, Anywhere 24/7'}
        </Body>
        <View style={{ height: small ? space(5) : space(8) }} />
        <Button title="I'm staff (PIN sign in)" icon="keypad-outline" variant="secondary" onPress={() => router.push('/staff-login')} />
        <View style={{ height: space(3) }} />
        <Button title="I'm the owner" icon="briefcase-outline" variant="success" onPress={() => router.push('/owner-login')} />
        <Muted style={{ textAlign: 'center', marginTop: space(3), color: 'rgba(255,255,255,0.72)' }}>Staff accounts are created by the shop owner.</Muted>
        <View style={{ flex: 1 }} />
        <PoweredBy compact onDark />
      </View>
    </Screen>
  );
}
