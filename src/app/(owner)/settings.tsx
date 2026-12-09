import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Button, Card, ErrorBox, Field, H1, ListRow, Muted, Screen, SectionHeader } from '@/components/ui';
import { updateBusiness } from '@/lib/api';
import { parseAmount } from '@/lib/money';
import { useAuth, useShop } from '@/providers/AuthProvider';
import { colors, space } from '@/theme';

export default function Settings() {
  const { business } = useShop();
  const { refreshProfile, signOut } = useAuth();
  const [name, setName] = useState(business.name);
  const [currency, setCurrency] = useState(business.currency);
  const [timezone, setTimezone] = useState(business.timezone);
  const [threshold, setThreshold] = useState(String(business.variance_alert_threshold ?? 0));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName(business.name); setCurrency(business.currency); setTimezone(business.timezone);
    setThreshold(String(business.variance_alert_threshold ?? 0));
  }, [business]);

  const save = async () => {
    setBusy(true); setError(null); setMsg(null);
    try {
      await updateBusiness({ name, currency: currency.toUpperCase(), timezone, threshold: parseAmount(threshold) ?? 0 });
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
      <Card style={{ paddingVertical: 0 }}>
        <ListRow icon="cut-outline" title="Services & prices" subtitle="Add services and set selling prices" onPress={() => router.push('/services')} />
        <ListRow icon="notifications-outline" title="Alerts" subtitle="Refunds, cancellations, closings, cash differences" onPress={() => router.push('/alerts')} />
        <ListRow icon="shield-checkmark-outline" title="Audit trail" subtitle="Every change, who made it and when" onPress={() => router.push('/audit')} />
        <ListRow icon="add-circle-outline" title="Record a sale" onPress={() => router.push('/new-sale')} />
      </Card>

      <SectionHeader title="Shop" />
      <Card>
        <Muted style={{ marginBottom: space(3) }}>Shop code for staff sign in: <Muted style={{ fontWeight: '800', color: colors.ink }}>{business.shop_code}</Muted></Muted>
        <Field label="Shop name" value={name} onChangeText={setName} />
        <Field label="Currency (3 letters)" value={currency} onChangeText={(t) => setCurrency(t.toUpperCase().slice(0, 3))} autoCapitalize="characters" />
        <Field label="Time zone" value={timezone} onChangeText={setTimezone} autoCapitalize="none" hint="e.g. Asia/Karachi, Europe/London" />
        <Field label="Alert me when the cash difference is more than" value={threshold} onChangeText={setThreshold} keyboardType="decimal-pad" />
        <ErrorBox message={error} />
        {msg && <Muted style={{ color: colors.success, marginBottom: space(2) }}>{msg}</Muted>}
        <Button title="Save" onPress={save} loading={busy} />
      </Card>

      <Button title="Sign out" icon="log-out-outline" variant="danger" style={{ marginTop: space(6) }}
        onPress={async () => { await signOut(); router.replace('/welcome'); }} />
    </Screen>
  );
}
