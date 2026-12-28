import { useState } from 'react';
import { useNavigateFrom } from '@/lib/navigation';
import {
  BedDouble,
  CalendarPlus,
  ChevronDown,
  ClipboardPlus,
  Keyboard,
  KeyRound,
  LogOut,
  Menu,
  Moon,
  Pill,
  Plus,
  Rows2,
  Rows3,
  ScanLine,
  Smile,
  Sparkles,
  Stethoscope,
  Sun,
  SunMoon,
  UserPlus,
  UserRound,
} from 'lucide-react';
import { useAppDispatch } from '@/store/hooks';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { logout } from '@/features/auth/authSlice';
import { ChangePasswordDialog } from '@/features/auth/ChangePasswordDialog';
import { Button } from '@/components/ui/Button';
import { Tooltip } from '@/components/ui/Tooltip';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { BranchSwitcher } from '@/features/branches/BranchSwitcher';
import { useTheme, type ThemePreference } from '@/hooks/useTheme';
import { useTableDensity } from '@/hooks/useTableDensity';
import { useT, useLocale, LOCALES } from '@/i18n';
import { CommandSearch } from './CommandSearch';
import { OfflineStatusControl } from './OfflineStatusControl';

const THEME_ORDER: ThemePreference[] = ['light', 'dark', 'system'];
const THEME_ICON: Record<ThemePreference, typeof Sun> = { light: Sun, dark: Moon, system: SunMoon };
const THEME_LABEL: Record<ThemePreference, string> = { light: 'Light', dark: 'Dark', system: 'System' };

const ROLE_PRIORITY = [
  'PLATFORM_ADMIN',
  'SUPER_ADMIN',
  'HOSPITAL_ADMINISTRATOR',
  'LAB_ADMINISTRATOR',
  'PATHOLOGY_ADMIN',
  'PATHOLOGIST',
  'DOCTOR',
  'RADIOLOGIST',
  'PHARMACIST',
  'PHARMACY_STORE_MANAGER',
  'PHARMACY_DISPENSER',
  'ACCOUNTANT',
  'WARD_INCHARGE',
  'NURSE',
  'LAB_TECHNICIAN',
  'RADIOLOGY_TECHNOLOGIST',
  'RECEPTIONIST',
  'SAMPLE_COLLECTION_STAFF',
];

function primaryRoleInfo(
  roles: string[] | undefined,
  isHospitalTenant: boolean,
  isDentalOnly = false,
): { primary: string; extra: number; all: string[] } {
  if (!roles || roles.length === 0) return { primary: '', extra: 0, all: [] };
  const sorted = [...roles].sort((a, b) => {
    const ia = ROLE_PRIORITY.indexOf(a);
    const ib = ROLE_PRIORITY.indexOf(b);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  });
  // Legacy tenants often carry the LAB_ADMINISTRATOR role even after clinical modules are enabled.
  const formatted = Array.from(new Set(sorted.map((r) => formatRoleLabel(r, isHospitalTenant, isDentalOnly))));
  return {
    primary: formatted[0] ?? '',
    extra: Math.max(0, formatted.length - 1),
    all: formatted,
  };
}

function DensityToggle() {
  const t = useT();
  const { isCompact, toggle } = useTableDensity();
  const Icon = isCompact ? Rows3 : Rows2;
  return (
    <Tooltip
      content={t(
        isCompact
          ? 'Table density: Compact (click for Comfortable)'
          : 'Table density: Comfortable (click for Compact)',
      )}
    >
      <button
        type="button"
        onClick={toggle}
        className="hidden h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface hover:text-foreground md:inline-flex"
        aria-label={t(isCompact ? 'Switch to comfortable table density' : 'Switch to compact table density')}
      >
        <Icon className="h-4 w-4" aria-hidden />
      </button>
    </Tooltip>
  );
}

