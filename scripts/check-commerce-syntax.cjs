// Parse and transpile the TypeScript/TSX sources without loading application secrets or services.
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const deps = process.env.COMMERCE_TEST_MODULES
  ? createRequire(path.join(process.env.COMMERCE_TEST_MODULES, '../package.json')) : require;
const ts = deps('typescript');
let files = 0, errors = 0;
function visit(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) { visit(filename); continue; }
    if (!/\.(ts|tsx)$/.test(filename) || filename.endsWith('.d.ts')) continue;
    files++;
    const result = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { fileName: filename, reportDiagnostics: true,
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX } });
    for (const diagnostic of result.diagnostics ?? []) {
      if (diagnostic.category !== ts.DiagnosticCategory.Error) continue;
      errors++;
      console.error(filename, ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
    }
  }
}
visit('src');
console.log(`${files} source files; ${errors} syntax errors`);
process.exitCode = errors ? 1 : 0;
