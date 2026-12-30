import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useTableDensity } from '@/hooks/useTableDensity';
import { Skeleton } from './Skeleton';

export interface Column<T> {
  key: string;
  header: ReactNode;
  /** Cell content for the desktop table. */
  cell: (row: T) => ReactNode;
  className?: string;
  /** Hide this column below the `lg` breakpoint. */
  hideOnMobile?: boolean;
  /** Automatically right-aligns and formats numerical data with tabular numbers. */
  numeric?: boolean;
  /**
   * Entity property this column sorts by, e.g. `patient.fullName`. Omit and the column is not
   * sortable. Sorting is server-side — these lists are paginated, so ordering the twenty rows
   * currently on screen would look right and be wrong.
   */
  sortKey?: string;
}

/** `property,direction` — the shape Spring's Pageable parses, which the list endpoints take. */
export type SortValue = string;

function parseSort(sort: SortValue | undefined): { key: string; desc: boolean } | null {
  if (!sort) return null;
  const [key, dir] = sort.split(',');
  return key ? { key, desc: dir === 'desc' } : null;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  onRowClick?: (row: T) => void;
  /**
   * Where the row leads. Turns the first cell into a real link — focusable, middle-clickable,
   * openable in a new tab — while clicking anywhere on the row still navigates via `onRowClick`.
   */
  rowHref?: (row: T) => string;
  /** Compact card shown per row on small screens. Falls back to the visible columns stacked. */
  mobileCard?: (row: T) => ReactNode;
  /** When true, keeps table headers in place and renders smooth shimmer skeleton rows. */
  loading?: boolean;
  /** Number of skeleton rows to render while loading (default: 5). */
  loadingRows?: number;
  /** Fallback content rendered when not loading and rows are empty. */
  emptyState?: ReactNode;
  /**
   * Which column carries the row link. Defaults to the first.
   *
   * <p>Needed because the first column is not always the one to wrap: with bulk selection on, it
   * is the checkbox — and putting the link there nested an `<input type="checkbox">` inside an
   * `<a>`, which is invalid and makes the checkbox unusable from the keyboard.
   */
  linkColumnKey?: string;
  /** Current sort as `property,direction`; drives `aria-sort` and the header affordance. */
  sort?: SortValue;
  /** Called with the next sort value when a sortable header is activated. */
  onSortChange?: (sort: SortValue) => void;
  /** Enable j/k/Enter keyboard row navigation when the table is interactive (default: true). */
  keyboardNav?: boolean;
}

/** A click that the browser will handle itself (new tab/window) rather than the row handler. */
function opensElsewhere(e: MouseEvent) {
  return e.ctrlKey || e.metaKey || e.shiftKey || e.altKey;
}

/**
 * True when the row's own click handler should stand down: the click already landed on a link or
 * button inside the row (which navigates by itself — running both would push twice), or the user
 * was selecting text rather than opening the row.
 */
function handledByChild(e: MouseEvent) {
  if (e.defaultPrevented) return true;
  if ((e.target as Element | null)?.closest('a,button,input,select,textarea,label')) return true;
  return !!window.getSelection()?.toString();
}

