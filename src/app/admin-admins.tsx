import React, { useState } from 'react';
import { Alert } from 'react-native';
import { Button, Card, EmptyState, ErrorBox, Field, ListRow, Loading, Muted, Screen, SectionHeader } from '@/components/ui';
import { useQuery } from '@/hooks/useQuery';
import { tr } from '@/i18n';
import { AdminUser, adminAddAdmin, adminListAdmins, adminRemoveAdmin } from '@/lib/api';
import { longDate } from '@/lib/dates';
import { useAuth } from '@/providers/AuthProvider';
import { space } from '@/theme';

/** Platform admin: choose who else can run the admin panel. */
export default function AdminAdmins() {
  const { isPlatformAdmin } = useAuth();
  const q = useQuery(() => adminListAdmins(), []);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  if (!isPlatformAdmin) {
    return <Screen><EmptyState icon="lock-closed-outline" title="Not available" body="Only the Salon24/7 platform admin can open this page." /></Screen>;
  }
  const clean = (m: string) => m.replace(/^NO_ACCOUNT:\s*/, '');

  const add = async () => {
    setError(null); setDone(null);
    const e = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(e)) { setError('Enter a valid email address.'); return; }
    setBusy(true);
    try {
      await adminAddAdmin(e);
      setDone(tr('{email} is now an admin.', { email: e }));
      setEmail('');
      q.reload();
    } catch (err) {
      setError(clean(err instanceof Error ? err.message : String(err)));
    } finally {
      setBusy(false);
    }
  };

  const remove = (a: AdminUser) => {
    Alert.alert(tr('Remove admin?'), tr('{email} will no longer be able to open the admin panel.', { email: a.email ?? '' }), [
      { text: tr('Cancel'), style: 'cancel' },
      { text: tr('Remove'), style: 'destructive', onPress: async () => {
        setError(null); setDone(null);
        try { await adminRemoveAdmin(a.user_id); q.reload(); } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
      } },
    ]);
  };

  const rows = q.data ?? [];
  return (
    <Screen onRefresh={q.refresh} refreshing={q.refreshing}>
      <Muted style={{ marginBottom: space(3) }}>
        Admins can see every salon, record payments, change subscriptions and add or remove other admins.
      </Muted>
      <ErrorBox message={q.error} />
      {q.loading ? <Loading /> : (
        <Card style={{ paddingVertical: 0 }}>
          {rows.map((a) => (
            <ListRow key={a.user_id} icon="shield-checkmark-outline" title={a.email ?? a.user_id}
              subtitle={[a.is_me ? tr('You') : null, tr('Admin since {date}', { date: longDate(a.added_at.slice(0, 10)) })].filter(Boolean).join(' · ')}
              right={a.is_me || rows.length <= 1 ? undefined : <Button title="Remove" variant="ghost" size="md" onPress={() => remove(a)} />} />
          ))}
        </Card>
      )}

      <SectionHeader title="Add an admin" />
      <Card>
        <Field label="Their email" value={email} onChangeText={setEmail} placeholder="name@example.com"
          autoCapitalize="none" keyboardType="email-address" autoCorrect={false} onSubmitEditing={add} />
        <Muted style={{ marginBottom: space(3) }}>
          They need a Salon24/7 login first: ask them to open the app, tap "I'm the owner" and sign in with this email once. They don't need to set up a salon.
        </Muted>
        <ErrorBox message={error} />
        {done ? <Muted style={{ color: '#166534', fontWeight: '700', marginBottom: space(2) }}>{done}</Muted> : null}
        <Button title="Make admin" icon="person-add-outline" onPress={add} loading={busy} />
      </Card>
    </Screen>
  );
}
