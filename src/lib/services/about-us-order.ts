export const aboutUsKinds = ['sections', 'regions', 'stats'] as const;
export type AboutUsKind = (typeof aboutUsKinds)[number];

export function swapAdjacentAboutUsItems(
  ids: readonly string[],
  movingId: string,
  adjacentId: string,
): string[] | null {
  const moving = ids.indexOf(movingId);
  const adjacent = ids.indexOf(adjacentId);
  if (moving < 0 || adjacent < 0 || Math.abs(moving - adjacent) !== 1) return null;
  const ordered = [...ids];
  [ordered[moving], ordered[adjacent]] = [ordered[adjacent], ordered[moving]];
  return ordered;
}

export const aboutUsEndpoints: Record<AboutUsKind, string> = {
  sections: '/api/admin/about-us/sections',
  regions: '/api/admin/about-us/regions',
  stats: '/api/admin/about-us/stats',
};
