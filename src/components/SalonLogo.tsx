import React from 'react';
import { Image, View } from 'react-native';
import { Text } from '@/components/Text';
import { colors, tint } from '@/theme';

/** The salon's own logo, or its first letter in a gold circle when none is uploaded. */
export function SalonLogo({ name, url, size = 44 }: { name: string; url?: string | null; size?: number }) {
  const r = Math.round(size * 0.24);
  if (url) {
    return (
      <Image source={{ uri: url }} accessibilityLabel={`${name} logo`} resizeMode="cover"
        style={{ width: size, height: size, borderRadius: r, backgroundColor: '#fff', borderWidth: 1, borderColor: tint(colors.gold, 0.5) }} />
    );
  }
  const letter = (name.trim()[0] ?? 'S').toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: r, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: tint(colors.gold, 0.6) }}>
      <Text style={{ color: colors.gold, fontSize: Math.round(size * 0.48), fontWeight: '800' }}>{letter}</Text>
    </View>
  );
}
