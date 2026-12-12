import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/providers/AuthProvider';
import { useSync } from '@/providers/SyncProvider';

/**
 * Minimal data hook: loads on mount, when deps change, when the screen
 * regains focus, and whenever another device changes shop data (realtime).
 */
export function useQuery<T>(fetcher: () => Promise<T>, deps: unknown[] = []) {
  const { version } = useSync();
  // Owners with several salons: reload (and drop the old salon's data) when they switch.
  const salonId = useAuth().business?.id;
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const seq = useRef(0);
  const fetchRef = useRef(fetcher);
  fetchRef.current = fetcher;

  const run = useCallback(async (mode: 'initial' | 'refresh' | 'silent') => {
    const my = ++seq.current;
    if (mode === 'refresh') setRefreshing(true);
    try {
      const d = await fetchRef.current();
      if (my === seq.current) { setData(d); setError(null); }
    } catch (e) {
      if (my === seq.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (my === seq.current) { setLoading(false); setRefreshing(false); }
    }
  }, []);

  const lastSalon = useRef(salonId);
  useEffect(() => {
    if (lastSalon.current !== salonId) { lastSalon.current = salonId; setData(undefined); }
    setLoading(true); run('initial');
  }, [...deps, salonId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (version > 0) run('silent'); }, [version, run]);
  useFocusEffect(useCallback(() => { run('silent'); }, [run]));

  return { data, error, loading, refreshing, refresh: () => run('refresh'), reload: () => run('silent') };
}
