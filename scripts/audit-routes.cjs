const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = process.cwd();
const src = path.join(root, 'src');
const app = path.join(src, 'app');
const publicRoot = path.join(root, 'public');
const sourceExtension = /\.[cm]?[jt]sx?$/;
const httpMethods = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) return walk(target);
    return entry.isFile() ? [target] : [];
  });
}

function routeFor(file) {
  const segments = path.relative(app, path.dirname(file)).split(path.sep)
    .filter(segment => segment && !segment.startsWith('@') && !/^\([^)]*\)$/.test(segment));
  if (segments.some(segment => segment.startsWith('_') || /^\([^)]*\)/.test(segment))) return null;
  return '/' + segments.join('/');
}

function matchesRoute(pattern, target) {
  const segments = value => value.split('/').filter(Boolean);
  const expected = segments(pattern);
  const actual = segments(target);
  for (const [index, segment] of expected.entries()) {
    if (/^\[\[\.\.\..+\]\]$/.test(segment)) return true;
    if (/^\[\.\.\..+\]$/.test(segment)) return index < actual.length;
    if (actual[index] === undefined) return false;
    if (!/^\[.+\]$/.test(segment) && segment !== actual[index]) return false;
  }
  return expected.length === actual.length;
}

function staticText(node, checker, seen = new Set()) {
  if (!node || seen.has(node) || seen.size >= 20) return undefined;
  const next = new Set(seen).add(node);
  const resolve = child => staticText(child, checker, next);
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isIdentifier(node)) {
    const declaration = checker?.getSymbolAtLocation(node)?.valueDeclaration;
    if (declaration && ts.isVariableDeclaration(declaration) && declaration.parent.flags & ts.NodeFlags.Const) {
      return resolve(declaration.initializer);
    }
  }
  if (ts.isTemplateExpression(node)) {
    const template = node.head.text + node.templateSpans.map(span =>
      (resolve(span.expression) ?? '__dynamic__') + span.literal.text,
    ).join('');
    if (!template.startsWith('/')) return undefined;
    const pathname = template.split(/[?#]/, 1)[0];
    if (!pathname.split('/').some(segment => segment.includes('__dynamic__') && segment !== '__dynamic__')) return template;
  }
  if (ts.isJsxExpression(node) || ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) {
    return resolve(node.expression);
  }
  if (ts.isNewExpression(node) && node.expression.getText() === 'URL') return resolve(node.arguments?.[0]);
  return undefined;
}

function exportedHttpMethods(tree) {
  const methods = new Set();
  const add = name => { if (httpMethods.has(name)) methods.add(name); };
  for (const statement of tree.statements) {
    if (ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      statement.exportClause.elements.forEach(element => add(element.name.text));
    } else if (statement.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword)) {
      if (ts.isFunctionDeclaration(statement)) add(statement.name?.text);
      if (ts.isVariableStatement(statement)) statement.declarationList.declarations.forEach(declaration => add(declaration.name.getText()));
    }
  }
  if (methods.has('GET')) methods.add('HEAD');
  methods.add('OPTIONS');
  return methods;
}

