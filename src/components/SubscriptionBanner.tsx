import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { longDate, parseDay } from '@/lib/dates';
import { useToday } from '@/hooks/useShopData';
import { useSubscription } from '@/providers/SubscriptionProvider';
import { colors, space } from '@/theme';

export const SUPPORT_PHONE = '66443939';

/** Days from today until the paid-until date (0 = ends today). */
function daysLeft(paidUntil: string | null, today: string) {
  if (!paidUntil) return null;
  return Math.round((parseDay(paidUntil).getTime() - parseDay(today).getTime()) / 86400000);
}

const SOON_DAYS = 7;

/**
 * Shown under the title bar. Everyone sees it when the subscription needs attention.
 * The owner also sees when it ends soon, and a small "active" line when all is well.
 */
export function SubscriptionBanner({ owner = false }: { owner?: boolean }) {
  const sub = useSubscription();
  const today = useToday();
  const left = daysLeft(sub.paidUntil, today);

  if (sub.state === 'active') {
    if (!owner) return null;
    if (left !== null && left <= SOON_DAYS) {
      return (
        <Notice tone="warn" icon="alarm-outline" title="Subscription ends soon"
          body={left <= 0 ? `Your subscription ends today (${longDate(sub.paidUntil!)}). Renew to keep recording sales.`
            : left === 1 ? `Your subscription ends tomorrow (${longDate(sub.paidUntil!)}). Renew to keep recording sales.`
            : `Your subscription ends on ${longDate(sub.paidUntil!)} (${left} days left). Renew to keep recording sales.`} />
      );
    }
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space(2), alignSelf: 'flex-start',
        backgroundColor: '#DCFCE7', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
        <Ionicons name="checkmark-circle" size={15} color="#166534" />
        <Text style={{ color: '#166534', fontWeight: '700', fontSize: 12 }}>
          {sub.paidUntil ? `Subscription active until ${longDate(sub.paidUntil)}` : 'Subscription active'}
        </Text>
      </View>
    );
  }
  const grace = sub.state === 'grace';
  return (
    <Notice tone={grace ? 'warn' : 'danger'} icon={grace ? 'time-outline' : 'lock-closed'}
      title={grace ? 'Subscription payment due' : sub.state === 'suspended' ? 'Subscription paused' : 'Subscription expired'}
      body={grace
        ? `Your subscription ended on ${sub.paidUntil ? longDate(sub.paidUntil) : 'its paid-until date'}. Renew before ${sub.graceEnds ? longDate(sub.graceEnds) : 'the grace period ends'} to keep recording sales.`
        : 'Read-only: you can view your data, but new sales, payments and closings are blocked.'} />
  );
}

function Notice({ tone, icon, title, body }: { tone: 'warn' | 'danger'; icon: React.ComponentProps<typeof Ionicons>['name']; title: string; body: string }) {
  const bg = tone === 'warn' ? '#FEF3C7' : '#FEE2E2';
  const fg = tone === 'warn' ? '#92400E' : '#991B1B';
  return (
    <Pressable onPress={() => Linking.openURL(`tel:${SUPPORT_PHONE}`)}
      style={{ backgroundColor: bg, borderRadius: 12, padding: space(3), marginTop: space(2), borderWidth: 1, borderColor: fg + '40' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name={icon} size={18} color={fg} />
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
