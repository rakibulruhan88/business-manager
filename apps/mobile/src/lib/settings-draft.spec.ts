import test from 'node:test';
import assert from 'node:assert/strict';
import type { StoreSettingsContract } from '@versity/contracts';
import { logoDataUrl, settingValue, settingsChanges, settingsDraft, settingsRequest } from './settings-draft';
const base = {
  storeName: 'Versity Store', logoUrl: null, faviconUrl: null, storePhone: null, storeEmail: null, storeAddress: null, currency: 'BDT', currencySymbol: '৳',
  invoicePrefix: 'VBM', defaultPaymentMethod: 'CASH', lowStockQuantityThreshold: 5, lowStockMeterThreshold: 0, brandAccent: '#1E3FAE',
} as unknown as StoreSettingsContract;
const png = `data:image/png;base64,${'A'.repeat(400)}`;
test('logo data URLs must be PNG or JPG within 150 KB of image data', () => {
  assert.equal(logoDataUrl(png), png);
  assert.equal(logoDataUrl(`data:image/jpeg;base64,${'A'.repeat(200_000)}`).length > 0, true);
  assert.throws(() => logoDataUrl(`data:image/png;base64,${'A'.repeat(200_004)}`), /150 KB/);
  assert.throws(() => logoDataUrl('data:image/gif;base64,AAAA'), /PNG or JPG/);
  assert.throws(() => logoDataUrl('https://example.com/logo.png'), /PNG or JPG/);
});
test('the request sets, keeps or removes the logo and leaves other branding alone', () => {
  const draft = settingsDraft({ ...base, faviconUrl: 'https://example.com/f.ico' });
  assert.equal(draft.logo, '');
  const set = settingsRequest({ ...base, faviconUrl: 'https://example.com/f.ico' }, { ...draft, logo: png });
  assert.equal(set.logoUrl, png);
  assert.equal(set.faviconUrl, 'https://example.com/f.ico');
  const saved = { ...base, logoUrl: 'https://example.com/old.png' };
  assert.equal(settingsRequest(saved, settingsDraft(saved)).logoUrl, 'https://example.com/old.png');
  assert.equal(settingsRequest(saved, { ...settingsDraft(saved), logo: '' }).logoUrl, null);
});
test('review lists the logo change without printing image data', () => {
  const change = settingsChanges(base, settingsRequest(base, { ...settingsDraft(base), logo: png })).find(row => row.key === 'logo');
  assert.ok(change);
  assert.equal(settingValue('logo', change.after), 'Logo set');
  assert.equal(settingValue('logo', change.before), '');
  assert.equal(settingValue('storeName', 'Shop'), 'Shop');
});
test('return window is blank for no limit, or whole days from 1 to 3650', () => {
  assert.equal(settingsDraft({ ...base, returnWindowDays: 7 }).returnDays, '7');
  assert.equal(settingsRequest(base, { ...settingsDraft(base), returnDays: ' 30 ' }).returnWindowDays, 30);
  assert.equal(settingsRequest({ ...base, returnWindowDays: 7 }, { ...settingsDraft(base), returnDays: '' }).returnWindowDays, null);
  for (const bad of ['0', '3651', '1.5', 'abc']) assert.throws(() => settingsRequest(base, { ...settingsDraft(base), returnDays: bad }), /Return window/);
  assert.equal(settingValue('returnDays', ''), 'No limit');
  assert.equal(settingValue('returnDays', '1'), '1 day');
});
