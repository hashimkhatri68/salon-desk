import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, TextInput, View } from 'react-native';
import { Body, Button, ErrorBox, Muted, Row, Sheet } from '@/components/ui';
import { Text } from '@/components/Text';
import { tr } from '@/i18n';
import { useMoney } from '@/hooks/useShopData';
import { upsertService } from '@/lib/api';
import { parseAmount } from '@/lib/money';
import { extractPriceList, normName, pickPriceListFile, pickPriceListPhoto, type PickedFile } from '@/lib/priceList';
import type { Service } from '@/lib/types';
import { colors, radius, space } from '@/theme';

interface Draft {
  key: string;
  name: string;
  priceText: string;
  include: boolean;
  existing?: Service;
}

type Step = 'choose' | 'reading' | 'review' | 'saving';

/**
 * Owner uploads a photo or PDF of their price list. The server reads the services and
 * prices; the owner checks and edits them here before anything is saved.
 */
export function PriceListImport({ visible, onClose, services, onSaved }: {
  visible: boolean; onClose: () => void; services: Service[]; onSaved: (count: number) => void;
}) {
  const money = useMoney();
  const [step, setStep] = useState<Step>('choose');
  const [rows, setRows] = useState<Draft[]>([]);
  const [error, setError] = useState<string | null>(null);

  const close = () => { if (step === 'reading' || step === 'saving') return; setStep('choose'); setRows([]); setError(null); onClose(); };

  const run = async (pick: () => Promise<PickedFile | null>) => {
    setError(null);
    let file: PickedFile | null;
    try { file = await pick(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); return; }
    if (!file) return;
    setStep('reading');
    try {
      const { items } = await extractPriceList(file);
      if (!items.length) { setStep('choose'); setError('No services were found on that file. Try a clearer photo.'); return; }
      const byName = new Map(services.map((s) => [normName(s.name), s]));
      const seen = new Set<string>();
      const drafts: Draft[] = [];
      items.forEach((it, i) => {
        const n = normName(it.name);
        if (seen.has(n)) return;
        seen.add(n);
        const existing = byName.get(n);
        // No price on the list: keep an existing service's price as it is.
        const price = it.price ?? existing?.price ?? 0;
        const same = existing && Math.abs(existing.price - price) < 0.005;
        const priceText = it.price !== null ? String(it.price) : existing && existing.price > 0 ? String(existing.price) : '';
        drafts.push({ key: `${i}`, name: it.name, priceText, include: !same, existing });
      });
      setRows(drafts);
      setStep('review');
    } catch (e) {
      setStep('choose');
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const update = (key: string, patch: Partial<Draft>) => setRows((rs) => rs.map((r) => {
    if (r.key !== key) return r;
    const next = { ...r, ...patch };
    if (patch.name !== undefined) next.existing = services.find((s) => normName(s.name) === normName(patch.name!));
    return next;
  }));

  const chosen = rows.filter((r) => r.include && r.name.trim());

  const save = async () => {
    setError(null);
    for (const r of chosen) {
      const p = r.priceText.trim() === '' ? 0 : parseAmount(r.priceText);
      if (p === null || p < 0) { setError(`Check the price of ${r.name.trim()}`); return; }
    }
    setStep('saving');
    let done = 0;
    try {
      for (const r of chosen) {
        const price = r.priceText.trim() === '' ? 0 : parseAmount(r.priceText)!;
        await upsertService(r.existing
          ? { id: r.existing.id, name: r.existing.name, price, active: r.existing.active, sort_order: r.existing.sort_order }
          : { name: r.name.trim(), price, active: true });
        done++;
      }
      setStep('choose'); setRows([]);
      onSaved(done);
      onClose();
    } catch (e) {
      setStep('review');
      const saved = new Set(chosen.slice(0, done).map((r) => r.key));
      setRows((rs) => rs.filter((r) => !saved.has(r.key)));
      if (done) onSaved(done);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const title = step === 'review' || step === 'saving' ? 'Check the services' : 'Import price list';

  return (
    <Sheet visible={visible} onClose={close} title={title}>
      {step === 'choose' && (
        <>
          <Muted style={{ marginBottom: space(4) }}>
            Take a clear photo of your price list or choose a PDF. SalonQA reads the services and prices, then you check them before anything is saved.
          </Muted>
          {Platform.OS !== 'web' && (
            <Button title="Take a photo" icon="camera-outline" onPress={() => run(() => pickPriceListPhoto(true))} style={{ marginBottom: space(3) }} />
          )}
          <Button title="Choose a photo" icon="image-outline" variant={Platform.OS === 'web' ? 'primary' : 'secondary'}
            onPress={() => run(() => pickPriceListPhoto(false))} style={{ marginBottom: space(3) }} />
          <Button title="Choose a PDF" icon="document-text-outline" variant="secondary" onPress={() => run(pickPriceListFile)} />
          <ErrorBox message={error} />
        </>
      )}

      {step === 'reading' && (
        <View style={{ alignItems: 'center', paddingVertical: space(8) }}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Body style={{ marginTop: space(4), fontWeight: '700' }}>Reading your price list…</Body>
          <Muted style={{ marginTop: space(1), textAlign: 'center' }}>This can take up to a minute.</Muted>
        </View>
      )}

      {(step === 'review' || step === 'saving') && (
        <>
          <Muted style={{ marginBottom: space(3) }}>
            Untick anything you don't want, and fix names or prices. A blank price asks for the price each time.
          </Muted>
          {rows.map((r) => (
            <View key={r.key} style={{ borderWidth: 1, borderColor: r.include ? colors.line : 'transparent', backgroundColor: r.include ? colors.card : colors.bg,
              borderRadius: radius.md, padding: space(3), marginBottom: space(2), opacity: r.include ? 1 : 0.6 }}>
              <Row gap={10}>
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: r.include }} hitSlop={8}
                  onPress={() => update(r.key, { include: !r.include })}>
                  <Ionicons name={r.include ? 'checkbox' : 'square-outline'} size={26} color={r.include ? colors.primary : colors.muted} />
                </Pressable>
                <TextInput value={r.name} onChangeText={(t) => update(r.key, { name: t })} editable={r.include}
                  style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: '600', color: colors.ink, paddingVertical: 6 }} />
                <TextInput value={r.priceText} onChangeText={(t) => update(r.key, { priceText: t })} editable={r.include}
                  keyboardType="decimal-pad" placeholder={tr('Ask')} placeholderTextColor={colors.muted}
                  style={{ width: 84, textAlign: 'right', fontSize: 16, fontWeight: '700', color: colors.ink, borderWidth: 1, borderColor: colors.line,
                    borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 6 }} />
              </Row>
              <Text style={{ marginTop: 4, marginLeft: 36, fontSize: 12, fontWeight: '700', color: r.existing ? colors.gold : colors.success }}>
                {r.existing
                  ? (Math.abs(r.existing.price - (parseAmount(r.priceText) ?? 0)) < 0.005 ? 'Already in your list' : `Changes price from ${money(r.existing.price)}`)
                  : 'New service'}
              </Text>
            </View>
          ))}
          <ErrorBox message={error} />
          <Button title={chosen.length ? `Save services (${chosen.length})` : 'Nothing selected'} icon="checkmark" disabled={!chosen.length}
            loading={step === 'saving'} onPress={save} style={{ marginTop: space(2) }} />
          <Button title="Use another file" variant="ghost" size="md" onPress={() => { setRows([]); setStep('choose'); }} style={{ marginTop: space(1) }} />
        </>
      )}
    </Sheet>
  );
}
