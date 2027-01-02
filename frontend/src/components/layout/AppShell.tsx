import { useCallback, useEffect, useState } from 'react';
import { Outlet, ScrollRestoration, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { LogOut, Megaphone, ShieldAlert, X } from 'lucide-react';
import { SPRING_SMOOTH, isTestEnv } from '@/components/ui/motion';
import { cn } from '@/lib/cn';
import { readScoped, writeScoped } from '@/lib/userScopedStorage';
import { supportSession } from '@/features/auth/supportSession';
import { platformApi } from '@/features/platform/api';
import type { PlatformAnnouncement } from '@/features/platform/types';
import { SidebarContent } from './Sidebar';
import { Topbar } from './Topbar';
import { Breadcrumbs } from './Breadcrumbs';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { PageTitleProvider } from './PageTitleContext';
import { KeyboardShortcutsModal } from './KeyboardShortcutsModal';
import { MobileBottomBar } from './MobileBottomBar';
import { useGlobalShortcuts } from './useGlobalShortcuts';
import { useBarcodeScanner } from '@/hooks/useBarcodeScanner';
import { samplesApi } from '@/features/samples/api';
import { useToast } from '@/components/ui/toast';
import { useNavigate } from 'react-router-dom';
import { useT } from '@/i18n';

// Base key only — `userScopedStorage` appends the signed-in user's id. See that module for why
// one clinic's sidebar state was reaching another's on a shared origin.
const COLLAPSE_KEY = 'lims.sidebar.collapsed';

export function AppShell() {
  const t = useT();
  const navigate = useNavigate();
  const toast = useToast();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const openShortcutsHelp = useCallback(() => setShortcutsOpen(true), []);
  useGlobalShortcuts(openShortcutsHelp);

  const handleGlobalBarcode = useCallback(
    async (code: string) => {
      try {
        const sample = await samplesApi.lookup(code);
        toast.success(t('Sample {acc} detected', { acc: sample.accessionNumber }));
        navigate(`/app/samples/${sample.id}`);
      } catch {
        navigate(`/app/samples?q=${encodeURIComponent(code)}`);
      }
    },
    [navigate, toast, t],
  );
  // Wrapped rather than passed directly: the hook wants a sync callback, and a stable identity so
  // its listener isn't torn down and re-added on every render.
  const onGlobalBarcode = useCallback(
    (code: string) => {
      void handleGlobalBarcode(code);
    },
    [handleGlobalBarcode],
  );
  useBarcodeScanner(onGlobalBarcode);
  const [collapsed, setCollapsed] = useState(() => readScoped(COLLAPSE_KEY) === '1');
  const activeSupport = supportSession.get();
  const [announcements, setAnnouncements] = useState<PlatformAnnouncement[]>([]);
  const [dismissedIds, setDismissedIds] = useState<number[]>([]);
  const location = useLocation();
  const skipMotion = isTestEnv();

  useEffect(() => {
    if (isTestEnv()) return;
    let mounted = true;
    platformApi
      .activeAnnouncements()
      .then((list) => {
        if (mounted) setAnnouncements(list);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);

  const visibleAnnouncements = announcements.filter((a) => !dismissedIds.includes(a.id));

  // Close the mobile drawer whenever the route changes.
  useEffect(() => setDrawerOpen(false), [location.pathname]);

  // …and on Escape, like every other overlay in the app.
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const toggleCollapsed = () => {
    setCollapsed((v) => {
      const next = !v;
      writeScoped(COLLAPSE_KEY, next ? '1' : '0');
      return next;
    });
  };

  return (
    <PageTitleProvider>
      <div className="flex min-h-screen w-full max-w-[100vw] overflow-x-clip bg-background bg-[radial-gradient(ellipse_at_top,_hsl(var(--primary)/0.035),_transparent_55%)]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
        >
          {t('Skip to main content')}
        </a>

        {/* Desktop sidebar */}
        <aside
          data-print-hide
          className={cn(
            'hidden shrink-0 border-r border-border transition-[width] duration-150 lg:block print:hidden',
            collapsed ? 'w-[4.5rem]' : 'w-64',
          )}
        >
          <div className="sticky top-0 h-screen">
            <SidebarContent collapsed={collapsed} onToggleCollapse={toggleCollapsed} />
          </div>
        </aside>

        {/* Mobile drawer */}
        {drawerOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div
              className="absolute inset-0 bg-foreground/45 backdrop-blur-[2px] animate-fade-in"
              onClick={() => setDrawerOpen(false)}
              aria-hidden
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={t('Navigation menu')}
              className={cn('absolute inset-y-0 left-0 w-[18.5rem] max-w-[86vw] shadow-popover animate-slide-in-left')}
            >
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="absolute right-3 top-4 z-10 rounded-md p-2 text-muted-foreground hover:bg-surface-muted"
                aria-label={t('Close navigation menu')}
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
              <SidebarContent onNavigate={() => setDrawerOpen(false)} />
            </div>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          {activeSupport && (
            <div
              data-print-hide
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 border-b border-warning/40 bg-warning/15 px-4 py-2 text-xs text-foreground print:hidden"
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <ShieldAlert className="h-4 w-4 text-warning" aria-hidden />
                Read-Only Support Session · Viewing <strong>{activeSupport.organizationName}</strong> as{' '}
                <code className="rounded bg-surface/80 px-1 py-0.5 font-mono">{activeSupport.actingAsUsername}</code>
                <span className="text-muted">(write actions disabled)</span>
              </span>
              <button
                type="button"
                onClick={() => supportSession.exit(true)}
                className="inline-flex items-center gap-1 rounded-md border border-warning/50 bg-surface px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-surface-muted"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden />
                Exit Support Session
              </button>
            </div>
          )}
          {visibleAnnouncements.map((a) => (
            <div
              key={a.id}
              data-print-hide
              className={cn(
                'flex items-start justify-between gap-3 border-b px-4 py-2 text-xs print:hidden',
                a.severity === 'CRITICAL'
                  ? 'border-danger/30 bg-danger/10 text-foreground'
                  : a.severity === 'WARNING'
                    ? 'border-warning/30 bg-warning/10 text-foreground'
                    : 'border-primary/20 bg-primary/5 text-foreground',
              )}
            >
              <div className="flex items-start gap-2">
                <Megaphone
                  className={cn(
                    'mt-0.5 h-3.5 w-3.5 shrink-0',
                    a.severity === 'CRITICAL'
                      ? 'text-danger'
                      : a.severity === 'WARNING'
                        ? 'text-warning'
                        : 'text-primary',
                  )}
                  aria-hidden
                />
                <span>
                  <strong className="font-semibold">{a.title}:</strong> {a.message}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDismissedIds((prev) => [...prev, a.id])}
                aria-label="Dismiss announcement"
                className="rounded p-0.5 text-muted hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          ))}
          <Topbar onOpenMenu={() => setDrawerOpen(true)} onOpenShortcuts={openShortcutsHelp} />
          <main
            id="main-content"
            className="min-w-0 flex-1 px-3 pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] pt-3 sm:px-4 sm:pb-6 sm:pt-4 lg:px-6 lg:py-5"
          >
            <Breadcrumbs />
            {/* Inside main, so a page that throws during render takes only the page with it — the
                sidebar and topbar stay up and the user can navigate somewhere that works, instead
                of the whole app going white. Keyed on the path so moving to another page clears
                the error rather than keeping it on screen forever. */}
            <ErrorBoundary key={location.pathname} area="page">
              {skipMotion ? (
                <Outlet />
              ) : (
                <motion.div
                  key={location.pathname}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={SPRING_SMOOTH}
                  className="min-w-0"
                >
                  <Outlet />
                </motion.div>
              )}
            </ErrorBoundary>
          </main>
        </div>

        <MobileBottomBar />
        <KeyboardShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
        {/* Back returns to where the list was scrolled; a new page starts at the top. */}
        <ScrollRestoration />
      </div>
    </PageTitleProvider>
  );
}
