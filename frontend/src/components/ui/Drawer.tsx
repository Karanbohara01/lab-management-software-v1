import { useEffect, useId, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { isTestEnv } from '@/components/ui/motion';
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
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border/60 bg-surface px-5 pt-5 pb-4">
        <div className="flex min-w-0 items-start gap-3">
          {icon && (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id={titleId} className="line-clamp-2 text-[1.0625rem] font-semibold tracking-[-0.015em] text-foreground sm:truncate">
                {title}
              </h2>
              {badge}
            </div>
            {subtitle && <p className="mt-0.5 truncate text-[13px] text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          title={t('Close (Esc)')}
          aria-label={t('Close')}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>

      {footer && (
        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border/60 bg-surface-muted/30 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] dark:bg-surface-muted/20 sm:pb-3.5">
          {footer}
        </footer>
      )}
    </>
  );

  return createPortal(
    <div className="fixed inset-0 z-40 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px] animate-fade-in dark:bg-black/60"
        onClick={onClose}
        aria-hidden
      />
      {skipMotion ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className={cn(
            'relative z-10 flex h-full w-full flex-col border-l border-border/80 bg-surface shadow-[0_24px_60px_-12px_rgba(15,23,42,0.28)]',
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
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className={cn(
            'relative z-10 flex h-full w-full flex-col border-l border-border/80 bg-surface shadow-[0_24px_60px_-12px_rgba(15,23,42,0.28)]',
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
