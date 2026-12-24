import { useEffect, useId, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';

export type DrawerSize = 'sm' | 'md' | 'lg' | 'xl';

const WIDTHS: Record<DrawerSize, string> = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  badge?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: DrawerSize;
  className?: string;
}

/**
 * Right-hand slide-over panel for quick-viewing or editing a record without leaving a list page's
 * scroll position or filters. Portaled to `document.body`, Escape-dismissible, and focus-safe.
 */
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  icon,
  badge,
  children,
  footer,
  size = 'md',
  className,
}: DrawerProps) {
  const t = useT();
  const titleId = useId();
  const skipMotion = isTestEnv();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const panelContent = (
    <>
      <div className="h-1 w-full shrink-0 bg-gradient-to-r from-primary via-primary/80 to-sky-500/75" aria-hidden />
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border bg-surface px-4 py-3.5 sm:px-5 sm:py-4">
        <div className="flex min-w-0 items-start gap-3">
          {icon && (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary ring-1 ring-primary/15">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id={titleId} className="line-clamp-2 text-heading-4 text-foreground sm:truncate">
                {title}
              </h2>
              {badge}
            </div>
            {subtitle && <p className="mt-0.5 truncate text-xs text-muted">{subtitle}</p>}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('Close')}
          className="shrink-0 rounded-md p-1.5 text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3.5 sm:px-5 sm:py-4">{children}</div>

      {footer && (
        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border bg-surface-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 sm:pb-3">
          {footer}
        </footer>
      )}
    </>
  );

  return createPortal(
    <div className="fixed inset-0 z-40 flex justify-end">
      <div
        className="fixed inset-0 bg-foreground/40 backdrop-blur-[1.5px] animate-fade-in"
        onClick={onClose}
        aria-hidden
      />
      {skipMotion ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className={cn(
            'relative z-10 flex h-full w-full flex-col border-l border-border bg-surface shadow-2xl',
            WIDTHS[size],
            className,
          )}
        >
          {panelContent}
        </div>
      ) : (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          transition={SPRING_SNAPPY}
          className={cn(
            'relative z-10 flex h-full w-full flex-col border-l border-border bg-surface shadow-2xl',
            WIDTHS[size],
            className,
          )}
        >
          {panelContent}
        </motion.div>
      )}
    </div>,
    document.body,
  );
}
