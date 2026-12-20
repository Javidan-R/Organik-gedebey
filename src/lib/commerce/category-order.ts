type CategoryPosition = { id: string; parentId: string | null; displayOrder: number };

export function reorderCategorySiblings(visible: readonly CategoryPosition[], from: string, to: string): CategoryPosition[] {
  const source = visible.find(item => item.id === from);
  const target = visible.find(item => item.id === to);
  if (!source || !target || source === target || source.parentId !== target.parentId) return [];

  const siblings = visible.filter(item => item.parentId === source.parentId);
  const fromIndex = siblings.indexOf(source);
  const toIndex = siblings.indexOf(target);
  siblings.splice(fromIndex, 1);
  siblings.splice(toIndex, 0, source);
  return siblings.map(({ id, parentId }, displayOrder) => ({ id, parentId, displayOrder }));
}
