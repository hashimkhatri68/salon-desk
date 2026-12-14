import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import { colors } from '@/theme';

/** Gold S that slowly dims and glows in a loop while it is on screen. */
export function GlowLogo({ size }: { size: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const ease = Easing.inOut(Easing.sin);
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(t, { toValue: 1, duration: 2200, easing: ease, useNativeDriver: true }),
      Animated.timing(t, { toValue: 0, duration: 2200, easing: ease, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [t]);
  const h = size * 273 / 240;
  const halo = size * 1.9;
  return (
    <View style={{ width: halo, height: h + size * 0.4, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }} accessible={false}>
      {/* Soft gold halo: stacked faint circles fade out from the centre, so the edge has no hard line. */}
      <Animated.View style={{ position: 'absolute', width: halo, height: halo, alignItems: 'center', justifyContent: 'center',
        opacity: t, transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] }) }] }}>
        {[1, 0.86, 0.73, 0.61, 0.5, 0.4].map((k) => (
          <View key={k} style={{ position: 'absolute', width: halo * k, height: halo * k, borderRadius: halo, backgroundColor: colors.gold, opacity: 0.045 }} />
        ))}
      </Animated.View>
      <Animated.Image source={require('../../assets/salon247-monogram-gold.png')} resizeMode="contain"
        style={{ width: size, height: h, opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }} />
    </View>
  );
}
