import { useEffect, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { useT } from '@/i18n';

export interface WorkspaceModalProps {
  title: string;
  maxWidth?: string;
  onClose: () => void;
  children: ReactNode;
}

/** The modal shell every workstation dialog sits in: backdrop click and Escape both close it. */
export function WorkspaceModal({ title, maxWidth = 'max-w-lg', onClose, children }: WorkspaceModalProps) {
  const t = useT();
  const skipMotion = isTestEnv();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/50 backdrop-blur-[3px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={skipMotion ? false : { opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={SPRING_SNAPPY}
        className={`flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-border/80 bg-surface shadow-[0_24px_60px_-15px_hsl(220_43%_11%/0.28)] ring-1 ring-black/5 dark:ring-white/10 sm:rounded-2xl ${maxWidth}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border/80 bg-gradient-to-b from-surface-muted/40 to-surface px-5 py-4 sm:px-6">
          <h3 className="truncate text-sm font-semibold tracking-tight text-foreground sm:text-base">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label={t('Close modal')}
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar-track]:bg-transparent">
          {children}
        </div>
      </motion.div>
    </div>
  );
}
