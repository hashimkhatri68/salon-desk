import { LanguageSwitch } from '@/components/LanguageSwitch';
import { useSubscription } from '@/providers/SubscriptionProvider';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import React, { useEffect, useState } from 'react';
import { Button, Card, ErrorBox, Field, H1, Label, ListRow, Muted, PoweredBy, Screen, SectionHeader } from '@/components/ui';
import { countryByCode } from '@/lib/countries';
import { setBusinessPhone, updateBusiness } from '@/lib/api';
import { friendlyError, supabase } from '@/lib/supabase';
import { parseAmount } from '@/lib/money';
import { useAuth, useShop } from '@/providers/AuthProvider';
import { SalonSwitcherSheet } from '@/components/SalonSwitcher';
import { tr } from '@/i18n';
import { SalonLogo } from '@/components/SalonLogo';
import { SubscriptionCard } from '@/components/SubscriptionBanner';
import { pickLogo, removeLogo, uploadLogo } from '@/lib/logo';
import { Row } from '@/components/ui';
import { colors, space } from '@/theme';

export default function Settings() {
  const { business } = useShop();
  const sub = useSubscription();
  const { refreshProfile, signOut, salons } = useAuth();
  const [switching, setSwitching] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const changeLogo = async (remove = false) => {
    setLogoError(null);
    try {
      if (remove) { setLogoBusy(true); await removeLogo(business.id); }
      else {
        const l = await pickLogo();
        if (!l) return;
        setLogoBusy(true);
        await uploadLogo(business.id, l);
      }
      await refreshProfile();
    } catch (e) {
      setLogoError(e instanceof Error ? e.message : String(e));
    } finally {
      setLogoBusy(false);
    }
  };
  const [name, setName] = useState(business.name);
  const [currency, setCurrency] = useState(business.currency);
  const [timezone, setTimezone] = useState(business.timezone);
  const [threshold, setThreshold] = useState(String(business.variance_alert_threshold ?? 0));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Owners with several salons: show the newly picked salon's details after a switch.
  useEffect(() => {
    setName(business.name); setCurrency(business.currency); setTimezone(business.timezone);
    setThreshold(String(business.variance_alert_threshold ?? 0));
    setMsg(null); setError(null);
  }, [business.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [phone, setPhone] = useState(business.contact_phone ?? '');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  const changePassword = async () => {
    setPwError(null); setPwMsg(null);
    if (pw.length < 6) return setPwError('Use at least 6 characters.');
    if (pw !== pw2) return setPwError('The two passwords do not match.');
    setPwBusy(true);
    const { error: e } = await supabase.auth.updateUser({ password: pw });
    setPwBusy(false);
    if (e) return setPwError(friendlyError(e.message));
    setPw(''); setPw2(''); setPwMsg('Password changed. Use the new one next time you sign in.');
  };

  useEffect(() => {
    setName(business.name); setCurrency(business.currency); setTimezone(business.timezone);
    setThreshold(String(business.variance_alert_threshold ?? 0));
    setPhone(business.contact_phone ?? '');
  }, [business]);

  const save = async () => {
    setBusy(true); setError(null); setMsg(null);
    try {
      await updateBusiness({ name, currency: currency.toUpperCase(), timezone, threshold: parseAmount(threshold) ?? 0 });
      if (phone.trim() !== (business.contact_phone ?? '')) await setBusinessPhone(business.id, phone.trim());
      await refreshProfile();
      setMsg('Saved');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <H1 style={{ marginBottom: space(4) }}>Settings</H1>
      <SubscriptionCard />
      <Card style={{ paddingVertical: 0 }}>
        <ListRow icon="cut-outline" title="Services & prices" subtitle="Add services and set selling prices" onPress={() => router.push('/services')} />
        <ListRow icon="notifications-outline" title="Alerts" subtitle="Refunds, cancellations, closings, cash differences" onPress={() => router.push('/alerts')} />
        <ListRow icon="shield-checkmark-outline" title="Audit trail" subtitle="Every change, who made it and when" onPress={() => router.push('/audit')} />
        <ListRow icon="add-circle-outline" title="Record a sale" onPress={() => router.push('/new-sale')} />
        {sub.isAdmin && <ListRow icon="key-outline" title="Salon24/7 platform admin" subtitle="Shops, subscriptions and features" onPress={() => router.push('/platform-admin')} />}
      </Card>

      <SectionHeader title="Your salons" />
      <Card style={{ paddingVertical: 0 }}>
        {salons.length > 1 && <ListRow icon="swap-horizontal-outline" title="Switch salon" subtitle={tr('{n} salons', { n: salons.length })} onPress={() => setSwitching(true)} />}
        {salons.length > 1 && <ListRow icon="stats-chart-outline" title="All salons overview" subtitle="Sales of every salon together" onPress={() => router.push('/all-salons')} />}
        <ListRow icon="add-circle-outline" title="Add another salon" subtitle="Its own staff, shop code and subscription" onPress={() => router.push('/add-salon')} />
      </Card>
      <SalonSwitcherSheet visible={switching} onClose={() => setSwitching(false)} />

      <SectionHeader title="Salon logo" />
      <Card>
        <Row gap={space(4)}>
          <SalonLogo name={business.name} url={business.logo_url} size={72} />
          <View style={{ flex: 1, gap: space(2) }}>
            <Button title={business.logo_url ? 'Change logo' : 'Add logo'} icon="image-outline" size="md" variant="secondary" loading={logoBusy} onPress={() => changeLogo(false)} />
            {business.logo_url ? <Button title="Remove logo" size="md" variant="ghost" onPress={() => changeLogo(true)} /> : null}
          </View>
        </Row>
        <Muted style={{ marginTop: space(3) }}>Shown beside your salon name at the top of every screen and on PDF reports. A square image works best.</Muted>
        <ErrorBox message={logoError} />
      </Card>

      <SectionHeader title="Shop" />
      <Card>
        <Label>Shop code (staff type this to sign in)</Label>
        <Text selectable style={{ fontSize: 22, fontWeight: '800', color: colors.primary, letterSpacing: 1 }}>{business.shop_code}</Text>
        <Muted style={{ marginBottom: space(4) }}>{tr('Given by Salon24/7{country}. To change it, call support.', { country: countryByCode(business.country) ? ` · ${countryByCode(business.country)!.flag} ${tr(countryByCode(business.country)!.name)}` : '' })}</Muted>
        <Field label="Shop name" value={name} onChangeText={setName} />
        <Field label="Currency (3 letters)" value={currency} onChangeText={(t) => setCurrency(t.toUpperCase().slice(0, 3))} autoCapitalize="characters" />
        <Field label="Time zone" value={timezone} onChangeText={setTimezone} autoCapitalize="none" hint="e.g. Asia/Karachi, Europe/London" />
        <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" hint="So Salon24/7 support can reach you about renewals. Not shown to staff." />
        <Field label="Alert me when the cash difference is more than" value={threshold} onChangeText={setThreshold} keyboardType="decimal-pad" />
        <ErrorBox message={error} />
        {msg && <Muted style={{ color: colors.success, marginBottom: space(2) }}>{msg}</Muted>}
        <Button title="Save" onPress={save} loading={busy} />
      </Card>

      <SectionHeader title="Language" />
      <Card>
        <LanguageSwitch />
      </Card>

      <SectionHeader title="Your password" />
      <Card>
        <Field label="New password" value={pw} onChangeText={setPw} secureTextEntry autoComplete="new-password" />
        <Field label="Repeat new password" value={pw2} onChangeText={setPw2} secureTextEntry autoComplete="new-password" />
        <ErrorBox message={pwError} />
        {pwMsg && <Muted style={{ color: colors.success, marginBottom: space(2) }}>{pwMsg}</Muted>}
        <Button title="Change password" variant="secondary" onPress={changePassword} loading={pwBusy} />
      </Card>

      <Button title="Sign out" icon="log-out-outline" variant="danger" style={{ marginTop: space(6) }}
        onPress={async () => { await signOut(); router.replace('/welcome'); }} />
      <PoweredBy />
    </Screen>
  );
}
