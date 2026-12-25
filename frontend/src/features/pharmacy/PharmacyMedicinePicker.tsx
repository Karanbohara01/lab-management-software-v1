import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Pill, Search, X } from 'lucide-react';
import { useT } from '@/i18n';
import type { PharmacyItem } from './types';

interface PharmacyMedicinePickerProps {
  medicines: PharmacyItem[];
  value: number | '';
  onChange: (itemId: number | '', item?: PharmacyItem) => void;
  placeholder?: string;
}

/**
 * Searchable medicine combobox for Pharmacy modals (Prescriptions, Ward Indents, Purchases).
 * Filters by brand name, generic formula, dosage form, or barcode with live stock & MRP badges.
 */
export function PharmacyMedicinePicker({
  medicines,
  value,
  onChange,
  placeholder,
}: PharmacyMedicinePickerProps) {
  const t = useT();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = useMemo(
    () => (value ? medicines.find((m) => m.id === Number(value)) ?? null : null),
    [medicines, value]
  );

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return medicines.slice(0, 30);
    return medicines
      .filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          (m.genericName && m.genericName.toLowerCase().includes(q)) ||
          (m.barcode && m.barcode.toLowerCase().includes(q)) ||
          (m.strength && m.strength.toLowerCase().includes(q))
      )
      .slice(0, 30);
  }, [medicines, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query, open]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const pick = (item: PharmacyItem) => {
    onChange(item.id, item);
    setQuery('');
    setOpen(false);
  };

  if (selected && !open) {
    return (
      <div className="flex h-8 items-center justify-between gap-2 rounded-xl border border-primary/40 bg-primary/5 px-2.5 text-xs">
        <div className="flex min-w-0 items-center gap-1.5">
          <Pill className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="truncate font-bold text-foreground">{selected.name}</span>
          {selected.strength && <span className="shrink-0 text-[11px] text-muted">{selected.strength}</span>}
          <span
            className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
              selected.totalStockUnits > 0 ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger'
            }`}
          >
            {selected.totalStockUnits > 0 ? `${selected.totalStockUnits} ${selected.dispensingUnit}` : t('Out')}
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            onChange('');
            setOpen(true);
          }}
          className="rounded p-0.5 text-muted hover:bg-surface hover:text-foreground cursor-pointer"
          aria-label={t('Change medicine')}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-muted" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
              setOpen(true);
              return;
            }
            if (matches.length === 0) return;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIdx((i) => Math.min(i + 1, matches.length - 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIdx((i) => Math.max(i - 1, 0));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              const item = matches[activeIdx];
              if (item) pick(item);
            } else if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
          placeholder={placeholder ?? t('Search medicine by brand, generic, or barcode…')}
          className="h-8 w-full rounded-xl border border-border bg-surface pl-8 pr-3 text-xs text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-1 focus:ring-ring"
        />
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-9 z-40 max-h-56 overflow-y-auto rounded-xl border border-border bg-surface p-1 shadow-xl">
          {matches.length === 0 ? (
            <p className="px-3 py-4 text-center text-xs text-muted">{t('No matching medicines found')}</p>
          ) : (
            matches.map((med, idx) => {
              const isSelected = med.id === Number(value);
              const isActive = idx === activeIdx;
              const isOos = med.totalStockUnits <= 0;
              return (
                <button
                  key={med.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => pick(med)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                    isActive ? 'bg-primary/10 text-primary' : 'text-foreground hover:bg-surface-muted'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-bold">{med.name}</span>
                      <span className="shrink-0 text-[10px] text-muted">
                        {med.dosageForm} {med.strength || ''}
                      </span>
                    </div>
                    {med.genericName && (
                      <p className="truncate text-[10px] text-muted">{med.genericName}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2 tabular-nums">
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        isOos ? 'bg-danger/15 text-danger' : 'bg-success/15 text-success'
                      }`}
                    >
                      {isOos ? t('Out') : `${med.totalStockUnits} ${med.dispensingUnit}`}
                    </span>
                    {isSelected && <Check className="h-3.5 w-3.5 text-primary" />}
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
