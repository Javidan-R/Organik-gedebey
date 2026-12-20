// Metadata-only inspection: never read cloud placeholders or environment values.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function inspectLocalFiles(root, entries, { platform = process.platform, run = spawnSync, timeout = 8000 } = {}) {
  if (platform !== 'darwin') return { files: [] };
  const targets = [...new Set(entries.map(entry => path.join(root, entry))
    .filter(entry => fs.existsSync(entry)).map(entry => fs.realpathSync(entry)))];
  if (!targets.length) return { files: [] };
  const result = run('/usr/bin/find', [...targets, '-type', 'f', '-flags', '+dataless', '-print'], {
    encoding: 'utf8', timeout, maxBuffer: 32 * 1024 * 1024,
  });
  if (result.error || result.status !== 0) return { files: [], error: result.error?.code || 'FILESYSTEM_CHECK_FAILED' };
  return { files: (result.stdout || '').split('\n').filter(Boolean).map(file => path.relative(root, file)) };
}

module.exports = { inspectLocalFiles };
