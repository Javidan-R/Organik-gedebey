import { createHash, randomUUID } from 'node:crypto';
import type { TransactionSql } from 'postgres';
import { sqlClient } from '@/lib/db';
import { bakuToday, shiftDate } from '@/lib/operations/contracts';
import { applyMovement, budgetAllocation, LedgerError, ratio, safeInteger, summarize } from './accounting';
import { fixed, type Command, type EntryInput, type Kind } from './contracts';

type Tx = TransactionSql;
type EntryRow = {
  id: string; sequence: string; supplier: string; day: string; kind: Kind; product_id: string | null; quantity: string; price: string;
  discount: string; category: string; note: string; photo: string | null; version: number;
  amount: string; cost: string; stock_quantity: string; stock_value: string;
};
type Settings = { budget_percent: number; margin_target: number; idle_days: number };
const pageSize = 50;
const exportLimit = 10_000;

async function settings(tx: Tx) {
  const [row] = await tx<Settings[]>`SELECT budget_percent, margin_target, idle_days FROM retail_settings WHERE id = 1`;
  return row;
}

async function stockAt(tx: Tx, day: string) {
  return tx`SELECT p.*, (p.minimum_quantity * 1000)::bigint::text AS minimum_quantity,
    (coalesce(m.stock_quantity, 0) * 1000)::bigint::text AS quantity,
    (coalesce(m.stock_value, 0) * 100)::bigint::text AS value,
    (round(m.stock_value / nullif(m.stock_quantity, 0), 2) * 100)::bigint::text AS unit_cost,
    m.day::text AS updated_day,
    (SELECT max(s.day)::text FROM retail_entries s WHERE s.product_id = p.id AND s.kind = 'sale' AND s.day <= ${day}) AS last_sale,
    (SELECT min(r.day)::text FROM retail_entries r WHERE r.product_id = p.id AND r.kind IN ('receipt', 'stock') AND r.day <= ${day}) AS first_receipt
    FROM retail_products p LEFT JOIN LATERAL (
      SELECT stock_quantity, stock_value, day FROM retail_entries
      WHERE product_id = p.id AND day <= ${day}
      ORDER BY day DESC, sequence DESC LIMIT 1
    ) m ON true ORDER BY p.name, p.id`;
}

async function report(tx: Tx, from: string, to: string) {
  const stock = await stockAt(tx, to);
  const rows = await tx<{ day: string; revenue: string; discount: string; cogs: string; damage: string; expenses: string; receipts: string }[]>`
    SELECT d.day::date::text AS day,
      (coalesce(sum(e.amount) FILTER (WHERE e.kind = 'sale'), 0) * 100)::bigint::text AS revenue,
      (coalesce(sum(e.discount) FILTER (WHERE e.kind = 'sale'), 0) * 100)::bigint::text AS discount,
      (coalesce(sum(e.cost) FILTER (WHERE e.kind = 'sale'), 0) * 100)::bigint::text AS cogs,
      (coalesce(sum(e.cost) FILTER (WHERE e.kind = 'damage'), 0) * 100)::bigint::text AS damage,
      (coalesce(sum(e.amount) FILTER (WHERE e.kind = 'expense'), 0) * 100)::bigint::text AS expenses,
      (coalesce(sum(e.amount) FILTER (WHERE e.kind = 'receipt'), 0) * 100)::bigint::text AS receipts
    FROM generate_series(${from}::date::timestamp, ${to}::date::timestamp, interval '1 day') d(day)
    LEFT JOIN retail_entries e ON e.day = d.day::date GROUP BY d.day ORDER BY d.day`;
  const sum = (key: Exclude<keyof typeof rows[number], 'day'>) => safeInteger(rows.reduce((total, row) => total + BigInt(row[key]), 0n));
  const summary = summarize({ revenue: sum('revenue'), cogs: sum('cogs'), damage: sum('damage'), expenses: sum('expenses'),
    stockValue: safeInteger(stock.reduce((sum, row) => sum + BigInt(row.value), 0n)) });
  const receipts = sum('receipts');
  const discount = sum('discount');
  const daily = rows.map(row => {
    const revenue = safeInteger(row.revenue);
    return { day: row.day, revenue, expenses: safeInteger(row.expenses), margin: ratio(revenue - safeInteger(row.cogs), revenue) };
  });
  return { stock, daily, summary: { ...summary, grossSales: safeInteger(BigInt(summary.revenue) + BigInt(discount)), discount,
    receipts, damageRatio: ratio(summary.damage, receipts) } };
}

