// src/components/atoms/modal.tsx
'use client';

import { AnimatePresence, motion } from '@/lib/motion';
import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Button } from './button';

const modalPanelVariants = cva(
  'bg-white rounded-3xl shadow-2xl w-full max-h-[92vh] overflow-hidden flex flex-col relative',
  {
    variants: {
      size: {
        sm: 'max-w-md',
        md: 'max-w-lg',
        lg: 'max-w-2xl',
        xl: 'max-w-4xl',
        full: 'max-w-[95vw] h-[92vh]',
      },
    },
    defaultVariants: { size: 'xl' },
  }
);

type ModalProps = VariantProps<typeof modalPanelVariants> & {
  isOpen: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  className?: string;
  /** false → backdrop klik bağlamır */
  closeOnBackdrop?: boolean;
  /** false → ESC bağlamır */
  closeOnEsc?: boolean;
  footer?: ReactNode;
};

export const Modal = ({
  isOpen,
  onClose,
  title,
  children,
  className,
  size,
  closeOnBackdrop = true,
  closeOnEsc = true,
  footer,
}: ModalProps) => {
  const panelRef = useRef<HTMLDivElement>(null);

  // ESC + body scroll kilidi
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closeOnEsc) onClose();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Fokus panelə — keyboard istifadəçiləri üçün
    panelRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose, closeOnEsc]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-black/50 flex items-center justify-center p-4 backdrop-blur-sm"
          onClick={closeOnBackdrop ? onClose : undefined}
          role="presentation"
        >
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === 'string' ? title : undefined}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.94, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
            className={modalPanelVariants({ size, className })}
            onClick={(e) => e.stopPropagation()}
          >
            {(title || true) && (
              <div className="sticky top-0 bg-white/95 backdrop-blur z-10 px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4 shrink-0">
                <div className="min-w-0">{typeof title === 'string' ? <h2 className="text-lg font-bold text-slate-900 truncate">{title}</h2> : title}</div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onClose}
                  className="rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
                  title="Bağla"
                  aria-label="Modalı bağla"
                >
                  <X className="w-5 h-5" />
                </Button>
              </div>
            )}
            <div className="grow overflow-y-auto">{children}</div>
            {footer && <div className="shrink-0 border-t border-slate-100 bg-slate-50/60 px-6 py-4">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export { modalPanelVariants };
export default Modal;
