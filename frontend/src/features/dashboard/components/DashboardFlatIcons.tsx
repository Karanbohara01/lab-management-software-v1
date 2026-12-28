import {
  Activity,
  Banknote,
  BedDouble,
  ClipboardList,
  FileCheck2,
  FlaskConical,
  Pill,
  Plus,
  ScanLine,
  Stethoscope,
  TestTube2,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { cn } from '@/lib/cn';

export interface FlatIconProps {
  className?: string;
}

const SW = 1.75;

export function FlatDashPatientsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Users className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDashOrdersIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ClipboardList className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDashSamplesIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <TestTube2 className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDashReportsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <FileCheck2 className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDashRevenueIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Banknote className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDashIpdBedIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <BedDouble className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDashRadiologyIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ScanLine className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDashPharmacyIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Pill className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDashDuesIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Wallet className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDashTrendIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <TrendingUp className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDashWorkloadIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Activity className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDashNewOrderIcon({ className = 'h-4 w-4' }: FlatIconProps) {
  return <Plus className={cn('shrink-0', className)} strokeWidth={2} aria-hidden="true" />;
}

export function FlatDashOpdIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Stethoscope className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDashLabIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <FlaskConical className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}