async function monthNet(tx: Tx, day: string) {
  const [row] = await tx`SELECT (coalesce(sum(CASE kind WHEN 'sale' THEN amount - cost
    WHEN 'expense' THEN -amount WHEN 'damage' THEN -cost ELSE 0 END), 0) * 100)::bigint::text AS net
    FROM retail_entries WHERE day BETWEEN ${day.slice(0, 7) + '-01'} AND ${day}`;
  return safeInteger(row.net);
}

export function readLedger(from: string, to: string, kind: Kind | null, page: number, search: string, today = bakuToday(), exportAll = false) {
  return sqlClient.begin('isolation level repeatable read read only', async tx => {
    const config = await settings(tx);
    const reportData = await report(tx, from, to);
    const products = to === today ? reportData.stock : await stockAt(tx, today);
    const monthlyNet = await monthNet(tx, to);
    const matches = tx`e.day BETWEEN ${from} AND ${to}
      AND (${kind}::text IS NULL OR e.kind = ${kind})
      AND (${search} = '' OR strpos(lower(coalesce(p.name, '') || ' ' || e.note || ' ' || e.category || ' ' || e.supplier), lower(${search})) > 0)`;
    const entries = await tx`SELECT e.id, e.day::text, e.kind, (e.quantity * 1000)::bigint::text AS quantity,
        (e.price * 100)::bigint::text AS price, (e.discount * 100)::bigint::text AS discount,
        e.category, e.supplier, e.note, e.product_id, e.version, (e.amount * 100)::bigint::text AS amount,
        (e.cost * 100)::bigint::text AS cost, e.photo IS NOT NULL AS has_photo,
        p.name AS product_name, p.category AS product_category, p.unit
        FROM retail_entries e LEFT JOIN retail_products p ON p.id = e.product_id WHERE ${matches}
        ORDER BY e.day DESC, e.sequence DESC
        LIMIT ${exportAll ? exportLimit + 1 : pageSize + 1} OFFSET ${exportAll ? 0 : (page - 1) * pageSize}`;
    if (exportAll && entries.length > exportLimit) {
      throw new LedgerError('İxrac həddi 10 000 qeyddir. Tarix aralığını daraldın.');
    }
    const breakdown = await tx`SELECT e.kind, e.category, e.product_id, p.name, p.unit,
        (sum(e.quantity) * 1000)::bigint::text AS quantity,
        (sum(CASE WHEN e.kind = 'damage' THEN e.cost ELSE e.amount END) * 100)::bigint::text AS value
      FROM retail_entries e LEFT JOIN retail_products p ON p.id = e.product_id
      WHERE e.day BETWEEN ${from} AND ${to}
      GROUP BY e.kind, e.category, e.product_id, p.name, p.unit`;
    const [closed] = await tx`SELECT day::text FROM retail_day_closes ORDER BY day DESC LIMIT 1`;
    const [snapshot] = await tx`SELECT snapshot FROM retail_day_closes WHERE day = ${to} AND day = ${from}`;
    return { ...reportData, products, breakdown, monthlyNet, entries: exportAll ? entries : entries.slice(0, pageSize), hasMore: !exportAll && entries.length > pageSize, config,
      idleSince: shiftDate(to, -config.idle_days), lockedThrough: closed?.day ?? null, snapshot: snapshot?.snapshot ?? null, today };
  });
}

