import React from 'react';
import { Wallet, CreditCard, Banknote } from 'lucide-react';

interface FinanceChannelCardProps {
  cash: number;
  card: number;
  bank: number;
  formatCurrency: (value: number) => string;
}

export function FinanceChannelCard({ cash, card, bank, formatCurrency }: FinanceChannelCardProps) {
  const total = cash + card + bank;
  const cashShare = total > 0 ? (cash / total) * 100 : 0;
  const cardShare = total > 0 ? (card / total) * 100 : 0;
  const bankShare = total > 0 ? (bank / total) * 100 : 0;

  return (
    <div className="p-5 rounded-ui bg-ui-surface shadow-ui border border-ui-line">
      <h3 className="text-md font-bold text-slate-800 mb-3">Ödəniş Kanalları</h3>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-emerald-600" />
            <span className="text-sm">Nağd</span>
          </div>
          <div className="text-right">
            <div className="text-sm font-semibold">{formatCurrency(cash)}</div>
            <div className="text-xs text-slate-500">{cashShare.toFixed(1)}%</div>
          </div>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-blue-600" />
            <span className="text-sm">Kart</span>
          </div>
          <div className="text-right">
            <div className="text-sm font-semibold">{formatCurrency(card)}</div>
            <div className="text-xs text-slate-500">{cardShare.toFixed(1)}%</div>
          </div>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Banknote className="w-4 h-4 text-purple-600" />
            <span className="text-sm">Bank</span>
          </div>
          <div className="text-right">
            <div className="text-sm font-semibold">{formatCurrency(bank)}</div>
            <div className="text-xs text-slate-500">{bankShare.toFixed(1)}%</div>
          </div>
        </div>
      </div>
    </div>
  );
}
