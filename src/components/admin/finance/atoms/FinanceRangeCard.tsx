import React from 'react';
import { CalendarDays, TrendingUp, DollarSign } from 'lucide-react';

interface FinanceRangeCardProps {
  title: string;
  icon: React.ReactNode;
  income: number;
  expenses: number;
  profit: number;
  margin: number;
  formatCurrency: (value: number) => string;
}

export function FinanceRangeCard({ title, icon, income, expenses, profit, margin, formatCurrency }: FinanceRangeCardProps) {
  return (
    <div className="p-5 rounded-ui bg-ui-surface shadow-ui border border-ui-line">
      <div className="flex items-center gap-2 mb-3">
        {icon}
        <h3 className="text-md font-bold text-slate-800">{title}</h3>
      </div>
      <div className="space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-slate-600">Gəlir</span>
          <span className="font-semibold text-emerald-600">{formatCurrency(income)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">Xərclər</span>
          <span className="font-semibold text-rose-600">{formatCurrency(expenses)}</span>
        </div>
        <div className="flex justify-between border-t pt-2">
          <span className="text-slate-600">Mənfəət</span>
          <span className={`font-semibold ${profit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
            {formatCurrency(profit)}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">Marja</span>
          <span className={`font-semibold ${margin >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
            {margin.toFixed(1)}%
          </span>
        </div>
      </div>
    </div>
  );
}
