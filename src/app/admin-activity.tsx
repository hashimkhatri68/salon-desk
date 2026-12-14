import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { Text } from '@/components/Text';
import { Card, Chip, EmptyState, ErrorBox, Loading, Muted, Row, Screen } from '@/components/ui';
import { useQuery } from '@/hooks/useQuery';
import { tr } from '@/i18n';
import { adminListEvents, PlatformEvent } from '@/lib/api';
import { useAuth } from '@/providers/AuthProvider';
import { colors, space } from '@/theme';
import { Ionicons } from '@expo/vector-icons';

const KIND: Record<PlatformEvent['kind'], { label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }> = {
  install: { label: 'App installed', icon: 'download-outline' },
  signup: { label: 'Sign-up started', icon: 'person-add-outline' },
  salon: { label: 'Salon created', icon: 'storefront-outline' },
};

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Platform admin: every app install, owner sign-up and new salon, newest first. */
export default function AdminActivity() {
  const { isPlatformAdmin } = useAuth();
  const [kind, setKind] = useState<PlatformEvent['kind'] | null>(null);
  const q = useQuery(() => adminListEvents(kind), [kind]);
  if (!isPlatformAdmin) {
    return <Screen><EmptyState icon="lock-closed-outline" title="Not available" body="Only the Salon24/7 platform admin can open this page." /></Screen>;
  }
  const rows = q.data ?? [];
  return (
    <Screen onRefresh={q.refresh} refreshing={q.refreshing}>
      <Muted style={{ marginBottom: space(3) }}>Each of these is also emailed to you when it happens.</Muted>
      <Row gap={8} style={{ flexWrap: 'wrap', marginBottom: space(3) }}>
        <Chip label={tr('All')} selected={kind === null} onPress={() => setKind(null)} />
        <Chip label={tr('Installs')} icon="download-outline" selected={kind === 'install'} onPress={() => setKind('install')} />
        <Chip label={tr('Sign-ups')} icon="person-add-outline" selected={kind === 'signup'} onPress={() => setKind('signup')} />
        <Chip label={tr('New salons')} icon="storefront-outline" selected={kind === 'salon'} onPress={() => setKind('salon')} />
      </Row>
      <ErrorBox message={q.error} />
      {q.loading ? <Loading /> : rows.length === 0 ? <EmptyState icon="pulse-outline" title="No activity yet" /> : rows.map((e) => {
        const k = KIND[e.kind];
        const i = e.info ?? {};
        const lines = e.kind === 'install'
          ? [i.platform === 'android' ? 'Android app' : i.platform === 'web' ? 'iPhone / web app' : i.platform, i.version ? `Ver. ${i.version}` : null]
          : [i.owner, i.salon ? `${i.salon}${i.shop_code ? ` · ${i.shop_code}` : ''}${i.country ? ` · ${i.country}` : ''}` : null];
        return (
          <Card key={e.id} style={{ marginBottom: space(2) }}>
            <Row gap={12} style={{ alignItems: 'flex-start' }}>
              <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={k.icon} size={18} color={colors.gold} />
              </View>
              <View style={{ flex: 1 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text style={{ fontWeight: '700', color: colors.ink, fontSize: 15 }}>{tr(k.label)}</Text>
                  <Text style={{ color: colors.inkSoft, fontSize: 12 }}>{when(e.created_at)}</Text>
                </Row>
                {lines.filter(Boolean).map((l, n) => <Text key={n} style={{ color: colors.ink, fontSize: 14, marginTop: 2 }}>{l}</Text>)}
                {i.email ? <Text onPress={() => Linking.openURL(`mailto:${i.email}`)} style={{ color: colors.primary, fontSize: 14, marginTop: 2, textDecorationLine: 'underline' }}>{i.email}</Text> : null}
                {i.phone ? <Text onPress={() => Linking.openURL(`tel:${i.phone}`)} style={{ color: colors.primary, fontSize: 14, marginTop: 2, textDecorationLine: 'underline' }}>{i.phone}</Text> : null}
              </View>
            </Row>
          </Card>
        );
      })}
    </Screen>
  );
}
