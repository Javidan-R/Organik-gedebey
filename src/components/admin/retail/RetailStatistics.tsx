'use client';

import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { expenseCategories } from '@/lib/retail/contracts';
import { formatMoney, formatPercent, formatQuantity, type Ledger } from './types';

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
