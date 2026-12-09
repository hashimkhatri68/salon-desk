import { expect, test } from '@jest/globals';
import { computeKpis, dailySeries, employeePerformance, monthlySeries, paymentDistribution, weeklyComparison } from '../reports';
import type { CollectionRow, SalesDayRow } from '../types';

const row = (d: string, e: string, net: number, t = 1, extra: Partial<SalesDayRow> = {}): SalesDayRow => ({
  business_date: d, employee_id: e, transactions: t, customers: t, services: t,
  gross: net, discount: 0, net, cancelled: 0, outstanding: 0, ...extra,
});

const sales = [
  row('2026-12-07', 'ben', 30.1, 2),           // Mon
  row('2026-12-08', 'ben', 20, 1),
  row('2026-12-08', 'dan', 45.2, 3, { cancelled: 1, outstanding: 5 }),
  row('2026-12-01', 'dan', 10, 1),             // last week Tue
  row('2026-11-15', 'ben', 100, 4),
];
const collections: CollectionRow[] = [
  { business_date: '2026-12-08', method: 'cash', collected: 50, refunded: 10 },
  { business_date: '2026-12-08', method: 'card', collected: 20.2, refunded: 0 },
  { business_date: '2026-12-08', method: 'digital_wallet', collected: 5, refunded: 0 },
  { business_date: '2026-12-08', method: 'bank_transfer', collected: 5, refunded: 0 },
];

test('kpis separate sales from collections', () => {
  const k = computeKpis(sales.filter((r) => r.business_date === '2026-12-08'), collections);
  expect(k.netSales).toBe(65.2);
  expect(k.transactions).toBe(4);
  expect(k.averageBill).toBe(21.73); // 65.2 / 3 non-cancelled bills
  expect(k.cash).toBe(40);
  expect(k.card).toBe(20.2);
  expect(k.digital).toBe(10);
  expect(k.collected).toBe(70.2);
  expect(k.refunds).toBe(10);
  expect(k.outstanding).toBe(5);
});

test('daily series zero-fills', () => {
  const s = dailySeries(sales, '2026-12-06', '2026-12-08');
  expect(s.map((p) => p.value)).toEqual([0, 30.1, 65.2]);
  expect(s[1].label).toBe('Mon');
});

test('weekly comparison is like-for-like', () => {
  const w = weeklyComparison(sales, '2026-12-08');
  expect(w.rows[0]).toEqual({ label: 'Mon', thisWeek: 30.1, lastWeek: 0 });
  expect(w.rows[1].lastWeek).toBe(10);
  expect(w.rows[2].thisWeek).toBeNull();
  expect(w.thisTotal).toBe(95.3);
  expect(w.lastSameDays).toBe(10);
});

test('monthly series', () => {
  const m = monthlySeries(sales, '2026-12-08', 2);
  expect(m).toEqual([
    { key: '2026-11-01', label: 'Nov', value: 100 },
    { key: '2026-12-01', label: 'Dec', value: 105.3 },
  ]);
});

test('payment distribution and employee performance', () => {
  expect(paymentDistribution(collections)[0]).toEqual({ method: 'cash', value: 40 });
  const perf = employeePerformance(sales);
  expect(perf[0].employee_id).toBe('ben');
  expect(perf[0].netSales).toBe(150.1);
  const dan = perf.find((p) => p.employee_id === 'dan')!;
  expect(dan.averageBill).toBe(18.4); // 55.2 / 3 billable
});
