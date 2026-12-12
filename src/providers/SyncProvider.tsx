import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import * as Crypto from 'expo-crypto';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { isNetworkError, NetworkError, Outbox, OutboxItem } from '@/lib/outbox';
import { supabase } from '@/lib/supabase';
import { useAuth } from './AuthProvider';

/**
 * Keeps every device in step:
 *  - writes go through an offline-safe outbox (idempotent ids, retried)
 *  - realtime changes from other devices bump `version`, which makes
 *    every on-screen query refetch
 */
interface SyncState {
  online: boolean;
  pending: OutboxItem[];
  version: number;
  deviceId: string;
  newId(): string;
  recordSale(sale: Record<string, unknown>): Promise<{ id: string; synced: boolean; error?: string }>;
  recordPayment(payment: Record<string, unknown>): Promise<{ id: string; synced: boolean; error?: string }>;
  flush(): Promise<void>;
  discard(id: string): Promise<void>;
  bump(): void;
}

const Ctx = createContext<SyncState | null>(null);

async function send(item: OutboxItem) {
  const fn = item.kind; // 'record_sale' | 'record_payment'
  const arg = fn === 'record_sale' ? { p_sale: item.payload } : { p_payment: item.payload };
  let res;
  try {
    res = await supabase.rpc(fn, arg);
  } catch (e) {
    throw new NetworkError(e instanceof Error ? e.message : 'Network error');
  }
  if (res.error) {
    if (isNetworkError({ ...res.error, status: res.status })) throw new NetworkError(res.error.message);
    throw new Error(res.error.message);
  }
}

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const { employee } = useAuth();
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState<OutboxItem[]>([]);
  const [version, setVersion] = useState(0);
  const [deviceId, setDeviceId] = useState('');
  const outboxRef = useRef<Outbox | null>(null);
  const bumpTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // One outbox per signed-in employee, so a shared device never mixes queues.
  const outbox = useMemo(() => {
    if (!employee) return null;
    const box = new Outbox(AsyncStorage, `outbox:${employee.id}`, send);
    outboxRef.current = box;
    return box;
  }, [employee?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const bump = useCallback(() => {
    // coalesce bursts of realtime events into one refetch
    if (bumpTimer.current) clearTimeout(bumpTimer.current);
    bumpTimer.current = setTimeout(() => setVersion((v) => v + 1), 250);
  }, []);

  const flush = useCallback(async () => {
    if (!outboxRef.current) return;
    const r = await outboxRef.current.flush();
    if (r.sent > 0) bump();
  }, [bump]);

  useEffect(() => {
    AsyncStorage.getItem('device-id').then(async (id) => {
      if (!id) {
        id = Crypto.randomUUID();
        await AsyncStorage.setItem('device-id', id);
      }
      setDeviceId(id);
    });
  }, []);

  useEffect(() => {
    if (!outbox) return;
    const unsub = outbox.subscribe(setPending);
    outbox.load().then(() => outbox.flush());
    return () => { unsub(); };
  }, [outbox]);

  // Retry when the network comes back, when the app returns, and every 30s.
  useEffect(() => {
    const unsubNet = NetInfo.addEventListener((s) => {
      // On the web app, trust the browser's online flag; NetInfo's reachability probe can be blocked there.
      const isOnline = Platform.OS === 'web' ? !!s.isConnected : !!s.isConnected && s.isInternetReachable !== false;
      setOnline(isOnline);
      if (isOnline) flush();
    });
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') { flush(); bump(); }
    });
    const timer = setInterval(flush, 30_000);
    return () => { unsubNet(); sub.remove(); clearInterval(timer); };
  }, [flush, bump]);

  // Realtime: any change in this shop refreshes open screens on every device.
  useEffect(() => {
    if (!employee) return;
    const filter = `business_id=eq.${employee.business_id}`;
    const channel = supabase.channel(`shop:${employee.business_id}`);
    for (const table of ['sales', 'payments', 'adjustments', 'day_closings', 'services', 'employees', 'notifications']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter }, bump);
    }
    channel.subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [employee?.business_id, bump]); // eslint-disable-line react-hooks/exhaustive-deps

  const enqueue = useCallback(async (kind: 'record_sale' | 'record_payment', payload: Record<string, unknown>) => {
    const box = outboxRef.current;
    if (!box) throw new Error('Not signed in');
    const id = String(payload.id);
    await box.enqueue(kind, id, {
      ...payload,
      device_id: deviceId,
      client_created_at: payload.client_created_at ?? new Date().toISOString(),
    });
    await box.flush();
    const still = box.pending.find((i) => i.id === id);
    if (!still) bump();
    if (still?.failed) {
      // A business-rule rejection (not a network problem): show it and drop it.
      await box.discard(id);
      return { id, synced: false, error: still.lastError };
    }
    return { id, synced: !still };
  }, [deviceId, bump]);

  const value = useMemo<SyncState>(() => ({
    online,
    pending,
    version,
    deviceId,
    newId: () => Crypto.randomUUID(),
    recordSale: (sale) => enqueue('record_sale', sale),
    recordPayment: (payment) => enqueue('record_payment', payment),
    flush,
    discard: async (id) => { await outboxRef.current?.discard(id); },
    bump,
  }), [online, pending, version, deviceId, enqueue, flush, bump]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSync() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSync outside SyncProvider');
  return v;
}
