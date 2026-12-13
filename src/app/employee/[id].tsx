import { tr } from '@/i18n';
import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { BarChart } from '@/components/charts';
import {
  Body, Button, Card, Chip, ErrorBox, Field, H1, KpiCard, Label, Loading, Muted, Row, Screen, SectionHeader, Segmented, Sheet, useLayout,
} from '@/components/ui';
import { useEmployees, useMoney, useToday } from '@/hooks/useShopData';
import { useQuery } from '@/hooks/useQuery';
import { salesByDay, servicesByEmployee, staffAdmin, updateEmployee } from '@/lib/api';
import { addDays, monthStart } from '@/lib/dates';
import { computeKpis, dailySeries, monthlySeries } from '@/lib/reports';
import { ROLE_LABEL, Role } from '@/lib/types';
import { useShop } from '@/providers/AuthProvider';
import { space } from '@/theme';

export default function EmployeeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useShop();
  const money = useMoney();
  const today = useToday();
  const { isTablet } = useLayout();
  const emp = useEmployees();
  const e = emp.byId.get(id);
  const [period, setPeriod] = useState<'today' | 'month'>('month');
  const history = useQuery(() => salesByDay(addDays(monthStart(today), -150), today), [today]);
  const from = period === 'today' ? today : monthStart(today);
  const svc = useQuery(() => servicesByEmployee(from, today), [from, today]);
  const [edit, setEdit] = useState<null | 'details' | 'pin'>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('barber');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!e) return <Screen><Loading /></Screen>;
  const mine = (history.data ?? []).filter((r) => r.employee_id === id);
  const k = computeKpis(mine.filter((r) => r.business_date >= from), []);
  const services = (svc.data ?? []).filter((s) => s.employee_id === id);
  const basis = { flexBasis: isTablet ? '23%' : '47%' } as const;

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError(null);
    try { await fn(); setEdit(null); emp.reload(); } catch (err) { setError(err instanceof Error ? err.message : String(err)); } finally { setBusy(false); }
  };

  const toggleActive = () => {
    const verb = e.active ? 'Deactivate' : 'Reactivate';
    Alert.alert(tr(`${verb} {name}?`, { name: e.name }), tr(e.active ? 'They will be signed out and cannot sign in. Their sales history stays.' : 'They will be able to sign in again.'), [
      { text: tr('Cancel'), style: 'cancel' },
      { text: tr(verb), style: e.active ? 'destructive' : 'default', onPress: () => run(() => staffAdmin({ action: 'set_active', employee_id: e.id, active: !e.active })) },
    ]);
  };

  return (
    <Screen edges={[]} onRefresh={() => { history.refresh(); svc.refresh(); }} refreshing={history.refreshing}>
      <H1>{e.name}</H1>
      <Muted>{ROLE_LABEL[e.role]}{e.username ? ` · @${e.username}` : ''}{e.active ? '' : ' · inactive'}</Muted>
      <View style={{ height: space(4) }} />
      <Segmented options={[{ key: 'today', label: 'Today' }, { key: 'month', label: 'This month' }]} value={period} onChange={setPeriod} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: space(3) }}>
        <KpiCard style={basis} label="Sales generated" value={money(k.netSales)} icon="trending-up" hero />
        <KpiCard style={basis} label="Customers served" value={String(k.customers)} icon="people-outline" tone="ink" />
        <KpiCard style={basis} label="Services performed" value={String(k.services)} icon="cut-outline" tone="ink" />
        <KpiCard style={basis} label="Average bill" value={money(k.averageBill)} icon="analytics-outline" tone="ink" />
      </View>

      <SectionHeader title="Daily (last 14 days)" />
      <Card><BarChart points={dailySeries(mine, addDays(today, -13), today)} format={(v) => money(v)} summary="Tap a bar for the day" /></Card>
      <SectionHeader title="Monthly" />
      <Card><BarChart points={monthlySeries(mine, today, 6)} format={(v) => money(v)} summary="Last 6 months" /></Card>

      <SectionHeader title={period === 'today' ? 'Services today' : 'Services this month'} />
      <Card>
        {services.length === 0 ? <Muted>No services yet.</Muted> : services.map((s) => (
          <Row key={s.service_name} style={{ justifyContent: 'space-between', paddingVertical: 5 }}>
            <Body style={{ flex: 1 }}>{s.service_name}</Body>
            <Muted>{s.quantity} ×</Muted>
            <Body style={{ fontWeight: '700', minWidth: 90, textAlign: 'right' }}>{money(s.revenue)}</Body>
          </Row>
        ))}
      </Card>

      {e.id !== me.id && (
        <>
          <SectionHeader title="Manage" />
          <View style={{ gap: 10 }}>
            <Button title="Edit name or role" icon="create-outline" variant="secondary" onPress={() => { setName(e.name); setRole(e.role); setEdit('details'); }} />
            <Button title="Reset PIN" icon="key-outline" variant="secondary" onPress={() => { setPin(''); setEdit('pin'); }} />
            <Button title={e.active ? 'Deactivate (remove access)' : 'Reactivate'} icon={e.active ? 'person-remove-outline' : 'person-add-outline'} variant={e.active ? 'danger' : 'secondary'} onPress={toggleActive} />
          </View>
          <ErrorBox message={edit ? null : error} />
        </>
      )}

      <Sheet visible={edit === 'details'} onClose={() => setEdit(null)} title="Edit employee">
        <Field label="Name" value={name} onChangeText={setName} />
        <Label>Role</Label>
        <Row style={{ marginBottom: space(4) }}>
          <Chip label="Stylist / Barber" selected={role === 'barber'} onPress={() => setRole('barber')} />
          <Chip label="Cashier" selected={role === 'cashier'} onPress={() => setRole('cashier')} />
        </Row>
        <ErrorBox message={error} />
        <Button title="Save" loading={busy} onPress={() => run(() => updateEmployee(e.id, name, role))} />
      </Sheet>
      <Sheet visible={edit === 'pin'} onClose={() => setEdit(null)} title={`New PIN for ${e.name}`}>
        <Field label="PIN (4 digits)" value={pin} onChangeText={(t) => setPin(t.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" maxLength={4} secureTextEntry />
        <ErrorBox message={error} />
        <Button title="Set PIN" loading={busy} onPress={() => /^\d{4}$/.test(pin) ? run(() => staffAdmin({ action: 'reset_pin', employee_id: e.id, pin })) : setError('PIN must be 4 digits')} />
      </Sheet>
    </Screen>
  );
}
