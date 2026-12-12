import { tr } from '@/i18n';
import { useSubscription } from '@/providers/SubscriptionProvider';
import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { useEmployees, useMoney, useToday } from '@/hooks/useShopData';
import { useQuery } from '@/hooks/useQuery';
import { closeDay, dayTotals, getClosing } from '@/lib/api';
import { addDays, longDate } from '@/lib/dates';
import { parseAmount } from '@/lib/money';
import { sharePdf } from '@/lib/pdfReport';
import type { DayTotals } from '@/lib/types';
import { useShop } from '@/providers/AuthProvider';
import { useSync } from '@/providers/SyncProvider';
import { colors, space } from '@/theme';
import { SyncBanner } from './SyncBanner';
import { Body, Button, Card, Divider, ErrorBox, Field, H1, H2, Loading, Muted, PlatformBadge, Row, Screen, Spacer } from './ui';

/** End-of-day: automated totals, cash count, variance, and a locked report. */
export function ClosingView({ date: initialDate, edges }: { date?: string; edges?: ('top' | 'bottom')[] }) {
  const { business } = useShop();
  const sub = useSubscription();
  const money = useMoney();
  const today = useToday();
  const emp = useEmployees();
  const sync = useSync();
  const [date, setDate] = useState(initialDate ?? today);
  const closing = useQuery(() => getClosing(date), [date]);
  const live = useQuery(() => dayTotals(date), [date]);
  const [floatText, setFloatText] = useState('');
  const [cashText, setCashText] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const closed = closing.data;
  const t: DayTotals | undefined = closed ? (closed.totals as DayTotals) : live.data;
  const opening = closed ? Number(closed.opening_float) : parseAmount(floatText) ?? 0;
  const expected = closed ? Number(closed.expected_cash) : opening + Number(t?.cash_collected ?? 0);
  const actual = closed ? Number(closed.actual_cash) : parseAmount(cashText);
  const variance = closed ? Number(closed.variance) : actual === null ? null : actual - expected;
  const waiting = sync.pending.filter((p) => !p.failed).length;

  const confirmClose = () => {
    if (actual === null) { setError(tr('Count the cash in the drawer and enter it')); return; }
    const msg = tr('Expected {expected}, counted {counted}. Variance {variance}.', { expected: money(expected), counted: money(actual), variance: money(variance ?? 0) }) + '\n\n' + tr("The day's report will be locked.");
    Alert.alert(tr('Close the day?'), msg, [
      { text: tr('Not yet'), style: 'cancel' },
      { text: tr('Close day'), style: 'destructive', onPress: doClose },
    ]);
  };

  const doClose = async () => {
    setBusy(true); setError(null);
    try {
      await closeDay(date, opening, actual ?? 0, notes);
      closing.reload();
      sync.bump();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const shareReport = async () => {
    if (!t) return;
    try {
      await sharePdf({
        shopName: business.name,
        logoUrl: business.logo_url,
        title: 'Daily closing report',
        period: longDate(date),
        summary: [
          ['Transactions', String(t.transactions)], ['Customers', String(t.customers)],
          ['Net sales', money(t.net_sales)], ['Total collected', money(t.total_collected)],
          ['Outstanding', money(t.outstanding)], ['Status', closed ? 'Closed' : 'Not closed yet'],
        ],
        tables: [
          { title: 'Sales', headers: ['Item', 'Amount'], widths: [60, 40], right: [1], rows: [
            ['Gross sales', money(t.gross_sales)], ['Discounts', money(t.discounts)], ['Refunds', money(t.refunds)],
            [`Cancelled (${t.cancelled_count})`, money(t.cancelled_value)], ['Net sales', money(t.net_sales)],
          ] },
          { title: 'Collections', headers: ['Method', 'Amount'], widths: [60, 40], right: [1], rows: [
            ['Cash', money(t.cash_collected)], ['Card', money(t.card_collected)], ['Digital (wallet + bank)', money(t.digital_collected)],
            ['Other', money(t.other_collected)], ['Total collected', money(t.total_collected)],
          ] },
          { title: 'Cash drawer', headers: ['Item', 'Amount'], widths: [60, 40], right: [1], rows: [
            ['Opening float', money(opening)], ['Expected cash', money(expected)], ['Counted cash', money(actual ?? 0)], ['Difference', money(variance ?? 0)],
          ] },
        ],
        footnote: closed
          ? `Closed by ${emp.name(closed.closed_by)} at ${new Date(closed.closed_at).toLocaleString()}${closed.notes ? ` · Notes: ${closed.notes}` : ''}`
          : 'Day not closed yet',
      }, `closing_${date}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Screen edges={edges} onRefresh={() => { closing.refresh(); live.refresh(); }} refreshing={live.refreshing}>
      <H1>Daily closing</H1>
      <PlatformBadge shopName={business.name} />
      <Row style={{ justifyContent: 'space-between', marginVertical: space(3) }}>
        <Button title="" icon="chevron-back" size="md" variant="secondary" onPress={() => setDate(addDays(date, -1))} />
        <Body style={{ fontWeight: '700' }}>{longDate(date)}</Body>
        <Button title="" icon="chevron-forward" size="md" variant="secondary" disabled={date >= today} onPress={() => setDate(addDays(date, 1))} />
      </Row>
      <SyncBanner />
      {!closed && waiting > 0 && (
        <Card style={{ backgroundColor: colors.warnSoft, marginBottom: space(3) }}>
          <Body style={{ color: colors.warn, fontWeight: '700' }}>{waiting} entries on this phone have not synced yet. Wait for them before closing.</Body>
        </Card>
      )}
      <ErrorBox message={live.error || closing.error} />
      {!t ? <Loading /> : (
        <>
          {closed && (
            <Card style={{ backgroundColor: colors.successSoft, marginBottom: space(3), flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Ionicons name="lock-closed" size={20} color={colors.success} />
              <Body style={{ color: colors.success, fontWeight: '700', flex: 1 }}>
                Closed by {emp.name(closed.closed_by)} at {new Date(closed.closed_at).toLocaleTimeString()}
              </Body>
            </Card>
          )}
          <Card>
            <H2>Sales</H2>
            <Spacer h={8} />
            <Line label="Total transactions" value={String(t.transactions)} />
            <Line label="Customers" value={String(t.customers)} />
            <Line label="Gross sales" value={money(t.gross_sales)} />
            <Line label="Discounts" value={`- ${money(t.discounts)}`} />
            {t.corrections !== 0 && <Line label="Corrections" value={money(t.corrections)} />}
            <Line label={`Cancelled (${t.cancelled_count})`} value={`- ${money(t.cancelled_value)}`} />
            <Line label="Refunds" value={`- ${money(t.refunds)}`} />
            <Divider />
            <Line label="Net sales" value={money(t.net_sales)} bold />
          </Card>
          <Spacer h={space(3)} />
          <Card>
            <H2>Collections</H2>
            <Spacer h={8} />
            <Line label="Cash" value={money(t.cash_collected)} />
            <Line label="Card" value={money(t.card_collected)} />
            <Line label="Digital (wallet + bank)" value={money(t.digital_collected)} />
            {t.other_collected !== 0 && <Line label="Other" value={money(t.other_collected)} />}
            <Divider />
            <Line label="Total collected" value={money(t.total_collected)} bold />
            {t.outstanding > 0 && <Line label="Still unpaid" value={money(t.outstanding)} color={colors.warn} />}
            {t.late_entries > 0 && <Muted style={{ marginTop: 6 }}>{t.late_entries} entries arrived after closing (shown in transactions as late).</Muted>}
          </Card>
          <Spacer h={space(3)} />
          <Card>
            <H2>Cash drawer</H2>
            <Spacer h={8} />
            {!closed && (
              <>
                <Field label="Opening float (cash at start of day)" value={floatText} onChangeText={setFloatText} keyboardType="decimal-pad" placeholder="0" />
                <Field label="Cash counted now" value={cashText} onChangeText={setCashText} keyboardType="decimal-pad" placeholder="Count the drawer" />
              </>
            )}
            <Line label="Opening float" value={money(opening)} />
            <Line label="Expected cash" value={money(expected)} bold />
            <Line label="Actual cash" value={actual === null ? '-' : money(actual)} />
            <Line label="Cash variance" bold
              value={variance === null ? '-' : `${variance > 0 ? '+' : ''}${money(variance)}`}
              color={variance === null || Math.abs(variance) < 0.005 ? colors.success : colors.danger} />
            {closed?.notes ? <Muted style={{ marginTop: 6 }}>Notes: {closed.notes}</Muted> : null}
            {!closed && <Field style={{ marginTop: space(3) }} label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="e.g. paid 20 for supplies from the drawer" />}
          </Card>
          <Spacer h={space(4)} />
          <ErrorBox message={error} />
          <View style={{ gap: 10 }}>
            {!closed && !sub.readOnly && <Button title="Close the day" icon="lock-closed" onPress={confirmClose} loading={busy} />}
            {sub.has('pdf_export') && <Button title="Share report (PDF)" icon="document-text-outline" variant="secondary" onPress={shareReport} />}
          </View>
        </>
      )}
    </Screen>
  );
}

function Line({ label, value, bold, color }: { label: string; value: string; bold?: boolean; color?: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
      <Body style={{ color: colors.inkSoft, fontWeight: bold ? '700' : '400' }}>{label}</Body>
      <Body style={{ fontWeight: bold ? '800' : '600', color: color ?? colors.ink }}>{value}</Body>
    </Row>
  );
}
