import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { cn } from '@/lib/cn';

export interface WorkspaceModalProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  maxWidth?: string;
  onClose: () => void;
  children: ReactNode;
}

/** Enterprise IPD workstation modal shell matching the shared <Modal> visual language. */
export function WorkspaceModal({
  title,
  description,
  icon,
  maxWidth = 'sm:max-w-xl',
  onClose,
  children,
}: WorkspaceModalProps) {
  const t = useT();
  const skipMotion = isTestEnv();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const content = (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-5 md:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={skipMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.16 }}
        className="absolute inset-0 bg-slate-950/55 backdrop-blur-[5px] dark:bg-black/70"
        aria-hidden
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        initial={skipMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={SPRING_SNAPPY}
        className={cn(
          'relative z-10 flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-border/90 bg-surface',
          'shadow-[0_28px_75px_-16px_rgba(15,23,42,0.42),0_8px_24px_-8px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/10 dark:ring-white/10',
          'sm:max-h-[min(90dvh,900px)] sm:rounded-2xl',
          maxWidth,
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-[3px] w-full shrink-0 bg-gradient-to-r from-primary via-primary/80 to-sky-500/75" aria-hidden />
        <div className="flex justify-center bg-surface-muted/65 pt-2 sm:hidden" aria-hidden>
          <span className="h-1 w-10 rounded-full bg-border" />
        </div>
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border bg-surface-muted/65 px-4 py-3.5 dark:bg-surface-muted/45 sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-start gap-3">
            {icon && (
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
                {icon}
              </span>
            )}
            <div className="min-w-0">
              <h3 className="truncate text-base font-semibold leading-snug tracking-tight text-foreground sm:text-[1.0625rem]">
                {title}
              </h3>
              {description && <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p>}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <kbd className="hidden select-none rounded-md border border-border/90 bg-surface px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted shadow-[0_1px_0_rgba(15,23,42,0.06)] sm:inline-block">
              ESC
            </kbd>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border/70 bg-surface/90 text-muted shadow-sm transition-all hover:border-border hover:bg-surface hover:text-foreground active:scale-95"
              aria-label={t('Close modal')}
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain bg-surface px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-5 [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar-track]:bg-transparent">
          {children}
        </div>
      </motion.div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
