import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  BedDouble,
  Building2,
  CalendarClock,
  ClipboardPlus,
  Clock,
  Compass,
  FileText,
  FlaskConical,
  Globe,
  Moon,
  Pill,
  Receipt,
  Rows3,
  Search,
  Sparkles,
  Stethoscope,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useTheme } from '@/hooks/useTheme';
import { useTableDensity } from '@/hooks/useTableDensity';
import { readScopedJson, writeScopedJson } from '@/lib/userScopedStorage';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { patientsApi } from '@/features/patients/api';
import { ordersApi } from '@/features/orders/api';
import { appointmentsApi } from '@/features/appointments/api';
import { APPOINTMENT_STATUS_LABEL } from '@/features/appointments/types';
import { samplesApi } from '@/features/samples/api';
import { invoicesApi } from '@/features/billing/api';
import { platformApi } from '@/features/platform/api';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { useNavigateFrom } from '@/lib/navigation';
import { useLocale, useT } from '@/i18n';
import { NAV_SECTIONS } from './navigation';

type HitGroup =
  | 'Recent'
  | 'Quick actions'
  | 'Pages'
  | 'Clinics'
  | 'Patients'
  | 'Appointments'
  | 'Orders'
  | 'Samples'
  | 'Invoices';

interface Hit {
  key: string;
  group: HitGroup;
  icon: ComponentType<{ className?: string }>;
  label: string;
  sub: string;
  to?: string;
  onSelect?: () => void;
}

interface RecentRecord {
  key: string;
  label: string;
  sub: string;
  to: string;
}

const RECENT_KEY = 'lims.command.recent';
const MAX_RECENT = 4;

function readRecent(): RecentRecord[] {
  const raw = readScopedJson<unknown>(RECENT_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (r): r is RecentRecord =>
        Boolean(r) &&
        typeof (r as RecentRecord).key === 'string' &&
        typeof (r as RecentRecord).label === 'string' &&
        typeof (r as RecentRecord).to === 'string',
    )
    .slice(0, MAX_RECENT);
}

function pushRecent(rec: RecentRecord): RecentRecord[] {
  const prev = readRecent().filter((r) => r.to !== rec.to);
  const next = [rec, ...prev].slice(0, MAX_RECENT);
  writeScopedJson(RECENT_KEY, next);
  return next;
}

/**
 * Global Command Palette (Ctrl/⌘+K): opens a centered modal with full keyboard navigation,
 * instant page/action jumping, recent records, and live search across clinics, patients,
 * appointments, orders, samples, and invoices.
 */
