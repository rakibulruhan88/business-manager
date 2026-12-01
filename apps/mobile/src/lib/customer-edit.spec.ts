import test from 'node:test';
import assert from 'node:assert/strict';
import { customerChanges, customerDraft, customerRequest, sameCustomer, type CustomerDetails } from './customer-edit';
const customer: CustomerDetails = { id: 'c1', name: 'Rahim Traders', phone: '01711111111', email: null, address: 'Mirpur' };
test('draft starts from saved details with blanks for missing fields', () => {
  assert.deepEqual(customerDraft(customer), { name: 'Rahim Traders', phone: '01711111111', email: '', address: 'Mirpur' });
});
test('request trims and validates every field and keeps the whole record', () => {
  assert.deepEqual(customerRequest({ name: ' Rahim ', phone: ' 01711111111 ', email: ' r@example.com ', address: '' }), { name: 'Rahim', phone: '01711111111', email: 'r@example.com', address: '' });
  assert.throws(() => customerRequest({ ...customerDraft(customer), name: '  ' }), /name/);
  assert.throws(() => customerRequest({ ...customerDraft(customer), phone: '12345' }));
  assert.throws(() => customerRequest({ ...customerDraft(customer), email: 'not-an-email' }), /email/);
  assert.equal(customerRequest({ ...customerDraft(customer), phone: '' }).phone, '');
});
test('changes list only the fields that differ, naming removed values', () => {
  const request = customerRequest({ ...customerDraft(customer), email: 'r@example.com', address: '' });
  assert.deepEqual(customerChanges(customer, request), [
    { label: 'Email', before: 'Not recorded', after: 'r@example.com' },
    { label: 'Address', before: 'Mirpur', after: 'Removed' },
  ]);
  assert.deepEqual(customerChanges(customer, customerRequest(customerDraft(customer))), []);
});
test('stale check compares saved contact fields', () => {
  assert.equal(sameCustomer(customer, { ...customer }), true);
  assert.equal(sameCustomer(customer, { ...customer, email: '' }), true);
  assert.equal(sameCustomer(customer, { ...customer, phone: '01811111111' }), false);
});
