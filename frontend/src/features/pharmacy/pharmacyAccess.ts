import type { ComponentType } from 'react';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS, ROLES } from '@/features/auth/permissions';
import {
  FlatPosRegisterIcon,
  FlatInvoiceReceiptIcon,
  FlatRxClipboardIcon,
  FlatWardBedIcon,
  FlatCapsuleIcon,
  FlatGrnInwardIcon,
  FlatTransferTruckIcon,
  FlatReorderBoxIcon,
  FlatWholesalerBuildingIcon,
  FlatExpiryHourglassIcon,
  FlatReturnsArrowsIcon,
  FlatRefillBellIcon,
  FlatNarcoticsShieldIcon,
  type FlatIconProps,
} from './PharmacyFlatIcons';

export type PharmacyWorkspaceId = 'dispensing' | 'store' | 'safety';

export interface PharmacyTabDef {
  id: string;
  to: string;
  label: string;
  title: string;
  icon: ComponentType<FlatIconProps>;
  workspace: PharmacyWorkspaceId;
  /** User needs at least one of these permissions (or an allowed role) to see this tab. */
  anyPermission: string[];
  allowRoles?: string[];
}

export interface PharmacyWorkspaceDef {
  id: PharmacyWorkspaceId;
  label: string;
  shortLabel: string;
  description: string;
}

export const PHARMACY_WORKSPACES: PharmacyWorkspaceDef[] = [
  {
    id: 'dispensing',
    label: 'Dispensing Counter',
    shortLabel: 'Dispensing',
    description: 'POS billing, e-Rx fulfillment, sales & ward indents',
  },
  {
    id: 'store',
    label: 'Store & Purchasing',
    shortLabel: 'Store & PO',
    description: 'Supplier GRN inward, formulary catalog, reorder & transfers',
  },
  {
    id: 'safety',
    label: 'Safety & Compliance',
    shortLabel: 'Safety',
    description: 'FEFO expiry quarantine, returns & DDA narcotics register',
  },
];

const P = PERMISSIONS;

export const PHARMACY_TABS: PharmacyTabDef[] = [
  // 1. Dispensing Counter (5 focused tabs)
  {
    id: 'pos',
    to: '/app/pharmacy/pos',
    label: 'POS',
    title: 'POS Counter & Billing',
    icon: FlatPosRegisterIcon,
    workspace: 'dispensing',
    anyPermission: [P.PHARMACY_DISPENSE, P.PHARMACY_MANAGE],
  },
  {
    id: 'prescriptions',
    to: '/app/pharmacy/prescriptions',
    label: 'Doctor Rx',
    title: 'Doctor E-Prescriptions Queue',
    icon: FlatRxClipboardIcon,
    workspace: 'dispensing',
    anyPermission: [P.PHARMACY_DISPENSE, P.PHARMACY_MANAGE],
    allowRoles: [ROLES.DOCTOR],
  },
  {
    id: 'sales',
    to: '/app/pharmacy/sales',
    label: 'Sales',
    title: 'Sales & Tax Invoices',
    icon: FlatInvoiceReceiptIcon,
    workspace: 'dispensing',
    anyPermission: [P.PHARMACY_DISPENSE, P.PHARMACY_PURCHASE, P.PHARMACY_MANAGE],
  },
  {
    id: 'ward-indents',
    to: '/app/pharmacy/ward-indents',
    label: 'Ward IPD',
    title: 'Ward Indents & IPD Requisitions',
    icon: FlatWardBedIcon,
    workspace: 'dispensing',
    anyPermission: [P.PHARMACY_WARD_INDENT, P.PHARMACY_DISPENSE, P.PHARMACY_MANAGE],
  },
  {
    id: 'refills',
    to: '/app/pharmacy/refills',
    label: 'Refills',
    title: 'Chronic Medication Refill Tracker & SMS',
    icon: FlatRefillBellIcon,
    workspace: 'dispensing',
    anyPermission: [P.PHARMACY_DISPENSE, P.PHARMACY_MANAGE],
  },

  // 2. Store & Purchasing (5 focused tabs)
  {
    id: 'purchases',
    to: '/app/pharmacy/purchases',
    label: 'Purchases',
    title: 'Purchases & Stock Inward (GRN)',
    icon: FlatGrnInwardIcon,
    workspace: 'store',
    anyPermission: [P.PHARMACY_PURCHASE, P.PHARMACY_MANAGE],
  },
  {
    id: 'medicines',
    to: '/app/pharmacy/medicines',
    label: 'Medicines',
    title: 'Medicines & Formulary Catalog',
    icon: FlatCapsuleIcon,
    workspace: 'store',
    anyPermission: [P.PHARMACY_CATALOG, P.PHARMACY_MANAGE],
  },
  {
    id: 'reorder',
    to: '/app/pharmacy/reorder',
    label: 'Reorder & PO',
    title: 'Re-Order Intelligence & Purchase Orders',
    icon: FlatReorderBoxIcon,
    workspace: 'store',
    anyPermission: [P.PHARMACY_PURCHASE, P.PHARMACY_MANAGE],
  },
  {
    id: 'wholesalers',
    to: '/app/pharmacy/wholesalers',
    label: 'Wholesalers',
    title: 'Wholesalers & Institutional Resellers',
    icon: FlatWholesalerBuildingIcon,
    workspace: 'store',
    anyPermission: [P.PHARMACY_PURCHASE, P.PHARMACY_MANAGE],
  },
  {
    id: 'transfers',
    to: '/app/pharmacy/transfers',
    label: 'Transfers',
    title: 'Satellite Stores & Stock Transfers',
    icon: FlatTransferTruckIcon,
    workspace: 'store',
    anyPermission: [P.PHARMACY_PURCHASE, P.PHARMACY_MANAGE],
  },

  // 3. Safety & Compliance (3 focused tabs)
  {
    id: 'expiry',
    to: '/app/pharmacy/expiry',
    label: 'Expiry',
    title: 'Expiry & FEFO Quarantine Tracker',
    icon: FlatExpiryHourglassIcon,
    workspace: 'safety',
    anyPermission: [P.PHARMACY_CATALOG, P.PHARMACY_PURCHASE, P.PHARMACY_DISPENSE, P.PHARMACY_MANAGE],
  },
  {
    id: 'returns',
    to: '/app/pharmacy/returns',
    label: 'Returns',
    title: 'Sales Returns & Supplier Debit Notes',
    icon: FlatReturnsArrowsIcon,
    workspace: 'safety',
    anyPermission: [P.PHARMACY_PURCHASE, P.PHARMACY_DISPENSE, P.PHARMACY_MANAGE],
  },
  {
    id: 'narcotics',
    to: '/app/pharmacy/narcotics',
    label: 'Narcotics',
    title: 'Narcotics & Schedule H DDA Register',
    icon: FlatNarcoticsShieldIcon,
    workspace: 'safety',
    anyPermission: [P.PHARMACY_NARCOTICS, P.PHARMACY_MANAGE],
  },
];

