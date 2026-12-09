import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { Body, Card, EmptyState, Muted, Row, Screen } from '@/components/ui';
import { useQuery } from '@/hooks/useQuery';
import { listNotifications, markNotificationsRead } from '@/lib/api';
import { colors, space } from '@/theme';

const ICON: Record<string, { name: React.ComponentProps<typeof Ionicons>['name']; color: string }> = {
  refund: { name: 'return-down-back-outline', color: colors.warn },
  cancel: { name: 'close-circle-outline', color: colors.danger },
  correction: { name: 'create-outline', color: colors.warn },
  variance: { name: 'warning-outline', color: colors.danger },
  day_closed: { name: 'lock-closed-outline', color: colors.success },
};

/** Owner alerts: refunds, cancellations, corrections, closings, cash discrepancies. */
export default function Alerts() {
  const q = useQuery(() => listNotifications(100), []);
  useEffect(() => {
    if ((q.data ?? []).some((n) => !n.read_at)) markNotificationsRead().catch(() => undefined);
  }, [q.data]);

  return (
    <Screen edges={[]} onRefresh={q.refresh} refreshing={q.refreshing}>
      {(q.data ?? []).length === 0 && !q.loading ? (
        <EmptyState icon="notifications-off-outline" title="No alerts yet" body="Refunds, cancellations, cash differences and daily closings show up here." />
      ) : (
        <View style={{ gap: 10 }}>
          {(q.data ?? []).map((n) => {
            const i = ICON[n.kind] ?? { name: 'information-circle-outline' as const, color: colors.primary };
            const target = n.kind === 'day_closed' || n.kind === 'variance' ? null : n.ref_id;
            return (
              <Pressable key={n.id} disabled={!target} onPress={() => target && router.push({ pathname: '/sale/[id]', params: { id: target } })}>
                <Card style={!n.read_at ? { borderLeftWidth: 4, borderLeftColor: colors.primary } : undefined}>
                  <Row style={{ alignItems: 'flex-start', gap: 12 }}>
                    <Ionicons name={i.name} size={22} color={i.color} />
                    <View style={{ flex: 1 }}>
                      <Body style={{ fontWeight: '700' }}>{n.title}</Body>
                      {n.body ? <Muted>{n.body}</Muted> : null}
                      <Muted style={{ marginTop: space(1), fontSize: 11 }}>{new Date(n.created_at).toLocaleString()}</Muted>
                    </View>
                  </Row>
                </Card>
              </Pressable>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