function getInitials(name?: string | null): string {
  if (!name) return '';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

function formatRoleLabel(role: string, isHospitalTenant = false, isDentalOnly = false): string {
  if (role === 'LAB_ADMINISTRATOR') {
    if (isDentalOnly) return 'Clinic Administrator';
    if (isHospitalTenant) return 'Hospital Administrator';
  }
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
  const modules = useModuleAccess();
  const { preference, setPreference } = useTheme();
  const { locale, setLocale } = useLocale();
  const isPlatformOperator = hasPermission(PERMISSIONS.PLATFORM_MANAGE);
  const [menuOpen, setMenuOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const MobileThemeIcon = THEME_ICON[preference];
  const nextTheme = THEME_ORDER[(THEME_ORDER.indexOf(preference) + 1) % THEME_ORDER.length]!;
  const nextLocale = locale === 'en' ? 'ne' : 'en';

  const canCreateOrder = !isPlatformOperator && hasPermission(PERMISSIONS.LAB_ORDER_WRITE);
  const canCreatePatient = !isPlatformOperator && hasPermission(PERMISSIONS.PATIENT_WRITE);
  const canBookAppointment = !isPlatformOperator && hasPermission(PERMISSIONS.APPOINTMENT_WRITE);
  const canAdmitIpd = !isPlatformOperator && modules.hasIpd && hasPermission(PERMISSIONS.IPD_ADMIT);

  const quickCreates = (
    modules.hasAnyHospitalModule
      ? [
          !isPlatformOperator && modules.hasOpd && { label: t('OPD check-in'), sub: t('Token & queue'), to: '/app/opd', icon: Stethoscope },
          canCreatePatient && { label: t('Register patient'), sub: t('Create MRN profile'), to: '/app/patients/new', icon: UserPlus },
          canBookAppointment && { label: t('Book appointment'), sub: t('Scheduled visit'), to: '/app/appointments', icon: CalendarPlus },
          canAdmitIpd && { label: t('Admit IPD'), sub: t('Ward & bed admission'), to: '/app/ipd', icon: BedDouble },
          !isPlatformOperator && modules.hasDermatology && { label: t('Dermatology visit'), sub: t('Consult & laser'), to: '/app/dermatology', icon: Sparkles },
          !isPlatformOperator && modules.hasDental && { label: t('Dental consultation'), sub: t('Odontogram & care'), to: '/app/dental', icon: Smile },
          !isPlatformOperator && modules.hasRadiology && { label: t('Radiology order'), sub: t('Imaging worklist'), to: '/app/radiology', icon: ScanLine },
          !isPlatformOperator && modules.hasPharmacy && (hasPermission(PERMISSIONS.PHARMACY_DISPENSE) || hasPermission(PERMISSIONS.PHARMACY_MANAGE)) && { label: t('Pharmacy POS'), sub: t('Counter dispense'), to: '/app/pharmacy/pos', icon: Pill },
          canCreateOrder && { label: t('New lab order'), sub: t('Requisition & billing'), to: '/app/orders/new', icon: ClipboardPlus },
        ]
      : [
          canCreateOrder && { label: t('New lab order'), sub: t('Requisition & billing'), to: '/app/orders/new', icon: ClipboardPlus },
          canCreatePatient && { label: t('Register patient'), sub: t('Create MRN profile'), to: '/app/patients/new', icon: UserPlus },
          canBookAppointment && { label: t('Book appointment'), sub: t('Scheduled visit'), to: '/app/appointments', icon: CalendarPlus },
        ]
  ).filter((x): x is { label: string; sub: string; to: string; icon: typeof ClipboardPlus } => Boolean(x));

  const roleInfo = primaryRoleInfo(user?.roles, modules.hasAnyHospitalModule, modules.isDentalOnly);

  return (
    <header data-print-hide className="sticky top-0 z-20 flex h-14 items-center gap-1.5 border-b border-border/70 bg-surface/95 px-2.5 backdrop-blur-md sm:gap-2.5 sm:px-4 lg:px-6 print:hidden">
      <button
        type="button"
        onClick={onOpenMenu}
        className="shrink-0 rounded-md p-2 text-muted-foreground hover:bg-surface-muted lg:hidden"
        aria-label={t('Open navigation menu')}
      >
        <Menu className="h-5 w-5" aria-hidden />
      </button>

      <div className="min-w-0 flex-1">
        <CommandSearch />
      </div>

      {isPlatformOperator ? (
        <Button size="sm" onClick={() => navigateFrom('/app/platform?new=1')}>
          <Plus className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">{t('Onboard clinic')}</span>
        </Button>
      ) : quickCreates.length > 0 && (
        <div className="relative shrink-0">
          <Button size="sm" onClick={() => setCreateOpen((v) => !v)} aria-haspopup="menu" aria-expanded={createOpen}>
            <Plus className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">{t('New')}</span>
            <ChevronDown className="hidden h-3.5 w-3.5 opacity-80 sm:inline" aria-hidden />
          </Button>
          {createOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setCreateOpen(false)} aria-hidden />
              <div
                role="menu"
                className="absolute right-0 z-20 mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-border/80 bg-surface p-1.5 shadow-xl ring-1 ring-black/[0.04] dark:ring-white/[0.06]"
              >
                <div className="px-2.5 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
                  {t('Quick actions')}
                </div>
                {quickCreates.map((item) => {
                  const ItemIcon = item.icon;
                  return (
                    <button
                      key={item.to + item.label}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setCreateOpen(false);
                        navigateFrom(item.to);
                      }}
                      className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm text-foreground transition-colors hover:bg-surface-muted/70"
                    >
                      <ItemIcon className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-semibold text-foreground">{item.label}</span>
                        <span className="block truncate text-[11px] text-muted-foreground">{item.sub}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      <div className="hidden items-center gap-0.5 rounded-xl border border-border/70 bg-surface-muted/40 p-0.5 sm:flex">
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

        <span className="hidden h-3.5 w-px bg-border/70 md:inline-block" aria-hidden />

        <DensityToggle />

        <span className="h-3.5 w-px bg-border/70" aria-hidden />

        <LanguageToggle />

        <span className="h-3.5 w-px bg-border/70" aria-hidden />

        <ThemeToggle />
      </div>

      <OfflineStatusControl />

      <BranchSwitcher />

      <NotificationBell />

      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className="flex cursor-pointer items-center gap-2 rounded-xl border border-transparent px-1.5 py-1 text-sm transition-all hover:border-border/70 hover:bg-surface-muted/50"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary ring-1 ring-primary/20">
            {getInitials(user?.fullName) || <UserRound className="h-4 w-4" aria-hidden />}
          </span>
          <span className="hidden max-w-[11rem] text-left leading-tight sm:block">
            <span className="block truncate text-[13px] font-semibold text-foreground">{user?.fullName}</span>
            {roleInfo.primary && (
              <span className="flex items-center gap-1 text-[11px] font-medium text-muted">
                <span className="truncate">{roleInfo.primary}</span>
                {roleInfo.extra > 0 && (
                  <span className="shrink-0 rounded bg-surface-muted px-1 py-px text-[10px] font-semibold text-muted-foreground">
                    +{roleInfo.extra}
                  </span>
                )}
              </span>
            )}
          </span>
          <ChevronDown className="hidden h-3.5 w-3.5 shrink-0 text-muted sm:block" aria-hidden />
        </button>

        {menuOpen && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} aria-hidden />
            <div
              role="menu"
              className="absolute right-0 z-20 mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-border/80 bg-surface p-1.5 shadow-xl ring-1 ring-black/[0.04] dark:ring-white/[0.06]"
            >
              <div className="px-3 py-2 text-sm">
                <p className="truncate font-semibold text-foreground">{user?.fullName}</p>
                <p className="truncate text-xs text-muted">{user?.email}</p>
                {user?.homeBranchName && (
                  <p className="mt-1 truncate text-[11px] font-medium text-primary">
                    {t('Branch')}: {user.homeBranchName}
                  </p>
                )}
                {roleInfo.all.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {roleInfo.all.map((role) => (
                      <span
                        key={role}
                        className="rounded-md border border-border/80 bg-surface-muted/70 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
                      >
                        {role}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {/* Mobile-only quick appearance & language toggles (hidden in desktop toolbar on < sm) */}
              <div className="my-1 grid grid-cols-2 gap-1.5 border-y border-border px-2 py-2 sm:hidden">
                <button
                  type="button"
                  onClick={() => setLocale(nextLocale)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface-muted/50 px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-surface-muted"
                >
                  {locale === 'ne' ? <FlagNepal /> : <FlagUk />}
                  <span>{locale === 'ne' ? 'नेपाली' : 'English'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreference(nextTheme)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface-muted/50 px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-surface-muted"
                >
                  <MobileThemeIcon className="h-3.5 w-3.5" aria-hidden />
                  <span>{t(THEME_LABEL[preference])}</span>
                </button>
              </div>
              <div className="my-1 hidden h-px bg-border sm:block" />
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
                className="w-full justify-start text-danger hover:bg-danger/10 hover:text-danger"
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
