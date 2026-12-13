import React from 'react';
import { Linking } from 'react-native';
import { Card, EmptyState, ErrorBox, ListRow, Loading, Muted, Screen } from '@/components/ui';
import { useQuery } from '@/hooks/useQuery';
import { tr } from '@/i18n';
import { adminUnfinishedSignups } from '@/lib/api';
import { longDate } from '@/lib/dates';
import { useAuth } from '@/providers/AuthProvider';
import { space } from '@/theme';

/** Platform admin: people who created an account but never set up a salon. */
export default function AdminSignups() {
  const { isPlatformAdmin } = useAuth();
  const q = useQuery(() => adminUnfinishedSignups(), []);
  if (!isPlatformAdmin) {
    return <Screen><EmptyState icon="lock-closed-outline" title="Not available" body="Only the Salon24/7 platform admin can open this page." /></Screen>;
  }
  const rows = q.data ?? [];
  return (
    <Screen onRefresh={q.refresh} refreshing={q.refreshing}>
      <Muted style={{ marginBottom: space(3) }}>
        These people created an owner account but did not finish setting up a salon. Tap one to email them.
      </Muted>
      <ErrorBox message={q.error} />
      {q.loading ? <Loading /> : rows.length === 0 ? <EmptyState icon="checkmark-done-outline" title="Everyone has set up a salon" /> : (
        <Card style={{ paddingVertical: 0 }}>
          {rows.map((u) => (
            <ListRow key={u.user_id} icon="mail-outline" title={u.email}
              subtitle={[tr('Signed up {date}', { date: longDate(u.created_at.slice(0, 10)) }), u.confirmed ? tr('Email confirmed') : tr('Email not confirmed'),
                u.last_sign_in_at ? tr('last sign-in {date}', { date: longDate(u.last_sign_in_at.slice(0, 10)) }) : null].filter(Boolean).join(' · ')}
              onPress={() => Linking.openURL(`mailto:${u.email}?subject=${encodeURIComponent('Setting up Salon24/7')}`)} />
          ))}
        </Card>
      )}
    </Screen>
  );
}
