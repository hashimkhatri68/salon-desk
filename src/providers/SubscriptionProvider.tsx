import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '@/lib/supabase';
import { useAuth } from './AuthProvider';
import { useSync } from './SyncProvider';

export type SubState = 'active' | 'grace' | 'expired' | 'suspended';
/** Features the platform admin can switch off per shop. Missing = on. */
export const FEATURES = [
  { key: 'reports', label: 'Reports tab' },
  { key: 'pdf_export', label: 'PDF exports' },
  { key: 'staff_accounts', label: 'Adding staff accounts' },
] as const;
export type FeatureKey = (typeof FEATURES)[number]['key'];

interface SubscriptionInfo {
  state: SubState;
  paidUntil: string | null;
  graceEnds: string | null;
  isAdmin: boolean;
  /** a new salon's 7-day free trial (until paidUntil) */
  trial: boolean;
  /** true when new sales, payments and closings are blocked */
  readOnly: boolean;
  has(feature: FeatureKey): boolean;
  refresh(): Promise<void>;
}

const Ctx = createContext<SubscriptionInfo | null>(null);

export function SubscriptionProvider({ children }: { children: React.ReactNode }) {
  const { employee } = useAuth();
  const { version } = useSync();
  const [raw, setRaw] = useState<{ state?: SubState; paid_until?: string | null; grace_ends?: string | null; is_admin?: boolean; trial?: boolean; features?: Record<string, boolean> } | null>(null);

  const refresh = useCallback(async () => {
    if (!employee) { setRaw(null); return; }
    const { data, error } = await supabase.rpc('my_subscription');
    // If the check can't run (offline, or the server isn't updated yet) keep the last known state.
    if (!error && data) setRaw(data as typeof raw);
  }, [employee]);

  useEffect(() => { refresh(); }, [refresh, version]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    return () => sub.remove();
  }, [refresh]);

  const value = useMemo<SubscriptionInfo>(() => {
    const state = (raw?.state ?? 'active') as SubState;
    return {
      state,
      paidUntil: raw?.paid_until ?? null,
      graceEnds: raw?.grace_ends ?? null,
      isAdmin: !!raw?.is_admin,
      trial: !!raw?.trial,
      readOnly: state === 'expired' || state === 'suspended',
      has: (f) => raw?.features?.[f] !== false,
      refresh,
    };
  }, [raw, refresh]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSubscription() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSubscription outside SubscriptionProvider');
  return v;
}
