import { LockedCard } from '@/components/SubscriptionBanner';
import { useSubscription } from '@/providers/SubscriptionProvider';
import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Text } from '@/components/Text';
import { useEmployees, useMoney } from '@/hooks/useShopData';
import { useQuery } from '@/hooks/useQuery';
import { listServices } from '@/lib/api';
import { addService, billTotals, BillLine, cashChange, decrementLine, discountAmount, validateBill } from '@/lib/bill';
import { parseAmount } from '@/lib/money';
import { PAYMENT_METHODS, PaymentMethod, Service } from '@/lib/types';
import { useShop } from '@/providers/AuthProvider';
import { useSync } from '@/providers/SyncProvider';
import { colors, font, radius, shadow, space } from '@/theme';
import { SyncBanner } from './SyncBanner';
import {
  Body, Button, Card, Chip, Divider, EmptyState, ErrorBox, Field, H1, H2, Label, Loading, Muted, Row,
  Screen, Segmented, Sheet, Spacer, useLayout,
} from './ui';

type PayMode = 'now' | 'later';

/**
 * The digital cash register: pick who did it, tap services, optional
 * discount, choose payment, save. Designed for one-handed use in seconds.
 */
export function NewSale() {
  const sub = useSubscription();
  if (sub.readOnly) {
    return (
      <Screen>
        <H1>New sale</H1>
        {sub.trial
          ? <LockedCard title="Your free trial has ended" body="To keep using Salon24/7, subscribe with MHK Digital Solutions. Your data is safe and still visible." />
          : <LockedCard title="New sales are paused" body="This shop's Salon24/7 subscription is not active, so new sales can't be recorded. Your existing data is safe and still visible." />}
      </Screen>
    );
  }
  return <NewSaleForm />;
}

