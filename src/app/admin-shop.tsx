import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Switch, View } from 'react-native';
import { Text } from '@/components/Text';
import { Body, Button, Card, Chip, EmptyState, ErrorBox, Field, H1, Label, ListRow, Loading, Muted, Row, Screen, SectionHeader, Segmented, Sheet } from '@/components/ui';
import { ContactButtons, ENDING_DAYS, METHOD_LABEL, StatePill, adminMoney, daysUntil, idleDays, todayIso } from '@/components/admin/shared';
import { useQuery } from '@/hooks/useQuery';
import { tr } from '@/i18n';
import { AdminPayment, AdminShop, adminAssignShopCode, adminDeletePayment, adminListPayments, adminListShops, adminRecordPayment, adminSetShopInfo, adminSetSubscription, adminShopStaff } from '@/lib/api';
import { COUNTRIES } from '@/lib/countries';
import { addDays, longDate } from '@/lib/dates';
import { parseAmount } from '@/lib/money';
import { useAuth } from '@/providers/AuthProvider';
import { FEATURES, useSubscription } from '@/providers/SubscriptionProvider';
import { colors, space } from '@/theme';

/** Same day n months later (31 Jan + 1 month = 28/29 Feb). */
function plusMonths(day: string, n: number) {
  const [y, m, d] = day.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}