function readMethod(options, defaultMethod, checker) {
  if (!options) return defaultMethod;
  if (!ts.isObjectLiteralExpression(options)) return undefined;
  const fields = options.properties;
  for (let index = fields.length - 1; index >= 0; index--) {
    const field = fields[index];
    if (ts.isSpreadAssignment(field)) return undefined;
    if (ts.isPropertyAssignment(field) && field.name.getText().replace(/^['"]|['"]$/g, '') === 'method') {
      return staticText(field.initializer, checker)?.toUpperCase();
    }
  }
  return defaultMethod;
}

function audit({ files, assets, load }) {
  const routes = [];
  const trees = [];
  for (const file of files) {
    const tree = load(file);
    trees.push([file, tree]);
    const kind = path.basename(file).match(/^(page|route)\.[jt]sx?$/)?.[1];
    const pathname = kind && file.startsWith(app + path.sep) && routeFor(file);
    if (pathname) routes.push({ kind, pathname, file, methods: kind === 'route' ? exportedHttpMethods(tree) : undefined });
  }

  for (const file of files) {
    if (path.dirname(file) !== app) continue;
    const name = path.basename(file);
    if (/^(robots|sitemap|manifest)\.[jt]s$/.test(name)) {
      const metadataPaths = { robots: '/robots.txt', sitemap: '/sitemap.xml', manifest: '/manifest.webmanifest' };
      routes.push({ kind: 'route', pathname: metadataPaths[name.split('.')[0]], file, methods: new Set(['GET', 'HEAD']) });
    }
  }

  // Bind local constants to their declarations while respecting lexical shadowing.
  const sources = new Map(trees);
  const options = { allowJs: true, noResolve: true, noLib: true, jsx: ts.JsxEmit.Preserve };
  const host = ts.createCompilerHost(options);
  const checker = ts.createProgram({
    rootNames: files, options,
    host: { ...host, getSourceFile: file => sources.get(file), fileExists: file => sources.has(file) },
  }).getTypeChecker();
  const diagnostics = [];
  const dynamic = [];
  let checked = 0;
  let parameterized = 0;
  const check = (file, tree, node, expression, kind, method) => {
    if (!expression) return;
    const position = tree.getLineAndCharacterOfPosition(node.getStart(tree));
    const location = path.relative(root, file) + ':' + (position.line + 1);
    const target = staticText(expression, checker);
    if (target === undefined) {
      const example = expression.getText(tree).slice(0, 120);
      dynamic.push({ location, kind, example });
      return;
    }
    if (!target.startsWith('/') || target.startsWith('//')) return;
    const pathname = new URL(target, 'http://audit.local').pathname.replace(/\/$/, '') || '/';
    if (pathname.startsWith('/_next/') || assets.has(pathname)) return;
    checked++;
    if (pathname.includes('__dynamic__')) parameterized++;
    const candidates = routes.filter(route => matchesRoute(route.pathname, pathname));
    const literal = candidates.filter(route => route.pathname === pathname);
    const matching = literal.length ? literal : candidates;
    if (!matching.length) diagnostics.push({ location, target, issue: 'Marşrut və ya public fayl tapılmadı' });
    else if (method && !matching.some(route => route.methods?.has(method) || (route.kind === 'page' && method === 'GET'))) {
      diagnostics.push({ location, target, issue: method + ' handler tapılmadı' });
    }
  };

  for (const [file, tree] of trees) {
    function visit(node) {
      if (ts.isJsxAttribute(node) && node.name.getText(tree) === 'href') {
        check(file, tree, node, node.initializer, 'href');
      } else if (ts.isCallExpression(node)) {
        const call = node.expression.getText(tree);
        if (['fetch', 'requestJson', 'adminFetch', 'adminRequest', 'navigator.sendBeacon'].includes(call)) {
          check(file, tree, node, node.arguments[0], call, call === 'navigator.sendBeacon' ? 'POST' : readMethod(node.arguments[1], 'GET', checker));
        } else if (['redirect', 'permanentRedirect', 'router.push', 'router.replace', 'router.prefetch', 'window.open', 'location.assign', 'window.location.assign'].includes(call)) {
          check(file, tree, node, node.arguments[0], call);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(tree);
  }

  return {
    pages: routes.filter(route => route.kind === 'page').length,
    handlers: routes.filter(route => route.kind === 'route').length,
    checked,
    parameterized,
    diagnostics,
    dynamic,
  };
}

if (require.main === module) {
  const report = audit({
    files: walk(src).filter(file => sourceExtension.test(file) && !file.includes(path.sep + '__tests__' + path.sep)),
    assets: new Set(walk(publicRoot).map(file => '/' + path.relative(publicRoot, file).split(path.sep).join('/'))),
    load: file => ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true),
  });
  if (process.argv.includes('--json')) console.log(JSON.stringify(report, null, 2));
  else {
    console.log(`Pages ${report.pages} | Route handlers ${report.handlers} | Targets checked ${report.checked} (${report.parameterized} parameterized) | Unresolved expressions ${report.dynamic.length}`);
    for (const item of report.diagnostics) console.log(`${item.location} ${item.target} — ${item.issue}`);
  }
  if (report.diagnostics.length) process.exitCode = 1;
}

module.exports = { audit, matchesRoute, routeFor, walk };
