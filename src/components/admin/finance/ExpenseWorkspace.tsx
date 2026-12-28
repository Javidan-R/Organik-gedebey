'use client';

import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { financeExpensesKey, useFinanceExpensePage, type ExpenseSummaryRow } from '@/hooks/useFinanceExpenses';
import { useFinance } from '@/lib/finance';
import { calendarDay } from '@/lib/commerce/pickup';
import { isBusinessDate } from '@/lib/commerce/reporting';
import { WhatsAppShareButton } from '@/components/admin/WhatsAppShareButton';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { adminFetch } from '@/lib/fetch-admin';
import { Trash2 } from 'lucide-react';
import { expensesWhatsappText } from '@/lib/whatsapp-share';

const categories: Record<string, string> = {
  SUPPLIES: 'Mal alışı', DELIVERY: 'Nəqliyyat', RENT: 'Kirayə', UTILITIES: 'Kommunal',
  SALARIES: 'İşçi haqqı', MARKETING: 'Marketinq', OTHER: 'Digər',
};

const currency = new Intl.NumberFormat('az-AZ', { style: 'currency', currency: 'AZN' });
const dateFormat = new Intl.DateTimeFormat('az-AZ', { timeZone: 'Asia/Baku', dateStyle: 'medium' });
function formatExpenseDate(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? dateFormat.format(date) : '—';
}

const fieldClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900';

