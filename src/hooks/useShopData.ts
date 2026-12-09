import { useCallback, useMemo } from 'react';
import { listEmployees } from '@/lib/api';
import { todayIn } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { useShop } from '@/providers/AuthProvider';
import { useQuery } from './useQuery';

export function useMoney() {
  const { business } = useShop();
  return useCallback((v: number | null | undefined, compact = false) => formatMoney(v ?? 0, business.currency, compact), [business.currency]);
}

export function useToday() {
  const { business } = useShop();
  return todayIn(business.timezone);
}

/** All employees (incl. former) so history always shows a name. */
export function useEmployees() {
  const q = useQuery(() => listEmployees(true), []);
  const byId = useMemo(() => new Map((q.data ?? []).map((e) => [e.id, e])), [q.data]);
  const name = useCallback((id?: string | null) => (id ? byId.get(id)?.name ?? 'Former staff' : '-'), [byId]);
  // stable colour slot per employee: order of joining, never sales rank
  const colorIndex = useCallback((id: string) => Math.max(0, (q.data ?? []).findIndex((e) => e.id === id)), [q.data]);
  return { ...q, employees: q.data ?? [], byId, name, colorIndex };
}