export function readCostBasis(productId: string, day: string, entryId?: string) {
  return sqlClient.begin('isolation level repeatable read read only', async tx => {
    const entry = entryId ? await findEntry(tx, entryId) : null;
    const sequence = entry?.sequence ?? null;
    const from = entry?.product_id === productId && entry.day < day ? entry.day : day;
    const [initial] = await tx`SELECT (stock_quantity * 1000)::bigint::text AS quantity, (stock_value * 100)::bigint::text AS value
      FROM retail_entries WHERE product_id = ${productId} AND day < ${from}
      ORDER BY day DESC, sequence DESC LIMIT 1`;
    const movements = await tx<EntryRow[]>`SELECT kind, (quantity * 1000)::bigint::text AS quantity,
      (price * 100)::bigint::text AS price, (discount * 100)::bigint::text AS discount
      FROM retail_entries WHERE product_id = ${productId} AND day >= ${from}
      AND (day < ${day} OR (day = ${day} AND (${sequence}::bigint IS NULL OR sequence < ${sequence}::bigint)))
      AND (${entryId ?? null}::uuid IS NULL OR id <> ${entryId ?? null}::uuid)
      ORDER BY day, sequence`;
    let stock = { quantity: BigInt(initial?.quantity ?? 0), value: BigInt(initial?.value ?? 0) };
    for (const row of movements) stock = applyMovement({
      kind: row.kind, quantity: BigInt(row.quantity), price: BigInt(row.price), discount: BigInt(row.discount),
    }, stock);
    return { quantity: String(stock.quantity), value: String(stock.value) };
  });
}

async function audit(tx: Tx, actor: string, action: string, target: string, before: object | null, after: object | null, reason: string | null = null) {
  // Audit rows describe the change while the entry stores the image itself.
  await tx`INSERT INTO retail_audit (actor, action, target, before_state, after_state, reason)
    VALUES (${actor}, ${action}, ${target}, ${JSON.stringify(before)}::text::jsonb, ${JSON.stringify(after)}::text::jsonb, ${reason})`;
}

function auditEntry(row: EntryRow) {
  const { photo, ...metadata } = row;
  return { ...metadata, photoHash: photo && createHash('sha256').update(photo).digest('hex') };
}

function verifyPhoto(photo: string) {
  const [header, content] = photo.split(',');
  const bytes = Buffer.from(content, 'base64');
  const valid = header === 'data:image/jpeg;base64' ? bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
    : header === 'data:image/png;base64' ? bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
    : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (!valid || bytes.length > 1_048_576) throw new LedgerError('Şəkil düzgün formatda olmalı və 1 MB-dan böyük olmamalıdır.');
}

function movementFields(entry: EntryInput) {
  const isGeneralReceipt = entry.kind === 'receipt' && entry.general === true;
  const quantity = entry.kind === 'expense' || isGeneralReceipt ? 0n : fixed((entry as { quantity: string }).quantity, 3);
  const price = 'price' in entry ? fixed(entry.price, 2) : 0n;
  const discount = entry.kind === 'sale' ? fixed(entry.discount, 2) : 0n;
  const photo = entry.kind === 'damage' ? entry.photo ?? null : null;
  if (!isGeneralReceipt && entry.kind !== 'expense' && entry.kind !== 'stock' && quantity === 0n) throw new LedgerError('Miqdar sıfırdan böyük olmalıdır.');
  if ((entry.kind === 'expense' || isGeneralReceipt) && price === 0n) throw new LedgerError('Məbləğ sıfırdan böyük olmalıdır.');
  if (photo) verifyPhoto(photo);
  return {
    quantity: decimal(quantity, 3), price: decimal(price, 2), discount: decimal(discount, 2), photo,
    supplier: entry.kind === 'receipt' ? entry.supplier : '',
    product_id: isGeneralReceipt ? null : ('productId' in entry ? entry.productId ?? null : null),
    category: 'category' in entry ? entry.category : '',
    day: entry.day, kind: entry.kind, note: entry.note,
  };
}

function decimal(value: bigint, scale: number) {
  const digits = String(value).padStart(scale + 1, '0');
  return digits.slice(0, -scale) + '.' + digits.slice(-scale);
}

