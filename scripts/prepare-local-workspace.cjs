// Makes a separate runnable copy. Never deletes or overwrites the original.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { inspectLocalFiles } = require('./local-files.cjs');
const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
if (args.length !== 2 || args[0] !== '--copy') {
  console.log('iCloud-dan kənarda ayrıca lokal iş qovluğu yaradın:');
  console.log('  node scripts/prepare-local-workspace.cjs --copy "$HOME/Developer/Yaylaq"');
  console.log('Kod, .env və Git məlumatları kopyalanır; node_modules və Next keşləri kopyalanmır.');
  console.log('Sonra yeni qovluqda npm ci və npm run dev işlədin.');
  process.exit(args.length ? 1 : 0);
}
const target = path.resolve(args[1]);
function inside(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}
if (inside(root, target) || inside(target, root) || fs.existsSync(target)) {
  console.error('Yeni, mövcud olmayan və orijinal layihədən ayrı qovluq seçin.');
  process.exit(1);
}
// Resolve existing parent symlinks before creating anything.
let parent = path.dirname(target);
while (!fs.existsSync(parent)) parent = path.dirname(parent);
const resolvedTarget = path.resolve(fs.realpathSync(parent), path.relative(parent, target));
const home = fs.realpathSync(os.homedir());
if ([root, path.join(home, 'Desktop'), path.join(home, 'Documents'), path.join(home, 'Library', 'Mobile Documents'), path.join(home, 'Library', 'CloudStorage')].some(folder => inside(folder, resolvedTarget))) {
  console.error('Hədəf iCloud/Desktop/Documents və ya orijinal layihənin daxilində ola bilməz.');
  process.exit(1);
}
const excluded = name => name.startsWith('node_modules') || name.startsWith('.next') || name === '.DS_Store' || name === 'tsconfig.tsbuildinfo' || name.endsWith('.log');
const entries = fs.readdirSync(root).filter(name => !excluded(name));
const local = inspectLocalFiles(root, entries);
// Transient Git locks belong to their original process, never to a new copy.
local.files = local.files.filter(file => !/^\.git\/.*\.lock$/.test(file));
if (local.error || local.files.length) {
  console.error(local.error ? `Fayl sistemi yoxlanmadı: ${local.error}` : `${local.files.length} layihə faylı hələ iCloud-dadır.`);
  for (const file of local.files.slice(0, 5)) console.error(`  ${file}`);
  console.error('Finder-də “Keep Downloaded” seçin. Endirmə tamamlandıqdan sonra əmri təkrarlayın.');
  process.exit(1);
}
fs.mkdirSync(target, { recursive: true, mode: 0o700 });
const result = spawnSync('/usr/bin/rsync', ['-a', '--exclude=node_modules*', '--exclude=.next*', '--exclude=/.git/*.lock', '--exclude=.DS_Store', '--exclude=tsconfig.tsbuildinfo', '--exclude=*.log', root + '/', target + '/'], { stdio: 'inherit', timeout: 120000 });
if (result.error || result.status !== 0) {
  console.error('Kopyalama tamamlanmadı. Orijinal layihə dəyişməyib; yarımçıq hədəfi yoxlayın.');
  process.exit(1);
}
console.log(`Lokal nüsxə hazırdır: ${target}`);
console.log('Bu qovluqda npm ci, sonra npm run dev işlədin.');
