import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import {
  Body, Button, Card, Chip, Divider, EmptyState, ErrorBox, Field, H1, H2, Label, Loading, Muted, Row, Screen,
  SectionHeader, Segmented, Sheet, Spacer, StatusPill,
} from '@/components/ui';
import { useEmployees, useMoney } from '@/hooks/useShopData';
import { useQuery } from '@/hooks/useQuery';
import { getSale, recordAdjustment } from '@/lib/api';
import { cashChange } from '@/lib/bill';
import { longDate, timeOf } from '@/lib/dates';
import { parseAmount } from '@/lib/money';
import { AdjustmentType, methodLabel, PAYMENT_METHODS, PaymentMethod } from '@/lib/types';
import { useShop } from '@/providers/AuthProvider';
import { useSync } from '@/providers/SyncProvider';
import { colors, space } from '@/theme';

type Action = null | 'pay' | AdjustmentType;

const ADJ_LABEL: Record<AdjustmentType, string> = {
  cancel: 'Cancelled', refund: 'Refund', correction: 'Price correction', reassign: 'Moved to another employee',
};

export default function SaleDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me, business } = useShop();
  const money = useMoney();
  const emp = useEmployees();
  const sync = useSync();
  const q = useQuery(() => getSale(id), [id]);

  const [action, setAction] = useState<Action>(null);
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [amountText, setAmountText] = useState('');
  const [tenderedText, setTenderedText] = useState('');
  const [direction, setDirection] = useState<'down' | 'up'>('down');
  const [reason, setReason] = useState('');
  const [toEmployee, setToEmployee] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (q.loading && !q.data) return <Screen><Loading /></Screen>;
  if (!q.data?.sale) {
    const queued = sync.pending.find((p) => p.id === id);
    return (
      <Screen>
        <EmptyState icon={queued ? 'sync' : 'alert-circle-outline'}
          title={queued ? 'Waiting to sync' : 'Sale not found'}
          body={queued ? 'This sale is saved on this phone and will appear once it syncs.' : q.error ?? undefined} />
      </Screen>
    );
  }
  const { sale, items, payments, adjustments } = q.data;
  const isManager = me.role === 'owner' || me.role === 'cashier';
  const canTakePayment = !sale.cancelled && sale.balance_due > 0 && (isManager || sale.employee_id === me.id || sale.created_by === me.id);
  const held = Math.round((sale.paid - sale.refunded) * 100) / 100;

  const open = (a: Action) => {
    setError(null); setReason(''); setTenderedText(''); setToEmployee(''); setDirection('down');
    setMethod('cash');
    setAmountText(a === 'pay' ? String(sale.balance_due) : a === 'refund' ? String(held) : '');
    setAction(a);
  };

  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      if (action === 'pay') {
        const amount = parseAmount(amountText);
        if (!amount || amount <= 0) throw new Error('Enter the amount received');
        const r = await sync.recordPayment({ id: sync.newId(), sale_id: sale.id, method, amount });
        if (r.error) throw new Error(r.error);
      } else if (action) {
        const amount = parseAmount(amountText) ?? 0;
        await recordAdjustment({
          id: sync.newId(), sale_id: sale.id, type: action, reason,
          amount: action === 'correction' ? (direction === 'down' ? -amount : amount) : amount,
          method: action === 'refund' ? method : undefined,
          to_employee_id: action === 'reassign' ? toEmployee : undefined,
        });
      }
      setAction(null);
      q.reload();
      sync.bump();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const tendered = parseAmount(tenderedText);
  const amount = parseAmount(amountText) ?? 0;
  const change = action === 'pay' && method === 'cash' && tendered !== null ? cashChange(amount, tendered).change : 0;

  return (
    <Screen edges={[]} onRefresh={q.refresh} refreshing={q.refreshing}>
      <Row style={{ justifyContent: 'space-between' }}>
        <H1>Sale #{sale.ref_no}</H1>
        <StatusPill status={sale.status} />
      </Row>
      <Muted style={{ marginTop: 4 }}>
        {longDate(sale.business_date)} · {timeOf(sale.created_at, business.timezone)} · by {emp.name(sale.employee_id)}
        {sale.created_by !== sale.employee_id ? ` (entered by ${emp.name(sale.created_by)})` : ''}
      </Muted>
      {sale.after_close && (
        <Card style={{ backgroundColor: colors.warnSoft, marginTop: space(3) }}>
          <Body style={{ color: colors.warn, fontWeight: '700' }}>Recorded after the day was closed (late or offline entry).</Body>
        </Card>
      )}

      <Card style={{ marginTop: space(4) }}>
        {items.map((i) => (
          <Row key={i.id} style={{ justifyContent: 'space-between', paddingVertical: 6 }}>
            <Body style={{ flex: 1 }}>{i.quantity > 1 ? `${i.quantity} × ` : ''}{i.service_name}</Body>
            <Body>{money(i.line_total)}</Body>
          </Row>
        ))}
        <Divider />
        <Line label="Subtotal" value={money(sale.gross)} />
        {sale.discount > 0 && <Line label="Discount" value={`- ${money(sale.discount)}`} />}
        {sale.corrections !== 0 && <Line label="Corrections" value={money(sale.corrections)} />}
        {sale.refunded > 0 && <Line label="Refunded" value={`- ${money(sale.refunded)}`} />}
        <Line label="Total" value={money(sale.net)} bold />
        <Line label="Paid" value={money(sale.paid - sale.refunded)} />
        {sale.balance_due > 0 && <Line label="Balance due" value={money(sale.balance_due)} bold color={colors.warn} />}
        {sale.note ? <Muted style={{ marginTop: space(2) }}>Note: {sale.note}</Muted> : null}
      </Card>

      {canTakePayment && <Button title={`Take payment (${money(sale.balance_due)})`} icon="cash-outline" variant="success" onPress={() => open('pay')} style={{ marginTop: space(4) }} />}

      <SectionHeader title="Payments" />
      <Card>
        {payments.length === 0 ? <Muted>No payments yet.</Muted> : payments.map((p) => (
          <Row key={p.id} style={{ justifyContent: 'space-between', paddingVertical: 6 }}>
            <View>
              <Body style={{ fontWeight: '600' }}>{p.kind === 'refund' ? 'Refund' : 'Payment'} · {methodLabel(p.method)}</Body>
              <Muted>{timeOf(p.created_at, business.timezone)} · {emp.name(p.received_by)}</Muted>
            </View>
            <Body style={{ fontWeight: '700', color: p.kind === 'refund' ? colors.danger : colors.success }}>
              {p.kind === 'refund' ? '- ' : '+ '}{money(p.amount)}
            </Body>
          </Row>
        ))}
      </Card>

      {adjustments.length > 0 && (
        <>
          <SectionHeader title="Adjustment history" />
          <Card>
            {adjustments.map((a) => (
              <View key={a.id} style={{ paddingVertical: 6 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Body style={{ fontWeight: '600' }}>{ADJ_LABEL[a.type]}</Body>
                  {a.amount_delta !== 0 && <Body>{money(a.amount_delta)}</Body>}
                </Row>
                <Muted>
                  "{a.reason}" · {emp.name(a.created_by)} · {new Date(a.created_at).toLocaleString()}
                  {a.type === 'reassign' ? ` · ${emp.name(String(a.payload.from_employee_id))} → ${emp.name(String(a.payload.to_employee_id))}` : ''}
                </Muted>
              </View>
            ))}
          </Card>
        </>
      )}

      {isManager && !sale.cancelled && (
        <>
          <SectionHeader title="Corrections" />
          <Muted style={{ marginBottom: space(3) }}>Sales are never edited or deleted. Each change is added as a dated record with a reason.</Muted>
          <View style={{ gap: 10 }}>
            {held > 0 && <Button title="Refund" icon="return-down-back-outline" variant="secondary" onPress={() => open('refund')} />}
            <Button title="Correct the amount" icon="create-outline" variant="secondary" onPress={() => open('correction')} />
            <Button title="Move to another employee" icon="swap-horizontal-outline" variant="secondary" onPress={() => open('reassign')} />
            {held <= 0 && <Button title="Cancel this sale" icon="close-circle-outline" variant="danger" onPress={() => open('cancel')} />}
          </View>
        </>
      )}

      <Sheet visible={action !== null} onClose={() => setAction(null)}
        title={{ pay: 'Take payment', refund: 'Refund', correction: 'Correct the amount', reassign: 'Move sale', cancel: 'Cancel sale', null: '' }[String(action)] ?? ''}>
        {(action === 'pay' || action === 'refund') && (
          <>
            <Label>{action === 'pay' ? 'Paid by' : 'Money returned by'}</Label>
            <Row style={{ flexWrap: 'wrap', marginBottom: space(3) }}>
              {PAYMENT_METHODS.map((m) => <Chip key={m.key} label={m.label} selected={method === m.key} onPress={() => setMethod(m.key)} />)}
            </Row>
            <Field label="Amount" value={amountText} onChangeText={setAmountText} keyboardType="decimal-pad"
              hint={action === 'pay' ? `Balance due ${money(sale.balance_due)}` : `Up to ${money(held)}`} />
            {action === 'pay' && method === 'cash' && (
              <Field label="Cash given (optional)" value={tenderedText} onChangeText={setTenderedText} keyboardType="decimal-pad" />
            )}
            {change > 0 && <Body style={{ color: colors.warn, fontWeight: '800', marginBottom: space(3) }}>Give change: {money(change)}</Body>}
          </>
        )}
        {action === 'correction' && (
          <>
            <Segmented options={[{ key: 'down', label: 'Lower the price' }, { key: 'up', label: 'Raise the price' }]} value={direction} onChange={setDirection} />
            <Spacer h={space(3)} />
            <Field label="By how much" value={amountText} onChangeText={setAmountText} keyboardType="decimal-pad" />
          </>
        )}
        {action === 'reassign' && (
          <>
            <Label>Credit this sale to</Label>
            <Row style={{ flexWrap: 'wrap', marginBottom: space(3) }}>
              {emp.employees.filter((e) => e.active && e.id !== sale.employee_id).map((e) => (
                <Chip key={e.id} label={e.name} selected={toEmployee === e.id} onPress={() => setToEmployee(e.id)} />
              ))}
            </Row>
          </>
        )}
        {action === 'cancel' && <Body style={{ marginBottom: space(3) }}>The sale stays in the history, marked cancelled, and stops counting in sales.</Body>}
        {action !== 'pay' && action !== null && (
          <Field label="Reason (required)" value={reason} onChangeText={setReason} placeholder="e.g. keyed twice by mistake" />
        )}
        <ErrorBox message={error} />
        <Button title={action === 'pay' ? 'Confirm payment' : 'Confirm'} onPress={submit} loading={busy}
          variant={action === 'cancel' ? 'danger' : action === 'pay' ? 'success' : 'primary'} />
      </Sheet>
    </Screen>
  );
}

function Line({ label, value, bold, color }: { label: string; value: string; bold?: boolean; color?: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', paddingVertical: 3 }}>
      <Body style={{ color: color ?? colors.inkSoft, fontWeight: bold ? '700' : '400' }}>{label}</Body>
      <Body style={{ fontWeight: bold ? '800' : '600', color: color ?? colors.ink }}>{value}</Body>
    </Row>
  );
}
