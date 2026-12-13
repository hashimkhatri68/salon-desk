import { router } from 'expo-router';
import React, { useState } from 'react';
import { Switch, View } from 'react-native';
import { Text } from '@/components/Text';
import { Button, Card, Chip, EmptyState, ErrorBox, Field, H2, Label, Loading, Muted, Row, Screen, Segmented, Sheet } from '@/components/ui';
import { useQuery } from '@/hooks/useQuery';
import { AdminShop, adminListShops, adminSetSubscription } from '@/lib/api';
import { addDays, longDate } from '@/lib/dates';
import { FEATURES, useSubscription } from '@/providers/SubscriptionProvider';
import { useAuth } from '@/providers/AuthProvider';
import { colors, space } from '@/theme';

const STATE_STYLE: Record<AdminShop['state'], { label: string; fg: string; bg: string }> = {
  active: { label: 'Active', fg: '#166534', bg: '#DCFCE7' },
  grace: { label: 'Payment due', fg: '#92400E', bg: '#FEF3C7' },
  expired: { label: 'Expired (read-only)', fg: '#991B1B', bg: '#FEE2E2' },
  suspended: { label: 'Paused', fg: '#991B1B', bg: '#FEE2E2' },
};

const todayIso = () => new Date().toISOString().slice(0, 10);
/** Same day n months later (31 Jan + 1 month = 28/29 Feb). */
function plusMonths(day: string, n: number) {
  const [y, m, d] = day.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}

