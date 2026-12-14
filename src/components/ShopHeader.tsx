import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { tr } from '@/i18n';
import { SafeAreaView } from 'react-native-safe-area-context';
export { PinnedHeaderContext } from '@/components/pinnedHeader';
import { Row, useLayout } from '@/components/ui';
import { useToday } from '@/hooks/useShopData';
import { useQuery } from '@/hooks/useQuery';
import { listNotifications } from '@/lib/api';
import { longDate, shortDate, weekdayLabel } from '@/lib/dates';
import { useAuth, useShop } from '@/providers/AuthProvider';
import { SubscriptionBanner, SubscriptionDot } from '@/components/SubscriptionBanner';
import { useSubscription } from '@/providers/SubscriptionProvider';
import { SalonSwitcherSheet } from '@/components/SalonSwitcher';
import { SalonLogo } from '@/components/SalonLogo';
import { colors, space, tint } from '@/theme';

function AlertsBell() {
  const alerts = useQuery(() => listNotifications(20), []);
  const unread = (alerts.data ?? []).filter((a) => !a.read_at).length;
  return (
    <Pressable onPress={() => router.push('/alerts')} hitSlop={10} style={{ padding: 6 }} accessibilityLabel="Alerts">
      <Ionicons name="notifications-outline" size={26} color={colors.ink} />
      {unread > 0 && (
        <View style={{ position: 'absolute', right: 0, top: 0, backgroundColor: colors.danger, borderRadius: 9, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
          <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{unread}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** Small gold Salon24/7 "S" badge: the platform the salon runs on. */
function PoweredBySalon247() {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={tr('Help')} hitSlop={8} onPress={() => router.push('/help')}
      style={({ pressed }) => [{ backgroundColor: '#01072F', borderRadius: 8, width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(212,165,60,0.5)' }, pressed && { opacity: 0.6 }]}>
      <Image source={require('../../assets/salon247-monogram-gold.png')} style={{ width: 19, height: 22 }} resizeMode="contain" />
    </Pressable>
  );
}

/** Salon logo, name + date, and the Salon24/7 badge. Stays fixed at the top of every tab while the page scrolls. */
export function ShopHeader({ showAlerts = false }: { showAlerts?: boolean }) {
  const { business, me } = useShop();
  const today = useToday();
  const isOwner = me.role === 'owner';
  const { salons } = useAuth();
  const { trial } = useSubscription();
  // The salon switcher (and its arrow) only shows when the owner has more than one salon.
  const multi = isOwner && salons.length > 1;
  const [switching, setSwitching] = useState(false);
  const { contentWidth, isTablet } = useLayout();
  // Long names step down in size so they fit beside the date (and wrap to two lines at most).
  const len = business.name.length;
  const wantSize = (isTablet ? 4 : 0) - (multi ? 2 : 0) + (len <= 12 ? 25 : len <= 16 ? 21 : len <= 22 ? 19 : len <= 28 ? 17 : 15);
  // Fit the name to the space beside the logo and the bell (web/iPhone has no auto-fit).
  const nameRoom = contentWidth - space(8) - (isTablet ? 54 : 46) - space(6) - 84 - (multi ? 22 : 0) - (isOwner ? 22 : 0);
  const nameSize = Math.max(14, Math.min(wantSize, Math.floor(nameRoom / (len * 0.6))));
  return (
    <SafeAreaView edges={['top']} style={{ backgroundColor: colors.goldSoft, borderBottomWidth: 1, borderBottomColor: tint(colors.gold, 0.5) }}>
      <View style={{ width: contentWidth, alignSelf: 'center', paddingHorizontal: space(4), paddingTop: space(2), paddingBottom: space(2) }}>
        <Row gap={space(3)}>
          <SalonLogo name={business.name} url={business.logo_url} size={isTablet ? 54 : 46} />
          <View style={{ flex: 1 }}>
            {/* Owners with several salons tap the name to switch. One salon: plain name (add more in Settings). */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Pressable disabled={!multi} onPress={() => setSwitching(true)} accessibilityRole={multi ? 'button' : undefined}
              accessibilityLabel={multi ? 'Switch salon' : undefined}
              style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 }, pressed && { opacity: 0.6 }]}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}
                style={{ flexShrink: 1, fontSize: nameSize, fontWeight: '800', color: colors.ink }}>{business.name}</Text>
              {multi && <Ionicons name="chevron-down" size={18} color={colors.goldDeep} />}
            </Pressable>
            {isOwner && <SubscriptionDot />}
            </View>
            <Text style={{ fontSize: 13, color: colors.inkSoft, marginTop: 1 }} numberOfLines={1}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: colors.goldDeep }}>{weekdayLabel(today)}</Text>
              {'  '}{isTablet ? longDate(today) : `${shortDate(today)} ${today.slice(0, 4)}`}
            </Text>
          </View>
          {/* Salon24/7 sits at the side as "powered by", so the salon's own name and logo lead. */}
          <View style={{ alignItems: 'flex-end', justifyContent: 'center', gap: 4 }}>
            {showAlerts && <AlertsBell />}
            <PoweredBySalon247 />
          </View>
        </Row>
        {(!isOwner || trial) && <SubscriptionBanner />}
      </View>
      {multi && <SalonSwitcherSheet visible={switching} onClose={() => setSwitching(false)} />}
    </SafeAreaView>
  );
}