async function replayProduct(tx: Tx, productId: string, from: string) {
  const [initial] = await tx<EntryRow[]>`SELECT (stock_quantity * 1000)::bigint::text AS stock_quantity, (stock_value * 100)::bigint::text AS stock_value FROM retail_entries
    WHERE product_id = ${productId} AND day < ${from} ORDER BY day DESC, sequence DESC LIMIT 1`;
  const entries = await tx<EntryRow[]>`SELECT id, kind, (quantity * 1000)::bigint::text AS quantity, (price * 100)::bigint::text AS price, (discount * 100)::bigint::text AS discount FROM retail_entries
    WHERE product_id = ${productId} AND day >= ${from} ORDER BY day, sequence`;
  let stock = { quantity: BigInt(initial?.stock_quantity ?? 0), value: BigInt(initial?.stock_value ?? 0) };
  for (const row of entries) {
    const next = applyMovement({
      kind: row.kind, quantity: BigInt(row.quantity), price: BigInt(row.price), discount: BigInt(row.discount),
    }, stock);
    await tx`UPDATE retail_entries SET amount = ${decimal(next.amount, 2)}, cost = ${decimal(next.cost, 2)},
      stock_quantity = ${decimal(next.quantity, 3)}, stock_value = ${decimal(next.value, 2)} WHERE id = ${row.id}`;
    stock = next;
  }
}

async function findEntry(tx: Tx, id: string) {
  const [row] = await tx<EntryRow[]>`SELECT *, day::text, (quantity * 1000)::bigint::text AS quantity, (price * 100)::bigint::text AS price, (discount * 100)::bigint::text AS discount,
     (amount * 100)::bigint::text AS amount, (cost * 100)::bigint::text AS cost, (stock_quantity * 1000)::bigint::text AS stock_quantity, (stock_value * 100)::bigint::text AS stock_value FROM retail_entries WHERE id = ${id}`;
  return row;
}

