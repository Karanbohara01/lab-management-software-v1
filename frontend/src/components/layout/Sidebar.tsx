import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronDown, ChevronsLeft, ChevronsRight, Pin, PinOff, Search, X } from 'lucide-react';
import { Tooltip } from '@/components/ui/Tooltip';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { cn } from '@/lib/cn';
import { readScopedJson, writeScopedJson } from '@/lib/userScopedStorage';
import { useT } from '@/i18n';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { useLeafHandle } from '@/lib/navigation';
import { handleChain, resolvePattern } from '@/routes/appRoutes';
import { NAV_SECTIONS } from './navigation';
import { SidebarBrand } from './SidebarBrand';
import { inquiriesApi } from '@/features/inquiries/api';
import { samplesApi } from '@/features/samples/api';
import { resultsApi } from '@/features/results/api';
import { opdApi } from '@/features/opd/api';

/** Sections expanded by default on first visit: hospital tenants open clinical hospital desks; lab-only tenants open Laboratory. */
const DEFAULT_OPEN_LAB = new Set(['Platform', 'Overview', 'Front desk', 'Laboratory', 'Finance & billing', 'Finance']);
const DEFAULT_OPEN_HOSPITAL = new Set([
  'Platform',
  'Overview',
  'Front desk',
  'Outpatient (OPD)',
  'Inpatient (IPD)',
  'Dental & Oral Surgery',
  'Dermatology',
  'Pharmacy',
  'Finance',
]);

interface QueueBadge {
  count: number;
  tone: 'primary' | 'warning' | 'critical';
  title?: string;
}

// Base keys only: `userScopedStorage` appends the signed-in user's id, because localStorage is
// shared by every clinic served from this origin and these pins were showing up in other labs'
// sidebars. Pre-namespace values under the bare keys are deleted, not adopted.
const SECTION_COLLAPSE_KEY = 'lims.sidebar.collapsedSections';
const PINNED_KEY = 'lims.sidebar.pinned';

function readPinned(): string[] {
  const raw = readScopedJson<unknown>(PINNED_KEY, []);
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
}

function readCollapsedSections(): Record<string, boolean> {
  return readScopedJson<Record<string, boolean>>(SECTION_COLLAPSE_KEY, {});
}

/** Splits a label around the first case-insensitive match of `query` so the caller can highlight it. */
function splitMatch(label: string, query: string): [string, string, string] | null {
  if (!query) return null;
  const idx = label.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return null;
  return [label.slice(0, idx), label.slice(idx, idx + query.length), label.slice(idx + query.length)];
}

