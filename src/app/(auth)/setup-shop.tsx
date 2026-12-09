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

export default function SetupShop() {
  const { createShop, signOut } = useAuth();
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [timezone, setTimezone] = useState(deviceTimezone());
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
    <Screen edges={['top', 'bottom']}>
      <View style={{ maxWidth: 520, width: '100%', alignSelf: 'center', paddingTop: space(8) }}>
        <H1>Set up your shop</H1>
        <Muted style={{ marginTop: 4, marginBottom: space(5) }}>You can change all of this later in Settings.</Muted>
        <Field label="Shop name" value={shopName} onChangeText={setShopName} placeholder="e.g. Classic Cuts" />
        <Field label="Your name" value={ownerName} onChangeText={setOwnerName} />
        <Label>Currency</Label>
        <Row style={{ flexWrap: 'wrap', marginBottom: space(2) }}>
          {COMMON_CURRENCIES.slice(0, 12).map((c) => <Chip key={c} label={c} selected={currency === c} onPress={() => setCurrency(c)} />)}
        </Row>
        <Field label="Or type a currency code" value={currency} onChangeText={(t) => setCurrency(t.toUpperCase().slice(0, 3))} autoCapitalize="characters" />
        <Field label="Time zone" value={timezone} onChangeText={setTimezone} autoCapitalize="none" hint="Decides when your business day starts and ends." />
        <ErrorBox message={error} />
        <Button title="Create shop" onPress={submit} loading={busy} />
        <Spacer h={space(3)} />
        <Button title="Sign out" variant="ghost" size="md" onPress={async () => { await signOut(); router.replace('/welcome'); }} />
      </View>
    </Screen>
  );
}
