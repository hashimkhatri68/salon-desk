import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { BarChart, HBarList, LineChart } from '@/components/charts';
import { SaleRow } from '@/components/SaleRow';
import { SyncBanner } from '@/components/SyncBanner';
import {
  Body, Button, Card, ErrorBox, H1, KpiCard, Loading, Muted, Row, Screen, SectionHeader, Segmented, useLayout, PlatformBadge,
} from '@/components/ui';
import { useEmployees, useMoney, useToday } from '@/hooks/useShopData';
import { useQuery } from '@/hooks/useQuery';
import { collectionsByDay, getClosing, listNotifications, listSales, salesByDay } from '@/lib/api';
import { addDays, addMonths, longDate, weekStart } from '@/lib/dates';
import {
  computeKpis, dailySeries, employeePerformance, monthlySeries, paymentDistribution, rangeFor, weeklyComparison,
} from '@/lib/reports';
import { plural } from '@/lib/money';
import { methodLabel } from '@/lib/types';
import { useShop } from '@/providers/AuthProvider';
import { chartColors, colors, methodColor, space } from '@/theme';

type Range = 'today' | 'week' | 'month';

export default function Dashboard() {
  const { business } = useShop();
  const money = useMoney();
  const today = useToday();
  const { isTablet } = useLayout();
  const emp = useEmployees();
  const [range, setRange] = useState<Range>('today');

  // One grouped query covers every chart: 6 months back (or last week if earlier).
  const from = [addMonths(today, -5), addDays(weekStart(today), -7)].sort()[0];
  const sales = useQuery(() => salesByDay(from, today), [from, today]);
  const r = rangeFor(range, today);
  const collections = useQuery(() => collectionsByDay(r.from, r.to), [r.from, r.to]);
  const recent = useQuery(() => listSales({ from: today, to: today }, 0, 5), [today]);
  const closing = useQuery(() => getClosing(today), [today]);
  const alerts = useQuery(() => listNotifications(20), []);

  const all = sales.data ?? [];
  const inRange = all.filter((s) => s.business_date >= r.from && s.business_date <= r.to);
  const k = computeKpis(inRange, collections.data ?? []);
  const unread = (alerts.data ?? []).filter((a) => !a.read_at).length;
  const weekly = weeklyComparison(all, today);
  const perf = employeePerformance(inRange);
  const rangeWord = range === 'today' ? "Today's" : range === 'week' ? "This week's" : "This month's";

  const refresh = () => { sales.refresh(); collections.refresh(); recent.refresh(); closing.refresh(); alerts.refresh(); };

  const kpiStyle = { flexBasis: isTablet ? '23%' : '47%' } as const;

  return (
    <Screen onRefresh={refresh} refreshing={sales.refreshing}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center', gap: space(3) }}>
        <H1 numberOfLines={1} style={{ flex: 1 }}>{business.name}</H1>
        <Muted style={{ textAlign: 'right' }}>{longDate(today)}</Muted>
      </Row>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: space(3) }}>
        <View style={{ flex: 1 }}>
          <PlatformBadge />
        </View>
        <Pressable onPress={() => router.push('/alerts')} hitSlop={10} style={{ padding: 6 }} accessibilityLabel="Alerts">
          <Ionicons name="notifications-outline" size={26} color={colors.ink} />
          {unread > 0 && (
            <View style={{ position: 'absolute', right: 0, top: 0, backgroundColor: colors.danger, borderRadius: 9, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
              <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{unread}</Text>
            </View>
          )}
        </Pressable>
      </Row>
      <SyncBanner />
      <ErrorBox message={sales.error || collections.error} />

      <Segmented
        options={[{ key: 'today', label: 'Today' }, { key: 'week', label: 'This week' }, { key: 'month', label: 'This month' }]}
        value={range}
        onChange={setRange}
      />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: space(3) }}>
        <KpiCard style={[kpiStyle, { flexBasis: isTablet ? '48%' : '100%' }]} label={`${rangeWord} total sales`} value={money(k.netSales)} icon="trending-up" hero
          sub={k.discounts > 0 ? `${money(k.discounts)} discounts` : undefined} />
        <KpiCard style={[kpiStyle, { flexBasis: isTablet ? '48%' : '100%' }]} label="Collected (money in)" value={money(k.collected)} icon="wallet-outline" tone="accent" hero
          sub={k.outstanding > 0 ? `${money(k.outstanding)} still unpaid` : 'Nothing outstanding'} />
        <KpiCard style={kpiStyle} label="Cash" value={money(k.cash)} icon="cash-outline" tone="accent" />
        <KpiCard style={kpiStyle} label="Card" value={money(k.card)} icon="card-outline" tone="accent" />
        <KpiCard style={kpiStyle} label="Digital" value={money(k.digital)} icon="phone-portrait-outline" tone="accent" sub="Wallet + bank" />
        <KpiCard style={kpiStyle} label="Customers" value={String(k.customers)} icon="people-outline" tone="ink" />
        <KpiCard style={kpiStyle} label="Transactions" value={String(k.transactions)} icon="receipt-outline" tone="ink"
          sub={k.cancelled ? `${k.cancelled} cancelled` : undefined} />
        <KpiCard style={kpiStyle} label="Average bill" value={money(k.averageBill)} icon="analytics-outline" tone="ink" />
      </View>

      {range === 'today' && (
        <Card style={{ marginTop: space(3), flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Ionicons name={closing.data ? 'lock-closed' : 'lock-open-outline'} size={22} color={closing.data ? colors.success : colors.warn} />
          <View style={{ flex: 1 }}>
            <Body style={{ fontWeight: '700' }}>{closing.data ? 'Day closed' : 'Day still open'}</Body>
            <Muted>
              {closing.data
                ? `Cash variance ${money(Number(closing.data.variance))}`
                : 'Close the day to lock the cash count and send the report.'}
            </Muted>
          </View>
          <Button title={closing.data ? 'View' : 'Close day'} size="md" variant="secondary" onPress={() => router.push({ pathname: '/close-day', params: { date: today } })} />
        </Card>
      )}

      {sales.loading && !sales.data ? <Loading /> : (
        <View style={isTablet ? { flexDirection: 'row', flexWrap: 'wrap', gap: space(4) } : undefined}>
          <View style={isTablet ? { flexBasis: '48%', flexGrow: 1 } : undefined}>
            <SectionHeader title="Daily sales" />
            <Card>
              <LineChart points={dailySeries(all, addDays(today, -13), today)} format={(v) => money(v)} summary="Last 14 days · today" />
            </Card>
          </View>
          <View style={isTablet ? { flexBasis: '48%', flexGrow: 1 } : undefined}>
            <SectionHeader title="This week vs last week" />
            <Card>
              <BarChart
                points={weekly.rows.map((w) => ({ label: w.label, value: w.thisWeek, compare: w.lastWeek }))}
                format={(v) => money(v)}
                mainLabel="This week" compareLabel="Last week"
                summary={weekly.changePct === null ? `This week ${money(weekly.thisTotal)}` :
                  `${money(weekly.thisTotal)} · ${weekly.changePct >= 0 ? '+' : ''}${weekly.changePct.toFixed(0)}% vs same days`}
              />
            </Card>
          </View>
          <View style={isTablet ? { flexBasis: '48%', flexGrow: 1 } : undefined}>
            <SectionHeader title="Monthly sales" />
            <Card>
              <BarChart points={monthlySeries(all, today, 6)} format={(v) => money(v)} summary="Last 6 months · tap a bar" />
            </Card>
          </View>
          <View style={isTablet ? { flexBasis: '48%', flexGrow: 1 } : undefined}>
            <SectionHeader title="Payment methods" />
            <Card>
              <Muted style={{ marginBottom: space(3) }}>{rangeWord} money collected, by method</Muted>
              <HBarList
                rows={paymentDistribution(collections.data ?? []).map((p) => ({ key: p.method, label: methodLabel(p.method), value: p.value, color: methodColor[p.method] }))}
                format={(v) => money(v)} emptyText="No payments in this period yet"
              />
            </Card>
          </View>
          <View style={isTablet ? { flexBasis: '100%' } : undefined}>
            <SectionHeader title="Sales by barber" action={<Button title="All staff" size="md" variant="ghost" onPress={() => router.push('/employees')} />} />
            <Card>
              <HBarList
                rows={perf.map((p) => ({
                  key: p.employee_id, label: emp.name(p.employee_id), value: p.netSales,
                  sub: plural(p.customers, 'customer'), color: chartColors[emp.colorIndex(p.employee_id) % chartColors.length],
                }))}
                format={(v) => money(v)} emptyText="No sales in this period yet"
              />
            </Card>
          </View>
        </View>
      )}

      <SectionHeader title="Latest today" action={<Button title="See all" size="md" variant="ghost" onPress={() => router.push('/transactions')} />} />
      <Card style={{ paddingVertical: 0 }}>
        {(recent.data ?? []).length === 0 ? <Muted style={{ paddingVertical: space(4) }}>No sales recorded yet today.</Muted> :
          (recent.data ?? []).map((s) => <SaleRow key={s.id} sale={s} money={money} employeeName={emp.name(s.employee_id)} timezone={business.timezone} />)}
      </Card>
      <View style={{ height: space(4) }} />
      <Button title="Record a sale" icon="add" onPress={() => router.push('/new-sale')} />
    </Screen>
  );
}