export function SidebarContent({
  onNavigate,
  collapsed = false,
  onToggleCollapse,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}) {
  const { hasAnyPermission, hasPermission } = useAuth();
  const { hasAnyHospitalModule, hasIpd } = useModuleAccess();
  const isPlatformOperator = hasPermission(PERMISSIONS.PLATFORM_MANAGE);
  const defaultOpenSections = hasAnyHospitalModule ? DEFAULT_OPEN_HOSPITAL : DEFAULT_OPEN_LAB;
  const t = useT();
  const leaf = useLeafHandle();
  const skipMotion = isTestEnv();
  /**
   * The current page and everything above it. Several pages live under a section they don't share
   * a URL prefix with (Users sits under Control center), so a path prefix alone can't say which
   * item to light — the route's own ancestor chain can.
   */
  const ancestorHrefs = useMemo(
    () =>
      new Set(
        leaf ? handleChain(leaf.handle.pattern).map((h) => resolvePattern(h.pattern, leaf.params)) : [],
      ),
    [leaf],
  );
  const { pathname } = useLocation();
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>(readCollapsedSections);
  const [pinnedTos, setPinnedTos] = useState<string[]>(readPinned);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const trimmedQuery = query.trim();
  const isSearching = trimmedQuery.length > 0;
  const [unreadInquiries, setUnreadInquiries] = useState<number>(0);
  const [queueBadges, setQueueBadges] = useState<Record<string, QueueBadge>>({});

  useEffect(() => {
    let active = true;
    if (!isPlatformOperator && !hasAnyPermission([PERMISSIONS.INQUIRY_READ])) {
      setUnreadInquiries(0);
      return;
    }
    const req = isPlatformOperator
      ? inquiriesApi.platform.getStats().then((res) => res.openTickets ?? 0)
      : inquiriesApi.clinic.unreadCount().then((res) => res.count);
    req
      .then((count) => {
        if (active) setUnreadInquiries(count);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [hasAnyPermission, isPlatformOperator, pathname]);

  // Lightweight live queue badges for core operational desks (samples, results, OPD).
  useEffect(() => {
    if (isPlatformOperator || isTestEnv()) return;
    let active = true;
    const canSamples = hasPermission(PERMISSIONS.SAMPLE_READ);
    const canResults = hasPermission(PERMISSIONS.RESULT_READ);
    const canOpd = hasPermission(PERMISSIONS.OPD_READ);
    if (!canSamples && !canResults && !canOpd) return;

    const loadBadges = () => {
      const next: Record<string, QueueBadge> = {};
      const tasks: Promise<void>[] = [];
      if (canSamples) {
        tasks.push(
          samplesApi
            .summary()
            .then((counts) => {
              const awaiting = counts.AWAITING_COLLECTION ?? 0;
              if (awaiting > 0) {
                next['/app/samples'] = { count: awaiting, tone: 'warning', title: t('{count} awaiting collection', { count: awaiting }) };
              }
            })
            .catch(() => {}),
        );
      }
      if (canResults) {
        tasks.push(
          resultsApi
            .summary()
            .then((counts) => {
              const critical = counts.CRITICAL_PENDING ?? 0;
              const pending = (counts.PENDING ?? 0) + (counts.ENTERED ?? 0);
              if (critical > 0) {
                next['/app/results'] = { count: critical, tone: 'critical', title: t('{count} critical pending callback', { count: critical }) };
              } else if (pending > 0) {
                next['/app/results'] = { count: pending, tone: 'primary', title: t('{count} pending entry/verification', { count: pending }) };
              }
            })
            .catch(() => {}),
        );
      }
      if (canOpd) {
        tasks.push(
          opdApi
            .stats()
            .then((stats) => {
              const waiting = (stats.waitingCount ?? 0) + (stats.vitalsDoneCount ?? 0);
              if (waiting > 0) {
                next['/app/opd'] = { count: waiting, tone: 'primary', title: t('{count} in OPD queue', { count: waiting }) };
              }
            })
            .catch(() => {}),
        );
      }
      Promise.all(tasks).then(() => {
        if (active) setQueueBadges(next);
      });
    };

    loadBadges();
    const timer = window.setInterval(loadBadges, 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [hasPermission, isPlatformOperator, pathname, t]);

  const visibleSections = useMemo(
    () =>
      NAV_SECTIONS.filter((section) => !isPlatformOperator || section.platformOnly)
        .map((section) => ({
          ...section,
          rawHeading: section.heading,
          heading: t(section.heading),
          items: section.items
            .filter(
              (item) =>
                (!item.requiresIpd || hasIpd) &&
                (item.anyPermission.length === 0 || hasAnyPermission(item.anyPermission)),
            )
            .map((item) => ({ ...item, label: t(item.label) }))
            .filter((item) => !isSearching || item.label.toLowerCase().includes(trimmedQuery.toLowerCase())),
        }))
        .filter((section) => section.items.length > 0),
    [hasAnyPermission, hasIpd, isPlatformOperator, isSearching, trimmedQuery, t],
  );

  const activeTo = useMemo(() => {
    const matches = (to: string) => {
      if (to === '/app') return pathname === '/app';
      if (ancestorHrefs.has(to)) return true;
      return pathname === to || pathname.startsWith(`${to}/`);
    };
    let winner: string | null = null;
    for (const section of visibleSections) {
      for (const item of section.items) {
        if (matches(item.to) && (winner === null || item.to.length > winner.length)) {
          winner = item.to;
        }
      }
    }
    return winner;
  }, [ancestorHrefs, pathname, visibleSections]);
  const isItemActive = (to: string) => to === activeTo;

  const togglePin = (to: string) => {
    setPinnedTos((prev) => {
      const next = prev.includes(to) ? prev.filter((p) => p !== to) : [...prev, to];
      writeScopedJson(PINNED_KEY, next);
      return next;
    });
  };

  const pinnedItems = useMemo(() => {
    if (isSearching || pinnedTos.length === 0) return [];
    const byTo = new Map<string, (typeof visibleSections)[number]['items'][number]>();
    for (const s of visibleSections) {
      for (const item of s.items) byTo.set(item.to, item);
    }
    return pinnedTos.map((to) => byTo.get(to)).filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [isSearching, pinnedTos, visibleSections]);

  const toggleSection = (rawHeading: string, currentlyCollapsed: boolean) => {
    setCollapsedSections((prev) => {
      const next = { ...prev, [rawHeading]: !currentlyCollapsed };
      writeScopedJson(SECTION_COLLAPSE_KEY, next);
      return next;
    });
  };

  // "/" focuses the sidebar search, unless the user is already typing somewhere else.
  useEffect(() => {
    if (collapsed) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (target?.isContentEditable) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [collapsed]);

  return (
    <div className="flex h-full flex-col bg-surface/95 backdrop-blur-sm">
      <div
        className={cn(
          'flex h-14 shrink-0 items-center gap-2.5 border-b border-border',
          collapsed ? 'justify-center px-2' : 'px-4',
        )}
      >
        <SidebarBrand collapsed={collapsed} />
      </div>

      {!collapsed && (
        <div className="shrink-0 px-3 pb-2 pt-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('Search menu…')}
              aria-label={t('Search navigation menu')}
              className="h-8 w-full rounded-md border border-input bg-surface-muted/60 pl-8 pr-7 text-xs text-foreground placeholder:text-muted focus-visible:bg-surface focus-visible:ring-2 focus-visible:ring-ring"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted hover:text-foreground"
                aria-label={t('Clear menu search')}
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-border bg-surface px-1 text-[10px] font-medium text-muted">
                /
              </kbd>
            )}
          </div>
        </div>
      )}

      <nav
        className="flex-1 overflow-y-auto px-3 py-2 [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar-track]:bg-transparent"
        aria-label="Primary"
      >
        {isSearching && visibleSections.length === 0 && (
          <p className="px-3 py-4 text-center text-sm text-muted">
            {t('No menu items match "{query}".', { query: trimmedQuery })}
          </p>
        )}
        {pinnedItems.length > 0 && (
          <div className="mb-3 border-b border-border/70 pb-2.5">
            {!collapsed && (
              <div className="flex items-center justify-between px-3 pb-1.5 pt-1 text-label uppercase text-muted">
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Pin className="h-3 w-3 text-primary" aria-hidden />
                  {t('Pinned')}
                </span>
              </div>
            )}
            <ul className="space-y-0.5">
              {pinnedItems.map((item) => {
                const isActive = isItemActive(item.to);
                const linkEl = (
                  <Link
                    to={item.to}
                    onClick={() => {
                      setQuery('');
                      onNavigate?.();
                    }}
                    aria-label={collapsed ? item.label : undefined}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'group relative flex items-center gap-3 rounded-md px-3 py-1.5 text-sm transition-colors duration-100',
                      collapsed && 'justify-center px-0 py-2',
                      isActive
                        ? 'font-semibold text-primary'
                        : 'font-medium text-muted-foreground hover:bg-surface-muted/80 hover:text-foreground',
                    )}
                  >
                    {isActive && (
                      <span
                        className="absolute inset-0 rounded-md bg-primary/10 ring-1 ring-primary/15"
                        aria-hidden
                      />
                    )}
                    <item.icon className="relative z-10 h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-110" aria-hidden />
                    {!collapsed && (
                      <span className="relative z-10 flex-1 truncate">{item.label}</span>
                    )}
                  </Link>
                );
                return (
                  <li key={`pinned-${item.to}`} className="group/pin relative flex items-center">
                    <div className="min-w-0 flex-1">
                      {collapsed ? <Tooltip content={item.label}>{linkEl}</Tooltip> : linkEl}
                    </div>
                    {!collapsed && (
                      <button
                        type="button"
                        onClick={() => togglePin(item.to)}
                        title={t('Unpin')}
                        aria-label={t('Unpin {label}', { label: item.label })}
                        className="relative z-10 mr-1 rounded p-1 text-muted opacity-0 transition-opacity hover:bg-surface-muted hover:text-foreground group-hover/pin:opacity-100 focus:opacity-100"
                      >
                        <PinOff className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {visibleSections.map((section) => {
          const items = section.items;
          const containsActive = items.some((item) => isItemActive(item.to));
          const storedPref = collapsedSections[section.rawHeading] ?? collapsedSections[section.heading];
          const defaultCollapsed = !defaultOpenSections.has(section.rawHeading) && !containsActive;
          const isSectionCollapsed =
            !collapsed && !isSearching && (storedPref !== undefined ? storedPref : defaultCollapsed);
          return (
            <div key={section.rawHeading} className="mb-3.5">
              {!collapsed && (
                <button
                  type="button"
                  onClick={() => toggleSection(section.rawHeading, isSectionCollapsed)}
                  className="group flex w-full items-center justify-between gap-2 rounded-md px-3 pb-1.5 pt-1 text-left text-label uppercase text-muted hover:text-muted-foreground"
                >
                  <span className="truncate">{section.heading}</span>
                  {!isSearching && (
                    <ChevronDown
                      className={cn(
                        'h-3.5 w-3.5 shrink-0 opacity-0 transition-transform duration-150 group-hover:opacity-100',
                        isSectionCollapsed && '-rotate-90 opacity-100',
                      )}
                      aria-hidden
                    />
                  )}
                </button>
              )}
              {!isSectionCollapsed && (
                <ul className="space-y-0.5">
                  {items.map((item) => {
                    const match = !collapsed ? splitMatch(item.label, trimmedQuery) : null;
                    const isActive = isItemActive(item.to);
                    const isSupportItem = isPlatformOperator
                      ? item.to === '/app/platform/inquiries'
                      : item.to === '/app/support';
                    const queueBadge = queueBadges[item.to];
                    const badgeCount = isSupportItem && unreadInquiries > 0 ? unreadInquiries : (queueBadge?.count ?? 0);
                    const badgeTone = isSupportItem ? 'primary' : (queueBadge?.tone ?? 'primary');
                    const hasBadge = badgeCount > 0;
                    const isPinned = pinnedTos.includes(item.to);
                    const linkNode = (
                      <Link
                        to={item.to}
                        onClick={() => {
                          setQuery('');
                          onNavigate?.();
                        }}
                        aria-label={collapsed ? item.label : undefined}
                        aria-disabled={item.upcoming || undefined}
                        aria-current={isActive ? 'page' : undefined}
                        className={cn(
                          'group relative flex items-center gap-3 rounded-md px-3 py-1.5 text-sm font-medium transition-colors duration-100',
                          collapsed && 'justify-center px-0 py-2',
                          isActive
                            ? 'font-semibold text-primary'
                            : 'text-muted-foreground hover:bg-surface-muted/80 hover:text-foreground',
                          item.upcoming && 'pointer-events-none opacity-50',
                        )}
                      >
                        {isActive && (
                          <>
                            <motion.span
                              layoutId={skipMotion ? undefined : 'sidebar-active-bg'}
                              transition={SPRING_SNAPPY}
                              className="absolute inset-0 rounded-md bg-primary/10 ring-1 ring-primary/15"
                              aria-hidden
                            />
                            <motion.span
                              layoutId={skipMotion ? undefined : 'sidebar-active-bar'}
                              transition={SPRING_SNAPPY}
                              className="absolute left-0 h-[18px] w-[3px] rounded-full bg-primary"
                              aria-hidden
                            />
                          </>
                        )}
                        <item.icon className="relative z-10 h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-110" aria-hidden />
                        {collapsed && hasBadge && (
                          <span
                            className={cn(
                              'absolute right-1.5 top-1.5 h-2 w-2 rounded-full ring-2 ring-surface',
                              badgeTone === 'critical'
                                ? 'bg-critical'
                                : badgeTone === 'warning'
                                  ? 'bg-warning'
                                  : 'bg-primary',
                            )}
                          />
                        )}
                        {!collapsed && (
                          <>
                            <span className="relative z-10 flex-1 truncate">
                              {match ? (
                                <>
                                  {match[0]}
                                  <span className="rounded-sm bg-primary/20 text-foreground">{match[1]}</span>
                                  {match[2]}
                                </>
                              ) : (
                                item.label
                              )}
                            </span>
                            {hasBadge && (
                              <span
                                title={queueBadge?.title}
                                className={cn(
                                  'relative z-10 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums',
                                  badgeTone === 'critical'
                                    ? 'bg-critical text-critical-foreground'
                                    : badgeTone === 'warning'
                                      ? 'bg-warning/15 text-warning ring-1 ring-warning/30'
                                      : 'bg-primary/15 text-primary',
                                )}
                              >
                                {badgeCount > 99 ? '99+' : badgeCount}
                              </span>
                            )}
                            {item.upcoming && (
                              <span className="relative z-10 rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted">
                                {t('Soon')}
                              </span>
                            )}
                          </>
                        )}
                      </Link>
                    );
                    return (
                      <li key={item.to} className="group/nav relative flex items-center">
                        <div className="min-w-0 flex-1">
                          {collapsed ? <Tooltip content={item.label}>{linkNode}</Tooltip> : linkNode}
                        </div>
                        {!collapsed && !item.upcoming && (
                          <button
                            type="button"
                            onClick={() => togglePin(item.to)}
                            title={isPinned ? t('Unpin') : t('Pin to top')}
                            aria-label={isPinned ? t('Unpin {label}', { label: item.label }) : t('Pin {label} to top', { label: item.label })}
                            className={cn(
                              'relative z-10 mr-1 rounded p-1 transition-opacity hover:bg-surface-muted focus:opacity-100',
                              isPinned
                                ? 'text-primary opacity-75 hover:opacity-100'
                                : 'text-muted opacity-0 group-hover/nav:opacity-100 hover:text-foreground',
                            )}
                          >
                            <Pin className={cn('h-3.5 w-3.5', isPinned && 'fill-current')} aria-hidden />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>

      {onToggleCollapse && (
        <button
          type="button"
          onClick={onToggleCollapse}
          className={cn(
            'flex shrink-0 items-center gap-2 border-t border-border px-3 py-3 text-xs font-medium text-muted transition-colors hover:bg-surface-muted hover:text-foreground',
            collapsed && 'justify-center',
          )}
          title={collapsed ? t('Expand sidebar') : t('Collapse sidebar')}
        >
          {collapsed ? <ChevronsRight className="h-4 w-4" aria-hidden /> : <ChevronsLeft className="h-4 w-4" aria-hidden />}
          {!collapsed && t('Collapse')}
        </button>
      )}
    </div>
  );
}