export function CommandSearch() {
  const t = useT();
  const navigate = useNavigateFrom();
  const { hasPermission, hasAnyPermission } = useAuth();
  const modules = useModuleAccess();
  const { preference, setPreference } = useTheme();
  const { isCompact, toggle: toggleDensity } = useTableDensity();
  const { locale, setLocale } = useLocale();
  const isPlatformOperator = hasPermission(PERMISSIONS.PLATFORM_MANAGE);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [remoteHits, setRemoteHits] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [recent, setRecent] = useState<RecentRecord[]>(readRecent);
  const debounced = useDebouncedValue(query, 220);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const openPalette = useCallback(() => {
    setRecent(readRecent());
    setActiveIndex(0);
    setOpen(true);
  }, []);

  const closePalette = useCallback(() => {
    setOpen(false);
    setQuery('');
    setRemoteHits([]);
  }, []);

  // Listen for global Ctrl+K / ⌘K shortcut event from useGlobalShortcuts.
  useEffect(() => {
    const onOpen = () => openPalette();
    window.addEventListener('lims:open-command-palette', onOpen);
    return () => window.removeEventListener('lims:open-command-palette', onOpen);
  }, [openPalette]);

  useEffect(() => {
    if (!open) return;
    const id = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  // All permitted sidebar routes, searchable client-side with zero latency.
  const navHits = useMemo<Hit[]>(() => {
    const out: Hit[] = [];
    for (const section of NAV_SECTIONS) {
      if (isPlatformOperator && !section.platformOnly) continue;
      if (!isPlatformOperator && section.platformOnly) continue;
      for (const item of section.items) {
        if (item.requiresIpd && !modules.hasIpd) continue;
        if (item.anyPermission.length > 0 && !hasAnyPermission(item.anyPermission)) continue;
        out.push({
          key: `nav:${item.to}`,
          group: 'Pages',
          icon: Compass,
          label: t(item.label),
          sub: t(section.heading),
          to: item.to,
        });
      }
    }
    return out;
  }, [hasAnyPermission, isPlatformOperator, modules.hasIpd, t]);

  const quickActions = useMemo<Hit[]>(() => {
    const actions: Hit[] = [];
    if (!isPlatformOperator && modules.hasOpd) {
      actions.push({
        key: 'act:opd-checkin',
        group: 'Quick actions',
        icon: Stethoscope,
        label: t('OPD check-in'),
        sub: t('Register outpatient visit & token'),
        to: '/app/opd',
      });
    }
    if (!isPlatformOperator && hasPermission(PERMISSIONS.PATIENT_WRITE)) {
      actions.push({
        key: 'act:new-patient',
        group: 'Quick actions',
        icon: UserPlus,
        label: t('Register patient'),
        sub: t('Assign MRN & demographics'),
        to: '/app/patients/new',
      });
    }
    if (!isPlatformOperator && modules.hasIpd && hasPermission(PERMISSIONS.IPD_ADMIT)) {
      actions.push({
        key: 'act:admit-ipd',
        group: 'Quick actions',
        icon: BedDouble,
        label: t('Admit IPD'),
        sub: t('Assign ward bed & admission'),
        to: '/app/ipd',
      });
    }
    if (
      !isPlatformOperator &&
      modules.hasPharmacy &&
      hasAnyPermission([PERMISSIONS.PHARMACY_DISPENSE, PERMISSIONS.PHARMACY_MANAGE])
    ) {
      actions.push({
        key: 'act:pharmacy-pos',
        group: 'Quick actions',
        icon: Pill,
        label: t('Pharmacy POS'),
        sub: t('Dispense medicines & e-Rx'),
        to: '/app/pharmacy/pos',
      });
    }
    if (
      !isPlatformOperator &&
      modules.hasPharmacy &&
      hasPermission(PERMISSIONS.PHARMACY_PURCHASE) &&
      !hasAnyPermission([PERMISSIONS.PHARMACY_DISPENSE, PERMISSIONS.PHARMACY_MANAGE])
    ) {
      actions.push({
        key: 'act:pharmacy-purchases',
        group: 'Quick actions',
        icon: Pill,
        label: t('Purchases (GRN)'),
        sub: t('Log supplier stock inward & batches'),
        to: '/app/pharmacy/purchases',
      });
    }
    if (!isPlatformOperator && hasPermission(PERMISSIONS.LAB_ORDER_WRITE)) {
      actions.push({
        key: 'act:new-order',
        group: 'Quick actions',
        icon: ClipboardPlus,
        label: t('New lab order'),
        sub: t('Create requisition & invoice'),
        to: '/app/orders/new',
      });
    }
    actions.push({
      key: 'act:toggle-density',
      group: 'Quick actions',
      icon: Rows3,
      label: t(isCompact ? 'Switch to comfortable table density' : 'Switch to compact table density'),
      sub: t('Adjust row height across all tables'),
      onSelect: () => toggleDensity(),
    });
    actions.push({
      key: 'act:toggle-theme',
      group: 'Quick actions',
      icon: Moon,
      label: t(preference === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'),
      sub: t('Appearance preference'),
      onSelect: () => setPreference(preference === 'dark' ? 'light' : 'dark'),
    });
    actions.push({
      key: 'act:toggle-lang',
      group: 'Quick actions',
      icon: Globe,
      label: locale === 'en' ? 'Switch language to नेपाली' : 'Switch language to English',
      sub: t('Interface language'),
      onSelect: () => setLocale(locale === 'en' ? 'ne' : 'en'),
    });
    return actions;
  }, [hasAnyPermission, hasPermission, isCompact, isPlatformOperator, locale, modules.hasIpd, modules.hasOpd, modules.hasPharmacy, preference, setLocale, setPreference, t, toggleDensity]);

  // Remote entity search when query has >= 2 chars.
  useEffect(() => {
    if (!open) return;
    const term = debounced.trim();
    if (term.length < 2) {
      setRemoteHits([]);
      setLoading(false);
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
      if (hasPermission(PERMISSIONS.INVOICE_READ)) {
        tasks.push(
          invoicesApi
            .list({ query: term, size: 4 })
            .then((r) =>
              r.content.map((inv) => ({
                key: `inv${inv.id}`,
                group: 'Invoices' as const,
                icon: Receipt,
                label: inv.invoiceNumber ?? `Draft #${inv.id}`,
                sub: `${inv.patientName} · ${inv.paymentStatus}${inv.balance > 0 ? ` · Due ${formatMoney(inv.balance)}` : ''}`,
                to: `/app/invoices/${inv.id}`,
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
        if (!cancelled) setRemoteHits(groups.flat());
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debounced, hasPermission, isPlatformOperator, open]);

  const visibleHits = useMemo<Hit[]>(() => {
    const term = query.trim().toLowerCase();
    if (!term) {
      const recentHits: Hit[] = recent.map((r) => ({
        key: `rec:${r.to}`,
        group: 'Recent',
        icon: Clock,
        label: r.label,
        sub: r.sub,
        to: r.to,
      }));
      return [...recentHits, ...quickActions, ...navHits.slice(0, 6)];
    }

    const matches = (h: Hit) =>
      h.label.toLowerCase().includes(term) || h.sub.toLowerCase().includes(term);

    const matchedActions = quickActions.filter(matches).slice(0, 4);
    const matchedPages = navHits.filter(matches).slice(0, 6);
    return [...remoteHits, ...matchedActions, ...matchedPages];
  }, [navHits, query, quickActions, recent, remoteHits]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, remoteHits.length]);

  const executeHit = useCallback(
    (hit: Hit) => {
      if (hit.onSelect) {
        hit.onSelect();
        closePalette();
        return;
      }
      if (hit.to) {
        if (hit.group !== 'Quick actions') {
          setRecent(pushRecent({ key: hit.key, label: hit.label, sub: hit.sub, to: hit.to }));
        }
        navigate(hit.to);
        closePalette();
      }
    },
    [closePalette, navigate],
  );

  // Keyboard navigation inside the open palette.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePalette();
        return;
      }
      if (visibleHits.length === 0) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (i + 1) % visibleHits.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => (i - 1 + visibleHits.length) % visibleHits.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const selected = visibleHits[activeIndex];
        if (selected) executeHit(selected);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, closePalette, executeHit, open, visibleHits]);

  // Keep keyboard-selected row scrolled into view.
  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-hit-idx="${activeIndex}"]`);
    el?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex, open]);

  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  const groupOrder: HitGroup[] = isPlatformOperator
    ? ['Recent', 'Clinics', 'Quick actions', 'Pages']
    : ['Recent', 'Patients', 'Orders', 'Samples', 'Invoices', 'Appointments', 'Quick actions', 'Pages'];

  // Assign a stable flat index for keyboard highlight matching.
  const groupedSections = useMemo(() => {
    const indexByKey = new Map<string, number>();
    visibleHits.forEach((h, idx) => indexByKey.set(h.key, idx));
    return groupOrder
      .map((group) => ({
        group,
        items: visibleHits
          .filter((h) => h.group === group)
          .map((hit) => ({ hit, flatIndex: indexByKey.get(hit.key) ?? 0 })),
      }))
      .filter((s) => s.items.length > 0);
  }, [groupOrder, visibleHits]);

  return (
    <>
      {/* Sleek trigger button in Topbar — stays compact on 1366px monitors and works on mobile */}
      <button
        id="topbar-search-input"
        type="button"
        onClick={openPalette}
        aria-label={t('Global search')}
        className="group flex h-9 w-full max-w-sm items-center gap-2 rounded-lg border border-input bg-surface-muted/55 px-2.5 text-left text-sm text-muted transition-all hover:border-primary/40 hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring sm:gap-2.5 sm:px-3"
      >
        <Search className="h-4 w-4 shrink-0 text-muted transition-colors group-hover:text-primary" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-xs sm:text-sm">
          {t(
            isPlatformOperator
              ? 'Search clinics, pages, actions…'
              : modules.isDentalOnly
                ? 'Search patients, dental, invoices, pages…'
                : modules.hasAnyHospitalModule
                  ? 'Search patients, OPD, IPD, invoices, pages…'
                  : 'Search patients, orders, invoices, pages…',
          )}
        </span>
        <kbd className="hidden shrink-0 items-center gap-0.5 rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-muted shadow-sm sm:inline-flex">
          {isMac ? '⌘' : 'Ctrl'}K
        </kbd>
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-start justify-center p-3 pt-[6vh] sm:p-6 sm:pt-[12vh]">
            <div
              className="fixed inset-0 bg-foreground/45 backdrop-blur-[2px] animate-fade-in"
              onClick={closePalette}
              aria-hidden
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={t('Command palette')}
              className="relative z-10 flex max-h-[84dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl"
            >
              {/* Search Header */}
              <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
                <Search className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t(
                    isPlatformOperator
                      ? 'Search clinics, pages, or quick actions…'
                      : modules.hasAnyHospitalModule
                        ? 'Search patients, MRN, appointments, invoices, or pages…'
                        : 'Search patients, MRN, order #, invoice #, sample, or page…',
                  )}
                  aria-label={t('Search command palette')}
                  className="w-full bg-transparent text-sm text-foreground placeholder:text-muted focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setRemoteHits([]);
                      inputRef.current?.focus();
                    }}
                    className="rounded-md p-1 text-muted hover:bg-surface-muted hover:text-foreground"
                    aria-label={t('Clear search')}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                )}
                <kbd className="hidden rounded border border-border bg-surface-muted/70 px-1.5 py-0.5 text-[10px] font-medium text-muted sm:inline">
                  ESC
                </kbd>
              </div>

              {/* Results Body */}
              <div ref={listRef} className="max-h-[58vh] overflow-y-auto p-2">
                {loading && visibleHits.length === 0 ? (
                  <p className="px-3 py-8 text-center text-sm text-muted">{t('Searching…')}</p>
                ) : visibleHits.length === 0 ? (
                  <div className="px-3 py-8 text-center">
                    <Sparkles className="mx-auto mb-2 h-5 w-5 text-muted/60" aria-hidden />
                    <p className="text-sm font-medium text-foreground">
                      {t('No matches for "{query}".', { query: query.trim() })}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {t('Try a patient name, MRN, order number, invoice number, or page name.')}
                    </p>
                  </div>
                ) : (
                  groupedSections.map(({ group, items }) => (
                    <div key={group} className="mb-2 last:mb-0">
                      <p className="px-2.5 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
                        {t(group)}
                      </p>
                      <div className="space-y-0.5">
                        {items.map(({ hit, flatIndex }) => {
                          const isSelected = flatIndex === activeIndex;
                          const HitIcon = hit.icon;
                          return (
                            <button
                              key={hit.key}
                              type="button"
                              data-hit-idx={flatIndex}
                              onMouseEnter={() => setActiveIndex(flatIndex)}
                              onClick={() => executeHit(hit)}
                              className={cn(
                                'flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors',
                                isSelected
                                  ? 'bg-primary/10 text-primary'
                                  : 'text-foreground hover:bg-surface-muted/70',
                              )}
                            >
                              <span
                                className={cn(
                                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-md',
                                  isSelected ? 'bg-primary text-primary-foreground' : 'bg-surface-muted text-muted-foreground',
                                )}
                              >
                                <HitIcon className="h-3.5 w-3.5" aria-hidden />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium">{hit.label}</span>
                                <span className="block truncate text-xs text-muted">{hit.sub}</span>
                              </span>
                              {isSelected && <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Footer Hints */}
              <div className="flex items-center justify-between border-t border-border bg-surface-muted/40 px-4 py-2 text-[11px] text-muted">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <kbd className="rounded border border-border bg-surface px-1 py-px text-[10px]">↑</kbd>
                    <kbd className="rounded border border-border bg-surface px-1 py-px text-[10px]">↓</kbd>
                    <span>{t('Navigate')}</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <kbd className="rounded border border-border bg-surface px-1 py-px text-[10px]">↵</kbd>
                    <span>{t('Open')}</span>
                  </span>
                </div>
                {loading && <span className="text-[11px] text-primary">{t('Searching…')}</span>}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
