export default function ProductLoading() {
  return (
    <div role="status" aria-label="Məhsul yüklənir" className="grid gap-4 border border-[#ded1bb] bg-[#f4eee2] p-3 sm:p-5 lg:grid-cols-2">
      <div aria-hidden="true" className="aspect-[5/4] bg-[#e4d9c0] motion-safe:animate-pulse lg:aspect-square" />
      <div className="space-y-4 border-t-4 border-[#a38753] bg-[#fffaf0] p-5">
        <p className="text-sm font-medium text-[#304535]">Məhsul yüklənir…</p>
        <div aria-hidden="true" className="h-8 w-3/4 bg-[#e4d9c0] motion-safe:animate-pulse" />
        <div aria-hidden="true" className="h-12 w-full bg-[#e4d9c0] motion-safe:animate-pulse" />
      </div>
    </div>
  );
}
