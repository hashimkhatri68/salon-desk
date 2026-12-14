import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Text } from '@/components/Text';
import { Body, Button, Card, Chip, EmptyState, ErrorBox, Field, H2, KpiCard, Loading, Muted, Row, Screen, SectionHeader, useLayout } from '@/components/ui';
import { ContactButtons, ENDING_DAYS, METHOD_LABEL, STATE_LABEL, INACTIVE_DAYS, StatePill, adminMoney, daysUntil, idleDays, isEndingSoon, isInactive, todayIso } from '@/components/admin/shared';
import { useQuery } from '@/hooks/useQuery';
import { tr } from '@/i18n';
import { AdminShop, adminListPayments, adminListShops, adminUnfinishedSignups } from '@/lib/api';
import { longDate, monthStart } from '@/lib/dates';
import { sharePdf } from '@/lib/pdfReport';
import { useAuth } from '@/providers/AuthProvider';
import { colors, space } from '@/theme';

type Filter = 'all' | 'trial' | 'ending' | 'grace' | 'expired' | 'suspended' | 'inactive' | 'unpaid';

/** MHK Digital Solutions only: every salon, its subscription, fees and payments. */
export default function PlatformAdmin() {
  const { isPlatformAdmin, employee, signOut } = useAuth();
  const { isTablet } = useLayout();
  const shops = useQuery(() => adminListShops(), []);
  const signups = useQuery(() => adminUnfinishedSignups(), []);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const list = shops.data ?? [];
  const counts = useMemo(() => ({
    active: list.filter((s) => s.state === 'active').length,
    trial: list.filter((s) => s.trial).length,
    grace: list.filter((s) => s.state === 'grace').length,
    expired: list.filter((s) => s.state === 'expired').length,
    suspended: list.filter((s) => s.state === 'suspended').length,
    ending: list.filter(isEndingSoon).length,
    inactive: list.filter(isInactive).length,
    unpaid: list.filter((s) => (s.monthly_fee ?? 0) > 0 && s.paid_this_month === 0 && s.state !== 'suspended').length,
  }), [list]);
  const expected = list.filter((s) => s.state !== 'suspended').reduce((a, s) => a + (s.monthly_fee ?? 0), 0);
  const received = list.reduce((a, s) => a + s.paid_this_month, 0);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    let rows = list.filter((s) => !q || [s.name, s.shop_code, s.owner_name, s.owner_email, s.contact_phone].some((v) => (v ?? '').toLowerCase().includes(q)));
    if (filter === 'trial') rows = rows.filter((s) => s.trial).sort((a, b) => (a.paid_until ?? '').localeCompare(b.paid_until ?? ''));
    else if (filter === 'ending') rows = rows.filter(isEndingSoon).sort((a, b) => (a.paid_until ?? '').localeCompare(b.paid_until ?? ''));
    else if (filter === 'inactive') rows = rows.filter(isInactive).sort((a, b) => idleDays(b) - idleDays(a));
    else if (filter === 'unpaid') rows = rows.filter((s) => (s.monthly_fee ?? 0) > 0 && s.paid_this_month === 0 && s.state !== 'suspended');
    else if (filter !== 'all') rows = rows.filter((s) => s.state === filter);
    return rows;
  }, [list, search, filter]);

  if (!isPlatformAdmin) {
    return <Screen><EmptyState icon="lock-closed-outline" title="Not available" body="Only the Salon24/7 platform admin can open this page." /></Screen>;
  }

  const exportPdf = async () => {
    setExportError(null); setExporting(true);
    try {
      const from = monthStart(todayIso());
      const pays = await adminListPayments({ from, to: todayIso() });
      await sharePdf({
        shopName: 'Salon24/7', title: tr('Salons and subscriptions'), period: longDate(todayIso()),
        summary: [
          ['Salons', String(list.length)], ['Active', String(counts.active)],
          ['Payment due', String(counts.grace)], ['Expired or paused', String(counts.expired + counts.suspended)],
          [tr('Ending in {n} days', { n: ENDING_DAYS }), String(counts.ending)], ['Inactive', String(counts.inactive)],
          ['Expected per month', adminMoney(expected)], ['Received this month', adminMoney(received)],
        ],
        tables: [{
          title: tr('Salons ({n})', { n: list.length }),
          headers: ['Salon', 'Owner', 'Phone', 'Status', 'Paid until', 'Fee', 'Paid this month', 'Sales this month'],
          widths: [17, 15, 12, 11, 12, 9, 12, 12], right: [5, 6, 7],
          rows: list.map((s) => [s.name, s.owner_name ?? s.owner_email ?? '', s.contact_phone ?? '', tr(STATE_LABEL[s.state]),
            s.paid_until ? longDate(s.paid_until) : tr('No expiry'), s.monthly_fee !== null ? adminMoney(s.monthly_fee) : '',
            adminMoney(s.paid_this_month), `${s.month_sales} · ${s.month_net.toFixed(0)} ${s.currency}`]),
        }, {
          title: tr('Payments this month ({n})', { n: pays.length }),
          headers: ['Date', 'Salon', 'Amount', 'Method', 'Months', 'Note'],
          widths: [14, 26, 14, 12, 10, 24], right: [2, 4],
          rows: pays.map((p) => [longDate(p.paid_on), p.business_name, adminMoney(p.amount), tr(METHOD_LABEL[p.method]), p.months ?? '', p.note ?? '']),
        }],
      }, `Salon24-7_admin_${todayIso()}`);
    } catch (e) {
      setExportError(e instanceof Error ? e.message : String(e));
    } finally {
      setExporting(false);
    }
  };

  const kpi = { flexBasis: isTablet ? '23%' : '47%' } as const;
  const filters: { key: Filter; label: string; n?: number }[] = [
    { key: 'all', label: 'All', n: list.length },
    { key: 'trial', label: 'Free trial', n: counts.trial },
    { key: 'ending', label: 'Ending soon', n: counts.ending },
    { key: 'grace', label: 'Payment due', n: counts.grace },
    { key: 'expired', label: 'Expired', n: counts.expired },
    { key: 'suspended', label: 'Paused', n: counts.suspended },
    { key: 'inactive', label: 'Inactive', n: counts.inactive },
    { key: 'unpaid', label: 'Not paid this month', n: counts.unpaid },
  ];

  return (
    <Screen onRefresh={() => { shops.refresh(); signups.refresh(); }} refreshing={shops.refreshing}>
      <ErrorBox message={shops.error} />
      {shops.loading ? <Loading /> : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <KpiCard style={[kpi, { flexBasis: isTablet ? '48%' : '100%' }]} hero icon="wallet-outline" label="Received this month"
              value={adminMoney(received)} sub={expected > 0 ? tr('of {amount} expected per month', { amount: adminMoney(expected) }) : 'Set each salon’s monthly fee to see expected income'} />
            <KpiCard style={kpi} icon="storefront-outline" tone="ink" label="Salons" value={String(list.length)} sub={tr('{n} active', { n: counts.active })} />
            <KpiCard style={kpi} icon="alarm-outline" tone="warn" label="Ending soon" value={String(counts.ending)} sub={tr('in the next {n} days', { n: ENDING_DAYS })} />
            <KpiCard style={kpi} icon="alert-circle-outline" tone="warn" label="Payment due" value={String(counts.grace)} sub="In grace days" />
            <KpiCard style={kpi} icon="lock-closed-outline" tone="ink" label="Blocked" value={String(counts.expired + counts.suspended)} sub="Expired or paused" />
          </View>

          <Row style={{ marginTop: space(3), flexWrap: 'wrap' }} gap={10}>
            <Button title="Export PDF" icon="document-outline" variant="secondary" size="md" loading={exporting} onPress={exportPdf} style={{ flexGrow: 1 }} />
            <Button title={tr('Unfinished sign-ups ({n})', { n: signups.data?.length ?? 0 })} icon="person-add-outline" variant="secondary" size="md"
              onPress={() => router.push('/admin-signups')} style={{ flexGrow: 1 }} />
            <Button title="Admins" icon="shield-checkmark-outline" variant="secondary" size="md"
              onPress={() => router.push('/admin-admins')} style={{ flexGrow: 1 }} />
            <Button title="Activity log" icon="pulse-outline" variant="secondary" size="md"
              onPress={() => router.push('/admin-activity')} style={{ flexGrow: 1 }} />
          </Row>
          <ErrorBox message={exportError} />

          <SectionHeader title="Salons" />
          <Field label="Search" value={search} onChangeText={setSearch} placeholder="Name, shop code, owner, email or phone" autoCapitalize="none" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: space(2) }}>
            <Row gap={6}>
              {filters.map((f) => <Chip key={f.key} label={`${tr(f.label)} (${f.n ?? 0})`} selected={filter === f.key} onPress={() => setFilter(f.key)} />)}
            </Row>
          </ScrollView>
          {shown.length === 0 ? <EmptyState icon="search-outline" title="No salons here" /> : shown.map((s) => <ShopCard key={s.id} s={s} />)}
        </>
      )}
      {!employee && (
        <Button title="Sign out" icon="log-out-outline" variant="secondary" style={{ marginTop: space(6) }}
          onPress={async () => { await signOut(); router.replace('/'); }} />
      )}
    </Screen>
  );
}


