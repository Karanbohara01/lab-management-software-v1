import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { Button } from './Button';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';

export interface PaginationProps {
  page: number; // zero-based
  totalPages: number;
  totalElements: number;
  onPageChange: (page: number) => void;
  /**
   * Rows per page. Pass with `onPageSizeChange` to offer the selector; omit and it is hidden.
   * Options are per-list rather than global — a backlog of tubes and a list of QC materials do
   * not want the same choices.
   */
  pageSize?: number;
  pageSizeOptions?: readonly number[];
  onPageSizeChange?: (size: number) => void;
}

/**
 * Page numbers to show, with `null` marking a gap.
 *
 * <p>Always the first and last page, the current page and one either side. A backlog of forty
 * pages was reachable only by clicking Next thirty-nine times.
 */
export function pageWindow(page: number, totalPages: number): (number | null)[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i);

  const out: (number | null)[] = [0];
  const from = Math.max(1, Math.min(page - 1, totalPages - 4));
  const to = Math.min(totalPages - 2, Math.max(page + 1, 3));

  if (from > 1) out.push(null);
  for (let i = from; i <= to; i++) out.push(i);
  if (to < totalPages - 2) out.push(null);

  out.push(totalPages - 1);
  return out;
}

export function Pagination({
  page,
  totalPages,
  totalElements,
  onPageChange,
  pageSize,
  pageSizeOptions,
  onPageSizeChange,
}: PaginationProps) {
  const t = useT();
  const showSizes = pageSize != null && !!onPageSizeChange && !!pageSizeOptions?.length;

  // Still render for a single page when the size selector is on: hiding the bar once everything
  // fits made the selector a one-way door — choose 100, the list collapses to one page, and the
  // control for choosing a smaller size disappears with it.
  if (totalElements === 0 || (totalPages <= 1 && !showSizes)) return null;

  const pages = pageWindow(page, Math.max(totalPages, 1));

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 bg-surface-muted/20 px-4 py-2.5 text-xs">
      <div className="flex items-center gap-3">
        <p className="tabular-nums text-muted-foreground">
          {t('Page {page} of {totalPages}', { page: page + 1, totalPages: Math.max(totalPages, 1) })}
          <span className="hidden sm:inline"> · {t('{total} total', { total: totalElements })}</span>
        </p>
        {showSizes && (
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {t('Per page')}
            <select
              className="h-7 rounded-lg border border-input bg-surface px-2 text-xs font-medium text-foreground transition-colors hover:border-foreground/25 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <nav className="flex items-center gap-1" aria-label={t('Pagination')}>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(0)}
          disabled={page <= 0}
          aria-label={t('First page')}
        >
          <ChevronsLeft className="h-3.5 w-3.5" aria-hidden />
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 0}
          aria-label={t('Previous page')}
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
        </Button>

        <span className="hidden items-center gap-1 px-0.5 sm:flex">
          {pages.map((p, i) =>
            p === null ? (
              <span key={`gap-${i}`} className="px-1.5 text-muted-foreground" aria-hidden>
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onPageChange(p)}
                aria-label={t('Page {page}', { page: p + 1 })}
                aria-current={p === page ? 'page' : undefined}
                className={cn(
                  'inline-flex h-8 min-w-[2rem] items-center justify-center rounded-lg px-2 text-xs font-medium tabular-nums transition-colors cursor-pointer',
                  p === page
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:bg-surface-muted hover:text-foreground',
                )}
              >
                {p + 1}
              </button>
            ),
          )}
        </span>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(page + 1)}
          disabled={page + 1 >= totalPages}
          aria-label={t('Next page')}
        >
          <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onPageChange(Math.max(totalPages - 1, 0))}
          disabled={page + 1 >= totalPages}
          aria-label={t('Last page')}
        >
          <ChevronsRight className="h-3.5 w-3.5" aria-hidden />
        </Button>
      </nav>
    </div>
  );
}
