import { validPurchaseDate, type ActivityPage, type ActivityQuery } from '@versity/contracts';
import type { Href } from 'expo-router';

export function activityQuery(query: ActivityQuery) {
  if (query.from && !validPurchaseDate(query.from)) throw new Error('Enter a real start date as YYYY-MM-DD.');
  if (query.to && (!validPurchaseDate(query.to) || (query.from && query.to < query.from))) throw new Error('End date must be a real date on or after the start date.');
  const params = new URLSearchParams();
  for (const key of ['category', 'action', 'actorId', 'from', 'to', 'sort'] as const) if (query[key]) params.set(key, query[key]!);
  if (query.search?.trim()) params.set('search', query.search.trim().slice(0, 200));
  params.set('page', String(Math.min(1000000, Math.max(1, Math.trunc(query.page || 1)))));
  params.set('pageSize', '25');
  return params.toString();
}
export function activityPage(page: ActivityPage): ActivityPage {
  // Query-derived pagination can arrive as strings over HTTP.
  return { ...page, page: Number(page.page), pageSize: Number(page.pageSize), total: Number(page.total), totalPages: Number(page.totalPages) };
}
export function activityDay(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date not recorded' : new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}
export function activityTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', hour: 'numeric', minute: '2-digit', hour12: true }).format(date);
}
// The API returns web paths; only known ones become native destinations.
export function activityRoute(path: string | null): Href | null {
  if (!path) return null;
  const id = '([a-zA-Z0-9_%-]+)';
  const fixed: Record<string, Href> = { '/inventory': '/inventory', '/containers': '/containers', '/settings': '/settings', '/team': '/staff' };
  if (fixed[path]) return fixed[path];
  let match = new RegExp(`^/sales/${id}/invoice$`).exec(path);
  if (match) return { pathname: '/sale/[id]', params: { id: decodeURIComponent(match[1]) } };
  match = new RegExp(`^/purchases/${id}$`).exec(path);
  if (match) return { pathname: '/purchase/[id]', params: { id: decodeURIComponent(match[1]) } };
  match = new RegExp(`^/customers/${id}/receipts/${id}$`).exec(path);
  if (match) return { pathname: '/receipt/[customerId]/[receiptId]', params: { customerId: decodeURIComponent(match[1]), receiptId: decodeURIComponent(match[2]) } };
  match = new RegExp(`^/customers/${id}$`).exec(path);
  if (match) return { pathname: '/customer/[id]', params: { id: decodeURIComponent(match[1]) } };
  match = new RegExp(`^/suppliers/${id}$`).exec(path);
  if (match) return { pathname: '/supplier/[id]', params: { id: decodeURIComponent(match[1]) } };
  match = new RegExp(`^/cashbook/entries/${id}$`).exec(path);
  if (match) return { pathname: '/finance-entry/[id]', params: { id: decodeURIComponent(match[1]) } };
  return null;
}