export function ExpenseWorkspace({ canWrite, summary }: { canWrite: boolean; summary: ExpenseSummaryRow[] }) {
  const queryClient = useQueryClient();
  const addExpense = useFinance(state => state.addExpense);
  const [day, setDay] = useState(() => calendarDay(new Date()));
  const [category, setCategory] = useState('OTHER');
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(1);
  const expensePage = useFinanceExpensePage(page, filter);
  const [amountInput, setAmountInput] = useState('');
  const [descriptionInput, setDescriptionInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<{ id: string; description: string } | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>();
  const submitting = useRef(false);

  const rows = expensePage.data?.expenses ?? [];
  const breakdown = useMemo(() => {
    const totals = new Map<string, number>();
    for (const row of summary) totals.set(row.category, (totals.get(row.category) ?? 0) + row.amount);
    return [...totals].sort((a, b) => b[1] - a[1]);
  }, [summary]);
  const total = breakdown.reduce((sum, [key, amount]) => sum + (!filter || key === filter ? amount : 0), 0);

  function selectCategory(value: string) {
    setFilter(value);
    setPage(1);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite || submitting.current) return;
    const amountText = amountInput.trim().replace(',', '.');
    const amount = Number(amountText);
    const description = descriptionInput.trim();

    if (!isBusinessDate(day) || !/^\d{1,8}(?:\.\d{1,2})?$/.test(amountText) || amount <= 0 || description.length < 5) {
      setFeedback({ message: 'Tarixi, müsbət məbləği və ən azı 5 simvolluq açıqlamanı yoxlayın.', error: true });
      return;
    }

    submitting.current = true;
    setSaving(true);
    setFeedback(undefined);
    try {
      await addExpense({ amount, date: day, category, description });
      setPage(1);
      await queryClient.invalidateQueries({ queryKey: financeExpensesKey });
      setAmountInput('');
      setDescriptionInput('');
      setFeedback({ message: 'Xərc saxlanıldı.' });
    } catch (error) {
      setFeedback({ message: error instanceof Error ? error.message : 'Xərc saxlanmadı.', error: true });
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  async function removeExpense() {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await adminFetch(`/api/admin/finance/expenses/${deleting.id}`, { method: 'DELETE' });
      setDeleting(null);
      setFeedback({ message: 'Xərc silindi.' });
      await queryClient.invalidateQueries({ queryKey: financeExpensesKey });
    } catch (error) {
      setFeedback({ message: error instanceof Error ? error.message : 'Xərc silinmədi.', error: true });
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <section id="expenses" aria-labelledby="expenses-heading" className="scroll-mt-24 rounded-ui border border-ui-line bg-ui-surface p-4 sm:p-6">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 id="expenses-heading" className="text-xl font-semibold text-slate-900">Xərclər</h2>
          <p className="mt-1 text-sm tabular-nums text-slate-600">{expensePage.data?.pagination.total ?? 0} qeyd · {currency.format(total)}</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {breakdown.length > 0 && (
            <WhatsAppShareButton size="sm" label="Xülasəni paylaş"
              text={expensesWhatsappText({
                total,
                byCategory: breakdown.map(([key, amount]) => ({ label: categories[key] ?? key, amount })),
              })} />
          )}
          <label className="grid gap-1 text-xs font-medium text-slate-700">Kateqoriya üzrə filtr
            <select className={fieldClass} value={filter} onChange={event => selectCategory(event.target.value)}>
              <option value="">Bütün kateqoriyalar</option>
              {breakdown.map(([value]) => <option key={value} value={value}>{categories[value] ?? value}</option>)}
            </select>
          </label>
        </div>
      </header>
      {canWrite && (
        <form onSubmit={submit} className="mb-6 rounded-ui-sm bg-ui-tint p-4">
          <fieldset disabled={saving} className="grid min-w-0 gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-xs font-medium text-slate-700">Məbləğ (₼)
              <input className={fieldClass} name="amount" type="text" inputMode="decimal" maxLength={11} value={amountInput} onChange={event => setAmountInput(event.target.value)} required placeholder="0,00" />
            </label>
            <label className="grid gap-1 text-xs font-medium text-slate-700">Tarix
              <input className={fieldClass} name="date" type="date" value={day} onChange={event => setDay(event.target.value)} required />
            </label>
            <label className="grid gap-1 text-xs font-medium text-slate-700">Kateqoriya
              <select className={fieldClass} name="category" value={category} onChange={event => setCategory(event.target.value)}>
                {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-medium text-slate-700 sm:col-span-2">Açıqlama
              <input className={fieldClass} name="description" minLength={5} maxLength={1000} value={descriptionInput} onChange={event => setDescriptionInput(event.target.value)} required />
            </label>
            <button className="self-end rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
              {saving ? 'Saxlanılır…' : 'Xərci əlavə et'}
            </button>
          </fieldset>
          {feedback && <p role={feedback.error ? 'alert' : 'status'} className={`mt-3 text-sm ${feedback.error ? 'text-rose-800' : 'text-emerald-800'}`}>{feedback.message}</p>}
        </form>
      )}
      {breakdown.length > 0 && (
        <ul className="mb-4 flex flex-wrap gap-2" aria-label="Kateqoriyalar üzrə məbləğ">
          {breakdown.map(([key, value]) => (
            <li key={key}>
              <button type="button" aria-pressed={filter === key} onClick={() => selectCategory(filter === key ? '' : key)}
                className="rounded-lg border border-ui-line px-3 py-1.5 text-sm text-slate-700 aria-pressed:border-emerald-700 aria-pressed:bg-emerald-50">
                {categories[key] ?? key} · <strong className="tabular-nums">{currency.format(value)}</strong>
              </button>
            </li>
          ))}
        </ul>
      )}
      {expensePage.isError ? (
        <p role="alert" className="text-sm text-rose-800">
          Xərclərin siyahısı yüklənmədi. <button type="button" className="underline" onClick={() => void expensePage.refetch()}>Yenidən yoxla</button>
        </p>
      ) : rows.length ? (
        <div className="max-h-80 overflow-auto rounded-lg border border-ui-line" tabIndex={0} aria-label="Xərclərin siyahısı">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="sticky top-0 bg-slate-50 text-slate-700">
              <tr><th scope="col" className="p-3">Tarix</th><th scope="col" className="p-3">Kateqoriya</th><th scope="col" className="p-3">Açıqlama</th><th scope="col" className="p-3 text-right">Məbləğ</th>{canWrite && <th scope="col" className="p-3"><span className="sr-only">Əməliyyatlar</span></th>}</tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.id} className="border-t border-slate-100">
                  <td className="whitespace-nowrap p-3">{formatExpenseDate(row.date)}</td>
                  <td className="p-3">{categories[row.category] ?? row.category}</td>
                  <td className="break-words p-3 text-slate-600">{row.description || '—'}</td>
                  <td className="whitespace-nowrap p-3 text-right font-semibold tabular-nums">{currency.format(row.amount)}</td>
                  {canWrite && (
                    <td className="whitespace-nowrap p-3 text-right">
                      <button type="button" aria-label={`Xərci sil: ${row.description || row.id}`}
                        onClick={() => setDeleting({ id: row.id, description: row.description || 'xərc qeydi' })}
                        className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p role={expensePage.isPending ? 'status' : undefined} className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
          {expensePage.isPending ? 'Xərclər yüklənir…' : filter ? 'Bu kateqoriyada xərc yoxdur.' : 'Hələ xərc qeydə alınmayıb.'}
        </p>
      )}
      {expensePage.data && (page > 1 || expensePage.data.pagination.totalPages > 1) && (
        <nav aria-label="Xərc siyahısının səhifələri" className="mt-3 flex items-center justify-between gap-2 text-sm">
          <button type="button" disabled={page === 1 || expensePage.isFetching} onClick={() => setPage(page - 1)}>Əvvəlki</button>
          <span>Səhifə {page}</span>
          <button type="button" disabled={expensePage.isFetching || page >= expensePage.data.pagination.totalPages}
            onClick={() => setPage(page + 1)}>Növbəti</button>
        </nav>
      )}
      <ConfirmDialog
        open={deleting !== null}
        mode="danger"
        title="Xərci sil"
        description={deleting ? `"${deleting.description}" xərci həmişəlik silinəcək. Bu əməliyyat geri qaytarıla bilməz.` : ''}
        confirmLabel="Sil"
        pending={deleteBusy}
        onClose={() => { if (!deleteBusy) setDeleting(null); }}
        onConfirm={() => void removeExpense()}
      />
    </section>
  );
}
