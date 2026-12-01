import test from 'node:test';
import assert from 'node:assert/strict';
import { downloadError, fileExtension, safeFileName } from './file-name';
test('file names keep safe characters and a clean extension', () => {
  assert.equal(safeFileName('Versity Store-VBM-1001', 'pdf'), 'Versity-Store-VBM-1001.pdf');
  assert.equal(safeFileName('../../etc/passwd', '.PDF'), 'etc-passwd.pdf');
  assert.equal(safeFileName('Invoice ৳ 500.pdf', 'pdf'), 'Invoice-500.pdf');
  assert.equal(safeFileName('   ', 'pdf'), 'document.pdf');
  assert.equal(safeFileName('x'.repeat(200), 'jpg').length, 84);
});
test('extension comes from the name, then the type', () => {
  assert.equal(fileExtension('scan.JPG', 'image/jpeg'), 'jpg');
  assert.equal(fileExtension('contract', 'application/pdf'), 'pdf');
  assert.equal(fileExtension('contract', 'text/plain'), 'bin');
});
test('download failures read as the app explains them', () => {
  assert.equal(downloadError(new Error('Unable to download: server responded with 401')).status, 401);
  assert.match(downloadError(new Error('status 404')).message, /no longer available/);
  assert.match(downloadError(new Error('HTTP 503')).message, /retry/);
  assert.equal(downloadError(new Error('Network connection lost')).status, 0);
});
