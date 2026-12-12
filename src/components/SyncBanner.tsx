import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable } from 'react-native';
import { Text } from '@/components/Text';
import { useSync } from '@/providers/SyncProvider';
import { colors, radius, space } from '@/theme';

/** Shows when the device is offline or has entries waiting to sync. */
export function SyncBanner() {
  const { online, pending, flush } = useSync();
  const waiting = pending.filter((p) => !p.failed).length;
  if (online && waiting === 0) return null;
  const text = !online
    ? waiting > 0
      ? `Offline. ${waiting} ${waiting === 1 ? 'entry' : 'entries'} saved on this phone, will sync automatically.`
      : 'Offline. New sales are saved on this phone and sync when you reconnect.'
    : `Syncing ${waiting} ${waiting === 1 ? 'entry' : 'entries'}... tap to retry`;
  return (
    <Pressable
      onPress={() => flush()}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: online ? colors.primarySoft : colors.warnSoft,
        padding: space(3), borderRadius: radius.md, marginBottom: space(3) }}
    >
      <Ionicons name={online ? 'sync' : 'cloud-offline-outline'} size={18} color={online ? colors.primary : colors.warn} />
      <Text style={{ flex: 1, color: online ? colors.primary : colors.warn, fontWeight: '600' }}>{text}</Text>
    </Pressable>
  );
}
