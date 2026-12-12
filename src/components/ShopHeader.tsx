import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
export { PinnedHeaderContext } from '@/components/pinnedHeader';
import { Muted, PlatformBadge, Row, useLayout } from '@/components/ui';
import { useToday } from '@/hooks/useShopData';
import { useQuery } from '@/hooks/useQuery';
import { listNotifications } from '@/lib/api';
import { longDate, shortDate, weekdayLabel } from '@/lib/dates';
import { useShop } from '@/providers/AuthProvider';
import { SubscriptionBanner } from '@/components/SubscriptionBanner';
import { SalonSwitcherSheet } from '@/components/SalonSwitcher';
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

/** Salon name + date, and the SalonQA badge. Stays fixed at the top of every tab while the page scrolls. */
export function ShopHeader({ showAlerts = false }: { showAlerts?: boolean }) {
  const { business, me } = useShop();
  const today = useToday();
  const isOwner = me.role === 'owner';
  const [switching, setSwitching] = useState(false);
  const { contentWidth, isTablet } = useLayout();
  // Long names step down in size so they fit beside the date (and wrap to two lines at most).
  const len = business.name.length;
  const nameSize = (isTablet ? 4 : 0) + (len <= 14 ? 26 : len <= 20 ? 22 : len <= 28 ? 17 : 15);
  return (
    <SafeAreaView edges={['top']} style={{ backgroundColor: colors.goldSoft, borderBottomWidth: 1, borderBottomColor: tint(colors.gold, 0.5) }}>
      <View style={{ width: contentWidth, alignSelf: 'center', paddingHorizontal: space(4), paddingTop: space(2), paddingBottom: space(2) }}>
        <Row style={{ justifyContent: 'space-between' }} gap={space(3)}>
          {/* Owners tap the salon name to switch salons or add another one. */}
          <Pressable disabled={!isOwner} onPress={() => setSwitching(true)} accessibilityRole={isOwner ? 'button' : undefined}
            accessibilityLabel={isOwner ? 'Switch salon' : undefined}
            style={({ pressed }) => [{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }, pressed && { opacity: 0.6 }]}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}
              style={{ flexShrink: 1, fontSize: nameSize, fontWeight: '800', color: colors.ink }}>{business.name}</Text>
            {isOwner && <Ionicons name="chevron-down" size={18} color={colors.goldDeep} />}
          </Pressable>
          {isTablet
            ? <Muted style={{ textAlign: 'right', fontSize: 14 }}>{longDate(today)}</Muted>
            : <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.goldDeep }}>{weekdayLabel(today)}</Text>
                <Text style={{ fontSize: 12, color: colors.inkSoft }}>{shortDate(today)} {today.slice(0, 4)}</Text>
              </View>}
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}><PlatformBadge compact /></View>
          {showAlerts && <AlertsBell />}
        </Row>
        <SubscriptionBanner />
      </View>
      {isOwner && <SalonSwitcherSheet visible={switching} onClose={() => setSwitching(false)} />}
    </SafeAreaView>
  );
}
