import type { ReceivePaymentRequest } from '@versity/contracts';
export type PaymentStorage = { getItemAsync(key: string): Promise<string | null>; setItemAsync(key: string, value: string): Promise<void>; deleteItemAsync(key: string): Promise<void> };
export type PendingRequest<T> = { ownerId: string; customerId: string; apiScope: string; request: T };
export type PendingPayment = PendingRequest<ReceivePaymentRequest>;
type Manifest = { version: 1; requestId: string; chunks: number };
// Small encrypted chunks keep each SecureStore value below historical platform size limits.
// Publish the manifest last: a partial write can never become a submitted request.
export function paymentStore(storage: PaymentStorage, ownerId: string, customerId: string, apiScope: string) {
  return scopedRequestStore<ReceivePaymentRequest>(storage, ownerId, customerId, apiScope, 'payment', request => request.idempotencyKey, request => request.amount > 0);
}
export function scopedRequestStore<T>(storage: PaymentStorage, ownerId: string, customerId: string, apiScope: string, namespace: string, identity: (request: T) => string, valid: (request: T) => boolean) {
  const prefix = `versity.${namespace}.${ownerId}.${customerId}`;
  if (!/^[\w.-]+$/.test(prefix)) throw new Error('Invalid saved-request identity.');
  async function manifest(): Promise<Manifest | null> {
    const raw = await storage.getItemAsync(prefix);
    if (raw === null) return null;
    const parsed = JSON.parse(raw) as Manifest;
    if (parsed.version !== 1 || !/^[a-f0-9-]{36}$/i.test(parsed.requestId) || !Number.isInteger(parsed.chunks) || parsed.chunks < 1 || parsed.chunks > 2000) throw new Error('The saved request could not be read. Review saved records before continuing.');
    return parsed;
  }
  async function read(): Promise<PendingRequest<T> | null> {
    const saved = await manifest();
    if (!saved) return null;
    let raw = '';
    for (let i = 0; i < saved.chunks; i++) {
      const part = await storage.getItemAsync(`${prefix}.${saved.requestId}.${i}`);
      if (part === null) throw new Error('The saved request is incomplete. Review saved records before continuing.');
      raw += part;
    }
    const value = JSON.parse(raw) as PendingRequest<T>;
    if (value.ownerId !== ownerId || value.customerId !== customerId || value.apiScope !== apiScope || !value.request || identity(value.request) !== saved.requestId || !valid(value.request)) throw new Error('The saved request belongs to another store or account. Review saved records before continuing.');
    return value;
  }
  async function save(request: T) {
    const existing = await read();
    if (existing) {
      if (JSON.stringify(existing.request) !== JSON.stringify(request)) throw new Error('Resolve the saved request before starting another.');
      return;
    }
    const value: PendingRequest<T> = { ownerId, customerId, apiScope, request };
    const chars = Array.from(JSON.stringify(value));
    const chunks = Math.ceil(chars.length / 400);
    if (chunks > 2000) throw new Error('This request is too large to save safely on this phone.');
    for (let i = 0; i < chunks; i++) await storage.setItemAsync(`${prefix}.${identity(request)}.${i}`, chars.slice(i * 400, (i + 1) * 400).join(''));
    await storage.setItemAsync(prefix, JSON.stringify({ version: 1, requestId: identity(request), chunks }));
    const restored = await read();
    if (!restored || JSON.stringify(restored.request) !== JSON.stringify(request)) throw new Error('The request could not be saved safely. Nothing was sent.');
  }
  async function clear() {
    const saved = await manifest();
    // Remove the published marker first; leftover chunks cannot be resumed.
    await storage.deleteItemAsync(prefix);
    if (saved) for (let i = 0; i < saved.chunks; i++) await storage.deleteItemAsync(`${prefix}.${saved.requestId}.${i}`).catch(() => {});
  }
  return { read, save, clear };
}
