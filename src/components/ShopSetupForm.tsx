import { router } from 'expo-router';
import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { SalonLogo } from '@/components/SalonLogo';
import { tr } from '@/i18n';
import { PickedLogo, pickLogo } from '@/lib/logo';
import { Button, Chip, ErrorBox, Field, H1, Label, Muted, Row, Screen, Spacer } from '@/components/ui';
import { COMMON_CURRENCIES } from '@/lib/money';
import { COUNTRIES, countryByCode, defaultCountry } from '@/lib/countries';
import { useAuth } from '@/providers/AuthProvider';
import { space } from '@/theme';

const deviceTimezone = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; }
};

/** Creates a shop: the owner's first one during sign-up, or another salon later ("add"). */
export function ShopSetupForm({ mode }: { mode: 'first' | 'add' }) {
  const { createShop, signOut, employee, business } = useAuth();
  const adding = mode === 'add';
  const startCountry = (adding && countryByCode(business?.country)) || defaultCountry(deviceTimezone());
  const [country, setCountry] = useState(startCountry.code);
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState(adding ? employee?.name ?? '' : '');
  const [currency, setCurrency] = useState(adding ? business?.currency ?? startCountry.currency : startCountry.currency);
  const [timezone, setTimezone] = useState(adding ? business?.timezone ?? startCountry.timezone : startCountry.timezone);
  const [logo, setLogo] = useState<PickedLogo | null>(null);
  const [phone, setPhone] = useState(adding ? business?.contact_phone ?? '' : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (!shopName.trim() || !ownerName.trim()) return setError('Enter the shop name and your name');
    if (!/^[A-Z]{3}$/.test(currency)) return setError('Currency must be a 3-letter code like USD');
    setBusy(true);
    try {
      const r = await createShop({ shopName, ownerName, currency, timezone, country, logo, phone });
      router.replace('/dashboard');
      if (r.logoError) Alert.alert(tr('Salon created'), tr('The logo could not be uploaded ({error}). You can add it later in Settings.', { error: r.logoError }));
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
        <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="e.g. 5512 3456"
          hint="So Salon24/7 support can reach you about renewals. Not shown to staff." />
        <Label>Salon logo (optional)</Label>
        <Row style={{ marginBottom: space(4) }} gap={space(3)}>
          <SalonLogo name={shopName || 'S'} url={logo?.uri} size={56} />
          <View style={{ flex: 1 }}>
            <Button title={logo ? 'Change logo' : 'Choose logo'} icon="image-outline" variant="secondary" size="md"
              onPress={async () => { try { const l = await pickLogo(); if (l) setLogo(l); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } }} />
            <Muted style={{ marginTop: 4 }}>Shown beside your salon name and on PDF reports.</Muted>
          </View>
        </Row>
        <Label>Country</Label>
        <Row style={{ flexWrap: 'wrap', marginBottom: space(1) }}>
          {COUNTRIES.map((c) => <Chip key={c.code} label={`${c.flag} ${tr(c.name)}`} selected={country === c.code}
            onPress={() => { setCountry(c.code); setCurrency(c.currency); setTimezone(c.timezone); }} />)}
        </Row>
        <Muted style={{ marginBottom: space(4) }}>{tr('Your shop code is given by Salon24/7 and starts with {cc}, for example {cc}4821.', { cc: country })}</Muted>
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
