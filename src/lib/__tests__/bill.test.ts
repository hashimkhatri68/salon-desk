import { expect, test } from '@jest/globals';
import { addService, billTotals, cashChange, decrementLine, discountAmount, validateBill } from '../bill';

const cut = { id: 's1', name: 'Haircut', price: 19.99 };
const beard = { id: 's2', name: 'Beard', price: 10.01 };

test('tapping a service twice bumps quantity', () => {
  let lines = addService([], cut);
  lines = addService(lines, cut);
  lines = addService(lines, beard);
  expect(lines).toHaveLength(2);
  expect(lines[0].quantity).toBe(2);
  expect(decrementLine(lines, 's1')[0].quantity).toBe(1);
  expect(decrementLine(decrementLine(lines, 's2'), 's2')).toHaveLength(1);
});

test('totals are exact in cents', () => {
  const lines = addService(addService([], cut), beard);
  const t = billTotals(lines, 0.3, [{ id: 'p', method: 'cash', amount: 20 }]);
  expect(t.gross).toBe(30);
  expect(t.total).toBe(29.7);
  expect(t.balance).toBe(9.7);
  expect(t.serviceCount).toBe(2);
});

test('discount is capped at the bill', () => {
  const lines = addService([], cut);
  expect(billTotals(lines, 50).total).toBe(0);
  expect(discountAmount(200, 10, 'percent')).toBe(20);
  expect(discountAmount(30, 150, 'percent')).toBe(30);
  expect(discountAmount(30, 40, 'amount')).toBe(30);
  expect(validateBill(lines, 25)).toMatch(/Discount/);
  expect(validateBill([], 0)).toMatch(/service/);
  expect(validateBill(lines, 5)).toBeNull();
});

test('cash change', () => {
  expect(cashChange(27.5, 50)).toEqual({ record: 27.5, change: 22.5 });
  expect(cashChange(27.5, 20)).toEqual({ record: 20, change: 0 });
});
