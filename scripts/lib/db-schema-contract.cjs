const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function collectSchemaColumns(directory) {
  const tables = new Map();
  for (const name of fs.readdirSync(directory)) {
    if (!name.endsWith('.ts')) continue;
    const file = path.join(directory, name);
    const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    function visit(node) {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'pgTable') {
        const [tableName, definitions] = node.arguments;
        if (tableName && definitions && ts.isStringLiteralLike(tableName) && ts.isObjectLiteralExpression(definitions)) {
          const columns = new Set();
          for (const definition of definitions.properties) {
            if (!ts.isPropertyAssignment(definition)) continue;
            let call = definition.initializer;
            while (ts.isCallExpression(call) && ts.isPropertyAccessExpression(call.expression)) {
              call = call.expression.expression;
            }
            if (!ts.isCallExpression(call)) continue;
            const [column] = call.arguments;
            if (column && ts.isStringLiteralLike(column)) columns.add(column.text);
          }
          tables.set(tableName.text, columns);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  return tables;
}

function compareSchemaColumns(expected, actualRows) {
  const actual = new Map();
  for (const { table_name: table, column_name: column } of actualRows) {
    if (!actual.has(table)) actual.set(table, new Set());
    actual.get(table).add(column);
  }

  const missingTables = [];
  const missingColumns = [];
  let columnCount = 0;
  for (const [table, columns] of expected) {
    columnCount += columns.size;
    const existing = actual.get(table);
    if (!existing) {
      missingTables.push(table);
      continue;
    }
    for (const column of columns) if (!existing.has(column)) missingColumns.push(`${table}.${column}`);
  }
  return { tableCount: expected.size, columnCount, missingTables, missingColumns };
}

module.exports = { collectSchemaColumns, compareSchemaColumns };
