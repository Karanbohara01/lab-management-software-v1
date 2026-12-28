import { Building2, Microscope } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { FlatPlatformCrownIcon } from '@/features/platform/PlatformFlatIcons';
import { useBranding } from '@/hooks/useBranding';
import { useT } from '@/i18n';

/** "Nami Healthcare Center" -> "NH". */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
}

const TILE =
  'flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-primary to-primary/70 text-primary-foreground shadow-sm';

/**
 * The block at the top of the sidebar: the signed-in hospital or lab's logo and name.
 * Automatically labels the workspace "Hospital Management" when clinical/hospital modules
 * (OPD, IPD, Radiology, Pharmacy, Dermatology, Dental) are enabled, and "Pathology Management"
 * for pathology-only laboratories.
 */
export function SidebarBrand({ collapsed }: { collapsed: boolean }) {
  const t = useT();
  const { hasPermission } = useAuth();
  const { hasAnyHospitalModule, isDentalOnly } = useModuleAccess();
  const isPlatformOperator = hasPermission(PERMISSIONS.PLATFORM_MANAGE);
  const { status, branding } = useBranding();
  const name = branding?.name.trim() ?? '';
  const workspaceSubtitle = isDentalOnly
    ? t('Dental Clinic')
    : hasAnyHospitalModule
      ? t('Hospital Management')
      : t('Pathology Management');

  if (isPlatformOperator) {
    return (
      <div className="flex min-w-0 items-center gap-2.5" title="LIMS Platform — Super Admin Console">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 shadow-sm">
          <FlatPlatformCrownIcon className="h-7 w-7" />
        </span>
        {!collapsed && (
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-semibold text-foreground">LIMS Platform</p>
            <p className="truncate text-xs font-medium text-primary">Super Admin Console</p>
          </div>
        )}
      </div>
    );
  }

  if (status === 'loading') {
    return (
      <div className="flex min-w-0 items-center gap-2.5" aria-hidden>
        <span className="h-9 w-9 shrink-0 animate-pulse rounded-md bg-surface-muted" />
        {!collapsed && (
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="h-3 w-28 animate-pulse rounded bg-surface-muted" />
            <div className="h-2.5 w-20 animate-pulse rounded bg-surface-muted" />
          </div>
        )}
      </div>
    );
  }

  if (status === 'failed' || !name) {
    const FallbackIcon = hasAnyHospitalModule ? Building2 : Microscope;
    return (
      <div className="flex min-w-0 items-center gap-2.5">
        <span className={TILE}>
          <FallbackIcon className="h-[18px] w-[18px]" aria-hidden />
        </span>
        {!collapsed && (
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-semibold text-foreground">LIMS</p>
            <p className="truncate text-xs text-muted">{workspaceSubtitle}</p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-2.5" title={name}>
      {branding?.logoDataUri ? (
        <img
          src={branding.logoDataUri}
          alt={collapsed ? name : ''}
          className="h-9 w-9 shrink-0 rounded-md object-contain"
          draggable={false}
        />
      ) : (
        <span className={cn(TILE, 'text-xs font-bold tracking-wide')} aria-hidden={!collapsed}>
          {initials(name)}
        </span>
      )}
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold text-foreground">{name}</p>
          <p className="truncate text-xs text-muted">{workspaceSubtitle}</p>
        </div>
      )}
    </div>
  );
}
