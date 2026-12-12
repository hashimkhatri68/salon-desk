import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { SaleRow } from '@/components/SaleRow';
import { SyncBanner } from '@/components/SyncBanner';
import { Button, Card, ErrorBox, H1, KpiCard, Muted, PlatformBadge, Row, Screen, SectionHeader, useLayout } from '@/components/ui';
import { useMoney, useToday } from '@/hooks/useShopData';
import { useQuery } from '@/hooks/useQuery';
import { collectionsByDay, dayTotals, listSales, salesByDay } from '@/lib/api';
import { longDate, monthStart } from '@/lib/dates';
import { computeKpis } from '@/lib/reports';
import { useShop } from '@/providers/AuthProvider';
import { space } from '@/theme';

export default function StaffHome() {
  const { me } = useShop();
  return me.role === 'cashier' ? <CashierHome /> : <BarberHome />;
}

function BarberHome() {
  const { me, business } = useShop();
  const money = useMoney();
  const today = useToday();
  const { isTablet } = useLayout();
  const month = useQuery(() => salesByDay(monthStart(today), today), [today]);
  const recent = useQuery(() => listSales({ from: today, to: today, employeeId: me.id }, 0, 10), [today]);
  const mine = (month.data ?? []).filter((r) => r.employee_id === me.id);
  const k = computeKpis(mine.filter((r) => r.business_date === today), []);
  const m = computeKpis(mine, []);
  const basis = { flexBasis: isTablet ? '23%' : '47%' } as const;

  return (
    <Screen onRefresh={() => { month.refresh(); recent.refresh(); }} refreshing={month.refreshing}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center', gap: space(3) }}>
        <H1 numberOfLines={1} style={{ flex: 1 }}>Hi {me.name.split(' ')[0]}</H1>
        <Muted style={{ textAlign: 'right' }}>{longDate(today)}</Muted>
      </Row>
      <PlatformBadge shopName={business.name} />
      <View style={{ height: space(3) }} />
      <SyncBanner />
      <ErrorBox message={month.error} />
      <Button title="New service" icon="add-circle" onPress={() => router.push('/sell')} />
      <SectionHeader title="My day" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <KpiCard style={basis} label="My sales today" value={money(k.netSales)} icon="trending-up" hero />
        <KpiCard style={basis} label="Customers" value={String(k.customers)} icon="people-outline" tone="ink" />
        <KpiCard style={basis} label="Services done" value={String(k.services)} icon="cut-outline" tone="ink" />
        <KpiCard style={basis} label="Average bill" value={money(k.averageBill)} icon="analytics-outline" tone="ink" />
      </View>
      <Card style={{ marginTop: space(3) }}>
        <Muted>This month: {money(m.netSales)} from {m.customers} customers and {m.services} services</Muted>
      </Card>
      <SectionHeader title="Today" />
      <Card style={{ paddingVertical: 0 }}>
        {(recent.data ?? []).length === 0 ? <Muted style={{ paddingVertical: space(4) }}>Nothing recorded yet today.</Muted> :
          (recent.data ?? []).map((s) => <SaleRow key={s.id} sale={s} money={money} timezone={business.timezone} />)}
      </Card>
    </Screen>
  );
}

function CashierHome() {
  const { me, business } = useShop();
  const money = useMoney();
  const today = useToday();
  const { isTablet } = useLayout();
  const totals = useQuery(() => dayTotals(today), [today]);
  const sales = useQuery(() => salesByDay(today, today), [today]);
  const coll = useQuery(() => collectionsByDay(today, today), [today]);
  const unpaid = useQuery(() => listSales({ status: 'unpaid' }, 0, 10), []);
  const k = computeKpis(sales.data ?? [], coll.data ?? []);
  const t = totals.data;
  const basis = { flexBasis: isTablet ? '23%' : '47%' } as const;

  return (
    <Screen onRefresh={() => { totals.refresh(); sales.refresh(); coll.refresh(); unpaid.refresh(); }} refreshing={totals.refreshing}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center', gap: space(3) }}>
        <H1 numberOfLines={1} style={{ flex: 1 }}>Hi {me.name.split(' ')[0]}</H1>
        <Muted style={{ textAlign: 'right' }}>{longDate(today)}</Muted>
      </Row>
      <PlatformBadge shopName={business.name} />
      <View style={{ height: space(3) }} />
      <SyncBanner />
      <ErrorBox message={totals.error} />
      <SectionHeader title="Today's collections" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <KpiCard style={basis} label="Total collected" value={money(k.collected)} icon="wallet-outline" tone="accent" hero />
        <KpiCard style={basis} label="Cash" value={money(k.cash)} icon="cash-outline" tone="accent" />
        <KpiCard style={basis} label="Card" value={money(k.card)} icon="card-outline" tone="accent" />
        <KpiCard style={basis} label="Digital" value={money(k.digital)} icon="phone-portrait-outline" tone="accent" />
        <KpiCard style={basis} label="Sales today" value={money(t?.net_sales ?? k.netSales)} icon="trending-up" />
        <KpiCard style={basis} label="Unpaid" value={money(t?.outstanding ?? k.outstanding)} icon="time-outline" tone="warn" />
      </View>
      <View style={{ gap: 10, marginTop: space(4) }}>
        <Button title="New sale" icon="add-circle" onPress={() => router.push('/sell')} />
        <Button title="Close the day" icon="lock-closed-outline" variant="secondary" onPress={() => router.push('/closing')} />
      </View>
      <SectionHeader title="Waiting for payment" />
      <Card style={{ paddingVertical: 0 }}>
        {(unpaid.data ?? []).length === 0 ? <Muted style={{ paddingVertical: space(4) }}>No unpaid bills.</Muted> :
          (unpaid.data ?? []).map((s) => <SaleRow key={s.id} sale={s} money={money} showDate timezone={business.timezone} />)}
      </Card>
    </Screen>
  );
}
