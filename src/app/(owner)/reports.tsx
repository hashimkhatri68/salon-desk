import { LockedCard } from '@/components/SubscriptionBanner';
import { useSubscription } from '@/providers/SubscriptionProvider';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { HBarList, LineChart } from '@/components/charts';
import { Body, Button, Card, Chip, ErrorBox, H1, KpiCard, ListRow, Muted, Row, Screen, SectionHeader, useLayout } from '@/components/ui';
import { useEmployees, useMoney, useToday } from '@/hooks/useShopData';
import { useQuery } from '@/hooks/useQuery';
import { collectionsByDay, listClosings, salesByDay, servicesByEmployee } from '@/lib/api';
import { addDays, addMonths, monthEnd, monthStart, shortDate, weekStart } from '@/lib/dates';
import { exportSalesReportPdf } from '@/lib/pdfReport';
import { computeKpis, dailySeries, employeePerformance, paymentDistribution } from '@/lib/reports';
import { plural } from '@/lib/money';
import { methodLabel } from '@/lib/types';
import { useShop } from '@/providers/AuthProvider';
import { chartColors, colors, methodColor, space } from '@/theme';

type Preset = 'today' | 'yesterday' | 'week' | 'month' | 'lastmonth' | '30d';

export default function Reports() {
  const sub = useSubscription();
  if (!sub.has('reports')) {
    return (
      <Screen>
        <H1>Reports</H1>
        <LockedCard title="Reports are not included" body="Reports aren't part of this shop's SalonDesk plan. Contact MHK Digital Solutions to add them." />
      </Screen>
    );
  }
  return <ReportsView />;
}