export function usePharmacyAccess(currentPathname?: string) {
  const { hasPermission, hasAnyPermission, hasRole } = useAuth();

  const canDispense = hasAnyPermission([P.PHARMACY_DISPENSE, P.PHARMACY_MANAGE]);
  const canPurchase = hasAnyPermission([P.PHARMACY_PURCHASE, P.PHARMACY_MANAGE]);
  const canCatalog = hasAnyPermission([P.PHARMACY_CATALOG, P.PHARMACY_MANAGE]);
  const canNarcotics = hasAnyPermission([P.PHARMACY_NARCOTICS, P.PHARMACY_MANAGE]);
  const canWardIndent = hasAnyPermission([P.PHARMACY_WARD_INDENT, P.PHARMACY_DISPENSE, P.PHARMACY_MANAGE]);

  const canAccessTab = (tab: PharmacyTabDef): boolean => {
    if (hasAnyPermission(tab.anyPermission)) return true;
    if (tab.allowRoles && tab.allowRoles.some((r) => hasRole(r))) return true;
    return false;
  };

  const visibleTabs = PHARMACY_TABS.filter(canAccessTab);

  // Fallback for legacy read-only users who only hold PHARMACY_READ without any granular grant.
  const effectiveTabs =
    visibleTabs.length > 0
      ? visibleTabs
      : hasPermission(P.PHARMACY_READ)
        ? PHARMACY_TABS.filter((t) => t.id === 'medicines' || t.id === 'ward-indents')
        : [];

  const visibleWorkspaces = PHARMACY_WORKSPACES.map((ws) => ({
    ...ws,
    tabs: effectiveTabs.filter((t) => t.workspace === ws.id),
  })).filter((ws) => ws.tabs.length > 0);

  const matchedTab = currentPathname
    ? effectiveTabs.find((t) => currentPathname.startsWith(t.to))
    : undefined;

  const activeWorkspace =
    visibleWorkspaces.find((ws) => ws.id === matchedTab?.workspace) ?? visibleWorkspaces[0] ?? null;

  const activeWorkspaceTabs = activeWorkspace?.tabs ?? [];

  const defaultPharmacyPath =
    (canDispense ? '/app/pharmacy/pos' : null) ??
    (canPurchase ? '/app/pharmacy/purchases' : null) ??
    (canCatalog ? '/app/pharmacy/medicines' : null) ??
    (canWardIndent ? '/app/pharmacy/ward-indents' : null) ??
    effectiveTabs[0]?.to ??
    '/app/pharmacy/pos';

  return {
    canDispense,
    canPurchase,
    canCatalog,
    canNarcotics,
    canWardIndent,
    visibleTabs: effectiveTabs,
    visibleWorkspaces,
    activeWorkspace,
    activeWorkspaceTabs,
    defaultPharmacyPath,
  };
}
