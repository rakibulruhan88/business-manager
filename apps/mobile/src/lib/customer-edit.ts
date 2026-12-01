import { customerPhoneError, type CustomerInput } from '@versity/contracts';
export type CustomerDetails = { id: string; name: string; phone: string | null; email: string | null; address: string | null };
export type CustomerDraft = { name: string; phone: string; email: string; address: string };
export type CustomerChange = { label: string; before: string; after: string };
export function customerDraft(customer: CustomerDetails): CustomerDraft {
  return { name: customer.name, phone: customer.phone ?? '', email: customer.email ?? '', address: customer.address ?? '' };
}
// PATCH replaces every field, so the request always carries the whole draft.
export function customerRequest(draft: CustomerDraft): CustomerInput {
  const name = draft.name.trim();
  if (!name) throw new Error('Enter the customer name.');
  if (name.length > 200) throw new Error('Name supports up to 200 characters.');
  const phone = draft.phone.trim();
  const phoneError = customerPhoneError(phone);
  if (phoneError) throw new Error(phoneError);
  const email = draft.email.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address, or leave it blank.');
  return { name, phone, email, address: draft.address.trim() };
}
const fields: { key: keyof CustomerDraft; label: string }[] = [
  { key: 'name', label: 'Name' }, { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email' }, { key: 'address', label: 'Address' },
];
export function customerChanges(before: CustomerDetails, request: CustomerInput): CustomerChange[] {
  const base = customerDraft(before);
  return fields.flatMap(({ key, label }) => {
    const after = (request[key] ?? '').trim();
    return base[key].trim() === after ? [] : [{ label, before: base[key].trim() || 'Not recorded', after: after || 'Removed' }];
  });
}
export function sameCustomer(a: CustomerDetails, b: CustomerDetails) {
  return a.id === b.id && a.name === b.name && (a.phone ?? '') === (b.phone ?? '') && (a.email ?? '') === (b.email ?? '') && (a.address ?? '') === (b.address ?? '');
}
