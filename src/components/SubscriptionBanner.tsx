import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { longDate, parseDay } from '@/lib/dates';
import { useToday } from '@/hooks/useShopData';
import { useSubscription } from '@/providers/SubscriptionProvider';
import { tr } from '@/i18n';
import { colors, space } from '@/theme';

export const SUPPORT_PHONE = '\u2066+974\u201166443939\u2069'; // left-to-right inside Arabic text, with a non-breaking hyphen
/** Same number for tel: and WhatsApp links, in international format. */
export const SUPPORT_TEL = '+97466443939';

export const SUPPORT_WHATSAPP = 'https://wa.me/97466443939';

/** "Call or WhatsApp +974-66443939" with a Call and a WhatsApp button. */
export function SupportContact({ color, onColor }: { color: string; onColor: string }) {
  const btn = { flex: 1, backgroundColor: color, borderRadius: 10, paddingVertical: 10, alignItems: 'center' as const, flexDirection: 'row' as const, justifyContent: 'center' as const, gap: 6 };
  return (
    <View style={{ marginTop: space(3), alignSelf: 'stretch' }}>
      <Text style={{ color, fontWeight: '700', fontSize: 13, textAlign: 'center' }}>{tr('Call or WhatsApp {phone}', { phone: SUPPORT_PHONE })}</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
        <Pressable accessibilityRole="button" onPress={() => Linking.openURL(`tel:${SUPPORT_TEL}`)} style={btn}>
          <Ionicons name="call" size={16} color={onColor} /><Text style={{ color: onColor, fontWeight: '800' }}>{tr('Call')}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => Linking.openURL(SUPPORT_WHATSAPP)} style={btn}>
          <Ionicons name="logo-whatsapp" size={16} color={onColor} /><Text style={{ color: onColor, fontWeight: '800' }}>WhatsApp</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Days from today until the paid-until date (0 = ends today). */
function daysLeft(paidUntil: string | null, today: string) {
  if (!paidUntil) return null;
  return Math.round((parseDay(paidUntil).getTime() - parseDay(today).getTime()) / 86400000);
}

const SOON_DAYS = 7;
const TONES = {
  ok: { fg: '#166534', bg: '#DCFCE7', icon: 'checkmark-circle' },
  warn: { fg: '#C2410C', bg: '#FFEDD5', icon: 'alert-circle' },
  danger: { fg: '#B91C1C', bg: '#FEE2E2', icon: 'close-circle' },
} as const;

/** The salon's subscription as green (fine), orange (owner should act soon) or red (expired or paused). */
export function useSubscriptionStatus() {
  const sub = useSubscription();
  const today = useToday();
  const left = daysLeft(sub.paidUntil, today);
  const until = sub.paidUntil ? longDate(sub.paidUntil) : null;
  if (sub.trial && sub.state === 'active') {
    const n = Math.max(left ?? 0, 0);
    return { tone: n <= 2 ? 'warn' as const : 'ok' as const, title: 'Free trial',
      body: n === 0 ? `Your free trial ends today. Call or WhatsApp ${SUPPORT_PHONE} to subscribe.`
        : n === 1 ? `Your free trial ends tomorrow. Call or WhatsApp ${SUPPORT_PHONE} to subscribe.`
        : `${n} days left in your free trial (until ${until}).` };
  }
  if (sub.trial && sub.state === 'expired') {
    return { tone: 'danger' as const, title: 'Free trial ended',
      body: `Your free trial has ended. Call or WhatsApp ${SUPPORT_PHONE} to subscribe.` };
  }
  if (sub.state === 'active') {
    if (left !== null && left <= SOON_DAYS) {
      return { tone: 'warn' as const, title: 'Subscription ends soon',
        body: left <= 0 ? `Your subscription ends today (${until}). Renew to keep recording sales.`
          : left === 1 ? `Your subscription ends tomorrow (${until}). Renew to keep recording sales.`
          : `Your subscription ends on ${until} (${left} days left). Renew to keep recording sales.` };
    }
    return { tone: 'ok' as const, title: 'Subscription active', body: until ? `Paid until ${until}.` : 'No end date.' };
  }
  if (sub.state === 'grace') {
    return { tone: 'warn' as const, title: 'Subscription payment due',
      body: `Your subscription ended on ${until ?? 'its paid-until date'}. Renew before ${sub.graceEnds ? longDate(sub.graceEnds) : 'the grace period ends'} to keep recording sales.` };
  }
  return { tone: 'danger' as const, title: sub.state === 'suspended' ? 'Subscription paused' : 'Subscription expired',
    body: 'Read-only: you can view your data, but new sales, payments and closings are blocked.' };
}

/** Owner: a small tick beside the salon name. Green is fine; orange and red open Settings to explain. */
export function SubscriptionDot() {
  const st = useSubscriptionStatus();
  const t = TONES[st.tone];
  return (
    <Pressable onPress={() => router.push('/settings')} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr(st.title)}
      style={({ pressed }) => [{ marginLeft: 2 }, pressed && { opacity: 0.6 }]}>
      <Ionicons name={t.icon} size={20} color={t.fg} />
    </Pressable>
  );
}

/** Settings: the subscription's state, with what to do when it needs attention. */
export function SubscriptionCard() {
  const st = useSubscriptionStatus();
  const t = TONES[st.tone];
  return (
    <View style={{ backgroundColor: t.bg, borderRadius: 14, padding: space(4), marginBottom: space(4), borderWidth: st.tone === 'ok' ? 1 : 2, borderColor: t.fg + (st.tone === 'ok' ? '30' : '90') }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name={t.icon} size={22} color={t.fg} />
        <Text style={{ color: t.fg, fontWeight: '800', fontSize: 16, flex: 1 }}>{st.title}</Text>
      </View>
      <Text style={{ color: t.fg, fontSize: 14, marginTop: 6 }}>{st.body}</Text>
      {st.tone !== 'ok' && (
        <SupportContact color={t.fg} onColor="#fff" />
      )}
    </View>
  );
}

/** Under the title bar: for staff when the subscription is due or blocked (they can't open Settings), and for everyone during the free trial. */
export function SubscriptionBanner() {
  const sub = useSubscription();
  const st = useSubscriptionStatus();
  if (sub.state === 'active' && !sub.trial) return null;
  const t = TONES[st.tone];
  return (
    <Pressable onPress={() => Linking.openURL(SUPPORT_WHATSAPP)}
      style={{ backgroundColor: t.bg, borderRadius: 12, padding: space(3), marginTop: space(2), borderWidth: 1, borderColor: t.fg + '40' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name={t.icon} size={18} color={t.fg} />
        <Text style={{ color: t.fg, fontWeight: '800', fontSize: 14, flex: 1 }}>{st.title}</Text>
      </View>
      <Text style={{ color: t.fg, fontSize: 13, marginTop: 4 }}>{st.body}</Text>
      {st.tone !== 'ok' && !st.body.includes(SUPPORT_PHONE) && (
        <Text style={{ color: t.fg, fontSize: 13, marginTop: 4, fontWeight: '700' }}>{tr('Contact MHK Digital Solutions: call or WhatsApp {phone}', { phone: SUPPORT_PHONE })}</Text>
      )}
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
      <SupportContact color={colors.primary} onColor={colors.gold} />
    </View>
  );
}
