import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import type { AdminShop } from '@/lib/api';
import { parseDay } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { colors } from '@/theme';

export const ADMIN_CURRENCY = 'QAR';
export const adminMoney = (n: number | null | undefined) => formatMoney(n ?? 0, ADMIN_CURRENCY);
export const ENDING_DAYS = 14;
export const INACTIVE_DAYS = 7;

export const STATE_STYLE: Record<AdminShop['state'], { label: string; fg: string; bg: string }> = {
  active: { label: 'Active', fg: '#166534', bg: '#DCFCE7' },
  grace: { label: 'Payment due', fg: '#C2410C', bg: '#FFEDD5' },
  expired: { label: 'Expired (read-only)', fg: '#B91C1C', bg: '#FEE2E2' },
  suspended: { label: 'Paused', fg: '#B91C1C', bg: '#FEE2E2' },
};

export const STATE_LABEL: Record<AdminShop['state'], string> = { active: 'Active', grace: 'Payment due', expired: 'Expired', suspended: 'Paused' };
export const METHOD_LABEL: Record<string, string> = { cash: 'Cash', card: 'Card', transfer: 'Bank transfer', other: 'Other' };

export const todayIso = () => new Date().toISOString().slice(0, 10);
export function daysUntil(day: string | null, today = todayIso()) {
  if (!day) return null;
  return Math.round((parseDay(day).getTime() - parseDay(today).getTime()) / 86400000);
}
/** Days since the last sale (or since the salon joined, if it never sold anything). */
export function idleDays(s: AdminShop) {
  const from = s.last_sale_at ?? s.created_at;
  return Math.floor((Date.now() - new Date(from).getTime()) / 86400000);
}
export const isEndingSoon = (s: AdminShop) => {
  const d = daysUntil(s.paid_until);
  return s.state === 'active' && d !== null && d <= ENDING_DAYS;
};
export const isInactive = (s: AdminShop) => s.state !== 'suspended' && idleDays(s) >= INACTIVE_DAYS;

/** Phone digits for calls and WhatsApp. Qatar numbers (8 digits) get +974. */
export function phoneDigits(phone: string | null | undefined) {
  const d = (phone ?? '').replace(/[^0-9]/g, '').replace(/^00/, '');
  if (!d) return null;
  return d.length === 8 ? `974${d}` : d;
}

export function StatePill({ state, trial }: { state: AdminShop['state']; trial?: boolean }) {
  const st = trial && state === 'active' ? { label: 'Free trial', fg: '#1D4ED8', bg: '#DBEAFE' }
    : trial && state === 'expired' ? { label: 'Trial ended', fg: STATE_STYLE.expired.fg, bg: STATE_STYLE.expired.bg }
    : STATE_STYLE[state];
  return (
    <View style={{ backgroundColor: st.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
      <Text style={{ color: st.fg, fontWeight: '700', fontSize: 12 }}>{st.label}</Text>
    </View>
  );
}

function ContactButton({ icon, label, color, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; color: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: color + '55', backgroundColor: color + '12',
        borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 }, pressed && { opacity: 0.6 }]}>
      <Ionicons name={icon} size={15} color={color} />
      <Text style={{ color, fontWeight: '700', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

/** Call / WhatsApp / Email buttons for a salon owner. */
export function ContactButtons({ phone, email, message }: { phone: string | null; email?: string | null; message?: string }) {
  const p = phoneDigits(phone);
  if (!p && !email) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
      {p && <ContactButton icon="call-outline" label="Call" color={colors.primary} onPress={() => Linking.openURL(`tel:+${p}`)} />}
      {p && <ContactButton icon="logo-whatsapp" label="WhatsApp" color="#15803D"
        onPress={() => Linking.openURL(`https://wa.me/${p}${message ? `?text=${encodeURIComponent(message)}` : ''}`)} />}
      {email && <ContactButton icon="mail-outline" label="Email" color={colors.goldDeep} onPress={() => Linking.openURL(`mailto:${email}`)} />}
    </View>
  );
}
