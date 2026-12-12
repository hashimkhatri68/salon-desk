import { router } from 'expo-router';
import React from 'react';
import { Image, useWindowDimensions, View } from 'react-native';
import { LanguageSwitch } from '@/components/LanguageSwitch';
import { Body, Button, Muted, PoweredBy, Screen, Spacer } from '@/components/ui';
import { colors, space } from '@/theme';

export default function Welcome() {
  const { width } = useWindowDimensions();
  const logoW = Math.min(480, width - space(8));
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={{ maxWidth: 480, width: '100%', alignSelf: 'center', paddingTop: space(10) }}>
        <Image source={require('../../../assets/logo-banner.jpg')} accessibilityLabel="SalonQA, salon and barber management, by MHK Digital Solutions"
          style={{ width: logoW, height: logoW / 1.5, borderRadius: 20 }} resizeMode="cover" />
        <Spacer h={space(6)} />
        <Body style={{ color: colors.inkSoft, marginTop: space(2), fontSize: 18 }}>
          Record every service, track every payment, and see your shop live from anywhere.
        </Body>
        <Spacer h={space(12)} />
        <Button title="I'm staff (PIN sign in)" icon="keypad-outline" onPress={() => router.push('/staff-login')} />
        <Spacer h={space(3)} />
        <Button title="I'm the owner" icon="briefcase-outline" variant="success" onPress={() => router.push('/owner-login')} />
        <Spacer h={space(6)} />
        <Muted style={{ textAlign: 'center' }}>Staff accounts are created by the shop owner.</Muted>
        <Spacer h={space(5)} />
        <LanguageSwitch />
        <PoweredBy />
      </View>
    </Screen>
  );
}
