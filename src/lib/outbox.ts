/**
 * Offline-safe write queue.
 *
 * Every sale/payment gets its UUID on the device *before* it is sent, and
 * the server treats that UUID as an idempotency key. So the queue can retry
 * as often as it needs (flaky network, app killed mid-request, two flushes
 * racing) and the server still stores each transaction exactly once.
 */

export type OutboxKind = 'record_sale' | 'record_payment';

export interface OutboxItem {
  id: string;                 // same UUID as the sale/payment
  kind: OutboxKind;
  payload: Record<string, unknown>;
  queuedAt: string;
  attempts: number;
  lastError?: string;
  /** set when the server rejected it for a business reason; needs a person */
  failed?: boolean;
}

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

/** Sends one item. Throw NetworkError for "try again later", any other error = rejected. */
export type Sender = (item: OutboxItem) => Promise<void>;

export class NetworkError extends Error {}

export class Outbox {
  private items: OutboxItem[] = [];
  private loaded = false;
  private flushing: Promise<FlushResult> | null = null;
  private listeners = new Set<(items: OutboxItem[]) => void>();

  constructor(private store: KeyValueStore, private key: string, private send: Sender) {}

  async load() {
    if (this.loaded) return;
    try {
      const raw = await this.store.getItem(this.key);
      this.items = raw ? JSON.parse(raw) : [];
    } catch {
      this.items = [];
    }
    this.loaded = true;
    this.emit();
  }

  subscribe(fn: (items: OutboxItem[]) => void) {
    this.listeners.add(fn);
    fn(this.items);
    return () => this.listeners.delete(fn);
  }

  get pending() {
    return this.items;
  }

  async enqueue(kind: OutboxKind, id: string, payload: Record<string, unknown>) {
    await this.load();
    if (this.items.some((i) => i.id === id)) return; // already queued: ignore double taps
    this.items.push({ id, kind, payload, queuedAt: new Date().toISOString(), attempts: 0 });
    await this.persist();
  }

  async discard(id: string) {
    this.items = this.items.filter((i) => i.id !== id);
    await this.persist();
  }

  /** Sends queued items in order. Concurrent calls share one run. */
  flush(): Promise<FlushResult> {
    if (!this.flushing) {
      this.flushing = this.run().finally(() => {
        this.flushing = null;
      });
    }
    return this.flushing;
  }

  private async run(): Promise<FlushResult> {
    await this.load();
    const result: FlushResult = { sent: 0, failed: 0, offline: false };
    for (const item of [...this.items]) {
      if (item.failed) continue;
      // a payment for a sale still waiting in the queue must wait for it
      const dependsOn = item.kind === 'record_payment' ? (item.payload.sale_id as string) : null;
      if (dependsOn && this.items.some((i) => i.id === dependsOn)) continue;
      try {
        item.attempts += 1;
        await this.send(item);
        this.items = this.items.filter((i) => i.id !== item.id);
        result.sent += 1;
      } catch (e) {
        item.lastError = e instanceof Error ? e.message : String(e);
        if (e instanceof NetworkError) {
          result.offline = true;
          await this.persist();
          break; // keep order; try again when back online
        }
        item.failed = true;
        result.failed += 1;
      }
      await this.persist();
    }
    return result;
  }

  private async persist() {
    await this.store.setItem(this.key, JSON.stringify(this.items));
    this.emit();
  }

  private emit() {
    const snapshot = [...this.items];
    this.listeners.forEach((l) => l(snapshot));
  }
}

export interface FlushResult {
  sent: number;
  failed: number;
  offline: boolean;
}

/** Decide whether a Supabase/fetch error means "offline, retry" or "rejected". */
export function isNetworkError(err: unknown): boolean {
  if (!err) return false;
  const e = err as { message?: string; code?: string; status?: number; name?: string };
  const msg = (e.message ?? '').toLowerCase();
  if (e.name === 'TypeError' && msg.includes('network')) return true;
  if (msg.includes('network request failed') || msg.includes('failed to fetch') || msg.includes('timeout')) return true;
  if (typeof e.status === 'number' && (e.status === 0 || e.status >= 500 || e.status === 408 || e.status === 429)) return true;
  return false;
}
