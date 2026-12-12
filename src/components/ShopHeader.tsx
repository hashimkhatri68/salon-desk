import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
export { PinnedHeaderContext } from '@/components/pinnedHeader';
import { H1, Muted, PlatformBadge, Row, useLayout } from '@/components/ui';
import { useToday } from '@/hooks/useShopData';
import { useQuery } from '@/hooks/useQuery';
import { listNotifications } from '@/lib/api';
import { longDate } from '@/lib/dates';
import { useShop } from '@/providers/AuthProvider';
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
  const { business } = useShop();
  const today = useToday();
  const { contentWidth } = useLayout();
  return (
    <SafeAreaView edges={['top']} style={{ backgroundColor: colors.goldSoft, borderBottomWidth: 1, borderBottomColor: tint(colors.gold, 0.5) }}>
      <View style={{ width: contentWidth, alignSelf: 'center', paddingHorizontal: space(4), paddingTop: space(2), paddingBottom: space(2) }}>
        <Row style={{ justifyContent: 'space-between' }} gap={space(3)}>
          <H1 numberOfLines={1} style={{ flex: 1 }}>{business.name}</H1>
          <Muted style={{ textAlign: 'right' }}>{longDate(today)}</Muted>
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}><PlatformBadge /></View>
          {showAlerts && <AlertsBell />}
        </Row>
      </View>
    </SafeAreaView>
  );
}