function ShopCard({ s }: { s: AdminShop }) {
  const left = daysUntil(s.paid_until);
  const idle = idleDays(s);
  const untilText = s.trial && s.paid_until
    ? `${tr('Free trial until {date}', { date: longDate(s.paid_until) })}${left !== null && left >= 0 ? ` · ${tr('{n} days left', { n: left })}` : ''}`
    : s.paid_until
    ? `${tr('Paid until: {date}', { date: longDate(s.paid_until) })}${left !== null && left >= 0 ? ` · ${tr('{n} days left', { n: left })}` : ''}`
    : tr('Paid until: no expiry');
  return (
    <Card onPress={() => router.push({ pathname: '/admin-shop', params: { id: s.id } })} style={{ marginBottom: space(3) }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <H2 style={{ flex: 1 }}>{s.name}</H2>
        <StatePill state={s.state} trial={s.trial} />
      </Row>
      <Muted>{[s.owner_name, s.contact_phone, s.owner_email].filter(Boolean).join(' · ') || 'No owner details'}</Muted>
      <Muted>{tr('Code {code} · {n} staff', { code: s.shop_code, n: s.staff_count })} · {tr('{n} services', { n: s.services_count })}</Muted>
      <Text style={{ fontSize: 14, color: left !== null && left <= ENDING_DAYS && s.state === 'active' ? '#C2410C' : colors.inkSoft, marginTop: 2, fontWeight: left !== null && left <= ENDING_DAYS ? '700' : '400' }}>{untilText}</Text>
      <Muted>
        {s.monthly_fee !== null ? `${tr('Fee {amount}/month', { amount: adminMoney(s.monthly_fee) })} · ` : ''}
        {tr('Paid this month: {amount}', { amount: adminMoney(s.paid_this_month) })}
      </Muted>
      <Muted>{tr('This month: {n} sales', { n: s.month_sales })}{s.last_sale_at ? ` · ${tr('last sale {date}', { date: longDate(s.last_sale_at.slice(0, 10)) })}` : ` · ${tr('no sales yet')}`}</Muted>
      {idle >= INACTIVE_DAYS && s.state !== 'suspended' && (
        <Body style={{ color: '#C2410C', fontWeight: '700', fontSize: 13, marginTop: 2 }}>{tr('No sales for {n} days', { n: idle })}</Body>
      )}
      {s.subscription_note ? <Muted>Note: {s.subscription_note}</Muted> : null}
      <ContactButtons phone={s.contact_phone} email={s.owner_email}
        message={tr('Hello from Salon24/7 about {salon}.', { salon: s.name })} />
    </Card>
  );
}
