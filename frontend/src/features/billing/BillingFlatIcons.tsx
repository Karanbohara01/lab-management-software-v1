import {
  Banknote,
  Calculator,
  Clock,
  QrCode,
  Receipt,
  Wallet,
} from 'lucide-react';
import { cn } from '@/lib/cn';

export interface BillingFlatIconProps {
  className?: string;
}

const SW = 1.75;

/** Total Billing Counter Collection (cash + digital combined) */
export function FlatCounterCollectionIcon({ className = 'h-6 w-6' }: BillingFlatIconProps) {
  return <Receipt className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

/** Cash Collected (NPR bank notes) */
export function FlatCashNoteIcon({ className = 'h-6 w-6' }: BillingFlatIconProps) {
  return <Banknote className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

/** QR / Digital Wallet & Card POS */
export function FlatQrTerminalIcon({ className = 'h-6 w-6' }: BillingFlatIconProps) {
  return <QrCode className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

/** Pending Doctor Orders & Unpaid Dues */
export function FlatPendingQueueIcon({ className = 'h-6 w-6' }: BillingFlatIconProps) {
  return <Wallet className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

/** Billing Counter Terminal Icon (for sidebar / headers) */
export function FlatPosTerminalIcon({ className = 'h-5 w-5' }: BillingFlatIconProps) {
  return <Calculator className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

/** Cashier Shift & Handover Drawer Icon */
export function FlatShiftDrawerIcon({ className = 'h-5 w-5' }: BillingFlatIconProps) {
  return <Clock className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}
