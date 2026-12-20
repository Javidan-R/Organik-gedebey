import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface AdminEmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

/**
 * Admin panel üçün vahid boş-vəziyyət bloku.
 * Bütün admin siyahı səhifələrində təkrar istifadə olunur.
 */
export function AdminEmptyState({
  icon: Icon,
  title,
  description,
  action,
  className = '',
}: AdminEmptyStateProps) {
  return (
    <div className={`admin-empty ${className}`}>
      <span className="admin-empty__icon">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </span>
      <p className="text-sm font-bold text-slate-800">{title}</p>
      {description && (
        <p className="max-w-xs text-xs leading-5 text-slate-500">{description}</p>
      )}
      {action}
    </div>
  );
}

export default AdminEmptyState;
