import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { colors } from '@/theme';

const BG = '#03062F'; // same navy as the logo banner
let playedThisLaunch = false;

/**
 * Opening animation, once per app launch: the Salon24/7 logo on navy, then the screen
 * splits in the middle, the top half slides up and the bottom half slides down.
 */
export function SplitIntro() {
  const { width, height } = useWindowDimensions();
  const [done, setDone] = useState(playedThisLaunch);
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (playedThisLaunch) return;
    playedThisLaunch = true;
    const native = Platform.OS !== 'web';
    Animated.sequence([
      Animated.delay(450),
      Animated.timing(t, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.cubic), useNativeDriver: native }),
    ]).start(() => setDone(true));
  }, [t]);
  if (done) return null;

  const half = height / 2;
  const logoW = Math.min(440, width * 0.85);
  // The full logo is drawn in both halves; each half only shows its own part, so it looks like one picture that splits.
  const art = (
    <View style={{ width, height, alignItems: 'center', justifyContent: 'center', backgroundColor: BG }}>
      <Image source={require('../../assets/logo-banner.jpg')} style={{ width: logoW, height: logoW / 2 }} resizeMode="contain" />
    </View>
  );
  const seam = { position: 'absolute' as const, left: 0, right: 0, height: 2, backgroundColor: colors.gold };
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 100 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={{ position: 'absolute', top: 0, left: 0, width, height: half, overflow: 'hidden',
        transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -half] }) }] }}>
        {art}
        <View style={[seam, { bottom: 0 }]} />
      </Animated.View>
      <Animated.View style={{ position: 'absolute', top: half, left: 0, width, height: height - half, overflow: 'hidden',
        transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, height - half] }) }] }}>
        <View style={{ marginTop: -half }}>{art}</View>
        <View style={[seam, { top: 0 }]} />
      </Animated.View>
    </View>
  );
}
