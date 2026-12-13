import { useSubscription } from '@/providers/SubscriptionProvider';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import {
  Body, Button, Card, Chip, ErrorBox, Field, H1, Label, ListRow, Muted, Row, Screen, Segmented, Sheet,
} from '@/components/ui';
import { useEmployees, useMoney, useToday } from '@/hooks/useShopData';
import { useQuery } from '@/hooks/useQuery';
import { salesByDay, staffAdmin } from '@/lib/api';
import { monthStart } from '@/lib/dates';
import { employeePerformance } from '@/lib/reports';
import { plural } from '@/lib/money';
import { ROLE_LABEL } from '@/lib/types';
import { useShop } from '@/providers/AuthProvider';
import { colors, space } from '@/theme';

export default function Employees() {
  const { business } = useShop();
  const sub = useSubscription();
  const money = useMoney();
  const today = useToday();
  const emp = useEmployees();
  const [period, setPeriod] = useState<'today' | 'month'>('today');
  const from = period === 'today' ? today : monthStart(today);
  const perf = useQuery(() => salesByDay(from, today), [from, today]);
  const stats = new Map(employeePerformance(perf.data ?? []).map((p) => [p.employee_id, p]));
  const [adding, setAdding] = useState(false);
  const [showFormer, setShowFormer] = useState(false);

  const list = emp.employees.filter((e) => e.active || showFormer);

  return (
    <Screen onRefresh={() => { emp.refresh(); perf.refresh(); }} refreshing={perf.refreshing}>
      <Row style={{ justifyContent: 'space-between', marginBottom: space(3) }}>
        <H1>Employees</H1>
        {sub.has('staff_accounts') && <Button title="Add" icon="person-add-outline" size="md" onPress={() => setAdding(true)} />}
      </Row>
      <Muted style={{ marginBottom: space(3) }}>Staff sign in with shop code {business.shop_code}, their username and PIN.</Muted>
      <Segmented options={[{ key: 'today', label: 'Today' }, { key: 'month', label: 'This month' }]} value={period} onChange={setPeriod} />
      <Card style={{ marginTop: space(3), paddingVertical: 0 }}>
        {list.map((e) => {
          const s = stats.get(e.id);
          return (
            <ListRow
              key={e.id}
              icon={e.role === 'owner' ? 'briefcase-outline' : e.role === 'cashier' ? 'calculator-outline' : 'cut-outline'}
              title={`${e.name}${e.active ? '' : ' (inactive)'}`}
              subtitle={`${ROLE_LABEL[e.role]} · ${s ? `${plural(s.customers, 'customer')} · ${plural(s.services, 'service')}` : 'no sales'}`}
              right={<Body style={{ fontWeight: '800' }}>{money(s?.netSales ?? 0)}</Body>}
              onPress={() => router.push({ pathname: '/employee/[id]', params: { id: e.id } })}
            />
          );
        })}
      </Card>
      <Button title={showFormer ? 'Hide inactive staff' : 'Show inactive staff'} variant="ghost" size="md" onPress={() => setShowFormer(!showFormer)} />
      <AddStaffSheet visible={adding} onClose={() => setAdding(false)} onDone={() => { setAdding(false); emp.reload(); }} />
    </Screen>
  );
}

function AddStaffSheet({ visible, onClose, onDone }: { visible: boolean; onClose: () => void; onDone: () => void }) {
  const { business } = useShop();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [role, setRole] = useState<'barber' | 'cashier'>('barber');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (!/^\d{4}$/.test(pin)) { setError('PIN must be 4 digits'); return; }
    setBusy(true);
    try {
      await staffAdmin({ action: 'create', name, username, pin, role });
      setCreated(`${name} can now sign in with shop code ${business.shop_code}, username "${username.toLowerCase()}" and their PIN.`);
      setName(''); setUsername(''); setPin('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={() => { setCreated(null); onClose(); }} title="Add employee">
      {created ? (
        <View>
          <Body style={{ color: colors.success, fontWeight: '700', marginBottom: space(4) }}>{created}</Body>
          <Button title="Done" onPress={() => { setCreated(null); onDone(); }} />
        </View>
      ) : (
        <>
          <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Ali Khan" />
          <Field label="Username" value={username} onChangeText={(t) => setUsername(t.replace(/\s/g, '').toLowerCase())} autoCapitalize="none" hint="Letters and numbers, used to sign in" />
          <Field label="PIN (4 digits)" value={pin} onChangeText={(t) => setPin(t.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" maxLength={4} secureTextEntry />
          <Label>Role</Label>
          <Row style={{ marginBottom: space(4) }}>
            <Chip label="Stylist / Barber" selected={role === 'barber'} onPress={() => setRole('barber')} />
            <Chip label="Cashier / Reception" selected={role === 'cashier'} onPress={() => setRole('cashier')} />
          </Row>
          <ErrorBox message={error} />
          <Button title="Create login" onPress={submit} loading={busy} />
        </>
      )}
    </Sheet>
  );
}

