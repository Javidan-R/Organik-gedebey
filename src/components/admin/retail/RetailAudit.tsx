'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { adminFetch } from '@/lib/fetch-admin';

type AuditRow = {
  id: string;
  actor: string;
  action: string;
  target: string;
  reason: string | null;
  before_state: unknown;
  after_state: unknown;
  created_at: string;
};

const actions: Record<string, string> = {
  add: 'Yeni qeyd', edit: 'Düzəliş', delete: 'Silmə',
  close: 'Gün bağlanışı', product: 'Yeni məhsul', settings: 'Ayar dəyişikliyi',
};
const dateFormat = new Intl.DateTimeFormat('az-AZ', {
  timeZone: 'Asia/Baku', dateStyle: 'medium', timeStyle: 'short',
});

export function RetailAudit() {
  const [search, setSearch] = useState('');
  const query = useQuery({
    queryKey: ['retail-audit'],
    queryFn: ({ signal }) => adminFetch<AuditRow[]>('/api/admin/retail?view=audit', { signal }),
  });
  const term = search.trim().toLocaleLowerCase('az-AZ');
  const rows = query.data?.filter(row => [row.actor, row.target, row.reason, actions[row.action] ?? row.action]
    .some(value => value?.toLocaleLowerCase('az-AZ').includes(term))) ?? [];

  return <section className="retail-panel" aria-labelledby="retail-audit-title">
    <header className="retail-panel-heading">
      <h2 id="retail-audit-title">Audit jurnalı</h2>
      <label className="retail-filter-field">Son 100 qeyddə axtar
        <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
      </label>
    </header>
    {query.isPending ? <p role="status">Audit qeydləri yüklənir…</p>
      : query.isError ? <p role="alert">{query.error.message} <button onClick={() => query.refetch()}>Yenilə</button></p>
      : rows.length === 0 ? <p className="retail-empty">{term ? 'Uyğun qeyd tapılmadı.' : 'Audit qeydi yoxdur.'}</p>
      : <ol className="retail-audit-list">{rows.map(row => <li key={row.id}>
        <details>
          <summary><strong>{actions[row.action] ?? row.action}</strong> <time dateTime={row.created_at}>
            {dateFormat.format(new Date(row.created_at))}
          </time>{row.reason && <span>{row.reason}</span>}</summary>
          <dl><dt>İcra edən</dt><dd>{row.actor}</dd><dt>Qeyd</dt><dd>{row.target}</dd>
            <dt>Əvvəlki vəziyyət</dt><dd><pre>{JSON.stringify(row.before_state, null, 2)}</pre></dd>
            <dt>Sonrakı vəziyyət</dt><dd><pre>{JSON.stringify(row.after_state, null, 2)}</pre></dd>
          </dl>
        </details>
      </li>)}</ol>}
  </section>;
}
