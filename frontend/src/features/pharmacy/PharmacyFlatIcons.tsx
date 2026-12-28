import {
  AlertTriangle,
  Banknote,
  Barcode,
  BedDouble,
  Bell,
  Building2,
  ClipboardCheck,
  Clock,
  Package,
  PackagePlus,
  Pill,
  Receipt,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Truck,
} from 'lucide-react';
import { cn } from '@/lib/cn';

export interface FlatIconProps {
  className?: string;
}

const SW = 1.75;

export function FlatPharmacyBottleIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Pill className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatPosRegisterIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ShoppingCart className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatInvoiceReceiptIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Receipt className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatRxClipboardIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ClipboardCheck className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatWardBedIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <BedDouble className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatCapsuleIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Pill className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatGrnInwardIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <PackagePlus className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatTransferTruckIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Truck className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatReorderBoxIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Package className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatWholesalerBuildingIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Building2 className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatExpiryHourglassIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Clock className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatReturnsArrowsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <RotateCcw className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatRefillBellIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Bell className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatNarcoticsShieldIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ShieldAlert className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatBarcodeLabelIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Barcode className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatCashMoneyIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Banknote className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatAlertWarningIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <AlertTriangle className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatCheckShieldIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ShieldCheck className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}
