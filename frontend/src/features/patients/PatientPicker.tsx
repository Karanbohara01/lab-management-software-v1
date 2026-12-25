import { useEffect, useRef, useState } from 'react';
import { Search, UserPlus } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useT } from '@/i18n';
import { patientsApi } from './api';
import { QuickRegisterPatientModal } from './QuickRegisterPatientModal';
import type { PatientListItem } from './types';

/**
 * Debounced patient search-and-select, shared across OPD check-in, appointments, radiology orders,
 * and lab orders. Always exposes an inline "+ New MRN" trigger right beside the search input so
 * front-desk staff can register a brand-new patient without losing form context.
 */
export function PatientPicker({
  onSelect,
  autoFocus = false,
}: {
  onSelect: (p: PatientListItem) => void;
  autoFocus?: boolean;
}) {
  const t = useT();
  const [term, setTerm] = useState('');
  const debounced = useDebouncedValue(term, 250);
  const [results, setResults] = useState<PatientListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [quickRegisterOpen, setQuickRegisterOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!autoFocus) return;
    const id = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [autoFocus]);

  useEffect(() => {
    if (debounced.trim().length < 2) {
      setResults([]);
      return;
    }
    setLoading(true);
    patientsApi
      .list({ query: debounced, activeOnly: true, size: 8 })
      .then((r) => setResults(r.content))
      .finally(() => setLoading(false));
  }, [debounced]);

  return (
    <div>
      <div className="flex items-stretch gap-2">
        <div className="min-w-0 flex-1">
          <Input
            ref={inputRef}
            leadingIcon={<Search className="h-4 w-4" aria-hidden />}
            placeholder={t('Search patient by name, MRN or phone')}
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
        </div>
        <Button
          type="button"
          variant="secondary"
          className="shrink-0 whitespace-nowrap"
          onClick={() => setQuickRegisterOpen(true)}
          title={t('Register a new patient with MRN without leaving this form')}
        >
          <UserPlus className="h-4 w-4 text-primary" aria-hidden />
          <span className="hidden sm:inline">{t('New MRN')}</span>
        </Button>
      </div>

      {loading && <p className="mt-2 text-xs text-muted">{t('Searching…')}</p>}

      {results.length > 0 && (
        <ul className="mt-2 max-h-56 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-surface shadow-sm">
          {results.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onSelect(p)}
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-primary/5"
              >
                <div className="min-w-0">
                  <span className="block truncate font-medium text-foreground">{p.fullName}</span>
                  <span className="block truncate text-xs text-muted">
                    {p.gender[0]}
                    {p.ageYears != null ? ` · ${p.ageYears}y` : ''}
                    {p.phone ? ` · ${p.phone}` : ''}
                  </span>
                </div>
                <span className="shrink-0 rounded-md bg-surface-muted px-2 py-0.5 font-mono text-xs font-semibold text-primary">
                  {p.mrn}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {debounced.trim().length >= 2 && !loading && results.length === 0 && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-dashed border-border bg-surface-muted/40 px-3 py-2">
          <p className="text-xs text-muted">{t('No matching patients found.')}</p>
          <Button type="button" variant="ghost" size="sm" onClick={() => setQuickRegisterOpen(true)}>
            <UserPlus className="h-3.5 w-3.5" aria-hidden />
            {t('Register new patient')}
          </Button>
        </div>
      )}

      <QuickRegisterPatientModal
        open={quickRegisterOpen}
        onClose={() => setQuickRegisterOpen(false)}
        initialName={term}
        onCreated={(patient) => {
          setQuickRegisterOpen(false);
          onSelect(patient);
        }}
      />
    </div>
  );
}
