import test from 'node:test';
import assert from 'node:assert/strict';
import { cashAmount, cashDate, cashPage, cashQuery, cashSource } from './cashbook-display';

test('large ledger totals retain every cent with Bangladesh grouping', () => {
  assert.equal(cashAmount('9007199254740993.21'), '৳9,00,71,99,25,47,40,993.21');
  assert.equal(cashAmount('-123456.5'), '−৳1,23,456.50');
  assert.equal(cashAmount('-0.00'), '৳0.00');
  assert.equal(cashAmount('0'), '৳0.00');
});
test('invalid amounts are not silently presented as zero', () => {
  for (const amount of ['', 'NaN', '1e7', '2.005']) assert.equal(cashAmount(amount), 'Not recorded');
});
test('date-time displays the Dhaka next day for a late UTC transaction', () => {
  assert.match(cashDate('2026-10-23T20:15:00Z'), /24 Oct 2026/);
  assert.match(cashDate('2026-10-23T20:15:00Z'), /02:15/);
  assert.equal(cashDate('invalid'), 'Not recorded');
});
test('invalid calendar and reversed ranges cannot be applied', () => {
  for (const query of [{ date: 'specific', from: '2026-02-29' }, { date: 'range', from: '2026-10-24', to: '2026-10-23' }, { date: 'range', from: '2026-10-24' }] as const) assert.throws(() => cashQuery(query));
  assert.match(cashQuery({ date: 'specific', from: '2024-02-29' }), /from=2024-02-29/);
});
test('all-date filters drop old date fields; server pagination/search remain explicit', () => {
  const query = new URLSearchParams(cashQuery({ from: 'bad', to: 'bad', search: ' A&B ', page: 2, pageSize: 100, status: 'all', direction: 'OUT' }));
  assert.equal(query.has('from'), false); assert.equal(query.has('to'), false);
  assert.equal(query.get('search'), 'A&B'); assert.equal(query.get('page'), '2');
  assert.equal(query.get('pageSize'), '20'); assert.equal(query.get('status'), 'all');
});
test('receipt, invoice and manual entry identities route to their own native sources', () => {
  assert.deepEqual(cashSource('/customers/c1/receipts/r1'), { pathname: '/receipt/[customerId]/[receiptId]', params: { customerId: 'c1', receiptId: 'r1' }, permission: 'payments.view' });
  assert.equal(cashSource('/sales/s1/invoice')?.permission, 'sales.view');
  assert.equal(cashSource('/customers/c1')?.permission, 'customers.view');
  assert.deepEqual(cashSource('/cashbook?entry=e1'), { pathname: '/finance-entry/[id]', params: { id: 'e1' }, permission: 'finance.view' });
});
test('arbitrary or malformed source URLs cannot open external pages or forged destinations', () => {
  for (const path of ['https://store.test/sales/s1/invoice', '//store.test', '/cashbook?entry=e1&admin=1', '/customers/../receipts/r1', '/sales/s1/invoice?x=1', '/unknown']) assert.equal(cashSource(path), null);
});

test('HTTP string pagination becomes numeric before Next, without converting money', () => {
  const wire = { page: '2', pageSize: '20', total: '42', summary: { moneyIn: '9007199254740993.21' } };
  const result = cashPage(wire as unknown as Parameters<typeof cashPage>[0]);
  assert.equal(result.page + 1, 3); assert.equal(result.total, 42);
  assert.equal(result.summary.moneyIn, wire.summary.moneyIn);
  assert.throws(() => cashPage({ ...result, pageSize: 0 }));
});
