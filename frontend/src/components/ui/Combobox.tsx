import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, Loader2, Plus, Search, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { DropdownPortal } from './DropdownPortal';

export interface ComboboxOption {
  value: string;
  label: string;
  description?: string;
  badge?: string;
  disabled?: boolean;
}

export interface ComboboxProps {
  label?: string;
  error?: string;
  options: ComboboxOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  clearable?: boolean;
  loading?: boolean;
  onSearchChange?: (query: string) => void;
  /** Allows typing a custom value and adding it directly from the dropdown when not listed. */
  creatable?: boolean;
  createLabel?: (query: string) => string;
  onCreateOption?: (value: string) => void;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Searchable single-select rendered via portal so it never clips inside modals or tables.
 */
export function Combobox({
  label,
  error,
  options,
  value,
  onChange,
  placeholder = 'Search…',
  searchPlaceholder,
  emptyMessage = 'No matches',
  disabled,
  clearable = true,
  loading = false,
  onSearchChange,
  creatable = false,
  createLabel,
  onCreateOption,
  size = 'md',
  className,
}: ComboboxProps) {
  const generatedId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const portalRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const selected = options.find((o) => o.value === value) ?? null;

  const filtered = useMemo(() => {
    if (onSearchChange) return options;
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.description && o.description.toLowerCase().includes(q)) ||
        (o.badge && o.badge.toLowerCase().includes(q)),
    );
  }, [options, query, onSearchChange]);

  useEffect(() => {
    if (!open) return;
    function onDocMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        (!portalRef.current || !portalRef.current.contains(target))
      ) {
        setOpen(false);
        setQuery('');
        onSearchChange?.('');
      }
    }
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, [open, onSearchChange]);

  useEffect(() => {
    if (open) {
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    listRef.current?.children[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const trimmedQuery = query.trim();
  const canCreate =
    creatable &&
    trimmedQuery.length > 0 &&
    !options.some(
      (o) =>
        o.value.toLowerCase() === trimmedQuery.toLowerCase() ||
        o.label.toLowerCase() === trimmedQuery.toLowerCase(),
    );
  const totalItems = filtered.length + (canCreate ? 1 : 0);

  const choose = (opt: ComboboxOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    setQuery('');
    onSearchChange?.('');
  };

  const createCurrent = () => {
    if (!canCreate) return;
    onCreateOption?.(trimmedQuery);
    onChange(trimmedQuery);
    setOpen(false);
    setQuery('');
    onSearchChange?.('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, Math.max(0, totalItems - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex < filtered.length && filtered[activeIndex]) {
        choose(filtered[activeIndex]);
      } else if (canCreate) {
        createCurrent();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      setQuery('');
      onSearchChange?.('');
      triggerRef.current?.focus();
    }
  };

  const listboxId = `${generatedId}-listbox`;

  return (
    <div className={cn('flex flex-col gap-1.5', className)} ref={rootRef}>
      {label && (
        <label htmlFor={generatedId} className="text-[13px] font-medium leading-tight text-foreground/90">
          {label}
        </label>
      )}
      <div className="relative">
        <button
          ref={triggerRef}
          type="button"
          id={generatedId}
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listboxId}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            'flex w-full items-center justify-between gap-2 rounded-lg border bg-surface text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-150',
            'hover:border-muted/60 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/15 disabled:cursor-not-allowed disabled:bg-surface-muted/75 disabled:text-muted',
            size === 'sm' ? 'h-9 px-2.5 text-sm' : 'h-10 px-3 text-sm',
            error ? 'border-danger' : 'border-input',
          )}
        >
          <span className={cn('truncate text-left', !selected && !(creatable && value) && 'text-muted')}>
            {selected ? selected.label : creatable && value ? value : placeholder}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {clearable && (selected || (creatable && value)) && !disabled && (
              <X
                className="h-3.5 w-3.5 text-muted hover:text-foreground"
                aria-label="Clear selection"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange('');
                }}
              />
            )}
            <ChevronDown
              className={cn('h-4 w-4 text-muted transition-transform duration-150', open && 'rotate-180')}
              aria-hidden
            />
          </span>
        </button>

        <DropdownPortal open={open} anchorRef={triggerRef} portalRef={portalRef}>
          <div className="overflow-hidden rounded-lg border border-border/80 bg-surface shadow-lg">
            <div className="flex items-center gap-2 border-b border-border/70 bg-surface-muted/30 px-3">
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-muted" aria-hidden />
              ) : (
                <Search className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
              )}
              <input
                ref={inputRef}
                role="combobox"
                aria-expanded={open}
                aria-controls={listboxId}
                value={query}
                onChange={(e) => {
                  const next = e.target.value;
                  setQuery(next);
                  setActiveIndex(0);
                  onSearchChange?.(next);
                }}
                onKeyDown={onKeyDown}
                placeholder={searchPlaceholder ?? placeholder}
                className="h-9 w-full border-0 bg-transparent text-sm text-foreground shadow-none outline-none ring-0 placeholder:text-muted focus:border-0 focus:outline-none focus:ring-0"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    onSearchChange?.('');
                    inputRef.current?.focus();
                  }}
                  className="text-muted hover:text-foreground"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <ul
              id={listboxId}
              role="listbox"
              ref={listRef}
              className="max-h-56 overflow-y-auto p-1 [scrollbar-width:thin]"
            >
              {loading && filtered.length === 0 ? (
                <li className="px-3 py-2.5 text-sm text-muted">Searching…</li>
              ) : filtered.length === 0 && !canCreate ? (
                <li className="px-3 py-2.5 text-sm text-muted">{emptyMessage}</li>
              ) : (
                <>
                  {filtered.map((opt, i) => (
                    <li
                      key={opt.value}
                      role="option"
                      aria-selected={opt.value === value}
                      aria-disabled={opt.disabled}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        choose(opt);
                      }}
                      onMouseEnter={() => setActiveIndex(i)}
                      className={cn(
                        'flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm transition-colors',
                        opt.disabled && 'cursor-not-allowed opacity-50',
                        i === activeIndex ? 'bg-primary/10 text-foreground' : 'text-foreground',
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-medium">{opt.label}</span>
                          {opt.badge && (
                            <span className="shrink-0 rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                              {opt.badge}
                            </span>
                          )}
                        </div>
                        {opt.description && (
                          <div className="truncate text-xs text-muted">{opt.description}</div>
                        )}
                      </div>
                      {opt.value === value && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden />}
                    </li>
                  ))}
                  {canCreate && (
                    <li
                      role="option"
                      aria-selected={false}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        createCurrent();
                      }}
                      onMouseEnter={() => setActiveIndex(filtered.length)}
                      className={cn(
                        'flex cursor-pointer items-center gap-2 border-t border-border/60 px-3 py-2 text-sm font-semibold text-primary transition-colors',
                        activeIndex === filtered.length ? 'bg-primary/10' : 'hover:bg-primary/5',
                      )}
                    >
                      <Plus className="h-4 w-4 shrink-0" aria-hidden />
                      <span className="truncate">
                        {createLabel ? createLabel(trimmedQuery) : `Add "${trimmedQuery}"`}
                      </span>
                    </li>
                  )}
                </>
              )}
            </ul>
          </div>
        </DropdownPortal>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
