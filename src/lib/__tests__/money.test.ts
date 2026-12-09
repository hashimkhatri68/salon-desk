import { expect, test } from '@jest/globals';
import { parseAmount, sumMoney } from '../money';

test('float drift is avoided', () => {
  expect(sumMoney([0.1, 0.2])).toBe(0.3);
  expect(sumMoney(['10.10', 5, null])).toBe(15.1);
});

test('parses what people type', () => {
  expect(parseAmount('12')).toBe(12);
  expect(parseAmount('12.5')).toBe(12.5);
  expect(parseAmount('1,250.00')).toBe(1250);
  expect(parseAmount('12,5')).toBe(12.5);
  expect(parseAmount('')).toBeNull();
  expect(parseAmount('abc')).toBeNull();
});
