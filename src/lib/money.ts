/** Money is handled in minor units (cents) for arithmetic to avoid float drift. */
export const toCents = (n: number | string | null | undefined) => Math.round(Number(n ?? 0) * 100);
export const fromCents = (c: number) => c / 100;

/** Sum decimal amounts exactly. */
export const sumMoney = (values: (number | string | null | undefined)[]) =>
  fromCents(values.reduce<number>((acc, v) => acc + toCents(v), 0));

const formatters = new Map<string, Intl.NumberFormat>();

export function formatMoney(amount: number | string | null | undefined, currency = 'USD', compact = false) {
  const key = `${currency}|${compact}`;
  let f = formatters.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency,
        ...(compact ? { notation: 'compact', maximumFractionDigits: 1 } : {}),
      });
    } catch {
      f = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    formatters.set(key, f);
  }
  return f.format(Number(amount ?? 0));
}

/** Parse what a person typed ("12", "12.5", "1,250.00") into a number, or null. */
export function parseAmount(text: string): number | null {
  const cleaned = text.replace(/[^0-9.,-]/g, '').replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.');
  if (!cleaned || cleaned === '.' || cleaned === '-') return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return fromCents(toCents(n));
}

export const COMMON_CURRENCIES = [
  'USD', 'EUR', 'GBP', 'AED', 'SAR', 'QAR', 'KWD', 'OMR', 'BHD', 'PKR', 'INR', 'BDT',
  'LKR', 'NPR', 'MYR', 'SGD', 'IDR', 'PHP', 'THB', 'NGN', 'KES', 'ZAR', 'EGP', 'TRY',
  'CAD', 'AUD', 'NZD',
];

/** "1 customer", "3 customers" */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