/** Platform admin: one salon in detail, with its subscription, payments and staff. */
export default function AdminShopScreen() {
  const { isPlatformAdmin } = useAuth();
  const sub = useSubscription();
  const { id } = useLocalSearchParams<{ id: string }>();
  const shops = useQuery(() => adminListShops(), [id]);
  const payments = useQuery(() => adminListPayments({ businessId: id }), [id]);
  const staff = useQuery(() => adminShopStaff(id), [id]);
  const [sheet, setSheet] = useState<'sub' | 'pay' | 'info' | null>(null);

  if (!isPlatformAdmin) {
    return <Screen><EmptyState icon="lock-closed-outline" title="Not available" body="Only the Salon24/7 platform admin can open this page." /></Screen>;
  }
  const s = shops.data?.find((x) => x.id === id);
  if (shops.loading) return <Screen><Loading /></Screen>;
  if (!s) return <Screen><ErrorBox message={shops.error} /><EmptyState icon="storefront-outline" title="Salon not found" /></Screen>;

  const reload = () => { shops.reload(); payments.reload(); sub.refresh(); };
  const left = daysUntil(s.paid_until);
  const idle = idleDays(s);
  const off = Object.entries(s.features ?? {}).filter(([, v]) => v === false).map(([k]) => FEATURES.find((f) => f.key === k)?.label ?? k);

  const giveCode = (cc: string, countryName: string) => {
    Alert.alert(tr('Give a new shop code?'), tr('{salon} gets a new {country} code starting with {cc}. Tell the owner and staff the new code.', { salon: s.name, country: tr(countryName), cc }), [
      { text: tr('Cancel'), style: 'cancel' },
      { text: tr('Give new code'), onPress: async () => {
        try { const code = await adminAssignShopCode(s.id, cc); shops.reload(); Alert.alert(tr('New shop code'), code); }
        catch (e) { Alert.alert(tr('Could not change the code'), e instanceof Error ? e.message : String(e)); }
      } },
    ]);
  };

  const removePayment = (p: AdminPayment) => {
    Alert.alert(tr('Delete this payment?'), tr('{amount} on {date}. The paid-until date is not changed.', { amount: adminMoney(p.amount), date: longDate(p.paid_on) }), [
      { text: tr('Cancel'), style: 'cancel' },
      { text: tr('Delete'), style: 'destructive', onPress: async () => { await adminDeletePayment(p.id); payments.reload(); shops.reload(); } },
    ]);
  };

  return (
    <Screen onRefresh={reload} refreshing={shops.refreshing}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <H1 style={{ flex: 1 }}>{s.name}</H1>
        <StatePill state={s.state} trial={s.trial} />
      </Row>
      <Muted>{tr('Joined {date}', { date: longDate(s.created_at.slice(0, 10)) })} · {tr('Code {code}', { code: s.shop_code })}</Muted>

      <SectionHeader title="Shop code" />
      <Card>
        <Body style={{ fontSize: 22, fontWeight: '800', color: colors.primary, letterSpacing: 1 }}>{s.shop_code}</Body>
        {!/^[A-Z]{2}[0-9]{4,5}$/.test(s.shop_code) && <Muted>{tr('This salon still has an old-style code.')}</Muted>}
        <Muted style={{ marginTop: 4 }}>{tr('Pick the country to give a new code in the standard format. Staff keep their username and PIN; they just type the new code.')}</Muted>
        <Row style={{ flexWrap: 'wrap', marginTop: space(2) }}>
          {COUNTRIES.map((c) => <Chip key={c.code} label={`${c.flag} ${c.code}`} onPress={() => giveCode(c.code, c.name)} />)}
        </Row>
      </Card>

      <SectionHeader title="Owner" />
      <Card>
        <Body style={{ fontWeight: '700' }}>{s.owner_name ?? '—'}</Body>
        <Muted>{s.owner_email ?? 'No email'}</Muted>
        <Muted>{s.contact_phone ?? tr('No phone number yet')}</Muted>
        <ContactButtons phone={s.contact_phone} email={s.owner_email} message={tr('Hello from Salon24/7 about {salon}.', { salon: s.name })} />
      </Card>

      <SectionHeader title="Subscription" />
      <Card>
        <Row style={{ justifyContent: 'space-between' }}><Muted>Paid until</Muted>
          <Body style={{ fontWeight: '700', color: left !== null && left <= ENDING_DAYS ? '#C2410C' : colors.ink }}>
            {s.paid_until ? `${longDate(s.paid_until)}${left !== null && left >= 0 ? ` (${tr('{n} days left', { n: left })})` : ''}` : tr('No expiry')}
          </Body></Row>
        <Row style={{ justifyContent: 'space-between' }}><Muted>Grace days after expiry</Muted><Body>{s.grace_days}</Body></Row>
        <Row style={{ justifyContent: 'space-between' }}><Muted>Monthly fee</Muted><Body style={{ fontWeight: '700' }}>{s.monthly_fee !== null ? adminMoney(s.monthly_fee) : tr('Not set')}</Body></Row>
        <Row style={{ justifyContent: 'space-between' }}><Muted>Paid this month</Muted><Body>{adminMoney(s.paid_this_month)}</Body></Row>
        <Row style={{ justifyContent: 'space-between' }}><Muted>Last payment</Muted><Body>{s.last_payment_on ? longDate(s.last_payment_on) : tr('None recorded')}</Body></Row>
        {off.length > 0 && <Muted style={{ color: colors.warn }}>{tr('Switched off')}: {off.map((o) => tr(o)).join(', ')}</Muted>}
        {s.subscription_note ? <Muted>Note: {s.subscription_note}</Muted> : null}
        <Button title="Record a payment" icon="cash-outline" onPress={() => setSheet('pay')} style={{ marginTop: space(3) }} />
        <Button title="Change dates or access" icon="options-outline" variant="secondary" size="md" onPress={() => setSheet('sub')} style={{ marginTop: space(2) }} />
        <Button title="Fee and phone" icon="create-outline" variant="secondary" size="md" onPress={() => setSheet('info')} style={{ marginTop: space(2) }} />
      </Card>

      <SectionHeader title="Usage" />
      <Card>
        <Row style={{ justifyContent: 'space-between' }}><Muted>Sales this month</Muted><Body style={{ fontWeight: '700' }}>{s.month_sales} · {s.month_net.toFixed(2)} {s.currency}</Body></Row>
        <Row style={{ justifyContent: 'space-between' }}><Muted>Last sale</Muted><Body>{s.last_sale_at ? new Date(s.last_sale_at).toLocaleString() : tr('none yet')}</Body></Row>
        <Row style={{ justifyContent: 'space-between' }}><Muted>Services</Muted><Body>{s.services_count}</Body></Row>
        {idle >= 7 && s.state !== 'suspended' && <Body style={{ color: '#C2410C', fontWeight: '700', marginTop: 4 }}>{tr('No sales for {n} days', { n: idle })}</Body>}
        <Button title="Load services and prices" icon="pricetags-outline" variant="secondary" size="md" style={{ marginTop: space(3) }}
          onPress={() => router.push({ pathname: '/admin-services', params: { id: s.id, name: s.name, currency: s.currency } })} />
      </Card>

      <SectionHeader title={tr('Payment history ({n})', { n: payments.data?.length ?? 0 })} />
      {(payments.data ?? []).length > 0 && <Muted style={{ marginBottom: space(2) }}>Tap a payment to delete it.</Muted>}
      <Card style={{ paddingVertical: 0 }}>
        {(payments.data ?? []).length === 0 ? <Muted style={{ paddingVertical: space(4) }}>No payments recorded yet.</Muted> :
          (payments.data ?? []).map((p) => (
            <ListRow key={p.id} title={`${adminMoney(p.amount)} · ${tr(METHOD_LABEL[p.method])}`}
              subtitle={[longDate(p.paid_on), p.months ? tr('{n} months', { n: p.months }) : null, p.paid_until ? tr('until {date}', { date: longDate(p.paid_until) }) : null, p.note].filter(Boolean).join(' · ')}
              onPress={() => removePayment(p)} />
          ))}
      </Card>
      <ErrorBox message={payments.error} />

      <SectionHeader title={tr('Staff ({n})', { n: staff.data?.length ?? 0 })} />
      <Card style={{ paddingVertical: 0 }}>
        {(staff.data ?? []).map((e) => (
          <ListRow key={e.id} title={e.name} subtitle={[tr(e.role === 'owner' ? 'Owner' : e.role === 'cashier' ? 'Cashier' : 'Stylist / Barber'), e.username, e.active ? null : tr('Inactive')].filter(Boolean).join(' · ')} />
        ))}
      </Card>

      {sheet === 'sub' && <EditShop shop={s} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); reload(); }} />}
      {sheet === 'pay' && <RecordPayment shop={s} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); reload(); }} />}
      {sheet === 'info' && <EditInfo shop={s} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); reload(); }} />}
    </Screen>
  );
}

