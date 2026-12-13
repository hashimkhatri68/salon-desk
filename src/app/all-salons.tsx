import React, { useState } from 'react';
import { View } from 'react-native';
import { HBarList } from '@/components/charts';
import { SalonStatePill, useSwitchSalon } from '@/components/SalonSwitcher';
import { Text } from '@/components/Text';
import {
  Button, Card, ErrorBox, H1, KpiCard, Loading, Muted, Row, Screen, SectionHeader, Segmented, useLayout,
} from '@/components/ui';
import { useToday } from '@/hooks/useShopData';
import { useQuery } from '@/hooks/useQuery';
import { isArabic, tr } from '@/i18n';
import { formatMoney } from '@/lib/money';
import { periodLabel, sharePdf } from '@/lib/pdfReport';
import { rangeFor } from '@/lib/reports';
import { supabase } from '@/lib/supabase';
import { SalonSummary } from '@/providers/AuthProvider';
import { useSubscription } from '@/providers/SubscriptionProvider';
import { colors, space } from '@/theme';

type Range = 'today' | 'week' | 'month' | 'last30';
interface Row {
  business_id: string; name: string; currency: string; state: SalonSummary['state'];
  transactions: number; customers: number; services: number; net: number; discount: number; outstanding: number;
  cancelled: number; collected: number; refunded: number; cash: number; card: number; digital: number;
}

async function overview(from: string, to: string): Promise<Row[]> {
  const { data, error } = await supabase.rpc('owner_overview', { p_from: from, p_to: to });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Row[]).map((r) => ({
    ...r,
    net: Number(r.net), discount: Number(r.discount), outstanding: Number(r.outstanding), collected: Number(r.collected),
    refunded: Number(r.refunded), cash: Number(r.cash), card: Number(r.card), digital: Number(r.digital),
  }));
}