const SKELETON_WIDTHS = [85, 60, 75, 50, 68, 80, 58, 70];

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  rowHref,
  mobileCard,
  loading = false,
  loadingRows = 5,
  emptyState,
  linkColumnKey,
  sort,
  onSortChange,
  keyboardNav = true,
}: DataTableProps<T>) {
  const { isCompact } = useTableDensity();
  const navigate = useNavigate();
  const interactive = !loading && (!!onRowClick || !!rowHref);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const tbodyRef = useRef<HTMLTableSectionElement>(null);
  const activeSort = parseSort(sort);
  const sortable = !!onSortChange;
  const linkKey = linkColumnKey ?? columns[0]?.key;

  // Reset keyboard row cursor whenever the row list refreshes (filter/page change).
  useEffect(() => {
    setFocusedIndex(-1);
  }, [rows]);

  // j / k to step through rows, Enter to open the highlighted row. Suppressed while typing or
  // while a modal/drawer/command palette is open.
  useEffect(() => {
    if (!keyboardNav || !interactive || rows.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;

      if (e.key === 'j') {
        e.preventDefault();
        setFocusedIndex((prev) => (prev < rows.length - 1 ? prev + 1 : 0));
      } else if (e.key === 'k') {
        e.preventDefault();
        setFocusedIndex((prev) => (prev > 0 ? prev - 1 : rows.length - 1));
      } else if (e.key === 'Enter' && focusedIndex >= 0 && focusedIndex < rows.length) {
        const row = rows[focusedIndex]!;
        e.preventDefault();
        if (onRowClick) {
          onRowClick(row);
        } else if (rowHref) {
          navigate(rowHref(row));
        }
      } else if (e.key === 'Escape' && focusedIndex >= 0) {
        setFocusedIndex(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusedIndex, interactive, keyboardNav, navigate, onRowClick, rowHref, rows]);

  useEffect(() => {
    if (focusedIndex < 0) return;
    const rowEl = tbodyRef.current?.querySelector<HTMLElement>(`tr[data-row-idx="${focusedIndex}"]`);
    rowEl?.scrollIntoView?.({ block: 'nearest' });
  }, [focusedIndex]);

  const rowProps = (row: T) => {
    if (!interactive) return {};
    const href = rowHref?.(row);
    return {
      onClick: (e: MouseEvent) => {
        if (handledByChild(e)) return;
        if (href && opensElsewhere(e)) {
          window.open(href, '_blank', 'noopener');
          return;
        }
        onRowClick?.(row);
      },
      // Middle-click opens a background tab, the way a link would.
      onAuxClick: href
        ? (e: MouseEvent) => {
            if (e.button === 1 && !handledByChild(e)) window.open(href, '_blank', 'noopener');
          }
        : undefined,
    };
  };

  /** One column carries the link, so every row has a keyboard-reachable way in. */
  const renderCell = (row: T, col: Column<T>) => {
    const href = col.key === linkKey ? rowHref?.(row) : undefined;
    if (!href) return col.cell(row);
    return (
      <Link
        to={href}
        className="rounded-sm font-medium text-foreground transition-colors hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {col.cell(row)}
      </Link>
    );
  };

  // A sortable table keeps its header when there is nothing to show. Returning only the empty
  // state took the column headers away with it — and with them the only control for changing the
  // sort that produced the empty result, leaving Back or the URL as the way out.
  if (!loading && rows.length === 0 && emptyState && !sortable) {
    return <div className="p-4">{emptyState}</div>;
  }

  return (
    <>
      {/* Desktop / tablet: real table inside a horizontal-scroll container */}
      <div className="touch-scroll hidden overflow-x-auto sm:block [scrollbar-width:thin]">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border/80 bg-surface-muted/60 text-left text-xs font-semibold uppercase tracking-[0.05em] text-muted-foreground">
              {columns.map((col) => {
                const canSort = sortable && !!col.sortKey;
                const isActive = canSort && activeSort?.key === col.sortKey;
                const activeDesc = isActive && !!activeSort?.desc;
                return (
                  <th
                    scope="col"
                    key={col.key}
                    aria-sort={
                      isActive ? (activeDesc ? 'descending' : 'ascending') : canSort ? 'none' : undefined
                    }
                    className={cn(
                      'sticky top-0 z-[1] bg-surface-muted/95 backdrop-blur-sm',
                      isCompact ? 'px-3 py-2' : 'px-4 py-2.5',
                      col.numeric && 'text-right',
                      col.hideOnMobile && 'hidden lg:table-cell',
                      col.className,
                    )}
                  >
                    {canSort ? (
                      <button
                        type="button"
                        // Ascending first on a fresh column, then flip. Never cycles back to
                        // "unsorted" — a list with no order is not a state anyone asks for.
                        onClick={() =>
                          onSortChange?.(`${col.sortKey},${isActive && !activeDesc ? 'desc' : 'asc'}`)
                        }
                        className={cn(
                          'group/sort inline-flex items-center gap-1.5 rounded-sm uppercase tracking-[0.06em] transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          col.numeric && 'flex-row-reverse',
                          isActive && 'text-foreground',
                        )}
                      >
                        {col.header}
                        {isActive ? (
                          activeDesc ? (
                            <ArrowDown className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                          ) : (
                            <ArrowUp className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                          )
                        ) : (
                          <ArrowUpDown
                            className="h-3 w-3 shrink-0 opacity-35 transition-opacity group-hover/sort:opacity-75"
                            aria-hidden
                          />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody ref={tbodyRef}>
            {loading ? (
              Array.from({ length: loadingRows }).map((_, r) => (
                <tr key={`skeleton-row-${r}`} className="border-b border-border last:border-0">
                  {columns.map((col, c) => (
                    <td
                      key={`skeleton-col-${col.key}-${c}`}
                      className={cn(
                        'px-4 py-3.5',
                        col.numeric && 'text-right',
                        col.hideOnMobile && 'hidden lg:table-cell',
                      )}
                    >
                      <Skeleton
                        className={cn('h-4', col.numeric && 'ml-auto')}
                        style={{ width: `${SKELETON_WIDTHS[(r + c) % SKELETON_WIDTHS.length]}%` }}
                      />
                    </td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-6">
                  {emptyState}
                </td>
              </tr>
            ) : (
              rows.map((row, idx) => {
                const isKeyboardActive = idx === focusedIndex;
                return (
                <tr
                  key={rowKey(row)}
                  data-row-idx={idx}
                  data-keyboard-active={isKeyboardActive ? 'true' : undefined}
                  {...rowProps(row)}
                  className={cn(
                    'group border-b border-border/60 last:border-0 transition-colors duration-100',
                    isKeyboardActive
                      ? 'bg-primary/[0.08] ring-1 ring-inset ring-primary/35'
                      : interactive
                        ? 'cursor-pointer hover:bg-primary/[0.04]'
                        : 'hover:bg-surface-muted/45',
                  )}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        isCompact ? 'px-3 py-2.5 text-sm' : 'px-4 py-3.5 text-sm',
                        'text-foreground',
                        col.numeric && 'text-right tabular-nums',
                        col.hideOnMobile && 'hidden lg:table-cell',
                        col.className,
                      )}
                    >
                      {renderCell(row, col)}
                    </td>
                  ))}
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile: stacked cards */}
      <ul className="divide-y divide-border sm:hidden">
        {loading ? (
          Array.from({ length: loadingRows }).map((_, r) => (
            <li key={`skeleton-mobile-${r}`} className="space-y-2 px-4 py-3">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3.5 w-1/2" />
            </li>
          ))
        ) : (
          rows.map((row) => (
            <li
              key={rowKey(row)}
              {...rowProps(row)}
              className={cn(
                'px-4 py-3 transition-colors',
                interactive && 'cursor-pointer active:bg-surface-muted',
              )}
            >
              {mobileCard ? (
                mobileCard(row)
              ) : (
                <dl className="space-y-1.5">
                  {columns.map((col) => (
                    <div key={col.key} className="flex items-baseline justify-between gap-3 text-sm">
                      <dt className="shrink-0 text-xs font-medium text-muted">{col.header}</dt>
                      <dd
                        className={cn(
                          'min-w-0 break-words text-right text-foreground',
                          col.numeric && 'tabular-nums',
                        )}
                      >
                        {renderCell(row, col)}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </li>
          ))
        )}
      </ul>
    </>
  );
}