function RecordPayment({ shop, onClose, onSaved }: { shop: AdminShop; onClose: () => void; onSaved: () => void }) {
  const [months, setMonths] = useState(1);
  const [amount, setAmount] = useState(shop.monthly_fee ? String(shop.monthly_fee) : '');
  const [method, setMethod] = useState<AdminPayment['method']>('cash');
  const [paidOn, setPaidOn] = useState(todayIso());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pickMonths = (n: number) => { setMonths(n); if (shop.monthly_fee) setAmount(String(shop.monthly_fee * n)); };
  const base = shop.paid_until && shop.paid_until >= todayIso() ? shop.paid_until : todayIso();

  const save = async () => {
    setError(null);
    const a = parseAmount(amount);
    if (a === null || a < 0) return setError('Enter the amount received');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) return setError('Date must look like 2027-01-31');
    setBusy(true);
    try {
      await adminRecordPayment({ businessId: shop.id, paidOn, amount: a, method, months, note: note.trim() || null });
      onSaved();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };

  return (
    <Sheet visible onClose={onClose} title="Record a payment">
      <Label>Extends the subscription by</Label>
      <Row style={{ flexWrap: 'wrap', marginBottom: space(1) }}>
        {[0, 1, 3, 6, 12].map((n) => <Chip key={n} label={n === 0 ? tr('No change') : n === 12 ? tr('1 year') : n === 1 ? tr('1 month') : tr('{n} months', { n })} selected={months === n} onPress={() => pickMonths(n)} />)}
      </Row>
      <Muted style={{ marginBottom: space(3) }}>
        {months > 0 ? tr('New paid-until date: {date}', { date: longDate(plusMonths(base, months)) }) : tr('The paid-until date stays as it is.')}
      </Muted>
      <Field label="Amount received (QAR)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
      <Label>Paid by</Label>
      <Segmented options={[{ key: 'cash', label: 'Cash' }, { key: 'card', label: 'Card' }, { key: 'transfer', label: 'Transfer' }, { key: 'other', label: 'Other' }]}
        value={method} onChange={setMethod} />
      <Field style={{ marginTop: space(3) }} label="Date received (YYYY-MM-DD)" value={paidOn} onChangeText={setPaidOn} autoCapitalize="none" />
      <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="e.g. receipt 104" />
      <ErrorBox message={error} />
      <Button title="Save payment" icon="checkmark-circle" onPress={save} loading={busy} />
    </Sheet>
  );
}

function EditInfo({ shop, onClose, onSaved }: { shop: AdminShop; onClose: () => void; onSaved: () => void }) {
  const [fee, setFee] = useState(shop.monthly_fee !== null ? String(shop.monthly_fee) : '');
  const [phone, setPhone] = useState(shop.contact_phone ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setError(null);
    const f = fee.trim() === '' ? null : parseAmount(fee);
    if (fee.trim() !== '' && (f === null || f < 0)) return setError('Enter the monthly fee, or leave it empty');
    setBusy(true);
    try { await adminSetShopInfo(shop.id, f, phone.trim() || null); onSaved(); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet visible onClose={onClose} title="Fee and phone">
      <Field label="Monthly fee (QAR)" value={fee} onChangeText={setFee} keyboardType="decimal-pad" placeholder="e.g. 100" />
      <Field label="Owner mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" hint="Qatar numbers can be typed without +974." />
      <ErrorBox message={error} />
      <Button title="Save" icon="checkmark-circle" onPress={save} loading={busy} />
    </Sheet>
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
    </Sheet>
  );
}
