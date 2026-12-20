// Fail quickly when macOS has evicted files that Next must read during startup.
// Never print environment values or delete another server's build output.
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const { inspectLocalFiles } = require('./local-files.cjs');

const envFiles = ['.env.development.local', '.env.local', '.env.development', '.env']
  .filter(file => fs.existsSync(path.join(root, file)));
const local = inspectLocalFiles(root, [...envFiles, 'package.json', 'package-lock.json',
  'next.config.ts', 'postcss.config.mjs', 'tsconfig.json', 'src', 'public', 'scripts', 'node_modules'], { timeout: 30_000 });
if (local.error) {
  console.error(`Server başlamadı: fayl sistemi 30 saniyə ərzində yoxlanmadı (${local.error}).`);
  console.error('Layihəni sinxronlaşdırılmayan lokal qovluqda işlədin.');
  process.exit(1);
}
if (local.files.length) {
  console.error(`Server başlamadı: ${local.files.length} faylın məzmunu lokal diskdə yoxdur (iCloud).`);
  for (const file of local.files.slice(0, 8)) console.error(`  ${file}`);
  console.error('Bu, Next/PostCSS oxuma timeout-larına səbəb olur. .next silmək problemi həll etmir.');
  console.error('Finder-də Yaylaq üçün “Keep Downloaded” seçin və endirməni tamamlayın.');
  console.error('Daimi həll: layihəni Desktop/Documents xaricində lokal qovluğa köçürün.');
  console.error('Kömək: node scripts/prepare-local-workspace.cjs');
  process.exit(1);
}

// A child process bounds read time even if a cloud provider blocks readFileSync.
const probe = spawnSync(process.execPath, ['-e', `
  const fs = require('node:fs');
  for (const file of process.argv.slice(1)) {
    try { fs.readFileSync(file); }
    catch (error) { console.error(file + ': ' + error.code); process.exit(1); }
  }
`, ...envFiles], { cwd: root, encoding: 'utf8', timeout: 5000 });
if (probe.error || probe.status !== 0) {
  console.error('Server başlamadı: .env faylları 5 saniyə ərzində oxunmadı.');
  if (probe.stderr) console.error(probe.stderr.trim());
  console.error('Layihəni lokal diskdə saxlayın və iCloud endirməsinin bitməsini gözləyin.');
  process.exit(1);
}
let nextBin;
const dependencies = spawnSync(process.execPath, ['-e', `
  require('next/package.json');
  require('@tailwindcss/postcss');
  console.log(require.resolve('next/dist/bin/next'));
`], { cwd: root, encoding: 'utf8', timeout: 10000 });
if (dependencies.error || dependencies.status !== 0) {
  console.error('Server başlamadı: Next.js və Tailwind/PostCSS 10 saniyə ərzində yüklənmədi.');
  console.error('Lokal qovluqda npm ci işlədin; paralel quraşdırma gedirsə bitməsini gözləyin.');
  process.exit(1);
}
nextBin = dependencies.stdout.trim().split('\n').at(-1);
const args = process.argv.slice(2);
const bundlerFlags = ['--webpack', '--turbo', '--turbopack'];
// Turbopack can issue repeated full reloads when its HMR subscriptions disagree.
const devArgs = args.some(arg => bundlerFlags.includes(arg)) ? args : ['--webpack', ...args];
const env = { ...process.env };
if (devArgs.includes('--webpack')) {
  env.NODE_OPTIONS = [env.NODE_OPTIONS, '--require=./scripts/webpack-hmr.cjs'].filter(Boolean).join(' ');
}
const child = spawn(process.execPath, [nextBin, 'dev', ...devArgs], {
  cwd: root, stdio: 'inherit', env,
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => { if (!child.killed) child.kill(signal); });
}
child.on('error', error => { console.error(error.message); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 0; });
