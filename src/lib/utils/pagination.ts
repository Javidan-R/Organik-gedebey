export function paginationWindow(totalItems: number, pageSize: number, requestedPage: number) {
  const size = Number.isFinite(pageSize) ? Math.max(1, Math.trunc(pageSize)) : 1;
  const count = Number.isFinite(totalItems) ? Math.max(0, Math.trunc(totalItems)) : 0;
  const totalPages = Math.max(1, Math.ceil(count / size));
  const safePage = Math.max(1, Math.min(totalPages, Number.isFinite(requestedPage) ? Math.trunc(requestedPage) : 1));
  const pages: (number | '...')[] = [1];
  const firstMiddle = Math.max(2, safePage - 2);
  const lastMiddle = Math.min(totalPages - 1, safePage + 2);
  if (firstMiddle > 2) pages.push('...');
  for (let page = firstMiddle; page <= lastMiddle; page++) pages.push(page);
  if (lastMiddle < totalPages - 1) pages.push('...');
  if (totalPages > 1) pages.push(totalPages);
  return { pages, safePage, totalPages, offset: (safePage - 1) * size, pageSize: size };
}
