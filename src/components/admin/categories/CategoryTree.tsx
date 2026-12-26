// src/components/admin/CategoryTree.tsx
// Tam, qısaldılmamış, production-ready, react-hot-toast, classNames ilə

'use client';

import { useState, useMemo, useRef } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  UniqueIdentifier,
} from '@dnd-kit/core';
import { 
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ChevronRight,
  ChevronDown,
  Folder,
  Star,
  Edit,
  Archive,
  ArchiveRestore,
  Trash2,
  GripVertical,
} from 'lucide-react';
import Image from 'next/image';
import { classNames } from '@/lib/utils/classnames';
import { getCategoryImageUrl, getCategoryImageAlt } from '@/lib/category-helpers';
import toast from 'react-hot-toast';
import { reorderCategorySiblings } from '@/lib/commerce/category-order';
import { Button } from '@/components/atoms/button';
import type { Category, CategoryTree } from '@/types/category';

// ─── Props ──────────────────────────────────────────────────────────────────────

interface CategoryTreeProps {
  categories: CategoryTree[];
  onEdit: (cat: Category) => void;
  onArchive: (cat: Category) => void;
  onDelete: (cat: Category) => void;
  onReorder: (items: { id: string; displayOrder: number; parentId: string | null }[]) => Promise<void>;
  isLoading?: boolean;
  /** Opsional: expand vəziyyətini xaricdən idarə et (axtarış/«hamısını aç» üçün) */
  expandedIds?: ReadonlySet<string>;
  onExpandedIdsChange?: (ids: Set<string>) => void;
}

// ─── Tree Item Component ──────────────────────────────────────────────────────

interface TreeItemProps {
  category: CategoryTree;
  depth: number;
  isExpanded: boolean;
  onToggle: (id: string) => void;
  onEdit: (cat: Category) => void;
  onArchive: (cat: Category) => void;
  onDelete: (cat: Category) => void;
}

function TreeItem({
  category,
  depth,
  isExpanded,
  onToggle,
  onEdit,
  onArchive,
  onDelete,
}: TreeItemProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: category.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    paddingLeft: `${depth * 20 + 8}px`,
  };

  const hasChildren = category.children && category.children.length > 0;
  const imageUrl = getCategoryImageUrl(category);
  const imageAlt = getCategoryImageAlt(category);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={classNames(
        'group flex items-center gap-2 py-2 px-2 rounded-xl hover:bg-slate-50 transition-colors',
        isDragging && 'opacity-50',
        category.archived && 'opacity-60'
      )}
    >
      {/* Drag handle */}
      <button type="button" ref={setActivatorNodeRef} aria-label={`${category.name} sırasını dəyiş`}
        className="flex-shrink-0 cursor-grab p-1 rounded hover:bg-slate-200 transition touch-none"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="w-4 h-4 text-slate-400" aria-hidden="true" />
      </button>

      {/* Expand/collapse */}
      {hasChildren ? (
        <button
          type="button" aria-expanded={isExpanded} aria-label={`${category.name} alt kateqoriyaları`}
          onClick={() => onToggle(category.id)}
          className="flex-shrink-0 p-1 rounded hover:bg-slate-200 transition"
        >
          {isExpanded ? (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-500" />
          )}
        </button>
      ) : (
        <div className="w-6 flex-shrink-0" />
      )}

      {/* Icon/Image — Folder həmişə arxa planda, şəkil üstündə */}
      <div className="relative flex-shrink-0 w-8 h-8 rounded-lg bg-slate-100 overflow-hidden flex items-center justify-center">
        <Folder className="w-4 h-4 text-slate-400" />
        {category.imageUrl && (
          <Image
            src={imageUrl}
            alt={imageAlt}
            width={32}
            height={32}
            className="absolute inset-0 object-cover w-full h-full"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
            }}
          />
        )}
      </div>

      {/* Name */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span
            className={classNames(
              'text-sm font-medium truncate',
              category.archived && 'text-slate-400'
            )}
          >
            {category.name}
          </span>
          {category.isFeatured && (
            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 flex-shrink-0" />
          )}
          {(category.productsCount ?? category._count?.products ?? 0) > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 font-semibold flex-shrink-0">
              {category.productsCount ?? category._count?.products} məhsul
            </span>
          )}
          {category.archived && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 flex-shrink-0">
              Arxivdə
            </span>
          )}
          {!category.isActive && !category.archived && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 flex-shrink-0">
              Deaktiv
            </span>
          )}
        </div>
        {category.description && (
          <p className="text-xs text-slate-400 truncate">{category.description}</p>
        )}
      </div>

      {/* Actions — toxunuş cihazlarda hover yoxdur, həmişə görünür; smb-də hover-da açılır */}
      <div className="flex items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
        <Button
          variant="ghost"
          size="xs"
          onClick={() => onEdit(category)}
          className="p-1.5"
          title="Redaktə et"
        >
          <Edit className="w-4 h-4 text-slate-500" />
        </Button>
        <Button
          variant="ghost"
          size="xs"
          onClick={() => onArchive(category)}
          className="p-1.5"
          title={category.archived ? 'Aktivləşdir' : 'Arxivlə'}
        >
          {category.archived ? (
            <ArchiveRestore className="w-4 h-4 text-slate-500" />
          ) : (
            <Archive className="w-4 h-4 text-slate-500" />
          )}
        </Button>
        <Button
          variant="ghost"
          size="xs"
          onClick={() => onDelete(category)}
          className="p-1.5 hover:bg-red-100"
          title="Sil"
        >
          <Trash2 className="w-4 h-4 text-slate-500 hover:text-red-600" />
        </Button>
      </div>
    </div>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────