/** MHK Digital Solutions only: switch shops and features on and off, and extend paid-until dates. */
export default function PlatformAdmin() {
  const sub = useSubscription();
  const { isPlatformAdmin, employee, signOut } = useAuth();
  const shops = useQuery(() => adminListShops(), []);
  const [editing, setEditing] = useState<AdminShop | null>(null);

  if (!isPlatformAdmin) {
    return <Screen><EmptyState icon="lock-closed-outline" title="Not available" body="Only the SalonQA platform admin can open this page." /></Screen>;
  }
  const list = shops.data ?? [];
  const count = (s: AdminShop['state']) => list.filter((x) => x.state === s).length;
  return (
    <Screen onRefresh={shops.refresh} refreshing={shops.refreshing}>
      <Muted>Every shop using SalonQA. Tap a shop to change its subscription.</Muted>
      <Row style={{ marginTop: space(3), flexWrap: 'wrap' }}>
        <Muted>{list.length} shops · {count('active')} active · {count('grace')} payment due · {count('expired') + count('suspended')} blocked</Muted>
      </Row>
      <ErrorBox message={shops.error} />
      {shops.loading ? <Loading /> : list.map((s) => {
        const st = STATE_STYLE[s.state];
        const off = Object.entries(s.features ?? {}).filter(([, v]) => v === false).map(([k]) => FEATURES.find((f) => f.key === k)?.label ?? k);
        return (
          <Card key={s.id} onPress={() => setEditing(s)} style={{ marginTop: space(3) }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <H2 style={{ flex: 1 }}>{s.name}</H2>
              <View style={{ backgroundColor: st.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
                <Text style={{ color: st.fg, fontWeight: '700', fontSize: 12 }}>{st.label}</Text>
              </View>
            </Row>
            <Muted>Code {s.shop_code} · {s.staff_count} staff · {s.owner_email ?? 'no owner email'}</Muted>
            <Muted>Paid until: {s.paid_until ? longDate(s.paid_until) : 'no expiry'}{s.paid_until ? ` · ${s.grace_days} days' grace` : ''}</Muted>
            <Muted>Last sale: {s.last_sale_at ? new Date(s.last_sale_at).toLocaleString() : 'none yet'}</Muted>
            {off.length > 0 && <Muted style={{ color: colors.warn }}>Switched off: {off.join(', ')}</Muted>}
            {s.subscription_note ? <Muted>Note: {s.subscription_note}</Muted> : null}
          </Card>
        );
      })}
      {!employee && (
        <Button title="Sign out" icon="log-out-outline" variant="secondary" style={{ marginTop: space(6) }}
          onPress={async () => { await signOut(); router.replace('/'); }} />
      )}
      {editing && <EditShop shop={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); shops.refresh(); sub.refresh(); }} />}
    </Screen>
  );
}

function EditShop({ shop, onClose, onSaved }: { shop: AdminShop; onClose: () => void; onSaved: () => void }) {
  const [status, setStatus] = useState<'active' | 'suspended'>(shop.subscription_status);
  const [paidUntil, setPaidUntil] = useState(shop.paid_until ?? '');
  const [grace, setGrace] = useState(String(shop.grace_days ?? 7));
  const [features, setFeatures] = useState<Record<string, boolean>>({ ...(shop.features ?? {}) });
  const [note, setNote] = useState(shop.subscription_note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const base = paidUntil && paidUntil >= todayIso() ? paidUntil : todayIso();
  const save = async () => {
    setError(null);
    if (paidUntil && !/^\d{4}-\d{2}-\d{2}$/.test(paidUntil)) { setError('Paid until must look like 2027-01-31, or be empty for no expiry.'); return; }
    const g = parseInt(grace, 10);
    if (!(g >= 0 && g <= 90)) { setError('Grace days must be 0 to 90.'); return; }
    setBusy(true);
    try {
      await adminSetSubscription({ businessId: shop.id, status, paidUntil: paidUntil || null, graceDays: g, features, note: note.trim() || null });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible onClose={onClose} title={shop.name}>
      <Label>Shop access</Label>
      <Segmented options={[{ key: 'active', label: 'On' }, { key: 'suspended', label: 'Paused' }]} value={status} onChange={setStatus} />
      <Muted style={{ marginTop: 4, marginBottom: space(3) }}>Paused makes the shop read-only straight away.</Muted>
      <Field label="Paid until (YYYY-MM-DD, empty = no expiry)" value={paidUntil} onChangeText={setPaidUntil} autoCapitalize="none" placeholder="2027-01-31" />
      <Row style={{ flexWrap: 'wrap', marginTop: -space(1), marginBottom: space(3) }}>
        <Chip label="+1 month" onPress={() => setPaidUntil(plusMonths(base, 1))} />
        <Chip label="+3 months" onPress={() => setPaidUntil(plusMonths(base, 3))} />
        <Chip label="+1 year" onPress={() => setPaidUntil(plusMonths(base, 12))} />
        <Chip label="Trial 14 days" onPress={() => setPaidUntil(addDays(todayIso(), 14))} />
        <Chip label="No expiry" onPress={() => setPaidUntil('')} />
      </Row>
      <Field label="Grace days after expiry" value={grace} onChangeText={setGrace} keyboardType="number-pad" />
      <Label>Features</Label>
      {FEATURES.map((f) => (
        <Row key={f.key} style={{ justifyContent: 'space-between', paddingVertical: 6 }}>
          <Text style={{ fontSize: 15, color: colors.ink, flex: 1 }}>{f.label}</Text>
          <Switch value={features[f.key] !== false} onValueChange={(v) => setFeatures((x) => ({ ...x, [f.key]: v }))}
            trackColor={{ true: colors.gold, false: colors.line }} thumbColor={colors.primary} />
        </Row>
      ))}
      <Field style={{ marginTop: space(3) }} label="Note (only you see this)" value={note} onChangeText={setNote} placeholder="e.g. paid QAR 100 by cash on 12 Dec" />
      <ErrorBox message={error} />
      <Button title="Save" icon="checkmark-circle" onPress={save} loading={busy} />
      <Button title="Load services and prices" icon="pricetags-outline" variant="secondary" style={{ marginTop: space(3) }}
        onPress={() => { onClose(); router.push({ pathname: '/admin-services', params: { id: shop.id, name: shop.name } }); }} />
    </Sheet>
  );
}
