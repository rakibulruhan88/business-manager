import test from 'node:test';
import assert from 'node:assert/strict';
import { activityDay, activityPage, activityQuery, activityRoute } from './activity-display';

test('query keeps set filters and always pages', () => {
  assert.equal(activityQuery({ category: 'Sales', search: ' inv ', page: 2 }), 'category=Sales&search=inv&page=2&pageSize=25');
  assert.equal(activityQuery({}), 'page=1&pageSize=25');
});
test('invalid or reversed dates are rejected before any request', () => {
  assert.throws(() => activityQuery({ from: '2026-02-31' }));
  assert.throws(() => activityQuery({ from: '2026-03-02', to: '2026-03-01' }));
  assert.ok(activityQuery({ from: '2026-03-01', to: '2026-03-01' }).includes('to=2026-03-01'));
});
test('string pagination becomes numeric without touching amounts', () => {
  const page = activityPage({ items: [], page: '2', pageSize: '25', total: '60', totalPages: '3', summary: { total: 60, changes: 1, reversals: 0, people: 1 } } as never);
  assert.deepEqual([page.page, page.pageSize, page.total, page.totalPages], [2, 25, 60, 3]);
});
test('late UTC events use the Dhaka day', () => {
  assert.equal(activityDay('2026-03-01T20:00:00.000Z'), '2 Mar 2026');
  assert.equal(activityDay('nope'), 'Date not recorded');
});
test('only known record paths open a native screen', () => {
  assert.deepEqual(activityRoute('/sales/abc/invoice'), { pathname: '/sale/[id]', params: { id: 'abc' } });
  assert.deepEqual(activityRoute('/customers/c1/receipts/r1'), { pathname: '/receipt/[customerId]/[receiptId]', params: { customerId: 'c1', receiptId: 'r1' } });
  assert.deepEqual(activityRoute('/cashbook/entries/e1'), { pathname: '/finance-entry/[id]', params: { id: 'e1' } });
  assert.equal(activityRoute('/team'), '/staff');
  assert.equal(activityRoute('https://example.com/sales/abc/invoice'), null);
  assert.equal(activityRoute('/unknown/1'), null);
  assert.equal(activityRoute(null), null);
});
