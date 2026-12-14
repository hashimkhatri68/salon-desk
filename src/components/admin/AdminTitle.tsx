import React from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { tr } from '@/i18n';
import { colors } from '@/theme';

/** Title for the navy admin header: "Salon24/7" in gold, "Admin" in white. */
export function AdminTitle() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
      <Text style={{ color: colors.gold, fontSize: 18, fontWeight: '800' }}>Salon24/7</Text>
      <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '700' }}> {tr('Admin')}</Text>
    </View>
  );
}
