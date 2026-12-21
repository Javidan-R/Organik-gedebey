export default function AdminLoading() {
  return (
    <div role="status" aria-label="İdarəetmə paneli yüklənir" className="mx-auto w-full max-w-7xl space-y-8 p-4 sm:p-8">
      <div className="space-y-3"><div className="h-3 w-24 rounded bg-emerald-100" /><div className="h-8 w-64 rounded-lg bg-slate-200" /></div>
      <div aria-hidden="true" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => <div key={item} className="h-28 rounded-ui border border-ui-line bg-ui-surface p-5 motion-safe:animate-pulse"><div className="mb-4 h-3 w-20 rounded bg-slate-100" /><div className="h-7 w-16 rounded bg-slate-200" /></div>)}
      </div>
      <div aria-hidden="true" className="overflow-hidden rounded-ui border border-ui-line bg-ui-surface">
        {[0, 1, 2, 3, 4].map((row) => <div key={row} className="flex h-16 items-center gap-6 border-b border-slate-50 px-6 motion-safe:animate-pulse"><div className="h-4 w-1/3 rounded bg-slate-100" /><div className="h-4 w-1/4 rounded bg-slate-100" /></div>)}
      </div>
      <span className="sr-only">Məlumatlar yüklənir…</span>
    </div>
  );
}
