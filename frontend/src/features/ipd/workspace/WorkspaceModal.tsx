import { useEffect, type ReactNode } from 'react';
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`bg-surface rounded-2xl ${maxWidth} w-full max-h-[92vh] flex flex-col shadow-2xl border border-border overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-border bg-surface">
          <h3 className="text-sm sm:text-base font-bold text-foreground truncate">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-muted hover:text-foreground text-xs font-semibold px-2 py-1 rounded-md hover:bg-surface-muted cursor-pointer shrink-0"
            aria-label={t('Close modal')}
          >
            ✕
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}