export function writeLedger(command: Command, actor: string, today = bakuToday()) {
  return sqlClient.begin(async tx => {
    // Hold the same lock for writes and closing so a close cannot race a stock movement.
    await tx`SELECT pg_advisory_xact_lock(79300401)`;
    const payloadHash = createHash('sha256').update(JSON.stringify(command)).digest('hex');
    const [existing] = await tx`SELECT actor, payload_hash FROM retail_requests WHERE id = ${command.requestId}`;
    if (existing) {
      if (existing.actor !== actor || existing.payload_hash !== payloadHash) throw new LedgerError('Sorğu identifikatoru artıq istifadə edilib.');
      return;
    }
    const [closed] = await tx`SELECT max(day)::text AS day FROM retail_day_closes`;
    const checkDay = (day: string) => {
      if (closed.day && day <= closed.day) throw new LedgerError('Bu tarix bağlanıb.');
      if (day > today) throw new LedgerError('Gələcək tarix seçilə bilməz.');
    };
    switch (command.action) {
      case 'product': {
        const id = randomUUID();
        if (command.unit === 'ədəd' && fixed(command.minimum, 3) % 1000n !== 0n) throw new LedgerError('Ədəd tam ədəd olmalıdır.');
        const values = { id, name: command.name, unit: command.unit, category: command.category, minimum_quantity: decimal(fixed(command.minimum, 3), 3) };
        await tx`INSERT INTO retail_products ${tx(values)}`;
        await audit(tx, actor, command.action, id, null, values);
        break;
      }
      case 'settings': {
        const before = await settings(tx);
        const after = { budget_percent: command.budgetPercent, margin_target: command.marginTarget, idle_days: command.idleDays };
        await tx`UPDATE retail_settings SET ${tx(after)} WHERE id = 1`;
        await audit(tx, actor, command.action, '1', before, after, command.reason);
        break;
      }
      case 'close': {
        checkDay(command.day);
        const config = await settings(tx);
        const { summary, stock } = await report(tx, command.day, command.day);
        const snapshot = { summary, config, stock, ...budgetAllocation(await monthNet(tx, command.day), config.budget_percent) };
        await tx`INSERT INTO retail_day_closes (day, snapshot, actor) VALUES (${command.day}, ${JSON.stringify(snapshot)}::text::jsonb, ${actor})`;
        await audit(tx, actor, command.action, command.day, null, { summary, config }, command.reason);
        break;
      }
      case 'add':
      case 'edit':
      case 'delete': {
        const id = command.action === 'add' ? command.requestId : command.id;
        const before = command.action === 'add' ? null : await findEntry(tx, id);
        if (command.action !== 'add') {
          if (!before || before.version !== command.version) throw new LedgerError('Qeyd dəyişib. Səhifəni yeniləyin.');
          checkDay(before.day);
        }
        const entry = command.action === 'delete' ? null : command.entry;
        if (entry) {
          checkDay(entry.day);
          if (before && before.kind !== entry.kind) throw new LedgerError('Əməliyyatın növü dəyişdirilə bilməz.');
          const values = movementFields(entry);
          if (values.product_id) {
            const [product] = await tx`SELECT unit FROM retail_products WHERE id = ${values.product_id}`;
            if (!product) throw new LedgerError('Məhsul tapılmadı.');
            if (product.unit === 'ədəd' && fixed(values.quantity, 3) % 1000n !== 0n) throw new LedgerError('Ədəd tam ədəd olmalıdır.');
          }
          if (before) {
            if (entry.kind === 'damage' && entry.photo === undefined) values.photo = before.photo;
            await tx`UPDATE retail_entries SET ${tx(values)}, version = version + 1 WHERE id = ${id}`;
          } else {
            await tx`INSERT INTO retail_entries ${tx({ id, ...values })}`;
          }
          if (entry.kind === 'expense' || (entry.kind === 'receipt' && entry.general === true)) {
            await tx`UPDATE retail_entries SET amount = ${values.price} WHERE id = ${id}`;
          }
        } else {
          await tx`DELETE FROM retail_entries WHERE id = ${id}`;
        }
        const productDays = new Map<string, string>();
        if (before?.product_id) productDays.set(before.product_id, before.day);
        if (entry && 'productId' in entry && entry.productId && (!productDays.has(entry.productId) || entry.day < productDays.get(entry.productId)!)) {
          productDays.set(entry.productId, entry.day);
        }
        for (const [productId, from] of productDays) await replayProduct(tx, productId, from);
        const after = entry ? await findEntry(tx, id) : null;
        await audit(tx, actor, command.action, id, before ? auditEntry(before) : null, after ? auditEntry(after) : null, 'reason' in command ? command.reason : null);
        break;
      }
    }
    await tx`INSERT INTO retail_requests (id, actor, payload_hash) VALUES (${command.requestId}, ${actor}, ${payloadHash})`;
  });
}

export async function auditHistory() {
  return sqlClient`SELECT id::text, actor, action, target, before_state, after_state, reason, created_at FROM retail_audit ORDER BY id DESC LIMIT 100`;
}

export function downloadBackup() {
  return sqlClient.begin('isolation level repeatable read read only', async tx => {
    const [backup] = await tx`SELECT json_build_object(
      'version', 1, 'createdAt', now(),
      'products', (SELECT coalesce(json_agg(p), '[]') FROM retail_products p),
      'entries', (SELECT coalesce(json_agg(e ORDER BY sequence), '[]') FROM retail_entries e),
      'settings', (SELECT row_to_json(s) FROM retail_settings s WHERE id = 1),
      'closes', (SELECT coalesce(json_agg(c), '[]') FROM retail_day_closes c),
      'audit', (SELECT coalesce(json_agg(a ORDER BY id), '[]') FROM retail_audit a),
      'requests', (SELECT coalesce(json_agg(r), '[]') FROM retail_requests r)
    )::text AS data`;
    return backup.data as string;
  });
}

export async function readPhoto(id: string) {
  const [row] = await sqlClient`SELECT photo FROM retail_entries WHERE id = ${id}`;
  return row?.photo as string | undefined;
}
