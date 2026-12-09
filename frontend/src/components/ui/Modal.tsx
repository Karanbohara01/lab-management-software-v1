import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { AlertTriangle, X } from 'lucide-react';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { useT, translate, getLocale } from '@/i18n';
import { cn } from '@/lib/cn';
import { Button } from './Button';

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';
export type ModalTone = 'primary' | 'danger' | 'warning' | 'success';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  /** Optional leading icon rendered in a subtle tonal badge in the header. */
  icon?: ReactNode;
  /** Optional status pill or metadata badge rendered inline next to the title. */
  badge?: ReactNode;
  /** Controls the top hairline accent bar color. Defaults to brand primary. */
  tone?: ModalTone;
  children: ReactNode;
  footer?: ReactNode;
  size?: ModalSize;
  className?: string;
  /** Removes body padding for edge-to-edge layouts (e.g. split panes or full-bleed tables). */
  flush?: boolean;
  /**
   * Set while the form inside has unsaved edits. Escape, the backdrop and the close button then
   * ask before discarding (an inline strip in the footer — a second dialog would fight this one's
   * focus trap). Call sites that have their own Cancel button should route it through
   * `requestClose` from `useModalClose` so it asks too.
   */
  confirmClose?: boolean;
}

const SIZES: Record<ModalSize, string> = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-xl',
  lg: 'sm:max-w-3xl',
  xl: 'sm:max-w-5xl',
  '2xl': 'sm:max-w-6xl',
  full: 'sm:max-w-[min(94vw,1400px)]',
};

const TOP_ACCENT: Record<ModalTone, string> = {
  primary: 'from-primary via-primary/80 to-sky-500/75',
  danger: 'from-danger via-rose-500 to-danger/60',
  warning: 'from-warning via-amber-500 to-warning/60',
  success: 'from-success via-emerald-500 to-success/60',
};

const ICON_TONE: Record<ModalTone, string> = {
  primary: 'bg-primary/10 text-primary ring-primary/15',
  danger: 'bg-danger/10 text-danger ring-danger/20',
  warning: 'bg-warning/10 text-warning ring-warning/20',
  success: 'bg-success/10 text-success ring-success/20',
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

/**
 * Structured visual section inside modals — groups related fields with a crisp surface tint,
 * header, optional icon/description, and right-aligned action slot so complex forms stay scannable.
 */
export function ModalSection({
  title,
  description,
  icon,
  action,
  children,
  className,
}: {
  title?: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'rounded-xl border border-border/80 bg-surface-muted/35 p-3.5 sm:p-4 space-y-3.5',
        className,
      )}
    >
      {(title || description || action) && (
        <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-border/60 pb-2.5">
          <div className="flex min-w-0 items-start gap-2.5">
            {icon && (
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface text-primary shadow-sm ring-1 ring-border/80">
                {icon}
              </span>
            )}
            <div className="min-w-0">
              {title && (
                <h3 className="text-xs font-semibold uppercase tracking-[0.04em] text-foreground">
                  {title}
                </h3>
              )}
              {description && <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p>}
            </div>
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * Tactile enterprise toggle card for boolean policies inside modals (replaces bare checkboxes).
 */
export function ModalToggleCard({
  checked,
  onChange,
  title,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label
      className={cn(
        'group flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3 transition-all duration-150',
        checked
          ? 'border-primary/40 bg-primary/[0.04] shadow-[0_1px_2px_hsl(208_86%_27%/0.06)]'
          : 'border-border/80 bg-surface hover:border-muted/50',
        disabled && 'cursor-not-allowed opacity-60',
      )}
    >
      <div className="min-w-0 space-y-0.5">
        <span className="block text-[13px] font-medium leading-snug text-foreground">{title}</span>
        {description && <span className="block text-xs leading-relaxed text-muted">{description}</span>}
      </div>
      <span className="relative mt-0.5 inline-flex shrink-0 items-center">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden
          className={cn(
            'h-5 w-9 rounded-full border transition-colors duration-150',
            'peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2',
            checked ? 'border-primary bg-primary' : 'border-input bg-surface-muted',
          )}
        />
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-150',
            checked && 'translate-x-4',
          )}
        />
      </span>
    </label>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  icon,
  badge,
  tone = 'primary',
  children,
  footer,
  size = 'md',
  confirmClose,
  flush = false,
  className,
}: ModalProps) {
  const titleId = useId();
  const descId = useId();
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
      <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-5 md:p-6">
        <motion.div
          initial={skipMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.16 }}
          className="absolute inset-0 bg-slate-950/55 backdrop-blur-[5px] dark:bg-black/70"
          onClick={requestClose}
          aria-hidden
        />
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={description ? descId : undefined}
          tabIndex={-1}
          initial={skipMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={SPRING_SNAPPY}
          className={cn(
            'relative z-10 flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-border/90 bg-surface',
            'shadow-[0_28px_75px_-16px_rgba(15,23,42,0.42),0_8px_24px_-8px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/10 dark:ring-white/10',
            'sm:max-h-[min(90dvh,900px)] sm:rounded-2xl',
            SIZES[size],
            className,
          )}
        >
          {/* Crisp top tonal accent strip */}
          <div className={cn('h-[3px] w-full shrink-0 bg-gradient-to-r', TOP_ACCENT[tone])} aria-hidden />

          {/* Mobile sheet grab handle */}
          <div className="flex justify-center bg-surface-muted/65 pt-2 sm:hidden" aria-hidden>
            <span className="h-1 w-10 rounded-full bg-border" />
          </div>

          {/* Elevated Modal Header */}
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border bg-surface-muted/65 px-4 py-3.5 dark:bg-surface-muted/45 sm:px-6 sm:py-4">
            <div className="flex min-w-0 items-start gap-3">
              {icon && (
                <span
                  className={cn(
                    'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1',
                    ICON_TONE[tone],
                  )}
                  aria-hidden
                >
                  {icon}
                </span>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id={titleId}
                    className="text-base font-semibold leading-snug tracking-tight text-foreground sm:text-[1.0625rem]"
                  >
                    {title}
                  </h2>
                  {badge}
                </div>
                {description && (
                  <p id={descId} className="mt-0.5 text-xs leading-relaxed text-muted sm:text-[13px]">
                    {description}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <kbd className="hidden select-none rounded-md border border-border/90 bg-surface px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted shadow-[0_1px_0_rgba(15,23,42,0.06)] sm:inline-block">
                ESC
              </kbd>
              <button
                type="button"
                onClick={requestClose}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border/70 bg-surface/90 text-muted shadow-sm transition-all hover:border-border hover:bg-surface hover:text-foreground active:scale-95"
                aria-label={translate(getLocale(), 'Close dialog')}
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div
            className={cn(
              'flex-1 overflow-y-auto overscroll-contain bg-surface',
              '[scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar-track]:bg-transparent',
              !flush && 'px-4 py-4 sm:px-6 sm:py-5',
            )}
          >
            {children}
          </div>

          {/* Sticky Footer or Unsaved Changes Prompt */}
          {asking ? (
            <div className="flex shrink-0 flex-col gap-3 border-t border-warning/35 bg-warning/10 px-4 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:pb-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-warning/15 text-warning">
                  <AlertTriangle className="h-4 w-4" aria-hidden />
                </span>
                <p className="text-sm font-medium text-foreground">
                  {translate(getLocale(), 'Discard your unsaved changes?')}
                </p>
              </div>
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
              <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-border bg-surface-muted/55 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:bg-surface-muted/40 sm:px-6 sm:py-3.5 sm:pb-3.5">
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
