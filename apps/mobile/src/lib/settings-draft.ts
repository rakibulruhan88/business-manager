import type { StoreSettingsContract } from '@versity/contracts';
import { moneyInput } from './purchase-draft';
export const settingKeys = ['storeName', 'logoUrl', 'faviconUrl', 'storePhone', 'storeEmail', 'storeAddress', 'currency', 'currencySymbol', 'invoicePrefix', 'defaultPaymentMethod', 'lowStockQuantityThreshold', 'lowStockMeterThreshold', 'brandAccent', 'returnWindowDays'] as const;
export type SettingsDraft = { storeName: string; logo: string; returnDays: string; storePhone: string; storeEmail: string; storeAddress: string; invoicePrefix: string; defaultPaymentMethod: string; units: string; meter: string };
export const settingLabels: Record<keyof SettingsDraft, string> = { storeName: 'Store name', logo: 'Store logo', returnDays: 'Return window', storePhone: 'Store phone', storeEmail: 'Store email', storeAddress: 'Store address', invoicePrefix: 'Invoice prefix', defaultPaymentMethod: 'Default payment method', units: 'Units review limit', meter: 'Meter review limit' };
export function publicSettings(value: StoreSettingsContract): StoreSettingsContract {
  return Object.fromEntries(settingKeys.map(key => [key, value[key]])) as StoreSettingsContract;
}
export function settingsDraft(value: StoreSettingsContract): SettingsDraft {
  return { storeName: value.storeName, logo: value.logoUrl ?? '', returnDays: value.returnWindowDays ? String(value.returnWindowDays) : '', storePhone: value.storePhone ?? '', storeEmail: value.storeEmail ?? '', storeAddress: value.storeAddress ?? '', invoicePrefix: value.invoicePrefix, defaultPaymentMethod: value.defaultPaymentMethod, units: String(value.lowStockQuantityThreshold), meter: String(value.lowStockMeterThreshold) };
}
export function settingsRequest(base: StoreSettingsContract, draft: SettingsDraft): StoreSettingsContract {
  if (!draft.storeName.trim()) throw new Error('Enter a store name.');
  if (!draft.invoicePrefix.trim()) throw new Error('Enter an invoice prefix.');
  const email = draft.storeEmail.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid store email or leave it blank.');
  if (!['CASH', 'BANK', 'MOBILE_BANKING', 'OTHER'].includes(draft.defaultPaymentMethod)) throw new Error('Choose a payment method.');
  if (!/^\d+$/.test(draft.units.trim()) || Number(draft.units) > 2147483647) throw new Error('Units review limit must be a whole number from 0 to 2,147,483,647.');
  const meter = moneyInput(draft.meter, 'Meter review limit');
  if (meter > 9999999999.99) throw new Error('Meter review limit exceeds the supported storage limit.');
  if (draft.logo && draft.logo !== base.logoUrl) logoDataUrl(draft.logo);
  const days = draft.returnDays.trim();
  if (days && (!/^\d+$/.test(days) || Number(days) < 1 || Number(days) > 3650)) throw new Error('Return window must be a whole number of days from 1 to 3,650, or blank for no limit.');
  // PUT replaces these fields: preserve every saved branding/currency value explicitly.
  return { ...publicSettings(base), storeName: draft.storeName.trim(), logoUrl: draft.logo || null, returnWindowDays: days ? Number(days) : null, storePhone: draft.storePhone.trim() || null, storeEmail: email || null, storeAddress: draft.storeAddress.trim() || null, invoicePrefix: draft.invoicePrefix.trim(), defaultPaymentMethod: draft.defaultPaymentMethod, lowStockQuantityThreshold: Number(draft.units), lowStockMeterThreshold: meter };
}
export function sameSettings(a: StoreSettingsContract, b: StoreSettingsContract) { return settingKeys.every(key => a[key] === b[key]); }
export function settingsChanges(base: StoreSettingsContract, next: StoreSettingsContract) {
  const before = settingsDraft(base), after = settingsDraft(next);
  return (Object.keys(settingLabels) as (keyof SettingsDraft)[]).filter(key => before[key] !== after[key]).map(key => ({ key, label: settingLabels[key], before: before[key], after: after[key] }));
}
export type SettingsReview = { base: StoreSettingsContract; next: StoreSettingsContract };
export async function saveReviewedSettings(review: SettingsReview, read: () => Promise<StoreSettingsContract>, put: (input: StoreSettingsContract) => Promise<StoreSettingsContract>) {
  const current = publicSettings(await read());
  if (!sameSettings(review.base, current)) return { status: 'changed' as const, current };
  try {
    const saved = publicSettings(await put(publicSettings(review.next)));
    if (!sameSettings(saved, review.next)) return { status: 'unconfirmed' as const, error: new Error('Returned settings differ from the reviewed values.') };
    return { status: 'saved' as const, current: saved };
  } catch (error) { return { status: 'unconfirmed' as const, error }; }
}
// A fetched default can initialize a new draft; it must never replace a deliberate choice.
export function initialPaymentMethod(saved: string, current: string, chosen: boolean) {
  return chosen || !['CASH', 'BANK', 'MOBILE_BANKING', 'OTHER'].includes(saved) ? current : saved;
}
// The API accepts PNG or JPG data URLs up to 150 KB of image data.
export const logoByteLimit = 150_000;
export function logoDataUrl(value: string) {
  const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+=*)$/.exec(value);
  if (!match) throw new Error('Choose a PNG or JPG image for the logo.');
  const bytes = Math.floor(match[2].length * 3 / 4) - (match[2].endsWith('==') ? 2 : match[2].endsWith('=') ? 1 : 0);
  if (bytes > logoByteLimit) throw new Error('The logo must be 150 KB or smaller. Crop it closer or choose a simpler image.');
  return value;
}
// Logos are data URLs: show a short description instead of the raw text.
export function settingValue(key: keyof SettingsDraft, value: string) {
  if (key === 'returnDays') return value ? `${value} ${value === '1' ? 'day' : 'days'}` : 'No limit';
  return key === 'logo' ? (value ? 'Logo set' : '') : value;
}
