import { validPurchaseDate, type FinanceQuery, type FinancePage, type Permission } from '@versity/contracts';

// Decimal strings remain exact even when whole-ledger totals exceed Number's safe range.
export function cashAmount(value: string) {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return 'Not recorded';
  const whole = BigInt(match[2]).toString();
  const fraction = (match[3] || '').padEnd(2, '0');
  const negative = match[1] && (whole !== '0' || fraction !== '00') ? '−' : '';
  const last = whole.slice(-3);
  const leading = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${negative}৳${leading ? `${leading},` : ''}${last}.${fraction}`;
}
export function cashDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not recorded' : new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true,
  }).format(date);
}
export function cashQuery(query: FinanceQuery) {
  if (query.date === 'specific' || query.date === 'range') {
    if (!query.from || !validPurchaseDate(query.from)) throw new Error('Enter a real start date as YYYY-MM-DD.');
    if (query.date === 'range' && (!query.to || !validPurchaseDate(query.to) || query.to < query.from)) throw new Error('End date must be a real date on or after the start date.');
  }
  const params = new URLSearchParams();
  for (const key of ['direction', 'status', 'date', 'type', 'method'] as const) if (query[key]) params.set(key, query[key]);
  if (query.date === 'specific' || query.date === 'range') params.set('from', query.from!);
  if (query.date === 'range') params.set('to', query.to!);
  if (query.search?.trim()) params.set('search', query.search.trim().slice(0, 200));
  params.set('page', String(Math.min(1000000, Math.max(1, Math.trunc(query.page || 1)))));
  params.set('pageSize', '20');
  return params.toString();
}
export type CashSource = { permission: Permission } & (
  { pathname: '/sale/[id]' | '/customer/[id]' | '/finance-entry/[id]'; params: { id: string } } |
  { pathname: '/receipt/[customerId]/[receiptId]'; params: { customerId: string; receiptId: string } }
);
export function cashSource(path: string): CashSource | null {
  // Only known store-relative routes may become native navigation destinations.
  const identifier = '[a-zA-Z0-9_-]+';
  let match = new RegExp(`^/sales/(${identifier})/invoice$`).exec(path);
  if (match) return { pathname: '/sale/[id]', params: { id: match[1] }, permission: 'sales.view' };
  match = new RegExp(`^/customers/(${identifier})/receipts/(${identifier})$`).exec(path);
  if (match) return { pathname: '/receipt/[customerId]/[receiptId]', params: { customerId: match[1], receiptId: match[2] }, permission: 'payments.view' };
  match = new RegExp(`^/customers/(${identifier})$`).exec(path);
  if (match) return { pathname: '/customer/[id]', params: { id: match[1] }, permission: 'customers.view' };
  match = new RegExp(`^/cashbook\\?entry=(${identifier})$`).exec(path);
  return match ? { pathname: '/finance-entry/[id]', params: { id: match[1] }, permission: 'finance.view' } : null;
}

export function cashPage(page: FinancePage): FinancePage {
  // The current HTTP service can serialize query-derived pagination as strings.
  const current = Number(page.page), size = Number(page.pageSize), total = Number(page.total);
  if (!Number.isSafeInteger(current) || current < 1 || !Number.isSafeInteger(size) || size < 1 || size > 100 || !Number.isSafeInteger(total) || total < 0) throw new Error('The store returned invalid Cashbook pagination. Please retry.');
  return { ...page, page: current, pageSize: size, total };
}
