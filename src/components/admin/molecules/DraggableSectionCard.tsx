'use client';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, GripVertical, Eye, EyeOff, ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';

export function DraggableSectionCard({ id, title, position, description, visible, isFirst, isLast, reorderDisabled, expanded, onToggleVisibility,
  onMoveUp, onMoveDown, onToggleExpand, children, badge }: {
  id: string; title: string; position: number; description: string; visible: boolean; isFirst: boolean; isLast: boolean; reorderDisabled?: boolean;
  expanded: boolean; onToggleVisibility: () => void; onMoveUp: () => void; onMoveDown: () => void; onToggleExpand: () => void;
  children?: ReactNode; badge?: ReactNode;
}) {
  const { setNodeRef, setActivatorNodeRef, isDragging, transform, transition, attributes, listeners } = useSortable({ id, disabled: reorderDisabled });
  return <li id={`layout-row-${id}`} ref={setNodeRef} className="layout-section-card"
    data-dragging={isDragging || undefined} data-visible={visible}
    style={{ transform: CSS.Transform.toString(transform), transition: transition }}>
    <div className="layout-section-main">
      <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners}
        className="layout-drag-handle" disabled={reorderDisabled} aria-label={`${title} bölməsini sürüşdür`}><GripVertical size={19} /></button>
      <button type="button" className="layout-section-title" onClick={onToggleExpand} aria-expanded={expanded} aria-controls={`layout-config-${id}`}>
        <span className="layout-position">{position}</span>
        <span><strong>{title}</strong><small>{description}</small></span>
        <ChevronDown size={17} className={expanded ? 'layout-chevron-open' : ''}/>
      </button>
      <button type="button" aria-label={`${title} · ${visible ? 'gizlət' : 'göstər'}`} aria-pressed={visible}
        onClick={onToggleVisibility} className="layout-icon-action" data-active={visible}>{visible ? <Eye size={19} /> : <EyeOff size={19}/>}</button>
    </div>
    <div className="layout-section-tools">
      {badge}
      <div className="layout-move-buttons">
        <button type="button" disabled={isFirst || reorderDisabled} onClick={onMoveUp} aria-label={`${title} · yuxarı`}><ArrowUp size={16}/></button>
        <button type="button" disabled={isLast || reorderDisabled} onClick={onMoveDown} aria-label={`${title} · aşağı`}><ArrowDown size={16}/></button>
      </div>
    </div>
    {expanded && <div id={`layout-config-${id}`} className="layout-section-config">{children}</div>}
  </li>;
}
