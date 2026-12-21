import { budgetAllocation } from '@/lib/retail/accounting';
import { damageReasons, expenseCategories, kindLabels } from '@/lib/retail/contracts';
import type { Entry, Ledger } from './types';

export const entryCategory = (row: Entry) => row.kind === 'expense'
  ? expenseCategories[row.category as keyof typeof expenseCategories] ?? row.category
  : row.kind === 'damage' ? damageReasons[row.category as keyof typeof damageReasons] ?? row.category
  : row.kind === 'receipt' && !row.product_id ? 'Ümumi mal qəbulu' : row.product_category;

function decimal(value: number | string, precision = 2) {
  const signed = BigInt(value);
  const digits = String(signed < 0n ? -signed : signed).padStart(precision + 1, '0');
  return (signed < 0n ? '-' : '') + digits.slice(0, -precision) + '.' + digits.slice(-precision);
}

export async function exportLedger(data: Ledger, format: 'csv' | 'xlsx', filename: string, tab: string) {
  const operations = [
    ['Tarix', 'Növ', 'Məhsul', 'Kateqoriya / səbəb', 'Vahid', 'Miqdar', 'Vahid qiyməti (AZN)', 'Məbləğ (AZN)', 'Maya (AZN)', 'Endirim (AZN)', 'Təchizatçı', 'Qeyd'],
    ...data.entries.map(row => [row.day, kindLabels[row.kind], row.product_name ?? '', entryCategory(row) ?? '', row.unit ?? '',
      row.unit ? decimal(row.quantity, 3) : '', row.kind === 'damage' ? '' : decimal(row.price),
      decimal(row.kind === 'damage' ? row.cost : row.amount), decimal(row.cost), decimal(row.discount), row.supplier, row.note]),
  ];
  const stock = [
    ['Məhsul', 'Kateqoriya', 'Vahid', 'Miqdar', 'Vahid maya (AZN)', 'Stok dəyəri (AZN)', 'Son yenilənmə', 'Son satış'],
    ...data.stock.filter(row => row.updated_day).map(row => [row.name, row.category, row.unit, decimal(row.quantity, 3),
      row.unit_cost === null ? '' : decimal(row.unit_cost), decimal(row.value), row.updated_day ?? '', row.last_sale ?? '']),
  ];
  const s = data.summary;
  const budget = budgetAllocation(data.monthlyNet, data.config.budget_percent);
  const percent = (value: number | null) => value === null ? '' : String(value);
  const summary = [
    ['Göstərici', 'Dəyər'], ['Ümumi satış (AZN)', decimal(s.grossSales)], ['Endirim (AZN)', decimal(s.discount)],
    ['Xalis satış (AZN)', decimal(s.revenue)], ['Satılan malın mayası (AZN)', decimal(s.cogs)],
    ['Brüt mənfəət (AZN)', decimal(s.gross)], ['Brüt marja (%)', percent(s.margin)],
    ['Xarab itkisi (AZN)', decimal(s.damage)], ['Xarab nisbəti (%)', percent(s.damageRatio)],
    ['Ümumi xərc (AZN)', decimal(s.expenses)], ['Xalis mənfəət (AZN)', decimal(s.net)],
    ['Xərc / satış (%)', percent(s.expenseRatio)], ['Mənfəət / satış (%)', percent(s.profitRatio)],
    ['Dövr sonu stok dəyəri (AZN)', decimal(s.stockValue)], ['Mal qəbulu (AZN)', decimal(s.receipts)],
    ['Aylıq xalis mənfəət (AZN)', decimal(data.monthlyNet)],
    ['Yeni mal büdcəsi (AZN)', decimal(budget.budget)], ['Ehtiyat (AZN)', decimal(budget.reserve)],
  ];
  const daily = [
    ['Tarix', 'Xalis satış (AZN)', 'Xərc (AZN)', 'Brüt marja (%)'],
    ...data.daily.map(row => [row.day, decimal(row.revenue), decimal(row.expenses), percent(row.margin)]),
  ];
  if (format === 'xlsx') {
    const xlsx = await import('xlsx');
    const book = xlsx.utils.book_new();
    const sheets = [
      { title: 'Yekun', rows: summary, numeric: [1] },
      { title: 'Əməliyyatlar', rows: operations, numeric: [5, 6, 7, 8, 9] },
      { title: 'Stok', rows: stock, numeric: [3, 4, 5] },
      { title: 'Günlər', rows: daily, numeric: [1, 2, 3] },
    ];
    for (const { title, rows, numeric } of sheets) {
      const sheet = xlsx.utils.aoa_to_sheet(rows);
      for (const [rowIndex, row] of rows.entries()) {
        if (rowIndex === 0) continue;
        for (const column of numeric) {
          const value = row[column];
          if (value) {
            const address = xlsx.utils.encode_cell({ r: rowIndex, c: column });
            const scale = value.split('.')[1]?.length ?? 0;
            sheet[address] = { t: 'n', v: Number(value), z: scale ? '0.' + '0'.repeat(scale) : '0' };
          }
        }
      }
      xlsx.utils.book_append_sheet(book, sheet, title);
    }
    xlsx.writeFile(book, filename + '.xlsx');
    return;
  }
  const rows = tab === 'stock' ? stock : tab === 'statistics' ? daily : Object.hasOwn(kindLabels, tab) ? operations : summary;
  const escape = (value: string) => {
    const unsafe = /^[\t\r\n]|^\s*[=+@-]/.test(value) && !/^-?\d+(?:\.\d+)?$/.test(value);
    return '"' + (unsafe ? "'" : '') + value.replaceAll('"', '""') + '"';
  };
  const blob = new Blob(['\uFEFF', rows.map(row => row.map(escape).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = filename + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
