import type { ReactNode } from 'react';
import { Inbox, ServerCrash } from 'lucide-react';
import { translate, getLocale } from '@/i18n';
import { Button } from './Button';
import { Spinner } from './Spinner';

/** Standard full-panel states so every page handles loading / empty / error consistently. */

export function LoadingState({ label }: { label?: string }) {
  const resolved = label ?? translate(getLocale(), 'Loading…');
  return (
    <div className="flex min-h-48 items-center justify-center py-12">
      <Spinner label={resolved} />
    </div>
  );
}

export function ErrorState({
  title,
  message,
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  const resolvedTitle = title ?? translate(getLocale(), 'Something went wrong');
  return (
    <div className="flex min-h-48 flex-col items-center justify-center gap-3 px-4 py-12 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-danger/20 bg-danger/10 text-danger shadow-xs">
        <ServerCrash className="h-5 w-5" aria-hidden />
      </div>
      <div className="max-w-sm">
        <p className="text-sm font-semibold text-foreground">{resolvedTitle}</p>
        {message && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{message}</p>}
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {translate(getLocale(), 'Try again')}
        </Button>
      )}
    </div>
  );
}

/**
 * Placeholder rows shaped like the table that's about to load, instead of a spinner that
 * disconnects from the content — reduces layout shift and reads as "this is loading" faster than
 * a centered spinner does. Column widths are varied per row so it doesn't look like a static grid.
 */
export function TableSkeleton({ columns = 4, rows = 6 }: { columns?: number; rows?: number }) {
  const widths = [88, 64, 76, 52, 68, 80, 60, 72];
  return (
    <div className="animate-pulse" aria-hidden="true">
      <div className="hidden sm:block">
        <table className="w-full text-sm">
          <tbody>
            {Array.from({ length: rows }).map((_, r) => (
              <tr key={r} className="border-b border-border last:border-0">
                {Array.from({ length: columns }).map((__, c) => (
                  <td key={c} className="px-4 py-3">
                    <div
                      className="h-4 rounded bg-surface-muted"
                      style={{ width: `${widths[(r + c) % widths.length]}%` }}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-border sm:hidden">
        {Array.from({ length: rows }).map((_, r) => (
          <li key={r} className="space-y-2 px-4 py-3">
            <div className="h-4 rounded bg-surface-muted" style={{ width: `${widths[r % widths.length]}%` }} />
            <div className="h-3 w-1/3 rounded bg-surface-muted" />
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The same placeholder, as bare `<tr>`s for a hand-rolled table's `<tbody>`.
 *
 * <p>{@link TableSkeleton} renders its own `<table>`, so it cannot go inside one. Panels that were
 * printing a sentence — "Loading contract rates…" — in a `colSpan` cell use this instead, which
 * keeps the column widths steady while the data arrives.
 */
export function TableRowsSkeleton({ columns = 4, rows = 4 }: { columns?: number; rows?: number }) {
  const widths = [88, 64, 76, 52, 68, 80, 60, 72];
  return (
    <>
      {Array.from({ length: rows }).map((_, r) => (
        <tr key={r} className="animate-pulse border-b border-border last:border-0" aria-hidden="true">
          {Array.from({ length: columns }).map((__, c) => (
            <td key={c} className="px-3 py-2.5">
              <div
                className="h-3.5 rounded bg-surface-muted"
                style={{ width: `${widths[(r + c) % widths.length]}%` }}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function EmptyState({
  title,
  message,
  action,
  icon,
}: {
  title: string;
  message?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center gap-3 px-4 py-12 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-border/70 bg-surface-muted/60 text-muted-foreground shadow-xs">
        {icon ?? <Inbox className="h-5 w-5" aria-hidden />}
      </div>
      <div className="max-w-sm">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        {message && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{message}</p>}
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
