export function StorefrontCatalogLoading({ label }: { label: string }) {
  return (
    <div role="status" className="mx-auto w-full max-w-6xl rounded-[1.75rem] bg-yaylaq-linen px-4 py-6 sm:p-8">
      <p className="mb-4 text-sm font-bold text-yaylaq-pine">{label}</p>
      <div aria-hidden="true" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="overflow-hidden rounded-2xl border border-[#ded4bf] bg-[#fffaf1]">
            <div className="aspect-[4/3] bg-[#e4d8bf] motion-safe:animate-pulse" />
            <div className="m-3 h-3 w-3/4 rounded-full bg-[#e4d8bf]" />
          </div>
        ))}
      </div>
    </div>
  );
}
