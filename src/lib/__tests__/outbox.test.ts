import { expect, test } from '@jest/globals';
import { NetworkError, Outbox, OutboxItem } from '../outbox';

const memoryStore = () => {
  const m = new Map<string, string>();
  return { getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => void m.set(k, v), m };
};

test('server receives each id once even with retries and racing flushes', async () => {
  const server = new Map<string, number>();
  let online = false;
  const send = async (item: OutboxItem) => {
    if (!online) throw new NetworkError('offline');
    server.set(item.id, (server.get(item.id) ?? 0) + 1); // server is idempotent by id
  };
  const store = memoryStore();
  const box = new Outbox(store, 'k', send);
  await box.enqueue('record_sale', 'sale-1', { id: 'sale-1' });
  await box.enqueue('record_sale', 'sale-1', { id: 'sale-1' }); // double tap
  await box.enqueue('record_payment', 'pay-1', { id: 'pay-1', sale_id: 'sale-1' });
  expect(box.pending).toHaveLength(2);

  const offline = await box.flush();
  expect(offline.offline).toBe(true);
  expect(box.pending).toHaveLength(2);

  // survives an app restart
  const reopened = new Outbox(store, 'k', send);
  online = true;
  const [a, b] = await Promise.all([reopened.flush(), reopened.flush()]);
  expect(a).toBe(b);
  expect(a.sent).toBe(2);
  expect(reopened.pending).toHaveLength(0);
  expect(server.get('sale-1')).toBe(1);
  expect(server.get('pay-1')).toBe(1);
});

test('payment waits for its sale; rejected items are kept for review', async () => {
  const order: string[] = [];
  const box = new Outbox(memoryStore(), 'k', async (item) => {
    if (item.id === 'bad') throw new Error('Discount must be between 0 and the bill total');
    order.push(item.id);
  });
  await box.enqueue('record_sale', 'bad', {});
  await box.enqueue('record_payment', 'pay-bad', { sale_id: 'bad' });
  await box.enqueue('record_sale', 'good', {});
  const r = await box.flush();
  expect(r).toEqual({ sent: 1, failed: 1, offline: false });
  expect(order).toEqual(['good']);
  expect(box.pending.map((i) => [i.id, !!i.failed])).toEqual([['bad', true], ['pay-bad', false]]);
});
