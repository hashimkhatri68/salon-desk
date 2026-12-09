import React from 'react';
import { View } from 'react-native';
import { ROLE_LABEL } from '@/lib/types';
import { useShop } from '@/providers/AuthProvider';
import { useSync } from '@/providers/SyncProvider';
import { colors, space } from '@/theme';
import { Body, Button, Card, H2, Muted, Row, SectionHeader } from './ui';

/** Who am I, which shop, and the state of this device's sync queue. */
export function ProfileCard() {
  const { me, business } = useShop();
  const { pending, online, flush, discard } = useSync();
  const failed = pending.filter((p) => p.failed);
  return (
    <>
      <Card>
        <H2>{me.name}</H2>
        <Muted>{ROLE_LABEL[me.role]}{me.username ? ` · @${me.username}` : ''}</Muted>
        <View style={{ height: space(3) }} />
        <Body>{business.name}</Body>
        <Muted>Shop code {business.shop_code} · {business.currency} · {business.timezone}</Muted>
      </Card>
      <SectionHeader title="This device" />
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Body>{online ? 'Online' : 'Offline'}</Body>
          <Muted>{pending.length} waiting to sync</Muted>
        </Row>
        {pending.length > 0 && <Button title="Sync now" size="md" variant="secondary" onPress={flush} style={{ marginTop: space(3) }} />}
        {failed.map((f) => (
          <View key={f.id} style={{ marginTop: space(3), padding: space(3), backgroundColor: colors.dangerSoft, borderRadius: 10 }}>
            <Body style={{ color: colors.danger, fontWeight: '700' }}>Not accepted: {f.kind === 'record_sale' ? 'sale' : 'payment'} from {new Date(f.queuedAt).toLocaleString()}</Body>
            <Muted>{f.lastError}</Muted>
            <Button title="Remove from this phone" size="md" variant="ghost" onPress={() => discard(f.id)} />
          </View>
        ))}
      </Card>
    </>
  );
}
