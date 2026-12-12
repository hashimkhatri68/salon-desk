import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { longDate } from '@/lib/dates';
import { useSubscription } from '@/providers/SubscriptionProvider';
import { colors, space } from '@/theme';

export const SUPPORT_PHONE = '66443939';

/** Shown under the title bar when the shop's subscription needs attention. */
export function SubscriptionBanner() {
  const sub = useSubscription();
  if (sub.state === 'active') return null;
  const grace = sub.state === 'grace';
  const bg = grace ? '#FEF3C7' : '#FEE2E2';
  const fg = grace ? '#92400E' : '#991B1B';
  const title = grace
    ? 'Subscription payment due'
    : sub.state === 'suspended' ? 'Subscription paused' : 'Subscription expired';
  const body = grace
    ? `Renew before ${sub.graceEnds ? longDate(sub.graceEnds) : 'the grace period ends'} to keep recording sales.`
    : 'Read-only: you can view your data, but new sales, payments and closings are blocked.';
  return (
    <Pressable onPress={() => Linking.openURL(`tel:${SUPPORT_PHONE}`)}
      style={{ backgroundColor: bg, borderRadius: 12, padding: space(3), marginTop: space(2), borderWidth: 1, borderColor: fg + '40' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name={grace ? 'time-outline' : 'lock-closed'} size={18} color={fg} />
        <Text style={{ color: fg, fontWeight: '800', fontSize: 14, flex: 1 }}>{title}</Text>
      </View>
      <Text style={{ color: fg, fontSize: 13, marginTop: 4 }}>{body}</Text>
      <Text style={{ color: fg, fontSize: 13, marginTop: 4, fontWeight: '700' }}>Contact MHK Digital Solutions · Call {SUPPORT_PHONE}</Text>
    </Pressable>
  );
}

/** Replaces a screen's content when a feature or the whole shop is locked. */
export function LockedCard({ title, body }: { title: string; body: string }) {
  return (
    <View style={{ backgroundColor: colors.card, borderRadius: 16, padding: space(5), alignItems: 'center', borderWidth: 1, borderColor: colors.line, marginTop: space(3) }}>
      <View style={{ backgroundColor: colors.primary, borderRadius: 16, padding: 12 }}>
        <Ionicons name="lock-closed" size={26} color={colors.gold} />
      </View>
      <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink, marginTop: space(3), textAlign: 'center' }}>{title}</Text>
      <Text style={{ fontSize: 14, color: colors.inkSoft, marginTop: space(2), textAlign: 'center' }}>{body}</Text>
      <Pressable onPress={() => Linking.openURL(`tel:${SUPPORT_PHONE}`)} style={{ marginTop: space(4), backgroundColor: colors.gold, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 18 }}>
        <Text style={{ color: colors.primary, fontWeight: '800' }}>Call MHK Digital Solutions · {SUPPORT_PHONE}</Text>
      </Pressable>
    </View>
  );
}
