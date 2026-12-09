import { addDays, addMonths, daysBetween, monthEnd, monthLabel, monthStart, shortDate, weekStart, weekdayLabel } from './dates';
import { fromCents, toCents } from './money';
import type { CollectionRow, PaymentMethod, SalesDayRow } from './types';

/**
 * Pure aggregation over the grouped rows returned by sales_by_day() and
 * collections_by_day(). "Sales" are what was sold on a day; "collections"
 * are money that actually moved on a day (payments minus refunds).
 */

export interface Kpis {
  netSales: number;
  grossSales: number;
  discounts: number;
  transactions: number;
  customers: number;
  services: number;
  averageBill: number;
  outstanding: number;
  cancelled: number;
  cash: number;
  card: number;
  digital: number;   // wallet + bank transfer
  other: number;
  collected: number;
  refunds: number;
}

const DIGITAL: PaymentMethod[] = ['digital_wallet', 'bank_transfer'];

export function computeKpis(sales: SalesDayRow[], collections: CollectionRow[]): Kpis {
  const c = (f: (r: SalesDayRow) => number) => sales.reduce((a, r) => a + toCents(f(r)), 0);
  const n = (f: (r: SalesDayRow) => number) => sales.reduce((a, r) => a + Number(f(r) || 0), 0);
  const byMethod = (pred: (m: PaymentMethod) => boolean) =>
    collections.filter((r) => pred(r.method)).reduce((a, r) => a + toCents(r.collected) - toCents(r.refunded), 0);

  const net = c((r) => r.net);
  const transactions = n((r) => r.transactions);
  const cancelled = n((r) => r.cancelled);
  const billable = transactions - cancelled;
  return {
    netSales: fromCents(net),
    grossSales: fromCents(c((r) => r.gross)),
    discounts: fromCents(c((r) => r.discount)),
    transactions,
    customers: n((r) => r.customers),
    services: n((r) => r.services),
    averageBill: billable > 0 ? fromCents(Math.round(net / billable)) : 0,
    outstanding: fromCents(c((r) => r.outstanding)),
    cancelled,
    cash: fromCents(byMethod((m) => m === 'cash')),
    card: fromCents(byMethod((m) => m === 'card')),
    digital: fromCents(byMethod((m) => DIGITAL.includes(m))),
    other: fromCents(byMethod((m) => m === 'other')),
    collected: fromCents(byMethod(() => true)),
    refunds: fromCents(collections.reduce((a, r) => a + toCents(r.refunded), 0)),
  };
}

export interface SeriesPoint { key: string; label: string; value: number }

/** Net sales per day, with zero-filled gaps. */
export function dailySeries(sales: SalesDayRow[], from: string, to: string): SeriesPoint[] {
  const totals = new Map<string, number>();
  for (const r of sales) totals.set(r.business_date, (totals.get(r.business_date) ?? 0) + toCents(r.net));
  const days = daysBetween(from, to);
  return days.map((d) => ({
    key: d,
    label: days.length <= 7 ? weekdayLabel(d) : shortDate(d),
    value: fromCents(totals.get(d) ?? 0),
  }));
}

/** This week vs last week, Mon..Sun. */
export function weeklyComparison(sales: SalesDayRow[], today: string) {
  const thisStart = weekStart(today);
  const lastStart = addDays(thisStart, -7);
  const totals = new Map<string, number>();
  for (const r of sales) totals.set(r.business_date, (totals.get(r.business_date) ?? 0) + toCents(r.net));
  const rows = Array.from({ length: 7 }, (_, i) => {
    const thisDay = addDays(thisStart, i);
    const lastDay = addDays(lastStart, i);
    return {
      label: weekdayLabel(thisDay),
      thisWeek: thisDay <= today ? fromCents(totals.get(thisDay) ?? 0) : null,
      lastWeek: fromCents(totals.get(lastDay) ?? 0),
    };
  });
  const sumC = (vals: (number | null)[]) => vals.reduce<number>((a, v) => a + toCents(v ?? 0), 0);
  // Like-for-like: compare this week so far to the same days last week.
  const daysSoFar = rows.filter((r) => r.thisWeek !== null).length;
  const thisTotal = fromCents(sumC(rows.map((r) => r.thisWeek)));
  const lastSameDays = fromCents(sumC(rows.slice(0, daysSoFar).map((r) => r.lastWeek)));
  return {
    rows,
    thisTotal,
    lastTotal: fromCents(sumC(rows.map((r) => r.lastWeek))),
    lastSameDays,
    changePct: lastSameDays > 0 ? ((thisTotal - lastSameDays) / lastSameDays) * 100 : null,
  };
}

/** Net sales per calendar month for the last `months` months ending with today's month. */
export function monthlySeries(sales: SalesDayRow[], today: string, months = 6): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const start = addMonths(today, -i);
    const end = monthEnd(start);
    const total = sales
      .filter((r) => r.business_date >= start && r.business_date <= end)
      .reduce((a, r) => a + toCents(r.net), 0);
    out.push({ key: start, label: monthLabel(start), value: fromCents(total) });
  }
  return out;
}

export function paymentDistribution(collections: CollectionRow[]) {
  const totals = new Map<PaymentMethod, number>();
  for (const r of collections) {
    totals.set(r.method, (totals.get(r.method) ?? 0) + toCents(r.collected) - toCents(r.refunded));
  }
  return [...totals.entries()]
    .map(([method, c]) => ({ method, value: fromCents(c) }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value);
}

export interface EmployeePerformance {
  employee_id: string;
  transactions: number;
  customers: number;
  services: number;
  netSales: number;
  averageBill: number;
}

export function employeePerformance(sales: SalesDayRow[]): EmployeePerformance[] {
  const map = new Map<string, { t: number; c: number; s: number; cancelled: number; net: number }>();
  for (const r of sales) {
    const e = map.get(r.employee_id) ?? { t: 0, c: 0, s: 0, cancelled: 0, net: 0 };
    e.t += Number(r.transactions);
    e.c += Number(r.customers);
    e.s += Number(r.services);
    e.cancelled += Number(r.cancelled);
    e.net += toCents(r.net);
    map.set(r.employee_id, e);
  }
  return [...map.entries()]
    .map(([employee_id, e]) => ({
      employee_id,
      transactions: e.t,
      customers: e.c,
      services: e.s,
      netSales: fromCents(e.net),
      averageBill: e.t - e.cancelled > 0 ? fromCents(Math.round(e.net / (e.t - e.cancelled))) : 0,
    }))
    .sort((a, b) => b.netSales - a.netSales);
}

export function pctChange(current: number, previous: number): number | null {
  if (!previous) return null;
  return ((current - previous) / previous) * 100;
}

export const rangeFor = (preset: 'today' | 'week' | 'month' | 'last30', today: string) => {
  switch (preset) {
    case 'today': return { from: today, to: today };
    case 'week': return { from: weekStart(today), to: today };
    case 'month': return { from: monthStart(today), to: today };
    case 'last30': return { from: addDays(today, -29), to: today };
  }
};
