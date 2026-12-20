const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { inspectLocalFiles } = require('./local-files.cjs');

test('availability scan follows the dependency root and finds deep cloud files without reading contents', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'yaylaq-local-test-'));
  try {
    fs.mkdirSync(path.join(root, 'dependencies'));
    fs.symlinkSync('dependencies', path.join(root, 'node_modules'));
    const missing = path.join(root, 'dependencies/next/dist/esm/server/use-cache/tiered-cache-handler.js');
    let invoked = false;
    const result = inspectLocalFiles(root, ['node_modules', 'absent'], { platform: 'darwin', run(command, args, options) {
      invoked = true;
      assert.equal(command, '/usr/bin/find');
      assert.equal(args[0], fs.realpathSync(path.join(root, 'dependencies')));
      assert(!args.includes('-maxdepth'));
      assert(args.includes('+dataless'));
      assert.equal(options.timeout, 8000);
      return { status: 0, stdout: missing + '\n' };
    } });
    assert(invoked);
    assert.equal(result.files.length, 1);
    assert(result.files[0].endsWith('tiered-cache-handler.js'));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('failed, timed-out and truncated inspections never report a healthy filesystem', () => {
  for (const response of [{ status: 1, stdout: '' }, { error: { code: 'ETIMEDOUT' } }, { error: { code: 'ENOBUFS' }, stdout: 'partial\n' }]) {
    const result = inspectLocalFiles(__dirname, ['dev.cjs'], { platform: 'darwin', run: () => response });
    assert(result.error);
  }
});

test('non-macOS environments do not invoke macOS tools', () => {
  assert.deepEqual(inspectLocalFiles(__dirname, ['dev.cjs'], { platform: 'linux', run() { throw new Error('must not run'); } }), { files: [] });
});

test('workspace copy refuses an existing folder and never modifies it', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'yaylaq-copy-test-'));
  try {
    fs.writeFileSync(path.join(root, 'sentinel'), 'unchanged');
    const result = spawnSync(process.execPath, [path.join(__dirname, 'prepare-local-workspace.cjs'), '--copy', root], { encoding: 'utf8', timeout: 5000 });
    assert.equal(result.status, 1);
    assert.equal(fs.readFileSync(path.join(root, 'sentinel'), 'utf8'), 'unchanged');
    assert.deepEqual(fs.readdirSync(root), ['sentinel']);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('workspace copy rejects a destination inside the source before creating it', () => {
  const target = path.join(__dirname, 'must-never-create');
  const result = spawnSync(process.execPath, [path.join(__dirname, 'prepare-local-workspace.cjs'), '--copy', target], { encoding: 'utf8', timeout: 5000 });
  assert.equal(result.status, 1);
  assert(!fs.existsSync(target));
});

test('workspace copy cannot enter the original project through a parent symlink', () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'yaylaq-symlink-test-'));
  const root = path.resolve(__dirname, '..');
  try {
    fs.symlinkSync(root, path.join(temporary, 'alias'));
    const target = path.join(temporary, 'alias', 'must-never-create');
    const result = spawnSync(process.execPath, [path.join(__dirname, 'prepare-local-workspace.cjs'), '--copy', target], { encoding: 'utf8', timeout: 5000 });
    assert.equal(result.status, 1);
    assert(!fs.existsSync(target));
  } finally { fs.rmSync(temporary, { recursive: true, force: true }); }
});

test('each Webpack client receives only its own handshake while builds still broadcast', () => {
  const { targetWebpackHandshake } = require('./webpack-hmr.cjs');
  const received = new Map();
  class HotMiddleware {
    onHMR = (client, hash) => {
      received.set(client, []);
      this.publish({ type: 'sync', hash });
    };
    publishToClient = (client, message) => received.get(client).push(message);
    publish = message => {
      for (const client of received.keys()) this.publishToClient(client, message);
    };
  }
  const Middleware = targetWebpackHandshake(HotMiddleware);
  const middleware = new Middleware();
  middleware.onHMR('first', 'hash-1');
  middleware.onHMR('second', 'hash-2');
  middleware.publish({ type: 'built' });
  assert.deepEqual(received.get('first'), [{ type: 'sync', hash: 'hash-1' }, { type: 'built' }]);
  assert.deepEqual(received.get('second'), [{ type: 'sync', hash: 'hash-2' }, { type: 'built' }]);
});
