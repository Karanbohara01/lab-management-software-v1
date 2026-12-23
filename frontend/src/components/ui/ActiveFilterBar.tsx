import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';

export interface ActiveFilterChip {
  key: string;
  label: string;
  value: string;
  onRemove: () => void;
}

/**
 * Compact active-filter chips strip rendered below list toolbars so staff can see every applied
 * filter at a glance and clear individual filters or all filters in a single click.
 */
export function ActiveFilterBar({
  chips,
  onClearAll,
  className,
}: {
  chips: ActiveFilterChip[];
  onClearAll?: () => void;
  className?: string;
}) {
  const t = useT();
  if (chips.length === 0) return null;

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-1.5 border-b border-border/80 bg-surface-muted/30 px-4 py-2 text-xs',
        className,
      )}
    >
      <span className="mr-1 text-[11px] font-medium text-muted">{t('Active filters')}:</span>
      {chips.map((chip) => (
        <span
          key={chip.key}
          className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/[0.07] py-0.5 pl-2.5 pr-1 text-[11px] font-medium text-primary"
        >
          <span className="text-muted">{chip.label}:</span>
          <span className="max-w-[12rem] truncate font-semibold text-foreground">{chip.value}</span>
          <button
            type="button"
            onClick={chip.onRemove}
            aria-label={t('Remove filter {label}', { label: chip.label })}
            className="ml-0.5 rounded-full p-0.5 text-muted transition-colors hover:bg-primary/15 hover:text-primary"
          >
            <X className="h-3 w-3" aria-hidden />
          </button>
        </span>
      ))}
      {onClearAll && chips.length > 1 && (
        <button
          type="button"
          onClick={onClearAll}
          className="ml-auto rounded-md px-2 py-0.5 text-[11px] font-semibold text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
        >
          {t('Clear all')}
        </button>
      )}
    </div>
  );
}
