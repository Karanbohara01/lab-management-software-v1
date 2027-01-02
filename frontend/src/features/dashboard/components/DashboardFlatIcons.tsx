import {
  Activity,
  BarChart3,
  BedDouble,
  ClipboardList,
  FileCheck2,
  FlaskConical,
  PieChart,
  Pill,
  Plus,
  ReceiptText,
  ScanLine,
  Stethoscope,
  TestTubes,
  Users,
  Wallet,
} from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Clean, flat monoline icon wrappers for the Dashboard.
 * Replaces multi-color cartoon illustrations with cohesive, enterprise Lucide icons.
 */
export interface FlatIconProps {
  className?: string;
}

export function FlatDashPatientsIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return <Users className={cn('text-muted-foreground', className)} strokeWidth={1.75} aria-hidden />;
}

export function FlatDashOrdersIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return <ClipboardList className={cn('text-muted-foreground', className)} strokeWidth={1.75} aria-hidden />;
}

export function FlatDashSamplesIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return <TestTubes className={cn('text-muted-foreground', className)} strokeWidth={1.75} aria-hidden />;
}

export function FlatDashReportsIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return <FileCheck2 className={cn('text-muted-foreground', className)} strokeWidth={1.75} aria-hidden />;
}

export function FlatDashRevenueIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return <Wallet className={cn('text-muted-foreground', className)} strokeWidth={1.75} aria-hidden />;
}

export function FlatDashIpdBedIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return <BedDouble className={cn('text-muted-foreground', className)} strokeWidth={1.75} aria-hidden />;
}

export function FlatDashRadiologyIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return <ScanLine className={cn('text-muted-foreground', className)} strokeWidth={1.75} aria-hidden />;
}

export function FlatDashPharmacyIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return <Pill className={cn('text-muted-foreground', className)} strokeWidth={1.75} aria-hidden />;
}

export function FlatDashDuesIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return <ReceiptText className={cn('text-danger', className)} strokeWidth={1.75} aria-hidden />;
}

export function FlatDashTrendIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return <BarChart3 className={cn('text-muted-foreground', className)} strokeWidth={1.75} aria-hidden />;
}

export function FlatDashWorkloadIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return <PieChart className={cn('text-muted-foreground', className)} strokeWidth={1.75} aria-hidden />;
}

export function FlatDashNewOrderIcon({ className = 'h-4 w-4' }: FlatIconProps) {
  return <Plus className={className} strokeWidth={2.2} aria-hidden />;
}

export function FlatDashOpdIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return <Stethoscope className={cn('text-muted-foreground', className)} strokeWidth={1.75} aria-hidden />;
}

export function FlatDashLabIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return <FlaskConical className={cn('text-muted-foreground', className)} strokeWidth={1.75} aria-hidden />;
}

export function FlatDashActivityIcon({ className = 'h-6 w-6' }: FlatIconProps) {
  return <Activity className={cn('text-muted-foreground', className)} strokeWidth={1.75} aria-hidden />;
}
