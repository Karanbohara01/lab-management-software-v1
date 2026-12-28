import {
  Activity,
  BarChart3,
  BedDouble,
  BookOpen,
  Building2,
  Calendar,
  Camera,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileCheck2,
  FileEdit,
  FileSpreadsheet,
  FileText,
  Gauge,
  HelpCircle,
  KeyRound,
  LayoutGrid,
  LifeBuoy,
  Megaphone,
  MessageSquare,
  Package,
  PackagePlus,
  Percent,
  Pill,
  Receipt,
  RotateCcw,
  ScanLine,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Stethoscope,
  Syringe,
  TrendingUp,
  Truck,
  UserCheck,
  UserX,
  Users,
  Workflow,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/cn';

export interface FlatIconProps {
  className?: string;
}

const SW = 1.75;

/* ─────────────────────────── FRONT DESK ─────────────────────────── */

export function FlatFrontDeskPatientsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Users className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatFrontDeskDoctorsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Stethoscope className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatFrontDeskAppointmentsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Calendar className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatFrontDeskParametersIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <SlidersHorizontal className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

/* ─────────────────────────── RADIOLOGY ──────────────────────────── */

export function FlatRadWorklistIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ScanLine className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatRadPacsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <LayoutGrid className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatRadReportingIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <FileCheck2 className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatRadTemplatesIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <FileText className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatRadMachinesIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Activity className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

/* ─────────────────────────── INPATIENT (IPD) ────────────────────── */

export function FlatIpdCensusIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <BedDouble className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatIpdRosterIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ClipboardList className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatIpdDischargeIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <UserCheck className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatIpdWardsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Building2 className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

/* ─────────────────────────── PHARMACY ───────────────────────────── */

export function FlatPharmPosIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ShoppingCart className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatPharmRxIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ClipboardCheck className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatPharmMedicinesIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Pill className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatPharmGrnIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <PackagePlus className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatPharmTransferIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Truck className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatPharmExpiryIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Clock className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

/* ─────────────────────────── FINANCE & BILLING ──────────────────── */

export function FlatFinRevenueIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <TrendingUp className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatFinInvoicesIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Receipt className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatFinRefundsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <RotateCcw className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatFinSalesBookIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <BookOpen className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatFinMasterBillIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <FileSpreadsheet className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatFinCorrectionsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <FileEdit className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatFinIrdIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ShieldCheck className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatFinCommissionIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Percent className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

/* ─────────────────────────── COMMUNICATION ──────────────────────── */

export function FlatCommOverviewIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <MessageSquare className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatCommSendSmsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Send className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatCommCampaignsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Megaphone className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatCommAutomationIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Workflow className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatCommOptOutIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <UserX className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatCommConfigIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <KeyRound className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

/* ─────────────────────────── OPERATIONS ─────────────────────────── */

export function FlatOpsControlIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Settings className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatOpsInventoryIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Package className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatOpsAnalyticsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <BarChart3 className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

/* ─────────────────────────── SUPPORT ────────────────────────────── */

export function FlatSupportHelpIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <HelpCircle className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatSupportTicketIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <LifeBuoy className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

/* ─────────────────────────── DERMATOLOGY ────────────────────────── */

export function FlatDermDeskIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Sparkles className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDermLaserIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Zap className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDermPhotoIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Camera className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDermCatalogIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ClipboardList className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDermEmrIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <FileText className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

/* ─────────────────────────── DENTAL ─────────────────────────────── */

export function FlatDentalDeskIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Smile className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDentalToothIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ShieldAlert className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDentalImplantIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Syringe className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDentalCatalogIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Gauge className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}