function NewSaleForm() {
  const { me } = useShop();
  const money = useMoney();
  const sync = useSync();
  const { columns, isTablet } = useLayout();
  const services = useQuery(() => listServices(), []);
  const { employees } = useEmployees();
  const canPickEmployee = me.role !== 'barber';
  const canEditPrice = me.role !== 'barber';

  // A cashier rarely does the service, so they must pick who did.
  const [employeeId, setEmployeeId] = useState(me.role === 'cashier' ? '' : me.id);
  const [lines, setLines] = useState<BillLine[]>([]);
  const [discountText, setDiscountText] = useState('');
  const [discountMode, setDiscountMode] = useState<'amount' | 'percent'>('amount');
  // Nothing is chosen for payment until the person picks it, so a sale is never saved as cash by mistake.
  const [payMode, setPayMode] = useState<PayMode | null>(null);
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [tenderedText, setTenderedText] = useState('');
  const [note, setNote] = useState('');
  const [priceEdit, setPriceEdit] = useState<{ line: BillLine; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ total: number; synced: boolean; method: string | null; change: number } | null>(null);

  const gross = billTotals(lines, 0).gross;
  const discount = discountAmount(gross, parseAmount(discountText) ?? 0, discountMode);
  const totals = billTotals(lines, discount);
  const tendered = parseAmount(tenderedText);
  const cash = method === 'cash' && tendered !== null ? cashChange(totals.total, tendered) : null;
  const staff = useMemo(() => employees.filter((e) => e.active), [employees]);

  const tap = (s: Service) => {
    setError(null);
    const next = addService(lines, s);
    setLines(next);
    // Services without a fixed price (e.g. "Other") ask for the price straight away.
    if (Number(s.price) === 0 && !lines.some((l) => l.service_id === s.id)) {
      const line = next.find((l) => l.service_id === s.id)!;
      setPriceEdit({ line, text: '' });
    }
  };

  const reset = () => {
    if (me.role === 'cashier') setEmployeeId('');
    setLines([]); setDiscountText(''); setTenderedText(''); setNote(''); setError(null); setDone(null);
    setPayMode(null); setMethod(null);
  };

  const save = async () => {
    const problem = !employeeId ? 'Choose who did the service' : validateBill(lines, discount);
    if (problem) { setError(problem); return; }
    if (!payMode) { setError('Choose Paid now or Pay later'); return; }
    if (payMode === 'now' && !method) { setError('Choose how the customer paid'); return; }
    if (payMode === 'now' && method === 'cash' && tendered !== null && tendered < totals.total) {
      setError('Cash given is less than the total. Use "Pay later" for part payments.'); return;
    }
    setSaving(true);
    setError(null);
    try {
      const saleId = sync.newId();
      const payments = payMode === 'now' && totals.total > 0
        ? [{ id: sync.newId(), method: method as PaymentMethod, amount: totals.total }] : [];
      const r = await sync.recordSale({
        id: saleId,
        employee_id: employeeId,
        discount,
        note: note.trim() || null,
        items: lines.map((l) => ({ service_id: l.service_id, service_name: l.service_name, unit_price: l.unit_price, quantity: l.quantity })),
        payments,
      });
      if (r.error) { setError(r.error); return; }
      setDone({ total: totals.total, synced: r.synced, method: payments.length ? method : null, change: cash?.change ?? 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    return (
      <Screen>
        <View style={{ alignItems: 'center', paddingVertical: space(10) }}>
          <View style={{ backgroundColor: colors.successSoft, borderRadius: 999, padding: space(5) }}>
            <Ionicons name="checkmark" size={56} color={colors.success} />
          </View>
          <H1 style={{ marginTop: space(5) }}>{money(done.total)}</H1>
          <Body style={{ marginTop: space(2), color: colors.inkSoft }}>
            {done.method ? `Paid by ${PAYMENT_METHODS.find((m) => m.key === done.method)?.label.toLowerCase()}` : 'Saved as unpaid. The cashier can take payment.'}
          </Body>
          {done.change > 0 && (
            <Card style={{ marginTop: space(4), backgroundColor: colors.warnSoft }}>
              <Body style={{ fontWeight: '800', color: colors.warn, fontSize: 20 }}>Give change: {money(done.change)}</Body>
            </Card>
          )}
          <Muted style={{ marginTop: space(3) }}>
            {done.synced ? 'Saved and synced to all devices.' : 'Saved on this phone. It will sync automatically when online.'}
          </Muted>
        </View>
        <Button title="New sale" icon="add" onPress={reset} />
      </Screen>
    );
  }

  const tileWidth = `${100 / columns - 2}%` as const;

  const methodLabel = method ? PAYMENT_METHODS.find((m) => m.key === method)?.label : null;
  const ready = lines.length > 0 && (payMode === 'later' || (payMode === 'now' && !!method));
  const saveTitle = lines.length === 0 ? 'Add a service to start'
    : !payMode ? 'Choose payment to save'
    : payMode === 'now' && !method ? 'Choose how they paid'
    : payMode === 'now' ? `Save & mark paid (${methodLabel})` : 'Save as unpaid';
  const footer = (
    <View style={{ backgroundColor: colors.card, paddingHorizontal: space(4), paddingVertical: space(3), borderTopWidth: 1, borderTopColor: colors.line, ...shadow }}>
      <View style={{ maxWidth: 1100, width: '100%', alignSelf: 'center' }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: space(2) }}>
          <Muted>{totals.serviceCount} {totals.serviceCount === 1 ? 'service' : 'services'}{totals.discount > 0 ? ` · ${money(totals.discount)} off` : ''}</Muted>
          <Text style={{ fontSize: 22, fontWeight: '800', color: colors.ink }}>{money(totals.total)}</Text>
        </Row>
        <Button
          title={saveTitle}
          icon={ready ? 'checkmark-circle' : undefined}
          variant={payMode === 'later' ? 'primary' : 'success'}
          size="md"
          onPress={save}
          loading={saving}
          disabled={!ready}
        />
      </View>
    </View>
  );

  return (
    <Screen footer={footer}>
      <SyncBanner />
      <H1>New sale</H1>
      <Spacer h={space(3)} />

      {canPickEmployee && (
        <>
          <Label>Service done by</Label>
          <Row style={{ flexWrap: 'wrap', marginBottom: space(4) }}>
            {staff.filter((e) => e.role !== 'cashier' || e.id === me.id).map((e) => (
              <Chip key={e.id} label={e.id === me.id ? `${e.name} (me)` : e.name} selected={employeeId === e.id} onPress={() => setEmployeeId(e.id)} />
            ))}
          </Row>
        </>
      )}

      <View style={isTablet ? { flexDirection: 'row', gap: space(5), alignItems: 'flex-start' } : undefined}>
        <View style={isTablet ? { flex: 3 } : undefined}>
          <Label>Tap services</Label>
          {services.loading && !services.data ? <Loading /> : null}
          {services.data && services.data.length === 0 && (
            <EmptyState icon="cut-outline" title="No services yet" body="The owner can add services and prices in Settings." />
          )}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(services.data ?? []).map((s) => {
              const count = lines.find((l) => l.service_id === s.id)?.quantity ?? 0;
              return (
                <Pressable
                  key={s.id}
                  onPress={() => tap(s)}
                  style={({ pressed }) => [{
                    width: tileWidth, minHeight: 84, borderRadius: radius.lg, padding: space(3),
                    backgroundColor: count ? colors.primary : colors.card, justifyContent: 'space-between',
                    borderWidth: 1, borderColor: count ? colors.primary : colors.line, opacity: pressed ? 0.8 : 1,
                  }]}
                >
                  <Text numberOfLines={2} style={{ fontWeight: '700', fontSize: font.body, color: count ? '#fff' : colors.ink }}>{s.name}</Text>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text style={{ color: count ? '#E0E7FF' : colors.inkSoft, fontWeight: '600' }}>
                      {Number(s.price) > 0 ? money(s.price) : 'Set price'}
                    </Text>
                    {count > 0 && (
                      <View style={{ backgroundColor: '#fff', borderRadius: 999, minWidth: 24, paddingHorizontal: 6, alignItems: 'center' }}>
                        <Text style={{ color: colors.primary, fontWeight: '800' }}>{count}</Text>
                      </View>
                    )}
                  </Row>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={isTablet ? { flex: 2 } : { marginTop: space(5) }}>
          <Card>
            <H2>Bill</H2>
            {lines.length === 0 ? (
              <Muted style={{ marginTop: space(2) }}>Tap one or more services to start the bill.</Muted>
            ) : (
              lines.map((l) => (
                <Row key={l.key} style={{ paddingVertical: 8, justifyContent: 'space-between' }}>
                  <View style={{ flex: 1 }}>
                    <Body style={{ fontWeight: '600' }}>{l.service_name}</Body>
                    <Pressable
                      disabled={!canEditPrice && l.unit_price > 0}
                      onPress={() => setPriceEdit({ line: l, text: String(l.unit_price || '') })}
                    >
                      <Muted style={{ textDecorationLine: canEditPrice || l.unit_price === 0 ? 'underline' : 'none' }}>
                        {l.quantity} × {money(l.unit_price)}
                      </Muted>
                    </Pressable>
                  </View>
                  <Row gap={4}>
                    <Pressable hitSlop={8} onPress={() => setLines(decrementLine(lines, l.key))} style={{ padding: 6 }}>
                      <Ionicons name="remove-circle-outline" size={26} color={colors.inkSoft} />
                    </Pressable>
                    <Text style={{ fontWeight: '800', minWidth: 18, textAlign: 'center' }}>{l.quantity}</Text>
                    <Pressable hitSlop={8} onPress={() => setLines(lines.map((x) => (x.key === l.key ? { ...x, quantity: x.quantity + 1 } : x)))} style={{ padding: 6 }}>
                      <Ionicons name="add-circle-outline" size={26} color={colors.primary} />
                    </Pressable>
                  </Row>
                </Row>
              ))
            )}
            <Divider />
            <Label>Discount (optional)</Label>
            <Row>
              <TextInput
                value={discountText}
                onChangeText={setDiscountText}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={colors.muted}
                style={{ flex: 1, minWidth: 0, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, padding: 12, fontSize: 17, backgroundColor: colors.bg }}
              />
              <View style={{ width: 132, flexShrink: 0 }}>
                <Segmented options={[{ key: 'amount', label: 'Amount' }, { key: 'percent', label: '%' }]} value={discountMode} onChange={setDiscountMode} />
              </View>
            </Row>
            <Spacer h={space(3)} />
            <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="e.g. regular customer" />
          </Card>

          <Spacer h={space(4)} />
          <Card>
            <H2>Payment</H2>
            <Muted style={{ marginTop: space(1), marginBottom: space(2) }}>Choose one before you save.</Muted>
            <Segmented
              options={[{ key: 'now', label: 'Paid now' }, { key: 'later', label: 'Pay later' }]}
              value={(payMode ?? '') as PayMode}
              onChange={(v) => { setPayMode(v); setError(null); }}
            />
            {payMode === 'now' && (
              <>
                <Row style={{ flexWrap: 'wrap', marginTop: space(3) }}>
                  {PAYMENT_METHODS.map((m) => (
                    <Chip key={m.key} label={m.label} icon={m.icon as never} selected={method === m.key} onPress={() => { setMethod(m.key); setError(null); }} />
                  ))}
                </Row>
                {method === 'cash' && (
                  <View style={{ marginTop: space(3) }}>
                    <Field label="Cash given (optional)" value={tenderedText} onChangeText={setTenderedText} keyboardType="decimal-pad"
                      placeholder={totals.total ? String(totals.total) : '0'} />
                    {cash && cash.change > 0 && <Body style={{ fontWeight: '800', color: colors.warn }}>Change to give: {money(cash.change)}</Body>}
                  </View>
                )}
              </>
            )}
            {payMode === 'later' && <Muted style={{ marginTop: space(3) }}>The bill stays open. The cashier records the payment later.</Muted>}
          </Card>
          <Spacer h={space(3)} />
          <ErrorBox message={error} />
        </View>
      </View>

      <Sheet visible={!!priceEdit} onClose={() => setPriceEdit(null)} title={priceEdit ? `Price: ${priceEdit.line.service_name}` : ''}>
        {priceEdit && (
          <>
            <Field label="Price" autoFocus value={priceEdit.text} keyboardType="decimal-pad"
              onChangeText={(t) => setPriceEdit({ ...priceEdit, text: t })} placeholder="0.00" />
            <Button title="Set price" onPress={() => {
              const p = parseAmount(priceEdit.text);
              if (p === null || p < 0) return;
              setLines(lines.map((l) => (l.key === priceEdit.line.key ? { ...l, unit_price: p } : l)));
              setPriceEdit(null);
            }} />
          </>
        )}
      </Sheet>
    </Screen>
  );
}
