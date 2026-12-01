import { networkInterfaces } from 'node:os';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const networks = networkInterfaces();
const names = [...new Set(['en0', 'wlan0', 'Wi-Fi', 'eth0', ...Object.keys(networks)])];
const addresses = names.flatMap(name => (networks[name] ?? []).filter(n => !n.internal && n.family === 'IPv4').map(n => n.address));
const host = addresses.find(address => /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(address));
if (!host) throw new Error('No private LAN address found. Connect to Wi-Fi, then retry.');
const base = `http://${host}:3100/api`;
const response = await fetch(`${base}/health`, { signal: AbortSignal.timeout(8000) });
const health = await response.json();
if (!response.ok || health.service !== 'versity-inventory-api') throw new Error('The university API was not verified at the detected LAN address. No mobile settings changed.');
const path = `${root}apps/mobile/.env`;
const content = existsSync(path) ? readFileSync(path, 'utf8') : '# Public API address only. Generated for this university copy.\n';
const priorUrl = /^EXPO_PUBLIC_API_URL=(.*)$/m.exec(content)?.[1]?.trim();
const priorScope = /^EXPO_PUBLIC_STORE_SCOPE=(.*)$/m.exec(content)?.[1]?.trim();
// Preserve the namespace used by pending requests when this copy's LAN IP changes.
const scope = priorScope || priorUrl || base;
const line = `EXPO_PUBLIC_API_URL=${base}`;
let updated = /^EXPO_PUBLIC_API_URL=.*$/m.test(content) ? content.replace(/^EXPO_PUBLIC_API_URL=.*$/m, line) : `${content.trimEnd()}\n${line}\n`;
updated = /^EXPO_PUBLIC_STORE_SCOPE=.*$/m.test(updated) ? updated.replace(/^EXPO_PUBLIC_STORE_SCOPE=.*$/m, `EXPO_PUBLIC_STORE_SCOPE=${scope}`) : `${updated.trimEnd()}\nEXPO_PUBLIC_STORE_SCOPE=${scope}\n`;
writeFileSync(path, updated, { mode: 0o600 });
console.log(`University API verified. Mobile public URL configured: ${base}`);
console.log('Restart Expo with --clear after changing this file. Keep the phone on the same Wi-Fi.');
