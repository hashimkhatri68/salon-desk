import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Body, Button, H1, Muted, Screen, Spacer } from '@/components/ui';
import { colors, space } from '@/theme';

export default function Welcome() {
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={{ maxWidth: 480, width: '100%', alignSelf: 'center', paddingTop: space(16) }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ backgroundColor: colors.primary, width: 72, height: 72, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.gold }}>
            <Ionicons name="cut" size={38} color={colors.gold} />
          </View>
          <View style={{ backgroundColor: colors.gold, width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 28 }}>
            <Ionicons name="sparkles" size={22} color={colors.primary} />
          </View>
          <View style={{ backgroundColor: colors.card, borderWidth: 2, borderColor: colors.gold, width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 4 }}>
            <Ionicons name="cash-outline" size={17} color={colors.primary} />
          </View>
        </View>
        <Spacer h={space(6)} />
        <H1 style={{ fontSize: 34 }}><H1 style={{ fontSize: 34, color: colors.goldDeep }}>MHK</H1> Saloon App</H1>
        <Body style={{ color: colors.inkSoft, marginTop: space(2), fontSize: 18 }}>
          Record every service, track every payment, and see your shop live from anywhere.
        </Body>
        <Spacer h={space(12)} />
        <Button title="I'm staff (PIN sign in)" icon="keypad-outline" onPress={() => router.push('/staff-login')} />
        <Spacer h={space(3)} />
        <Button title="I'm the owner" icon="briefcase-outline" variant="success" onPress={() => router.push('/owner-login')} />
        <Spacer h={space(6)} />
        <Muted style={{ textAlign: 'center' }}>Staff accounts are created by the shop owner.</Muted>
      </View>
    </Screen>
  );
}
