import { fromCents, toCents } from './money';
import type { PaymentMethod } from './types';

export interface BillLine {
  key: string;            // local key for list rendering
  service_id: string | null;
  service_name: string;
  unit_price: number;
  quantity: number;
}

export interface BillPayment {
  id: string;
  method: PaymentMethod;
  amount: number;
}

export interface BillTotals {
  gross: number;
  discount: number;
  total: number;
  paid: number;
  balance: number;
  serviceCount: number;
}

export function billTotals(lines: BillLine[], discount: number, payments: BillPayment[] = []): BillTotals {
  const grossC = lines.reduce((a, l) => a + toCents(l.unit_price) * Math.max(1, l.quantity), 0);
  const discountC = Math.min(Math.max(0, toCents(discount)), grossC);
  const totalC = grossC - discountC;
  const paidC = payments.reduce((a, p) => a + toCents(p.amount), 0);
  return {
    gross: fromCents(grossC),
    discount: fromCents(discountC),
    total: fromCents(totalC),
    paid: fromCents(paidC),
    balance: fromCents(totalC - paidC),
    serviceCount: lines.reduce((a, l) => a + Math.max(1, l.quantity), 0),
  };
}

/** Discount entered either as an amount or a percentage of the gross. */
export function discountAmount(gross: number, value: number, mode: 'amount' | 'percent'): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const c = mode === 'percent' ? Math.round((toCents(gross) * Math.min(value, 100)) / 100) : toCents(value);
  return fromCents(Math.min(c, toCents(gross)));
}

/** Cash tendered vs due: what to record and what change to hand back. */
export function cashChange(due: number, tendered: number) {
  const dueC = toCents(due);
  const tC = toCents(tendered);
  return { record: fromCents(Math.min(dueC, tC)), change: fromCents(Math.max(0, tC - dueC)) };
}

/** Add a service tap to the bill: tapping the same service again bumps quantity. */
export function addService(lines: BillLine[], s: { id: string; name: string; price: number }): BillLine[] {
  const existing = lines.find((l) => l.service_id === s.id);
  if (existing) return lines.map((l) => (l === existing ? { ...l, quantity: l.quantity + 1 } : l));
  return [...lines, { key: s.id, service_id: s.id, service_name: s.name, unit_price: Number(s.price), quantity: 1 }];
}

export function decrementLine(lines: BillLine[], key: string): BillLine[] {
  return lines
    .map((l) => (l.key === key ? { ...l, quantity: l.quantity - 1 } : l))
    .filter((l) => l.quantity > 0);
}

export function validateBill(lines: BillLine[], discount: number): string | null {
  if (lines.length === 0) return 'Pick at least one service';
  if (lines.some((l) => !(l.unit_price >= 0))) return 'Every service needs a price';
  const { gross } = billTotals(lines, 0);
  if (discount < 0 || toCents(discount) > toCents(gross)) return 'Discount cannot be more than the bill';
  return null;
}
