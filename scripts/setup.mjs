import { spawnSync } from 'node:child_process';
import { existsSync, copyFileSync, chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
if (!existsSync(`${root}.env`)) {
  copyFileSync(`${root}.env.example`, `${root}.env`);
  const password = randomBytes(24).toString('hex');
  const env = readFileSync(`${root}.env`, 'utf8')
    .replaceAll('versity_local_password', password)
    .replace('replace-with-a-unique-long-secret', randomBytes(48).toString('hex'));
  writeFileSync(`${root}.env`, env, { mode: 0o600 });
  chmodSync(`${root}.env`, 0o600);
}
for (const [command, args] of [
  ['docker', ['compose', 'up', '-d', '--wait', 'postgres']],
  ['npm', ['run', 'db:generate']],
  ['npm', ['exec', '--workspace', '@versity/api', '--', 'prisma', 'migrate', 'deploy']],
  ['npm', ['run', 'db:seed']],
]) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
  if (result.error || result.status !== 0) {
    console.error(result.error?.message ?? 'Setup stopped. Fix the error above and rerun npm run setup.');
    process.exit(result.status || 1);
  }
}
console.log('Ready. Run npm run dev, then open http://localhost:5184.');