type VisibleCategory = CategoryTree & { depth: number; parentId: string | null; displayOrder: number };

function flattenVisibleCategories(tree: CategoryTree[], expanded: ReadonlySet<string>, depth = 0, result: VisibleCategory[] = []) {
  for (const node of tree) {
    result.push({ ...node, parentId: node.parentId ?? null, displayOrder: node.displayOrder ?? 0, depth });
    if (expanded.has(node.id)) flattenVisibleCategories(node.children ?? [], expanded, depth + 1, result);
  }
  return result;
}

export function CategoryTree({
  categories,
  onEdit,
  onArchive,
  onDelete,
  onReorder,
  isLoading = false,
  expandedIds: controlledExpanded,
  onExpandedIdsChange,
}: CategoryTreeProps) {
  const [internalExpanded, setInternalExpanded] = useState<Set<string>>(new Set());
  const expandedIds = controlledExpanded ?? internalExpanded;
  const setExpandedIds = (updater: (prev: Set<string>) => Set<string>) => {
    const next = updater(new Set(expandedIds));
    if (onExpandedIdsChange) onExpandedIdsChange(next);
    else setInternalExpanded(next);
  };
  const [activeId, setActiveId] = useState<UniqueIdentifier | null>(null);
  const [isReordering, setIsReordering] = useState(false);
  const reorderPending = useRef(false);

  // ─── DnD Sensors ──────────────────────────────────────────────────────────

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // ─── Tree Flattening ──────────────────────────────────────────────────────

  const flatItems = useMemo(() => flattenVisibleCategories(categories, expandedIds), [categories, expandedIds]);

  // ─── Handlers ─────────────────────────────────────────────────────────────

  const handleToggle = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const activeCategory = flatItems.find(item => item.id === activeId);

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);

    if (!over || reorderPending.current) return;
    const reordered = reorderCategorySiblings(flatItems, String(active.id), String(over.id));
    if (!reordered.length) return;

    reorderPending.current = true;
    setIsReordering(true);
    try {
      await onReorder(reordered);
      toast.success('Sıralama yeniləndi');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Sıralama yenilənərkən xəta');
    } finally {
      reorderPending.current = false;
      setIsReordering(false);
    }
  };

  // ─── Loading State ──────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <div className="w-6 h-6 border-2 border-emerald-200 border-t-emerald-600 rounded-full animate-spin" />
        <span className="ml-3 text-sm text-slate-500">Kateqoriyalar yüklənir...</span>
      </div>
    );
  }

  // ─── Empty State ────────────────────────────────────────────────────────

  if (categories.length === 0) {
    return (
      <div className="text-center py-12 text-slate-500">
        <Folder className="w-12 h-12 mx-auto text-slate-300 mb-3" />
        <p className="text-base font-medium">Heç bir kateqoriya yoxdur</p>
        <p className="text-sm text-slate-400 mt-1">Yeni kateqoriya yaratmaq üçün «Yeni kateqoriya» düyməsini istifadə edin.</p>
      </div>
    );
  }

  // ─── Render ──────────────────────────────────────────────────────────────

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <SortableContext
        items={flatItems.map((item) => item.id)}
        strategy={verticalListSortingStrategy}
      >
        <div aria-busy={isReordering} className="space-y-0.5 bg-ui-surface rounded-ui-sm border border-ui-line p-2">
          {flatItems.map((item) => (
            <TreeItem
              key={item.id}
              category={item}
              depth={item.depth || 0}
              isExpanded={expandedIds.has(item.id)}
              onToggle={handleToggle}
              onEdit={onEdit}
              onArchive={onArchive}
              onDelete={onDelete}
            />
          ))}
        </div>
      </SortableContext>

      <DragOverlay>
        {activeCategory && <div aria-hidden="true" className="flex gap-2 rounded-ui-sm bg-ui-surface p-3 shadow-lg">
          <GripVertical size={18} /><strong>{activeCategory.name}</strong>
        </div>}
      </DragOverlay>
    </DndContext>
  );
}