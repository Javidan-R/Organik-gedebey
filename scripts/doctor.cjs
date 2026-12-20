// Inspect startup prerequisites without printing secrets or blocking on cloud files.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
let failed = false;
function report(ok, message) {
  console.log(`${ok ? 'OK' : 'FAIL'} ${message}`);
  if (!ok) failed = true;
}
const [major, minor] = process.versions.node.split('.').map(Number);
report(major > 20 || major === 20 && minor >= 9, `Node ${process.versions.node} (minimum 20.9)`);
const { inspectLocalFiles } = require('./local-files.cjs');
const local = inspectLocalFiles(root, ['src', 'public', 'scripts', 'node_modules', 'package.json', 'package-lock.json', 'next.config.ts', 'postcss.config.mjs', 'tsconfig.json', '.env', '.env.local'], { timeout: 30_000 });
report(!local.error && !local.files.length, local.error ? `Filesystem inspection failed: ${local.error}` : `${local.files.length} project/dependency files unavailable locally`);
for (const file of local.files.slice(0, 8)) console.log(`  ${file}`);
if (local.error || local.files.length) {
  console.log('Keep the project downloaded, or use scripts/prepare-local-workspace.cjs to create a local workspace outside Desktop/Documents.');
  process.exit(1);
}
const probe = spawnSync(process.execPath, ['-e', `
  for (const name of ['next/package.json', 'typescript', 'postgres', 'react', '@tailwindcss/postcss']) {
    require(name);
    console.log(name + ' loaded');
  }
`], { cwd: root, encoding: 'utf8', timeout: 10000 });
report(!probe.error && probe.status === 0, 'Next.js, TypeScript, PostgreSQL, React and Tailwind/PostCSS load within 10 seconds');
if (probe.stdout) console.log(probe.stdout.trim());
if (probe.error) console.log(`  ${probe.error.code}`);
const envProbe = spawnSync(process.execPath, ['-e', `
  const { loadEnvConfig } = require('@next/env');
  loadEnvConfig(process.cwd(), true);
  let missing = false;
  for (const name of ['DATABASE_URL', 'NEXTAUTH_SECRET', 'CSRF_SECRET']) {
    const value = process.env[name];
    const ok = !!value && (name === 'DATABASE_URL' || value.length >= 32);
    console.log(name + ': ' + (ok ? 'configured' : 'missing or too short'));
    if (!ok) missing = true;
  }
  process.exitCode = missing ? 1 : 0;
`], { cwd: root, encoding: 'utf8', timeout: 10000 });
report(!envProbe.error && envProbe.status === 0, 'Required environment configuration');
if (envProbe.stdout) console.log(envProbe.stdout.trim());
if (envProbe.error) console.log(`  ${envProbe.error.code}`);
process.exitCode = failed ? 1 : 0;
