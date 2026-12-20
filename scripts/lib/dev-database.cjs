const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

function loadDevelopmentEnvironment() {
  const inherited = new Set(Object.keys(process.env));
  for (const file of ['.env', '.env.development', '.env.local', '.env.development.local']) {
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (match && !inherited.has(match[1])) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
    }
  }
}
function databaseClient() {
  loadDevelopmentEnvironment();
  if (!process.env.DATABASE_URL) throw Object.assign(new Error('DATABASE_URL is not configured'), { code: 'DATABASE_URL_MISSING' });
  const dependencies = process.env.TEST_MODULES ? createRequire(path.join(process.env.TEST_MODULES, '../package.json')) : require;
  const postgres = dependencies('postgres');
  const url = new URL(process.env.DATABASE_URL);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw Object.assign(new Error('Invalid database protocol'), { code: 'DATABASE_URL_INVALID' });
  url.searchParams.delete('channel_binding');
  url.searchParams.delete('sslmode');
  const remote = !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  return postgres(url.toString(), { max: 1, prepare: false, ssl: remote ? 'verify-full' : false,
    connect_timeout: 8, idle_timeout: 2, connection: { application_name: 'yaylaq-admin-diagnostic', statement_timeout: 10000 } });
}
function databaseErrorCode(error) {
  for (let current = error, depth = 0; current && depth < 6; current = current.cause, depth++) if (current.code) return current.code;
  return 'DATABASE_UNAVAILABLE';
}
module.exports = { databaseClient, databaseErrorCode, loadDevelopmentEnvironment };
