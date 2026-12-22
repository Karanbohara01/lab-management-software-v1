import { useState } from 'react';
import { useNavigateFrom } from '@/lib/navigation';
import { ChevronDown, ClipboardPlus, Keyboard, KeyRound, LogOut, Menu, Moon, Plus, Sun, SunMoon, UserPlus, UserRound } from 'lucide-react';
import { useAppDispatch } from '@/store/hooks';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { logout } from '@/features/auth/authSlice';
import { ChangePasswordDialog } from '@/features/auth/ChangePasswordDialog';
import { Button } from '@/components/ui/Button';
import { Tooltip } from '@/components/ui/Tooltip';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { BranchSwitcher } from '@/features/branches/BranchSwitcher';
import { useTheme, type ThemePreference } from '@/hooks/useTheme';
import { useT, useLocale, LOCALES } from '@/i18n';
import { CommandSearch } from './CommandSearch';

const THEME_ORDER: ThemePreference[] = ['light', 'dark', 'system'];
const THEME_ICON: Record<ThemePreference, typeof Sun> = { light: Sun, dark: Moon, system: SunMoon };
const THEME_LABEL: Record<ThemePreference, string> = { light: 'Light', dark: 'Dark', system: 'System' };

function getInitials(name?: string | null): string {
  if (!name) return '';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

function formatRoleLabel(role: string): string {
  return role
    .toLowerCase()
    .split('_')
    .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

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
        className="hidden h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface hover:text-foreground sm:inline-flex"
        aria-label={t('Theme: {theme}. Click to switch to {next}.', { theme: t(THEME_LABEL[preference]), next: t(THEME_LABEL[next]) })}
      >
        <Icon className="h-4 w-4" aria-hidden />
      </button>
    </Tooltip>
  );
}

function FlagUk({ className = 'h-3.5 w-5 rounded-[2px] shadow-[0_0_0_1px_rgba(0,0,0,0.08)]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 36" className={className} aria-hidden>
      <rect width="60" height="36" fill="#012169" />
      <path d="M0,0 L60,36 M60,0 L0,36" stroke="#FFFFFF" strokeWidth="6" />
      <path d="M0,0 L60,36 M60,0 L0,36" stroke="#C8102E" strokeWidth="3.5" />
      <path d="M30,0 V36 M0,18 H60" stroke="#FFFFFF" strokeWidth="10" />
      <path d="M30,0 V36 M0,18 H60" stroke="#C8102E" strokeWidth="6" />
    </svg>
  );
}

function FlagNepal({ className = 'h-4 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 34" className={className} aria-hidden>
      <polygon
        points="2,2 25,14 11,14 26,32 2,32"
        fill="#DC143C"
        stroke="#003893"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <circle cx="9.5" cy="11.5" r="2.2" fill="#FFFFFF" />
      <circle cx="9.5" cy="24" r="3" fill="#FFFFFF" />
    </svg>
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
        className="hidden h-7 items-center gap-1.5 rounded-md px-2 text-muted-foreground transition-colors hover:bg-surface hover:text-foreground sm:inline-flex"
        aria-label={t('Language: {language}. Click to switch to {next}.', {
          language: current.nativeLabel,
          next: upcoming.nativeLabel,
        })}
      >
        {locale === 'ne' ? <FlagNepal /> : <FlagUk />}
        <span className="text-[11px] font-semibold uppercase tracking-wide">
          {locale === 'ne' ? 'ने' : 'EN'}
        </span>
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
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const canCreateOrder = !isPlatformOperator && hasPermission(PERMISSIONS.LAB_ORDER_WRITE);
  const canCreatePatient = !isPlatformOperator && hasPermission(PERMISSIONS.PATIENT_WRITE);

  return (
    <header data-print-hide className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border/80 bg-surface/85 px-4 shadow-[0_1px_2px_hsl(220_43%_11%/0.03)] backdrop-blur-md lg:px-6 print:hidden">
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

      <div className="hidden items-center gap-0.5 rounded-lg border border-border/80 bg-surface-muted/45 p-0.5 sm:flex">
        <Tooltip content={t('Keyboard shortcuts (?)')}>
          <button
            type="button"
            onClick={onOpenShortcuts}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
            aria-label={t('Show keyboard shortcuts')}
          >
            <Keyboard className="h-4 w-4" aria-hidden />
          </button>
        </Tooltip>

        <span className="h-3.5 w-px bg-border/70" aria-hidden />

        <LanguageToggle />

        <span className="h-3.5 w-px bg-border/70" aria-hidden />

        <ThemeToggle />
      </div>

      <BranchSwitcher />

      <NotificationBell />

      <div className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className="flex items-center gap-2.5 rounded-lg border border-transparent px-2 py-1 text-sm transition-all hover:border-border/80 hover:bg-surface-muted/60"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary ring-1 ring-primary/20">
            {getInitials(user?.fullName) || <UserRound className="h-4 w-4" aria-hidden />}
          </span>
          <span className="hidden text-left leading-tight sm:block">
            <span className="block text-[13px] font-semibold text-foreground">{user?.fullName}</span>
            <span className="block text-[11px] font-medium text-muted">
              {user?.roles.map(formatRoleLabel).join(', ')}
            </span>
          </span>
          <ChevronDown className="hidden h-3.5 w-3.5 text-muted sm:block" aria-hidden />
        </button>

        {menuOpen && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} aria-hidden />
            <div
              role="menu"
              className="absolute right-0 z-20 mt-2 w-56 rounded-xl border border-border/80 bg-surface p-1.5 shadow-popover"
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
                onClick={() => {
                  setMenuOpen(false);
                  setChangePasswordOpen(true);
                }}
                role="menuitem"
              >
                <KeyRound className="h-4 w-4" aria-hidden />
                {t('Change password')}
              </Button>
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

      <ChangePasswordDialog
        open={changePasswordOpen}
        onClose={() => setChangePasswordOpen(false)}
        onSignOut={() => {
          setChangePasswordOpen(false);
          dispatch(logout());
        }}
      />
    </header>
  );
}
