import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { tr } from '@/i18n';
import { Button, ErrorBox, Muted, Sheet, Spacer } from '@/components/ui';
import { SalonSummary, useAuth } from '@/providers/AuthProvider';
import { useSync } from '@/providers/SyncProvider';
import { colors, radius, space, tint } from '@/theme';

const STATE: Record<SalonSummary['state'], { label: string; fg: string; bg: string }> = {
  active: { label: 'Active', fg: colors.success, bg: colors.successSoft },
  grace: { label: 'Payment due', fg: colors.warn, bg: colors.warnSoft },
  expired: { label: 'Expired', fg: colors.danger, bg: colors.dangerSoft },
  suspended: { label: 'Paused', fg: colors.danger, bg: colors.dangerSoft },
};

export function SalonStatePill({ state }: { state: SalonSummary['state'] }) {
  const s = STATE[state] ?? STATE.active;
  return (
    <View style={{ backgroundColor: s.bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
      <Text style={{ color: s.fg, fontSize: 11, fontWeight: '800' }}>{s.label}</Text>
    </View>
  );
}

/** Switch to another of the owner's salons on this device. Pending (unsynced) sales stay with their salon. */
export function useSwitchSalon() {
  const { switchSalon, business } = useAuth();
  const sync = useSync();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const go = async (id: string, after?: () => void) => {
    setError(null);
    if (id === business?.id) { after?.(); return true; }
    if (sync.pending.some((p) => !p.failed)) {
      setError('Some sales are still waiting to sync. Connect to the internet and wait for them to finish, then switch.');
      return false;
    }
    setBusy(id);
    try {
      await switchSalon(id);
      after?.();
      router.replace('/dashboard');
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(null);
    }
  };
  return { go, busy, error };
}

export function SalonSwitcherSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { salons, business, refreshSalons } = useAuth();
  const { go, busy, error } = useSwitchSalon();
  useEffect(() => { if (visible) refreshSalons(); }, [visible, refreshSalons]);
  return (
    <Sheet visible={visible} onClose={onClose} title="Your salons">
      <ErrorBox message={error} />
      {salons.map((s) => {
        const current = s.id === business?.id;
        return (
          <Pressable key={s.id} onPress={() => go(s.id, onClose)} disabled={!!busy}
            style={({ pressed }) => [{
              flexDirection: 'row', alignItems: 'center', gap: 10, padding: space(3), marginBottom: space(2),
              borderRadius: radius.md, borderWidth: current ? 2 : 1,
              borderColor: current ? colors.gold : tint(colors.gold, 0.35),
              backgroundColor: current ? colors.goldSoft : colors.card,
            }, pressed && { opacity: 0.7 }]}>
            <Ionicons name={current ? 'checkmark-circle' : 'storefront-outline'} size={22} color={current ? colors.goldDeep : colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink }} numberOfLines={2}>{s.name}</Text>
              <Muted>{tr('Shop code {code}', { code: s.shop_code })}</Muted>
            </View>
            <SalonStatePill state={s.state} />
          </Pressable>
        );
      })}
      <Spacer h={space(2)} />
      {salons.length > 1 && (
        <>
          <Button title="All salons overview" icon="stats-chart-outline" variant="secondary" onPress={() => { onClose(); router.push('/all-salons'); }} />
          <Spacer h={space(2)} />
        </>
      )}
      <Button title="Add another salon" icon="add-circle-outline" variant="ghost" onPress={() => { onClose(); router.push('/add-salon'); }} />
      <Muted style={{ textAlign: 'center', marginTop: space(2) }}>Each salon has its own staff, shop code and subscription.</Muted>
    </Sheet>
  );
}
