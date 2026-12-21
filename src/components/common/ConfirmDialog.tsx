'use client';

import { useEffect, useId, useRef } from 'react';
import { AlertCircle, CheckCircle, X } from 'lucide-react';
import { Button } from '@/components/atoms/button';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  mode: 'danger' | 'default';
  pending?: boolean;
  error?: string;
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open, title, description, mode, pending = false, error, confirmLabel = 'Təsdiqlə', onClose, onConfirm,
}: ConfirmDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, [open]);

  const Icon = mode === 'danger' ? AlertCircle : CheckCircle;

  return (
    <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={descriptionId}
      aria-busy={pending} className="m-auto w-[calc(100%_-_2rem)] max-w-md rounded-ui bg-ui-surface p-0 text-ui-ink shadow-2xl backdrop:bg-black/55 dark:bg-slate-900 dark:text-white"
      onCancel={event => { event.preventDefault(); if (!pending) onClose(); }}
      onClick={event => { if (event.target === event.currentTarget && !pending) onClose(); }}>
      <div className="p-6">
        <div className="flex items-start gap-4">
          <span className={`grid size-10 shrink-0 place-items-center rounded-full ${mode === 'danger' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
            <Icon size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-lg font-bold">{title}</h2>
            <p id={descriptionId} className="mt-1 break-words text-sm text-slate-600 dark:text-slate-300">{description}</p>
          </div>
          <button type="button" aria-label="Pəncərəni bağla" disabled={pending} onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-slate-100 focus-visible:outline-2 dark:hover:bg-slate-800">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button autoFocus variant="secondary" size="sm" disabled={pending} onClick={onClose}>İmtina et</Button>
          <Button variant={mode === 'danger' ? 'danger' : 'primary'} size="sm" loading={pending} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
