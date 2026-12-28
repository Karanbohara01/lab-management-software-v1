import type { ComponentType, ReactNode } from 'react';
import { useT } from '@/i18n';

/** Compact heading used above each dashboard section — title + optional context + a "view all" action. */
export function SectionHeader({
  title,
  description,
  action,
  icon: Icon,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ComponentType<{ className?: string }>;
}) {
  const t = useT();
  return (
    <div className="mb-3.5 flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        {Icon && <Icon className="h-5 w-5 shrink-0" />}
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold tracking-tight text-foreground">{t(title)}</h2>
          {description && <p className="truncate text-xs text-muted-foreground">{t(description)}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
