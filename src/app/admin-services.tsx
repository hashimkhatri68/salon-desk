import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Text } from '@/components/Text';
import { Body, Button, Card, EmptyState, ErrorBox, Field, H2, Loading, Muted, Row, Screen } from '@/components/ui';
import { useQuery } from '@/hooks/useQuery';
import { adminListServices, adminSaveServices } from '@/lib/api';
import { formatMoney, parseAmount } from '@/lib/money';
import { normName, parseServicesText } from '@/lib/servicesPaste';
import { tr } from '@/i18n';
import { useAuth } from '@/providers/AuthProvider';
import { colors, radius, space } from '@/theme';

interface Draft { key: string; name: string; priceText: string; include: boolean; existingId?: string; existingName?: string; existingPrice?: number }

const EXAMPLE = 'Haircut - 40\nBeard trim - 20\nKids haircut - 25\nقص شعر - ٤٠';

/**
 * Salon24/7 platform admin: load a salon's services and prices for them. Paste the price
 * list (one service per line), check the list, then save.
 */
export default function AdminServices() {
  const { isPlatformAdmin } = useAuth();
  const { id, name, currency } = useLocalSearchParams<{ id: string; name?: string; currency?: string }>();
  const current = useQuery(() => adminListServices(id), [id]);
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Draft[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const money = (n: number) => formatMoney(n, currency || 'QAR');

  const existing = useMemo(() => new Map((current.data ?? []).map((s) => [normName(s.name), s])), [current.data]);

  if (!isPlatformAdmin) {
    return <Screen><EmptyState icon="lock-closed-outline" title="Not available" body="Only the Salon24/7 platform admin can open this page." /></Screen>;
  }

  const check = () => {
    setError(null); setDone(null);
    const items = parseServicesText(text);
    if (!items.length) { setError('No services found. Put one service and its price on each line.'); return; }
    setRows(items.map((it, i) => {
      const ex = existing.get(normName(it.name));
      const priceText = it.price !== null ? String(it.price) : ex && ex.price > 0 ? String(ex.price) : '';
      const price = parseAmount(priceText || '0') ?? 0;
      const same = ex && Math.abs(ex.price - price) < 0.005;
      return { key: String(i), name: it.name, priceText, include: !same && (it.price !== null || !!ex), existingId: ex?.id, existingName: ex?.name, existingPrice: ex?.price };
    }));
  };

  const update = (key: string, patch: Partial<Draft>) => setRows((rs) => (rs ?? []).map((r) => {
    if (r.key !== key) return r;
    const next = { ...r, ...patch };
    if (patch.name !== undefined) {
      const ex = existing.get(normName(patch.name));
      next.existingId = ex?.id; next.existingName = ex?.name; next.existingPrice = ex?.price;
    }
    return next;
  }));

  const chosen = (rows ?? []).filter((r) => r.include && r.name.trim());

  const save = async () => {
    setError(null);
    const items = [];
    for (const r of chosen) {
      const p = r.priceText.trim() === '' ? 0 : parseAmount(r.priceText);
      if (p === null || p < 0) { setError(tr('Check the price of {name}').replace('{name}', r.name.trim())); return; }
      items.push({ id: r.existingId ?? null, name: r.name.trim(), price: p });
    }
    setBusy(true);
    try {
      const n = await adminSaveServices(id, items);
      setDone(`Services saved: ${n}`);
      setRows(null); setText('');
      current.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const status = (r: Draft) => {
    if (!r.existingId) return { label: 'New service', color: colors.success };
    const p = parseAmount(r.priceText || '0') ?? 0;
    if (Math.abs((r.existingPrice ?? 0) - p) < 0.005) return { label: 'Already in their list', color: colors.inkSoft };
    return { label: `Changes price from ${(r.existingPrice ?? 0) > 0 ? money(r.existingPrice ?? 0) : tr('Ask')}`, color: colors.gold };
  };

  return (
    <Screen>
      <H2>{name ?? ''}</H2>
      <Muted style={{ marginBottom: space(3) }}>
        {current.loading ? '' : `${(current.data ?? []).length} services now`}
      </Muted>
      {done ? <Body style={{ color: colors.success, fontWeight: '700', marginBottom: space(3) }}>{done}</Body> : null}

      {rows === null ? (
        <>
          <Field label="Paste the price list" value={text} onChangeText={setText} multiline placeholder={EXAMPLE}
            hint="One service per line, with its price. English or Arabic. A line without a price asks for the price each time."
            numberOfLines={10} textAlignVertical="top" />
          <ErrorBox message={error} />
          <Button title="Check the list" icon="list-outline" onPress={check} disabled={!text.trim()} />
          {current.loading ? <Loading /> : (current.data ?? []).length > 0 && (
            <Card style={{ marginTop: space(5) }}>
              <Muted style={{ marginBottom: space(2) }}>Their services now</Muted>
              {(current.data ?? []).map((s) => (
                <Row key={s.id} style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
                  <Body style={{ flex: 1, color: s.active ? colors.ink : colors.muted }}>{s.name}</Body>
                  <Body style={{ fontWeight: '700' }}>{s.price > 0 ? money(s.price) : tr('Ask')}</Body>
                </Row>
              ))}
            </Card>
          )}
        </>
      ) : (
        <>
          <Muted style={{ marginBottom: space(3) }}>
            Untick anything you don't want, and fix names or prices. A blank price asks for the price each time.
          </Muted>
          {rows.map((r) => {
            const st = status(r);
            return (
              <View key={r.key} style={{ borderWidth: 1, borderColor: r.include ? colors.line : 'transparent', backgroundColor: r.include ? colors.card : colors.bg,
                borderRadius: radius.md, padding: space(3), marginBottom: space(2), opacity: r.include ? 1 : 0.6 }}>
                <Row gap={10}>
                  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: r.include }} hitSlop={8}
                    onPress={() => update(r.key, { include: !r.include })}>
                    <Ionicons name={r.include ? 'checkbox' : 'square-outline'} size={26} color={r.include ? colors.primary : colors.muted} />
                  </Pressable>
                  <TextInput value={r.name} onChangeText={(t) => update(r.key, { name: t })} editable={r.include && !r.existingId}
                    style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: '600', color: colors.ink, paddingVertical: 6 }} />
                  <TextInput value={r.priceText} onChangeText={(t) => update(r.key, { priceText: t })} editable={r.include}
                    keyboardType="decimal-pad" placeholder={tr('Ask')} placeholderTextColor={colors.muted}
                    style={{ width: 84, textAlign: 'right', fontSize: 16, fontWeight: '700', color: colors.ink, borderWidth: 1, borderColor: colors.line,
                      borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 6 }} />
                </Row>
                <Text style={{ marginTop: 4, marginLeft: 36, fontSize: 12, fontWeight: '700', color: st.color }}>{st.label}</Text>
              </View>
            );
          })}
          <ErrorBox message={error} />
          <Button title={chosen.length ? `Save services (${chosen.length})` : 'Nothing selected'} icon="checkmark" disabled={!chosen.length}
            loading={busy} onPress={save} style={{ marginTop: space(2) }} />
          <Button title="Back to the pasted text" variant="ghost" size="md" onPress={() => setRows(null)} style={{ marginTop: space(1) }} />
        </>
      )}
    </Screen>
  );
}