function ReportsView() {
  const { business } = useShop();
  const sub = useSubscription();
  const money = useMoney();
  const today = useToday();
  const { isTablet } = useLayout();
  const emp = useEmployees();
  const [preset, setPreset] = useState<Preset>('week');
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const range = {
    today: { from: today, to: today, label: 'Today' },
    yesterday: { from: addDays(today, -1), to: addDays(today, -1), label: 'Yesterday' },
    week: { from: weekStart(today), to: today, label: 'This week' },
    month: { from: monthStart(today), to: today, label: 'This month' },
    lastmonth: { from: addMonths(today, -1), to: monthEnd(addMonths(today, -1)), label: 'Last month' },
    '30d': { from: addDays(today, -29), to: today, label: 'Last 30 days' },
  }[preset];

  const sales = useQuery(() => salesByDay(range.from, range.to), [range.from, range.to]);
  const coll = useQuery(() => collectionsByDay(range.from, range.to), [range.from, range.to]);
  const svc = useQuery(() => servicesByEmployee(range.from, range.to), [range.from, range.to]);
  const closings = useQuery(() => listClosings(14), []);
  const k = computeKpis(sales.data ?? [], coll.data ?? []);

  const byService = new Map<string, { q: number; r: number }>();
  for (const s of svc.data ?? []) {
    const v = byService.get(s.service_name) ?? { q: 0, r: 0 };
    byService.set(s.service_name, { q: v.q + s.quantity, r: v.r + s.revenue });
  }
  const basis = { flexBasis: isTablet ? '23%' : '47%' } as const;
  const half = isTablet ? { flexBasis: '48%', flexGrow: 1 } as const : undefined;

  return (
    <Screen onRefresh={() => { sales.refresh(); coll.refresh(); svc.refresh(); closings.refresh(); }} refreshing={sales.refreshing}>
      <Row style={{ justifyContent: 'space-between', marginBottom: space(3) }}>
        <H1>Reports</H1>
        {sub.has('pdf_export') && <Button title="PDF" icon="document-text-outline" size="md" variant="secondary" loading={exporting} onPress={async () => {
          setExporting(true); setExportMsg(null);
          try {
            const n = await exportSalesReportPdf({
              from: range.from, to: range.to, label: range.label, k, perf: employeePerformance(sales.data ?? []),
              services: [...byService.entries()].map(([name, v]) => ({ name, q: v.q, r: v.r })).sort((a, b) => b.r - a.r),
              employeeName: emp.name, money, shopName: business.name, logoUrl: business.logo_url,
            });
            setExportMsg(`PDF ready: sales report with ${n} transactions on A4.`);
          } catch (e) { setExportMsg(e instanceof Error ? e.message : String(e)); }
          finally { setExporting(false); }
        }} />}
      </Row>
      {exportMsg && <Muted style={{ marginBottom: space(2) }}>{exportMsg}</Muted>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {(['today', 'yesterday', 'week', 'month', 'lastmonth', '30d'] as Preset[]).map((p) => (
          <Chip key={p} label={{ today: 'Today', yesterday: 'Yesterday', week: 'This week', month: 'This month', lastmonth: 'Last month', '30d': '30 days' }[p]}
            selected={preset === p} onPress={() => setPreset(p)} />
        ))}
      </ScrollView>
      <Muted style={{ marginTop: space(2) }}>{shortDate(range.from)} to {shortDate(range.to)}</Muted>
      <ErrorBox message={sales.error || coll.error} />

      <SectionHeader title="Sales" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <KpiCard style={basis} label="Net sales" value={money(k.netSales)} icon="trending-up" hero />
        <KpiCard style={basis} label="Gross sales" value={money(k.grossSales)} icon="pricetag-outline" tone="ink" />
        <KpiCard style={basis} label="Discounts" value={money(k.discounts)} icon="pricetags-outline" tone="ink" />
        <KpiCard style={basis} label="Average bill" value={money(k.averageBill)} icon="analytics-outline" tone="ink" />
        <KpiCard style={basis} label="Transactions" value={String(k.transactions)} icon="receipt-outline" tone="ink" sub={k.cancelled ? `${k.cancelled} cancelled` : undefined} />
        <KpiCard style={basis} label="Customers" value={String(k.customers)} icon="people-outline" tone="ink" />
        <KpiCard style={basis} label="Services" value={String(k.services)} icon="cut-outline" tone="ink" />
        <KpiCard style={basis} label="Unpaid" value={money(k.outstanding)} icon="time-outline" tone="warn" />
      </View>

      <SectionHeader title="Money collected" />
      <Muted style={{ marginBottom: space(2) }}>Money that actually came in during this period, which can differ from sales (unpaid bills, payments for older bills, refunds).</Muted>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <KpiCard style={basis} label="Total collected" value={money(k.collected)} icon="wallet-outline" tone="accent" hero />
        <KpiCard style={basis} label="Cash" value={money(k.cash)} icon="cash-outline" tone="accent" />
        <KpiCard style={basis} label="Card" value={money(k.card)} icon="card-outline" tone="accent" />
        <KpiCard style={basis} label="Digital" value={money(k.digital)} icon="phone-portrait-outline" tone="accent" />
        <KpiCard style={basis} label="Refunds paid" value={money(k.refunds)} icon="return-down-back-outline" tone="warn" />
      </View>

      <View style={isTablet ? { flexDirection: 'row', flexWrap: 'wrap', gap: space(4) } : undefined}>
        {range.from !== range.to && (
          <View style={isTablet ? { flexBasis: '100%' } : undefined}>
            <SectionHeader title="Daily sales" />
            <Card><LineChart points={dailySeries(sales.data ?? [], range.from, range.to)} format={(v) => money(v)} summary={`${range.label} · last day`} /></Card>
          </View>
        )}
        <View style={half}>
          <SectionHeader title="By payment method" />
          <Card>
            <HBarList rows={paymentDistribution(coll.data ?? []).map((p) => ({ key: p.method, label: methodLabel(p.method), value: p.value, color: methodColor[p.method] }))} format={(v) => money(v)} />
          </Card>
        </View>
        <View style={half}>
          <SectionHeader title="By employee" />
          <Card>
            <HBarList
              rows={employeePerformance(sales.data ?? []).map((p) => ({
                key: p.employee_id, label: emp.name(p.employee_id), value: p.netSales, sub: `${plural(p.customers, 'customer')} · avg ${money(p.averageBill)}`,
                color: chartColors[emp.colorIndex(p.employee_id) % chartColors.length],
              }))}
              format={(v) => money(v)}
            />
          </Card>
        </View>
        <View style={isTablet ? { flexBasis: '100%' } : undefined}>
          <SectionHeader title="By service" />
          <Card>
            {byService.size === 0 ? <Muted>No services in this period.</Muted> :
              [...byService.entries()].sort((a, b) => b[1].r - a[1].r).map(([n, v]) => (
                <Row key={n} style={{ justifyContent: 'space-between', paddingVertical: 5 }}>
                  <Body style={{ flex: 1 }}>{n}</Body>
                  <Muted>{v.q} ×</Muted>
                  <Body style={{ fontWeight: '700', minWidth: 100, textAlign: 'right' }}>{money(v.r)}</Body>
                </Row>
              ))}
          </Card>
        </View>
      </View>

      <SectionHeader title="Daily closing reports" action={<Button title="Close today" size="md" variant="ghost" onPress={() => router.push({ pathname: '/close-day', params: { date: today } })} />} />
      <Card style={{ paddingVertical: 0 }}>
        {(closings.data ?? []).length === 0 ? <Muted style={{ paddingVertical: space(4) }}>No days closed yet.</Muted> :
          (closings.data ?? []).map((c) => (
            <ListRow key={c.id} title={shortDate(c.business_date)}
              subtitle={`Net ${money(Number(c.totals.net_sales))} · collected ${money(Number(c.totals.total_collected))}`}
              right={<Body style={{ fontWeight: '700', color: Math.abs(Number(c.variance)) < 0.005 ? colors.success : colors.danger }}>
                {Number(c.variance) > 0 ? '+' : ''}{money(Number(c.variance))}</Body>}
              onPress={() => router.push({ pathname: '/close-day', params: { date: c.business_date } })} />
          ))}
      </Card>
    </Screen>
  );
}