/** Owner's combined view of every salon they own. */
export default function AllSalons() {
  const today = useToday();
  const { isTablet } = useLayout();
  const sub = useSubscription();
  const [range, setRange] = useState<Range>('today');
  const r = rangeFor(range, today);
  const q = useQuery(() => overview(r.from, r.to), [r.from, r.to]);
  const { go, busy, error: switchError } = useSwitchSalon();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const rows = q.data ?? [];
  const currencies = [...new Set(rows.map((x) => x.currency))];
  const oneCurrency = currencies.length <= 1;
  const cur = currencies[0] ?? 'QAR';
  const money = (v: number, c = cur) => formatMoney(v, c);
  const sum = (f: (x: Row) => number) => rows.reduce((a, x) => a + f(x), 0);
  const total = {
    net: sum((x) => x.net), collected: sum((x) => x.collected - x.refunded), outstanding: sum((x) => x.outstanding),
    customers: sum((x) => x.customers), transactions: sum((x) => x.transactions),
    cash: sum((x) => x.cash), card: sum((x) => x.card), digital: sum((x) => x.digital),
  };
  const kpiStyle = { flexBasis: isTablet ? '23%' : '47%' } as const;

  const exportPdf = async () => {
    setExportError(null); setExporting(true);
    try {
      await sharePdf({
        shopName: tr('All salons'),
        title: tr('All salons overview'),
        period: periodLabel(r.from, r.to),
        summary: oneCurrency ? [
          ['Salons', String(rows.length)], ['Net sales', money(total.net)], ['Collected', money(total.collected)],
          ['Customers', String(total.customers)], ['Transactions', String(total.transactions)], ['Balance due', money(total.outstanding)],
        ] : [['Salons', String(rows.length)], ['Customers', String(total.customers)], ['Transactions', String(total.transactions)]],
        tables: [{
          title: tr('Salons ({n})', { n: rows.length }),
          headers: ['Salon', 'Transactions', 'Customers', 'Net sales', 'Cash', 'Card', 'Digital', 'Collected'],
          widths: [22, 10, 10, 12, 11, 11, 11, 13],
          right: [1, 2, 3, 4, 5, 6, 7],
          rows: rows.map((x) => [x.name, x.transactions, x.customers, money(x.net, x.currency), money(x.cash, x.currency),
            money(x.card, x.currency), money(x.digital, x.currency), money(x.collected - x.refunded, x.currency)]),
        }],
      }, `All_salons_${r.from}_${r.to}`);
    } catch (e) {
      setExportError(e instanceof Error ? e.message : String(e));
    } finally {
      setExporting(false);
    }
  };

  return (
    <Screen edges={[]} onRefresh={q.refresh} refreshing={q.refreshing}>
      <Row style={{ justifyContent: 'space-between', marginBottom: space(3) }}>
        <H1 style={{ flex: 1 }}>All salons</H1>
        {sub.has('pdf_export') && rows.length > 0 && (
          <Button title="PDF" icon="document-text-outline" size="md" variant="secondary" onPress={exportPdf} loading={exporting} />
        )}
      </Row>
      <Segmented
        options={[{ key: 'today', label: 'Today' }, { key: 'week', label: 'This week' }, { key: 'month', label: 'This month' }, { key: 'last30', label: '30 days' }]}
        value={range} onChange={setRange} />
      <ErrorBox message={q.error || switchError || exportError} />
      {q.loading && !q.data ? <Loading /> : (
        <>
          {oneCurrency ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: space(3) }}>
              <KpiCard style={[kpiStyle, { flexBasis: isTablet ? '48%' : '100%' }]} hero icon="trending-up"
                label="Total sales, all salons" value={money(total.net)}
                sub={tr('{n} salons', { n: rows.length })} />
              <KpiCard style={[kpiStyle, { flexBasis: isTablet ? '48%' : '100%' }]} hero tone="accent" icon="wallet-outline"
                label="Collected (money in)" value={money(total.collected)}
                sub={total.outstanding > 0 ? tr('{amount} still unpaid', { amount: money(total.outstanding) }) : 'Nothing outstanding'} />
              <KpiCard style={kpiStyle} label="Cash" value={money(total.cash)} icon="cash-outline" tone="accent" />
              <KpiCard style={kpiStyle} label="Card" value={money(total.card)} icon="card-outline" tone="accent" />
              <KpiCard style={kpiStyle} label="Customers" value={String(total.customers)} icon="people-outline" tone="ink" />
              <KpiCard style={kpiStyle} label="Transactions" value={String(total.transactions)} icon="receipt-outline" tone="ink" />
            </View>
          ) : (
            <Card style={{ marginTop: space(3) }}>
              <Muted>Your salons use different currencies, so totals are shown per salon below.</Muted>
            </Card>
          )}

          {oneCurrency && rows.length > 1 && (
            <>
              <SectionHeader title="Sales by salon" />
              <Card>
                <HBarList rows={rows.map((x) => ({ key: x.business_id, label: x.name, value: x.net, sub: tr('{n} customers', { n: x.customers }) }))}
                  format={(v) => money(v)} emptyText="No sales in this period yet" />
              </Card>
            </>
          )}

          <SectionHeader title="Each salon" />
          {rows.map((x) => (
            <Card key={x.business_id} style={{ marginBottom: space(3) }}>
              <Row style={{ justifyContent: 'space-between', marginBottom: space(2) }}>
                <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: colors.ink }} numberOfLines={2}>{x.name}</Text>
                <SalonStatePill state={x.state} />
              </Row>
              <Stat label="Net sales" value={money(x.net, x.currency)} strong />
              <Stat label="Collected" value={money(x.collected - x.refunded, x.currency)} />
              <Stat label="Cash" value={money(x.cash, x.currency)} />
              <Stat label="Card" value={money(x.card, x.currency)} />
              <Stat label="Digital (wallet + bank)" value={money(x.digital, x.currency)} />
              <Stat label="Customers" value={String(x.customers)} />
              <Stat label="Transactions" value={String(x.transactions)} />
              {x.outstanding > 0 && <Stat label="Balance due" value={money(x.outstanding, x.currency)} />}
              <Button title="Open this salon" icon={isArabic() ? 'arrow-back' : 'arrow-forward'} size="md" variant="secondary" style={{ marginTop: space(3) }}
                loading={busy === x.business_id} onPress={() => go(x.business_id)} />
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <Row style={{ justifyContent: 'space-between', paddingVertical: 3 }}>
      <Muted style={{ fontSize: 15 }}>{label}</Muted>
      <Text style={{ fontSize: strong ? 17 : 15, fontWeight: strong ? '800' : '600', color: colors.ink }}>{value}</Text>
    </Row>
  );
}
