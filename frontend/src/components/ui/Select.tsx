import {
  forwardRef,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type SelectHTMLAttributes,
} from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { cn } from '@/lib/cn';
import { DropdownPortal } from './DropdownPortal';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  label?: string;
  error?: string;
  options: SelectOption[];
  placeholder?: string;
  size?: 'sm' | 'md';
  /** Defaults to true automatically when options.length >= 10. */
  searchable?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      className,
      label,
      error,
      options,
      placeholder,
      id,
      value,
      defaultValue,
      disabled,
      size = 'md',
      searchable,
      onChange,
      onBlur,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const selectId = id ?? generatedId;
    const triggerId = `${selectId}-trigger`;
    const listboxId = `${selectId}-listbox`;

    const nativeRef = useRef<HTMLSelectElement | null>(null);
    const rootRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const portalRef = useRef<HTMLDivElement>(null);
    const searchRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLUListElement>(null);

    const isControlled = value !== undefined;
    const [uncontrolledValue, setUncontrolledValue] = useState<string>(() => {
      if (defaultValue !== undefined) return String(defaultValue);
      if (placeholder !== undefined) return '';
      return options[0]?.value ?? '';
    });

    const currentValue = isControlled ? String(value) : uncontrolledValue;

    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [activeIndex, setActiveIndex] = useState(0);

    const allOptions = useMemo<SelectOption[]>(() => {
      if (!placeholder) return options;
      return [{ value: '', label: placeholder }, ...options];
    }, [options, placeholder]);

    const showSearch = searchable ?? allOptions.length >= 10;

    const filtered = useMemo(() => {
      const q = query.trim().toLowerCase();
      if (!q) return allOptions;
      return allOptions.filter((o) => o.label.toLowerCase().includes(q));
    }, [allOptions, query]);

    const selectedOption =
      allOptions.find((o) => o.value === currentValue) ??
      (placeholder ? { value: '', label: placeholder } : options[0]);

    const setRefs = (el: HTMLSelectElement | null) => {
      nativeRef.current = el;
      if (typeof ref === 'function') ref(el);
      else if (ref) ref.current = el;
    };

    // Sync uncontrolled value from native <select> (e.g. when react-hook-form reset() updates it).
    useEffect(() => {
      if (!isControlled && nativeRef.current) {
        setUncontrolledValue(nativeRef.current.value);
      }
    }, [isControlled, options]);

    useEffect(() => {
      if (!open) return;
      const onDocMouseDown = (e: MouseEvent) => {
        const target = e.target as Node;
        if (
          rootRef.current &&
          !rootRef.current.contains(target) &&
          (!portalRef.current || !portalRef.current.contains(target))
        ) {
          setOpen(false);
          setQuery('');
        }
      };
      document.addEventListener('mousedown', onDocMouseDown);
      return () => document.removeEventListener('mousedown', onDocMouseDown);
    }, [open]);

    useEffect(() => {
      if (open) {
        const idx = filtered.findIndex((o) => o.value === currentValue);
        setActiveIndex(idx >= 0 ? idx : 0);
        if (showSearch) {
          requestAnimationFrame(() => searchRef.current?.focus());
        }
      }
    }, [open, showSearch]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
      if (open) {
        listRef.current?.children[activeIndex]?.scrollIntoView({ block: 'nearest' });
      }
    }, [activeIndex, open]);

    const commitValue = (nextValue: string) => {
      if (!isControlled) setUncontrolledValue(nextValue);
      const el = nativeRef.current;
      if (el) {
        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
        setter?.call(el, nextValue);
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      setOpen(false);
      setQuery('');
    };

    const handleKeyDown = (e: KeyboardEvent<HTMLElement>) => {
      if (!open) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (!disabled) setOpen(true);
        }
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const opt = filtered[activeIndex];
        if (opt && !opt.disabled) commitValue(opt.value);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        setQuery('');
        triggerRef.current?.focus();
      }
    };

    const isPlaceholderActive = Boolean(placeholder && currentValue === '');

    return (
      <div className="flex flex-col gap-1.5" ref={rootRef}>
        {label && (
          <label htmlFor={selectId} className="text-[13px] font-medium leading-tight text-foreground/90">
            {label}
          </label>
        )}
        <div className="relative">
          {/* Hidden native <select> preserves react-hook-form register(), FormData, and test fireEvent.change/selectOptions */}
          <select
            ref={setRefs}
            id={selectId}
            tabIndex={-1}
            aria-hidden="true"
            aria-invalid={!!error || undefined}
            disabled={disabled}
            value={isControlled ? value : undefined}
            defaultValue={!isControlled ? defaultValue : undefined}
            onChange={(e) => {
              if (!isControlled) setUncontrolledValue(e.target.value);
              onChange?.(e);
            }}
            onBlur={onBlur}
            className="sr-only"
            {...props}
          >
            {placeholder && <option value="" label={placeholder} />}
            {options.map((opt) => (
              <option key={opt.value} value={opt.value} label={opt.label} disabled={opt.disabled} />
            ))}
          </select>

          <button
            ref={triggerRef}
            id={triggerId}
            type="button"
            disabled={disabled}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-label={label ? undefined : props['aria-label'] ?? placeholder ?? 'Select option'}
            onClick={() => !disabled && setOpen((v) => !v)}
            onKeyDown={handleKeyDown}
            className={cn(
              'flex w-full items-center justify-between gap-2 rounded-lg border bg-surface text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-150',
              'hover:border-foreground/25 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:bg-surface-muted/75 disabled:text-muted',
              size === 'sm' ? 'h-9 px-2.5 text-sm' : 'h-10 px-3 text-sm',
              error ? 'border-danger focus-visible:border-danger focus-visible:ring-danger/20' : 'border-input',
              className,
            )}
          >
            <span className={cn('truncate text-left', isPlaceholderActive && 'text-muted')}>
              {selectedOption?.label ?? placeholder ?? ''}
            </span>
            <ChevronDown
              className={cn('h-4 w-4 shrink-0 text-muted transition-transform duration-150', open && 'rotate-180')}
              aria-hidden
            />
          </button>

          <DropdownPortal open={open} anchorRef={triggerRef} portalRef={portalRef}>
            <div className="overflow-hidden rounded-xl border border-border/80 bg-surface shadow-xl ring-1 ring-black/[0.04] dark:ring-white/[0.06]">
              {showSearch && (
                <div className="flex items-center gap-2 border-b border-border/70 px-3">
                  <Search className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
                  <input
                    ref={searchRef}
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setActiveIndex(0);
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder="Filter options…"
                    className="h-9 w-full bg-transparent text-sm text-foreground placeholder:text-muted focus:outline-none"
                  />
                </div>
              )}
              <ul
                id={listboxId}
                role="listbox"
                ref={listRef}
                className="max-h-60 overflow-y-auto p-1"
              >
                {filtered.length === 0 ? (
                  <li className="px-3 py-2 text-xs text-muted">No matches</li>
                ) : (
                  filtered.map((opt, i) => {
                    const isSelected = opt.value === currentValue;
                    return (
                      <li
                        key={`${opt.value}-${i}`}
                        role="option"
                        aria-selected={isSelected}
                        aria-disabled={opt.disabled}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          if (!opt.disabled) commitValue(opt.value);
                        }}
                        onMouseEnter={() => setActiveIndex(i)}
                        className={cn(
                          'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors',
                          opt.disabled && 'cursor-not-allowed opacity-50',
                          i === activeIndex ? 'bg-primary/10 text-foreground' : 'text-foreground',
                          isSelected && 'font-medium text-primary',
                        )}
                      >
                        <span className="truncate">{opt.label}</span>
                        {isSelected && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden />}
                      </li>
                    );
                  })
                )}
              </ul>
            </div>
          </DropdownPortal>
        </div>
        {error && <p className="text-xs font-medium text-danger">{error}</p>}
      </div>
    );
  },
);
Select.displayName = 'Select';
