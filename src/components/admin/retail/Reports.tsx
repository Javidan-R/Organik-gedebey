'use client';

import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { budgetAllocation } from '@/lib/retail/accounting';
import { expenseCategories } from '@/lib/retail/contracts';
import type { Send } from './EntryEditor';
import { formatMoney, formatPercent, formatQuantity, type Ledger, type Stock } from './types';

export type MetricTone = 'good' | 'bad' | 'warn' | 'neutral';
export function Metrics({ items }: { items: [string, string, MetricTone?][] }) {
  return <dl className="retail-metrics">{items.map(([label, value, tone]) =>
    <div key={label} className={tone ? `tone-${tone}` : undefined}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

export function Summary({ data }: { data: Ledger }) {
  const s = data.summary;
  const netTone: MetricTone = s.net < 0 ? 'bad' : s.net > 0 ? 'good' : 'neutral';
  const marginTone: MetricTone = s.margin !== null && s.margin < data.config.margin_target ? 'warn' : 'neutral';
  return <Metrics items={[
    ['Ümumi satış (alver)', formatMoney(s.grossSales)], ['Endirim', formatMoney(s.discount)],
    ['Xalis satış', formatMoney(s.revenue)], ['Satılan malın mayası (COGS)', formatMoney(s.cogs)],
    ['Brüt mənfəət', formatMoney(s.gross), s.gross < 0 ? 'bad' : 'good'],
    ['Brüt marja', formatPercent(s.margin), marginTone],
    ['Xarab itkisi', formatMoney(s.damage), s.damage > 0 ? 'warn' : 'neutral'],
    ['Ümumi xərc', formatMoney(s.expenses)],
    ['Xalis mənfəət (xeyir)', formatMoney(s.net), netTone],
    ['Xərc / satış', formatPercent(s.expenseRatio), s.expenseRatio !== null && s.expenseRatio > 40 ? 'warn' : 'neutral'],
    ['Mənfəət / satış', formatPercent(s.profitRatio), s.profitRatio !== null && s.profitRatio < 0 ? 'bad' : 'neutral'],
    ['Dövr sonu stok dəyəri', formatMoney(s.stockValue)],
  ]} />;
}

export function idleStock(data: Ledger) {
  return data.stock.filter(product => {
    const lastActivity = product.last_sale ?? product.first_receipt;
    return BigInt(product.quantity) > 0n && lastActivity && lastActivity <= data.idleSince;
  });
}

export function StockTable({ items }: { items: Stock[] }) {
  if (!items.length) return <p>Bu tarixə stok qeydi yoxdur.</p>;
  return <div className="retail-table-wrap"><table><thead><tr>
    <th scope="col">Məhsul</th><th scope="col">Kateqoriya</th><th scope="col">Miqdar</th>
    <th scope="col">Vahid maya</th><th scope="col">Stok dəyəri</th><th scope="col">Son yenilənmə</th><th scope="col">Son satış</th>
  </tr></thead><tbody>{items.map(product => <tr key={product.id}>
    <th scope="row" data-label="Məhsul">{product.name}</th><td data-label="Kateqoriya">{product.category}</td><td data-label="Miqdar">{formatQuantity(product.quantity)} {product.unit}</td>
    <td data-label="Vahid maya">{product.unit_cost === null ? '—' : formatMoney(product.unit_cost)}</td><td data-label="Stok dəyəri">{formatMoney(product.value)}</td>
    <td data-label="Son yenilənmə">{product.updated_day ?? '—'}</td><td data-label="Son satış">{product.last_sale ?? '—'}</td>
  </tr>)}</tbody></table></div>;
}

export function Budget({ data, to, send }: { data: Ledger; to: string; send: Send }) {
  const [draftPercent, setDraftPercent] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const percent = draftPercent ?? data.config.budget_percent;
  const { budget, reserve } = budgetAllocation(data.monthlyNet, percent);
  return <>
    <p>{to.slice(0, 7)} ayının əvvəlindən {to} tarixinə qədər</p>
    <Metrics items={[
      ['Aylıq xalis mənfəət', formatMoney(data.monthlyNet)], ['Yeni mal alma büdcəsi', formatMoney(budget)],
      ['Ehtiyat / digər', formatMoney(reserve)],
    ]} />
    {data.monthlyNet < 0 && <p role="status" className="retail-error">Zərərdəsən, xərcləri azalt və ya qiyməti artır.</p>}
    <form className="retail-budget-form" onSubmit={async event => {
      event.preventDefault();
      setSaving(true);
      setStatus('');
      try {
        const reason = window.prompt('Büdcə faizi dəyişəcək. Dəyişiklik səbəbini yazın.')?.trim();
        if (!reason) return;
        await send({ action: 'settings', reason, budgetPercent: percent, marginTarget: data.config.margin_target, idleDays: data.config.idle_days });
        setStatus('Büdcə faizi saxlandı.');
      } catch (error) {
        setStatus(error instanceof Error ? error.message : 'Faiz saxlanmadı.');
      } finally {
        setSaving(false);
      }
    }}>
      <label>Yeni mal üçün pay · {percent}%<input type="range" min="0" max="100" value={percent}
        disabled={saving} onChange={event => setDraftPercent(event.target.valueAsNumber)} /></label>
      <button className="retail-secondary" disabled={saving || percent === data.config.budget_percent}>Faizi saxla</button>
      <span role="status">{status}</span>
    </form>
    <h3>{data.config.idle_days} gündür satılmayan stok</h3>
    <StockTable items={idleStock(data)} />
  </>;
}

export function Alerts({ data, to, send }: { data: Ledger; to: string; send: Send }) {
  const [status, setStatus] = useState('');
  const [closing, setClosing] = useState(false);
  const s = data.summary;
  const idle = idleStock(data);
  const locked = Boolean(data.lockedThrough && to <= data.lockedThrough);
  const alerts: { message: string; severity: 'critical' | 'warning' | 'info' }[] = [
    s.margin !== null && BigInt(s.gross) * 100n < BigInt(s.revenue) * BigInt(data.config.margin_target) && { message: `Marja ${data.config.margin_target}%-dən aşağıdır (${formatPercent(s.margin)}).`, severity: 'warning' as const },
    s.receipts > 0 && BigInt(s.damage) * 100n > BigInt(s.receipts) * 5n && { message: `Xarab nisbəti 5%-dən yuxarıdır (${formatPercent(s.damageRatio)}).`, severity: 'critical' as const },
    s.revenue > 0 && BigInt(s.expenses) * 100n > BigInt(s.revenue) * 40n && { message: `Xərc satışın 40%-dən çoxdur (${formatPercent(s.expenseRatio)}).`, severity: 'critical' as const },
    s.stockValue > 0 && BigInt(s.stockValue) > BigInt(s.cogs) * 2n && idle.length > 0 &&
      { message: `Stok dəyəri dövrün satış mayasının iki mislindən çoxdur. ${idle.length} məhsul ${data.config.idle_days} gündür satılmır.`, severity: 'warning' as const },
    s.net < 0 && { message: 'Zərərdəsən — xərcləri azalt və ya qiyməti artır.', severity: 'critical' as const },
    !locked && { message: `${to} tarixi üzrə gün bağlanmayıb.`, severity: 'info' as const },
  ].filter((alert): alert is { message: string; severity: 'critical' | 'warning' | 'info' } => Boolean(alert));
  return <>
    {alerts.length ? <ul className="retail-alerts">{alerts.map(alert =>
      <li key={alert.message} className={`severity-${alert.severity}`}>{alert.message}</li>)}</ul> : <p className="retail-empty">Seçilmiş dövr üçün xəbərdarlıq yoxdur.</p>}
    {data.lockedThrough && <p>Bağlanmış son tarix · {data.lockedThrough}</p>}
    {data.snapshot && <p>Bağlanışda xalis mənfəət · {formatMoney(data.snapshot.summary.net)}</p>}
    {!locked && <button className="retail-primary" disabled={closing} onClick={async () => {
      const reason = window.prompt(`${to} və əvvəlki tarixlər bağlanacaq. Bağlanış səbəbini yazın.`)?.trim();
      if (!reason) return;
      setClosing(true);
      setStatus('');
      try { await send({ action: 'close', day: to, reason }); setStatus('Gün bağlandı.'); }
      catch (error) { setStatus(error instanceof Error ? error.message : 'Gün bağlanmadı.'); }
      finally { setClosing(false); }
    }}>Günü bağla</button>}
    <p role="status">{status}</p>
  </>;
}

const palette = ['#21644f', '#c86c40', '#737e39', '#3d6785', '#8e5870', '#9c6428', '#529078', '#58557c', '#717171', '#9a4340'];
export function Statistics({ data }: { data: Ledger }) {
  const expenses = data.breakdown.filter(row => row.kind === 'expense').map(row => ({
    name: expenseCategories[row.category as keyof typeof expenseCategories] ?? row.category, value: Number(row.value),
  }));
  const ranked = (kind: 'sale' | 'damage') => data.breakdown.filter(row => row.kind === kind).reduce((products, row) => {
    const key = row.product_id!;
    const product = products.get(key) ?? { name: row.name, unit: row.unit, quantity: 0n, value: 0n };
    products.set(key, { ...product, quantity: product.quantity + BigInt(row.quantity), value: product.value + BigInt(row.value) });
    return products;
  }, new Map<string, { name: string | null; unit: string | null; quantity: bigint; value: bigint }>());
  return <div className="retail-charts">
    <section><h3>Günlük satış və xərc</h3><ResponsiveContainer width="100%" height={235}>
      <BarChart data={data.daily}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="day" tickFormatter={value => value.slice(5)} />
        <YAxis tickFormatter={formatMoney} width={68} /><Tooltip formatter={value => formatMoney(Number(value))} /><Legend />
        <Bar dataKey="revenue" name="Xalis satış" fill={palette[0]} /><Bar dataKey="expenses" name="Xərc" fill={palette[1]} />
      </BarChart>
    </ResponsiveContainer></section>
    <section><h3>Brüt marja trendi</h3><ResponsiveContainer width="100%" height={235}>
      <LineChart data={data.daily}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="day" tickFormatter={value => value.slice(5)} />
        <YAxis tickFormatter={formatPercent} width={55} /><Tooltip formatter={value => formatPercent(Number(value))} />
        <Line type="linear" dataKey="margin" name="Marja" stroke={palette[0]} strokeWidth={2} />
      </LineChart>
    </ResponsiveContainer></section>
    <section><h3>Xərc kateqoriyaları</h3>{expenses.length ? <ResponsiveContainer width="100%" height={260}>
      <PieChart><Pie data={expenses} dataKey="value" nameKey="name" outerRadius={78} innerRadius={40}>
        {expenses.map((row, index) => <Cell key={row.name} fill={palette[index % palette.length]} />)}
      </Pie><Tooltip formatter={value => formatMoney(Number(value))} /><Legend /></PieChart>
    </ResponsiveContainer> : <p>Bu dövrdə xərc yoxdur.</p>}</section>
    <section>{(['sale', 'damage'] as const).map(kind => {
      const top = [...ranked(kind)].sort(([, a], [, b]) => b.value > a.value ? 1 : b.value < a.value ? -1 : 0).slice(0, 5);
      return <div key={kind}><h3>{kind === 'sale' ? 'Ən çox satılanlar · xalis məbləğə görə' : 'Ən çox xarab olanlar · itkiyə görə'}</h3>
        {top.length ? <ol className="retail-ranking">{top.map(([id, row]) => <li key={id}>
          <span>{row.name} · {formatQuantity(row.quantity)} {row.unit}</span><strong>{formatMoney(row.value)}</strong>
        </li>)}</ol> : <p>Qeyd yoxdur.</p>}</div>;
    })}</section>
  </div>;
}
