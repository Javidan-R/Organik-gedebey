'use client';

import { memo } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { currency } from '@/utils/formatting';

const series = {
  cashflow: [{ key: 'cumulativeCash', label: 'Yığılan pul qalığı', color: '#047857' }],
  performance: [
    { key: 'sales', label: 'Satış', color: '#047857' },
    { key: 'expenses', label: 'Xərc', color: '#be123c' },
    { key: 'profit', label: 'Mənfəət', color: '#0369a1' },
  ],
} as const;

export const FinanceTrendChart = memo(function FinanceTrendChart({ data, mode }: {
  data: { date: string }[];
  mode: keyof typeof series;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={80}>
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="date" tick={{ fontSize: 10 }} />
        <YAxis tick={{ fontSize: 10 }} />
        <Tooltip formatter={value => currency(Number(value) || 0)} />
        <Legend />
        {series[mode].map(line => (
          <Line key={line.key} type="monotone" dataKey={line.key} name={line.label} stroke={line.color}
            strokeWidth={2} dot={false} isAnimationActive={false} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
});
