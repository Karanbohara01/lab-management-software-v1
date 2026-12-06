import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { useT, translate, getLocale } from '@/i18n';
import { cn } from '@/lib/cn';
import { Button } from './Button';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
  /**
   * Set while the form inside has unsaved edits. Escape, the backdrop and the close button then
   * ask before discarding (an inline strip in the footer — a second dialog would fight this one's
   * focus trap). Call sites that have their own Cancel button should route it through
   * `requestClose` from `useModalClose` so it asks too.
   */
  confirmClose?: boolean;
}

const SIZES: Record<NonNullable<ModalProps['size']>, string> = {
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
  '2xl': 'sm:max-w-6xl',
};

const RequestCloseContext = createContext<(() => void) | null>(null);

export function useModalRequestClose(): () => void {
  const requestClose = useContext(RequestCloseContext);
  return requestClose ?? (() => undefined);
}

export function ModalCancelButton({ children }: { children?: ReactNode }) {
  const t = useT();
  const requestClose = useModalRequestClose();
  return (
    <Button variant="secondary" type="button" onClick={requestClose}>
      {children ?? t('Cancel')}
    </Button>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  confirmClose,
  className,
}: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState(false);
  const skipMotion = isTestEnv();

  const requestClose = useCallback(() => {
    if (confirmClose) setAsking(true);
    else onClose();
  }, [confirmClose, onClose]);

  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;

  // A modal that reopens shouldn't still be asking about the last time it closed.
  useEffect(() => {
    if (!open) setAsking(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        requestCloseRef.current();
        return;
      }
      if (e.key === 'Tab') {
        const items = focusable();
        const first = items[0];
        const last = items[items.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKey);
    const previouslyFocused = document.activeElement as HTMLElement | null;
    (dialog?.querySelector<HTMLElement>('[data-autofocus]') ?? focusable()[0] ?? dialog)?.focus();
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      previouslyFocused?.focus();
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <RequestCloseContext.Provider value={requestClose}>
      <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
        <motion.div
          initial={skipMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.18 }}
          className="absolute inset-0 bg-foreground/50 backdrop-blur-[3px]"
          onClick={requestClose}
          aria-hidden
        />
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          tabIndex={-1}
          initial={skipMotion ? false : { opacity: 0, y: 16, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={SPRING_SNAPPY}
          className={cn(
            'relative z-10 flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-border/80 bg-surface shadow-[0_24px_60px_-15px_hsl(220_43%_11%/0.28)] ring-1 ring-black/5 dark:ring-white/10 sm:rounded-2xl',
            SIZES[size],
            className,
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-border/80 bg-gradient-to-b from-surface-muted/40 to-surface px-5 py-4 sm:px-6">
            <div className="min-w-0">
              <h2 id="modal-title" className="text-heading-4 font-semibold tracking-tight text-foreground">
                {title}
              </h2>
              {description && <p className="mt-0.5 text-caption text-muted">{description}</p>}
            </div>
            <button
              type="button"
              onClick={requestClose}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
              aria-label={translate(getLocale(), 'Close dialog')}
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5 [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar-track]:bg-transparent">
            {children}
          </div>

          {asking ? (
            <div className="flex flex-col gap-3 border-t border-warning/30 bg-warning/10 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="text-sm font-medium text-foreground">{translate(getLocale(), 'Discard your unsaved changes?')}</p>
              <div className="flex shrink-0 justify-end gap-2">
                <Button variant="secondary" size="sm" type="button" onClick={() => setAsking(false)}>
                  {translate(getLocale(), 'Keep editing')}
                </Button>
                <Button variant="danger" size="sm" type="button" onClick={onClose}>
                  {translate(getLocale(), 'Discard')}
                </Button>
              </div>
            </div>
          ) : (
            footer && (
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/80 bg-surface-muted/35 px-5 py-3.5 sm:px-6">
                {footer}
              </div>
            )
          )}
        </motion.div>
      </div>
    </RequestCloseContext.Provider>,
    document.body,
  );
}
