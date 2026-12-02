import { useState } from 'react';
import { useNavigateFrom } from '@/lib/navigation';
import { ClipboardPlus, LogOut, Menu, Moon, Plus, Sun, SunMoon, UserPlus, UserRound } from 'lucide-react';
import { FcCommandLine, FcComments } from 'react-icons/fc';
import { useAppDispatch } from '@/store/hooks';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { logout } from '@/features/auth/authSlice';
import { Button } from '@/components/ui/Button';
import { Tooltip } from '@/components/ui/Tooltip';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { useTheme, type ThemePreference } from '@/hooks/useTheme';
import { useT, useLocale, LOCALES } from '@/i18n';
import { CommandSearch } from './CommandSearch';

const THEME_ORDER: ThemePreference[] = ['light', 'dark', 'system'];
const THEME_ICON: Record<ThemePreference, typeof Sun> = { light: Sun, dark: Moon, system: SunMoon };
const THEME_LABEL: Record<ThemePreference, string> = { light: 'Light', dark: 'Dark', system: 'System' };

function ThemeToggle() {
  const t = useT();
  const { preference, setPreference } = useTheme();
  const Icon = THEME_ICON[preference];
  const next = THEME_ORDER[(THEME_ORDER.indexOf(preference) + 1) % THEME_ORDER.length]!;
  return (
    <Tooltip content={t('Theme: {theme} (click to change)', { theme: t(THEME_LABEL[preference]) })}>
      <button
        type="button"
        onClick={() => setPreference(next)}
        className="hidden rounded-md p-2 text-muted-foreground hover:bg-surface-muted hover:text-foreground sm:block"
        aria-label={t('Theme: {theme}. Click to switch to {next}.', { theme: t(THEME_LABEL[preference]), next: t(THEME_LABEL[next]) })}
      >
        <Icon className="h-[18px] w-[18px]" aria-hidden />
      </button>
    </Tooltip>
  );
}

/**
 * Cycles the two supported languages, the same one-click shape as the theme toggle beside it.
 * Deliberately a toggle, not a dropdown: a dropdown is the right control once there is a third
 * language, which this app does not have yet.
 */
function LanguageToggle() {
  const t = useT();
  const { locale, setLocale } = useLocale();
  const next = locale === 'en' ? 'ne' : 'en';
  const current = LOCALES.find((l) => l.value === locale)!;
  const upcoming = LOCALES.find((l) => l.value === next)!;
  return (
    <Tooltip content={t('Language: {language}', { language: current.nativeLabel })}>
      <button
        type="button"
        onClick={() => setLocale(next)}
        className="hidden rounded-md p-2 text-muted-foreground hover:bg-surface-muted hover:text-foreground sm:block"
        aria-label={t('Language: {language}. Click to switch to {next}.', {
          language: current.nativeLabel,
          next: upcoming.nativeLabel,
        })}
      >
        <FcComments className="h-[18px] w-[18px]" aria-hidden />
      </button>
    </Tooltip>
  );
}

export function Topbar({ onOpenMenu, onOpenShortcuts }: { onOpenMenu: () => void; onOpenShortcuts: () => void }) {
  const t = useT();
  const dispatch = useAppDispatch();
  // The create forms record where they were opened from, so Cancel and the back link return there.
  const navigateFrom = useNavigateFrom();
  const { user, hasPermission } = useAuth();
  const isPlatformOperator = hasPermission(PERMISSIONS.PLATFORM_MANAGE);
  const [menuOpen, setMenuOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const canCreateOrder = !isPlatformOperator && hasPermission(PERMISSIONS.LAB_ORDER_WRITE);
  const canCreatePatient = !isPlatformOperator && hasPermission(PERMISSIONS.PATIENT_WRITE);

  return (
    <header data-print-hide className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur lg:px-6 print:hidden">
      <button
        type="button"
        onClick={onOpenMenu}
        className="rounded-md p-2 text-muted-foreground hover:bg-surface-muted lg:hidden"
        aria-label={t('Open navigation menu')}
      >
        <Menu className="h-5 w-5" aria-hidden />
      </button>

      <div className="hidden flex-1 sm:block">
        <CommandSearch />
      </div>
      <div className="flex-1 sm:hidden" />

      {isPlatformOperator ? (
        <Button size="sm" onClick={() => navigateFrom('/app/platform?new=1')}>
          <Plus className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">{t('Onboard clinic')}</span>
        </Button>
      ) : (canCreateOrder || canCreatePatient) && (
        <div className="relative">
          <Button size="sm" onClick={() => setCreateOpen((v) => !v)} aria-haspopup="menu" aria-expanded={createOpen}>
            <Plus className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">{t('New')}</span>
          </Button>
          {createOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setCreateOpen(false)} aria-hidden />
              <div
                role="menu"
                className="absolute right-0 z-20 mt-2 w-52 rounded-md border border-border bg-surface p-1 shadow-popover"
              >
                {canCreateOrder && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setCreateOpen(false);
                      navigateFrom('/app/orders/new');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-surface-muted"
                  >
                    <ClipboardPlus className="h-4 w-4 text-muted" aria-hidden />
                    {t('New lab order')}
                  </button>
                )}
                {canCreatePatient && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setCreateOpen(false);
                      navigateFrom('/app/patients/new');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-surface-muted"
                  >
                    <UserPlus className="h-4 w-4 text-muted" aria-hidden />
                    {t('Register patient')}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      <Tooltip content={t('Keyboard shortcuts (?)')}>
        <button
          type="button"
          onClick={onOpenShortcuts}
          className="hidden rounded-md p-2 text-muted-foreground hover:bg-surface-muted hover:text-foreground sm:block"
          aria-label={t('Show keyboard shortcuts')}
        >
          <FcCommandLine className="h-[18px] w-[18px]" aria-hidden />
        </button>
      </Tooltip>

      <LanguageToggle />

      <ThemeToggle />

      <NotificationBell />

      <div className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-surface-muted"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary">
            <UserRound className="h-4 w-4" aria-hidden />
          </span>
          <span className="hidden text-left sm:block">
            <span className="block font-medium text-foreground">{user?.fullName}</span>
            <span className="block text-xs text-muted">{user?.roles.join(', ')}</span>
          </span>
        </button>

        {menuOpen && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} aria-hidden />
            <div
              role="menu"
              className="absolute right-0 z-20 mt-2 w-56 rounded-md border border-border bg-surface p-1 shadow-popover"
            >
              <div className="px-3 py-2 text-sm">
                <p className="font-medium text-foreground">{user?.fullName}</p>
                <p className="text-xs text-muted">{user?.email}</p>
              </div>
              <div className="my-1 h-px bg-border" />
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start"
                onClick={() => dispatch(logout())}
                role="menuitem"
              >
                <LogOut className="h-4 w-4" aria-hidden />
                {t('Sign out')}
              </Button>
            </div>
          </>
        )}
      </div>
    </header>
  );
}
