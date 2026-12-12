import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Chip, ErrorBox, Field, H1, Label, Muted, Row, Screen, Spacer } from '@/components/ui';
import { COMMON_CURRENCIES } from '@/lib/money';
import { useAuth } from '@/providers/AuthProvider';
import { space } from '@/theme';

const deviceTimezone = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; }
};

/** Creates a shop: the owner's first one during sign-up, or another salon later ("add"). */
export function ShopSetupForm({ mode }: { mode: 'first' | 'add' }) {
  const { createShop, signOut, employee, business } = useAuth();
  const adding = mode === 'add';
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState(adding ? employee?.name ?? '' : '');
  const [currency, setCurrency] = useState(adding ? business?.currency ?? 'USD' : 'USD');
  const [timezone, setTimezone] = useState(adding ? business?.timezone ?? deviceTimezone() : deviceTimezone());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (!shopName.trim() || !ownerName.trim()) return setError('Enter the shop name and your name');
    if (!/^[A-Z]{3}$/.test(currency)) return setError('Currency must be a 3-letter code like USD');
    setBusy(true);
    try {
      await createShop({ shopName, ownerName, currency, timezone });
      router.replace('/dashboard');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={adding ? [] : ['top', 'bottom']}>
      <View style={{ maxWidth: 520, width: '100%', alignSelf: 'center', paddingTop: adding ? space(2) : space(8) }}>
        <H1>{adding ? 'Add another salon' : 'Set up your shop'}</H1>
        <Muted style={{ marginTop: 4, marginBottom: space(5) }}>
          {adding
            ? 'It gets its own staff, services, shop code and subscription. Switch between salons by tapping the salon name at the top.'
            : 'You can change all of this later in Settings.'}
        </Muted>
        <Field label="Shop name" value={shopName} onChangeText={setShopName} placeholder="e.g. Classic Cuts" />
        <Field label="Your name" value={ownerName} onChangeText={setOwnerName} />
        <Label>Currency</Label>
        <Row style={{ flexWrap: 'wrap', marginBottom: space(2) }}>
          {COMMON_CURRENCIES.slice(0, 12).map((c) => <Chip key={c} label={c} selected={currency === c} onPress={() => setCurrency(c)} />)}
        </Row>
        <Field label="Or type a currency code" value={currency} onChangeText={(t) => setCurrency(t.toUpperCase().slice(0, 3))} autoCapitalize="characters" />
        <Field label="Time zone" value={timezone} onChangeText={setTimezone} autoCapitalize="none" hint="Decides when your business day starts and ends." />
        <ErrorBox message={error} />
        <Button title={adding ? 'Create salon' : 'Create shop'} onPress={submit} loading={busy} />
        <Spacer h={space(3)} />
        {!adding && <Button title="Sign out" variant="ghost" size="md" onPress={async () => { await signOut(); router.replace('/welcome'); }} />}
      </View>
    </Screen>
  );
}
