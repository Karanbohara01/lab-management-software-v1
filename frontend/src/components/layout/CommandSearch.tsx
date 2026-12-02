import { useEffect, useRef, useState } from 'react';
import { Building2, CalendarClock, FileText, FlaskConical, Search, User, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { patientsApi } from '@/features/patients/api';
import { ordersApi } from '@/features/orders/api';
import { appointmentsApi } from '@/features/appointments/api';
import { APPOINTMENT_STATUS_LABEL } from '@/features/appointments/types';
import { samplesApi } from '@/features/samples/api';
import { platformApi } from '@/features/platform/api';
import { ApiError } from '@/types/api';
import { useNavigateFrom } from '@/lib/navigation';
import { useT } from '@/i18n';

interface Hit {
  key: string;
  group: 'Clinics' | 'Patients' | 'Appointments' | 'Orders' | 'Samples';
  icon: typeof User;
  label: string;
  sub: string;
  to: string;
}

/** Global "jump to" search: clinics for platform operators, or patients/orders/samples inside a clinic. */
export function CommandSearch() {
  const t = useT();
  const navigate = useNavigateFrom();
  const { hasPermission } = useAuth();
  const isPlatformOperator = hasPermission(PERMISSIONS.PLATFORM_MANAGE);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [hits, setHits] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(false);
  const debounced = useDebouncedValue(query, 250);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const term = debounced.trim();
    if (term.length < 2) {
      setHits([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const tasks: Promise<Hit[]>[] = [];

    if (isPlatformOperator) {
      tasks.push(
        platformApi
          .organizations({ query: term, size: 6 })
          .then((r) =>
            r.content.map((o) => ({
              key: `org-${o.id}`,
              group: 'Clinics' as const,
              icon: Building2,
              label: o.name,
              sub: `${o.slug}${o.city ? ` · ${o.city}` : ''} · ${o.status}`,
              to: `/app/platform?q=${encodeURIComponent(o.slug)}`,
            })),
          )
          .catch(() => []),
      );
    } else {
      if (hasPermission(PERMISSIONS.PATIENT_READ)) {
        tasks.push(
          patientsApi
            .list({ query: term, size: 4 })
            .then((r) =>
              r.content.map((p) => ({
                key: `p${p.id}`,
                group: 'Patients' as const,
                icon: User,
                label: p.fullName,
                sub: `${p.mrn}${p.phone ? ` · ${p.phone}` : ''}`,
                to: `/app/patients/${p.id}`,
              })),
            )
            .catch(() => []),
        );
      }
      if (hasPermission(PERMISSIONS.APPOINTMENT_READ)) {
        tasks.push(
          appointmentsApi
            .list({ query: term, size: 4 })
            .then((r) =>
              r.content.map((a) => ({
                key: `a${a.id}`,
                group: 'Appointments' as const,
                icon: CalendarClock,
                label: a.appointmentNumber,
                sub: `${a.patientName} · ${APPOINTMENT_STATUS_LABEL[a.status]}`,
                to: `/app/appointments/${a.id}`,
              })),
            )
            .catch(() => []),
        );
      }
      if (hasPermission(PERMISSIONS.LAB_ORDER_READ)) {
        tasks.push(
          ordersApi
            .list({ query: term, size: 4 })
            .then((r) =>
              r.content.map((o) => ({
                key: `o${o.id}`,
                group: 'Orders' as const,
                icon: FileText,
                label: o.orderNumber,
                sub: `${o.patientName} · ${o.status}`,
                to: `/app/orders/${o.id}`,
              })),
            )
            .catch(() => []),
        );
      }
      if (hasPermission(PERMISSIONS.SAMPLE_READ) && /^[a-z]{0,2}\d{3,}$/i.test(term)) {
        tasks.push(
          samplesApi
            .lookup(term)
            .then((s) => [
              {
                key: `s${s.id}`,
                group: 'Samples' as const,
                icon: FlaskConical,
                label: s.accessionNumber,
                sub: `${s.patientName} · ${s.status}`,
                to: `/app/samples/${s.id}`,
              },
            ])
            .catch((e) => (e instanceof ApiError ? [] : Promise.reject(e))),
        );
      }
    }

    Promise.all(tasks)
      .then((groups) => {
        if (!cancelled) setHits(groups.flat());
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debounced, hasPermission, isPlatformOperator]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  const go = (to: string) => {
    navigate(to);
    setOpen(false);
    setQuery('');
  };

  const groups: Hit['group'][] = isPlatformOperator
    ? ['Clinics']
    : ['Patients', 'Appointments', 'Orders', 'Samples'];

  return (
    <div ref={rootRef} className="relative w-full max-w-md">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          id="topbar-search-input"
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              (e.target as HTMLInputElement).blur();
            }
          }}
          placeholder={t(isPlatformOperator ? 'Search clinics by name, slug or city…' : 'Search patients, orders, samples…')}
          aria-label={t('Global search')}
          className="h-9 w-full rounded-md border border-input bg-surface-muted/60 pl-9 pr-8 text-sm text-foreground placeholder:text-muted focus-visible:bg-surface focus-visible:ring-2 focus-visible:ring-ring"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setHits([]);
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted hover:text-foreground"
            aria-label={t('Clear search')}
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        ) : (
          <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 hidden items-center gap-0.5 rounded border border-border bg-surface px-1 text-[10px] font-medium text-muted md:flex">
            {isMac ? '⌘' : 'Ctrl'}K
          </kbd>
        )}
      </div>

      {open && query.trim().length >= 2 && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-96 overflow-y-auto rounded-lg border border-border bg-surface shadow-popover">
          {loading && hits.length === 0 ? (
            <p className="px-4 py-3 text-sm text-muted">{t('Searching…')}</p>
          ) : hits.length === 0 ? (
            <p className="px-4 py-3 text-sm text-muted">{t('No matches for "{query}".', { query })}</p>
          ) : (
            groups.map((g) => {
              const items = hits.filter((h) => h.group === g);
              if (items.length === 0) return null;
              return (
                <div key={g} className="py-1.5">
                  <p className="px-4 pb-1 text-label uppercase text-muted">
                    {t(g)}
                  </p>
                  {items.map((h) => (
                    <button
                      key={h.key}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => go(h.to)}
                      className={cn(
                        'flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm hover:bg-surface-muted',
                      )}
                    >
                      <h.icon className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-foreground">{h.label}</span>
                        <span className="block truncate text-xs text-muted">{h.sub}</span>
                      </span>
                    </button>
                  ))}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
