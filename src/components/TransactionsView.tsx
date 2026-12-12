import { tr, useLang } from '@/i18n';
import { useSubscription } from '@/providers/SubscriptionProvider';
import React, { useEffect, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { useEmployees, useMoney, useToday } from '@/hooks/useShopData';
import { useQuery } from '@/hooks/useQuery';
import { listSales, listServices, SaleFilters } from '@/lib/api';
import { addDays, monthStart } from '@/lib/dates';
import { exportTransactionsPdf } from '@/lib/pdfReport';
import { sumMoney } from '@/lib/money';
import { PAYMENT_METHODS, SaleLedgerRow } from '@/lib/types';
import { useShop } from '@/providers/AuthProvider';
import { useSync } from '@/providers/SyncProvider';
import { colors, radius, space } from '@/theme';
import { SaleRow } from './SaleRow';
import { SyncBanner } from './SyncBanner';
import { Body, Button, Card, Chip, EmptyState, ErrorBox, H1, Label, Loading, Muted, Row, Screen } from './ui';

type DatePreset = 'today' | 'yesterday' | '7d' | '30d' | 'month';
const PAGE = 40;

const STATUS = [
  { key: '', label: 'All' }, { key: 'unpaid', label: 'Unpaid' }, { key: 'partial', label: 'Part paid' },
  { key: 'paid', label: 'Paid' }, { key: 'refunded', label: 'Refunded' }, { key: 'cancelled', label: 'Cancelled' },
];

/**
 * Searchable transaction register, shared by:
 *  owner "Transactions" (all filters + export), cashier "Bills", barber "My Sales".
 */
export function TransactionsView({ title, onlyMine = false, defaultStatus = '', allowExport = false }: {
  title: string; onlyMine?: boolean; defaultStatus?: string; allowExport?: boolean;
}) {
  const { me, business } = useShop();
  const money = useMoney();
  const sub = useSubscription();
  const today = useToday();
  const emp = useEmployees();
  const { pending } = useSync();
  const services = useQuery(() => listServices(true), []);

  const [preset, setPreset] = useState<DatePreset>('today');
  const [employeeId, setEmployeeId] = useState(onlyMine ? me.id : '');
  const [status, setStatus] = useState(defaultStatus);
  const [method, setMethod] = useState('');
  const [service, setService] = useState('');
  const [search, setSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [rows, setRows] = useState<SaleLedgerRow[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  const range = {
    today: { from: today, to: today },
    yesterday: { from: addDays(today, -1), to: addDays(today, -1) },
    '7d': { from: addDays(today, -6), to: today },
    '30d': { from: addDays(today, -29), to: today },
    month: { from: monthStart(today), to: today },
  }[preset];
  // Unpaid bills can be from any earlier day, so widen the range for that view.
  const filters: SaleFilters = {
    ...(status === 'unpaid' || status === 'partial' ? { from: addDays(today, -60), to: today } : range),
    employeeId: employeeId || undefined, status: status || undefined, method: method || undefined,
    service: service || undefined, search: search.trim() || undefined,
  };
  const key = JSON.stringify(filters);

  const first = useQuery(() => listSales(filters, 0, PAGE), [key]);
  useEffect(() => {
    if (first.data) { setRows(first.data); setPage(0); setHasMore(first.data.length === PAGE); }
  }, [first.data]);

  const more = async () => {
    const next = await listSales(filters, page + 1, PAGE);
    setRows([...rows, ...next]);
    setPage(page + 1);
    setHasMore(next.length === PAGE);
  };

  const live = rows.filter((r) => !r.cancelled);
  const totalNet = sumMoney(live.map((r) => r.net));
  const totalDue = sumMoney(live.map((r) => r.balance_due));
  const queuedSales = pending.filter((p) => p.kind === 'record_sale');

  const doExport = async () => {
    setExporting(true); setExportMsg(null);
    try {
      const n = await exportTransactionsPdf({ filters, employeeName: emp.name, money, shopName: business.name, logoUrl: business.logo_url, title });
      setExportMsg(`PDF ready: ${n} transactions on A4.`);
    } catch (e) {
      setExportMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setExporting(false);
    }
  };

  return (
    <Screen onRefresh={first.refresh} refreshing={first.refreshing}>
      <Row style={{ justifyContent: 'space-between', marginBottom: space(3) }}>
        <H1>{title}</H1>
        {allowExport && sub.has('pdf_export') && <Button title="PDF" icon="document-text-outline" size="md" variant="secondary" onPress={doExport} loading={exporting} />}
      </Row>
      <SyncBanner />
      {exportMsg && <Muted style={{ marginBottom: space(2) }}>{exportMsg}</Muted>}

      <TextInput
        value={search} onChangeText={setSearch} placeholder={tr('Search ref #, service or note')}
        placeholderTextColor={colors.muted}
        style={{ backgroundColor: colors.card, borderRadius: radius.md, padding: 12, fontSize: 16, borderWidth: 1, borderColor: colors.line, marginBottom: space(3) }}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 4 }}>
        {([['today', 'Today'], ['yesterday', 'Yesterday'], ['7d', '7 days'], ['30d', '30 days'], ['month', 'This month']] as const).map(([k, l]) => (
          <Chip key={k} label={l} selected={preset === k} onPress={() => setPreset(k)} />
        ))}
        <Chip label={showFilters ? 'Hide filters' : 'More filters'} icon="options-outline" onPress={() => setShowFilters(!showFilters)} />
      </ScrollView>

      {showFilters && (
        <Card style={{ marginTop: space(3), gap: space(3) }}>
          <View>
            <Label>Status</Label>
            <Row style={{ flexWrap: 'wrap' }}>{STATUS.map((s) => <Chip key={s.key} label={s.label} selected={status === s.key} onPress={() => setStatus(s.key)} />)}</Row>
          </View>
          {!onlyMine && (
            <View>
              <Label>Employee</Label>
              <Row style={{ flexWrap: 'wrap' }}>
                <Chip label="All" selected={!employeeId} onPress={() => setEmployeeId('')} />
                {emp.employees.map((e) => <Chip key={e.id} label={e.name} selected={employeeId === e.id} onPress={() => setEmployeeId(e.id)} />)}
              </Row>
            </View>
          )}
          <View>
            <Label>Payment method</Label>
            <Row style={{ flexWrap: 'wrap' }}>
              <Chip label="All" selected={!method} onPress={() => setMethod('')} />
              {PAYMENT_METHODS.map((m) => <Chip key={m.key} label={m.label} selected={method === m.key} onPress={() => setMethod(m.key)} />)}
            </Row>
          </View>
          <View>
            <Label>Service</Label>
            <Row style={{ flexWrap: 'wrap' }}>
              <Chip label="All" selected={!service} onPress={() => setService('')} />
              {(services.data ?? []).map((s) => <Chip key={s.id} label={s.name} selected={service === s.name} onPress={() => setService(s.name)} />)}
            </Row>
          </View>
        </Card>
      )}

      {!showFilters && (status || method || service || (employeeId && !onlyMine)) ? (
        <Muted style={{ marginTop: space(2) }}>Filters on: {[status, method, service, employeeId && emp.name(employeeId)].filter(Boolean).join(', ')}</Muted>
      ) : null}

      <Row style={{ marginTop: space(4), marginBottom: space(2), justifyContent: 'space-between' }}>
        <Muted>{rows.length}{hasMore ? '+' : ''} {rows.length === 1 ? 'bill' : 'bills'} · {money(totalNet)}</Muted>
        {totalDue > 0 && <Muted style={{ color: colors.warn, fontWeight: '700' }}>{money(totalDue)} unpaid</Muted>}
      </Row>
      <ErrorBox message={first.error} />

      {queuedSales.length > 0 && (
        <Card style={{ marginBottom: space(3), backgroundColor: colors.primarySoft }}>
          <Body style={{ fontWeight: '700', color: colors.primary }}>{queuedSales.length} waiting to sync from this phone</Body>
          <Muted>They get a reference number as soon as they reach the server.</Muted>
        </Card>
      )}

      <Card style={{ paddingVertical: 0 }}>
        {first.loading && !first.data ? <Loading /> : rows.length === 0 ? (
          <EmptyState title="No transactions" body="Nothing matches these filters." />
        ) : rows.map((s) => (
          <SaleRow key={s.id} sale={s} money={money} employeeName={onlyMine ? undefined : emp.name(s.employee_id)} showDate={preset !== 'today' && preset !== 'yesterday'} timezone={business.timezone} />
        ))}
      </Card>
      {hasMore && <Button title="Load more" variant="secondary" onPress={more} style={{ marginTop: space(3) }} />}
    </Screen>
  );
}
