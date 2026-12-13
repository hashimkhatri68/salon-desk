import React, { useState } from 'react';
import { Switch } from 'react-native';
import { Body, Button, Card, EmptyState, ErrorBox, Field, ListRow, Muted, Row, Screen, Sheet } from '@/components/ui';
import { useMoney } from '@/hooks/useShopData';
import { useQuery } from '@/hooks/useQuery';
import { listServices, upsertService } from '@/lib/api';
import { parseAmount } from '@/lib/money';
import type { Service } from '@/lib/types';
import { colors, space } from '@/theme';

/** Owner: configure services and selling prices. Old sales keep the price they were sold at. */
export default function Services() {
  const money = useMoney();
  const q = useQuery(() => listServices(true), []);
  const [editing, setEditing] = useState<Partial<Service> | null>(null);
  const [priceText, setPriceText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = (s: Partial<Service>) => { setEditing(s); setPriceText(s.price ? String(s.price) : ''); setError(null); };

  const save = async () => {
    if (!editing) return;
    const price = parseAmount(priceText);
    if (!editing.name?.trim()) return setError('Enter a name');
    if (price === null || price < 0) return setError('Enter a price (0 means "ask each time")');
    setBusy(true);
    try {
      await upsertService({ id: editing.id, name: editing.name, price, active: editing.active ?? true, sort_order: editing.sort_order });
      setEditing(null);
      q.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={[]} onRefresh={q.refresh} refreshing={q.refreshing}>
      <Muted style={{ marginBottom: space(3) }}>Prices apply to new sales only. A price of 0 asks for the price each time (useful for "Other").</Muted>
      <Card style={{ paddingVertical: 0 }}>
        {(q.data ?? []).length === 0 && !q.loading ? <EmptyState icon="cut-outline" title="No services yet" /> :
          (q.data ?? []).map((s) => (
            <ListRow key={s.id} title={s.name} subtitle={s.active ? undefined : 'Hidden from staff'}
              right={<Body style={{ fontWeight: '700', color: s.active ? colors.ink : colors.muted }}>{s.price > 0 ? money(s.price) : 'Ask'}</Body>}
              onPress={() => open(s)} />
          ))}
      </Card>
      <ErrorBox message={q.error} />
      <Button title="Add service" icon="add" onPress={() => open({ name: '', price: 0, active: true })} style={{ marginTop: space(4) }} />

      <Sheet visible={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit service' : 'New service'}>
        {editing && (
          <>
            <Field label="Name" value={editing.name ?? ''} onChangeText={(t) => setEditing({ ...editing, name: t })} />
            <Field label="Selling price" value={priceText} onChangeText={setPriceText} keyboardType="decimal-pad" placeholder="0.00" />
            <Row style={{ justifyContent: 'space-between', marginBottom: space(4) }}>
              <Body>Show to staff</Body>
              <Switch value={editing.active ?? true} onValueChange={(v) => setEditing({ ...editing, active: v })} />
            </Row>
            <ErrorBox message={error} />
            <Button title="Save" onPress={save} loading={busy} />
          </>
        )}
      </Sheet>
    </Screen>
  );
}
