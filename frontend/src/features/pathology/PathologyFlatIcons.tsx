import {
  Activity,
  AlertOctagon,
  ArrowRight,
  BadgeCheck,
  Barcode,
  Beaker,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileCheck2,
  FileSpreadsheet,
  FlaskConical,
  Inbox,
  Microscope,
  Send,
  TestTube2,
  XCircle,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/cn';

export interface FlatIconProps {
  className?: string;
}

const SW = 1.75;

export function FlatMicroscopeIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Microscope className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatLabOrderIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ClipboardList className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatSampleTubeIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <TestTube2 className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatBarcodeScanIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Barcode className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatLabReceiveIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Inbox className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatResultEntryIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <FileSpreadsheet className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatVerifyCheckIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <CheckCircle2 className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatApproveStampIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <BadgeCheck className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatLabReportIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <FileCheck2 className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDeliverReportIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Send className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatQcChartIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Activity className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatCriticalAlertIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <AlertOctagon className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatCulturePetriIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Microscope className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatUrineCupIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Beaker className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatRejectSampleIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <XCircle className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatStatUrgentIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Zap className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatTurnaroundClockIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Clock className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatFlowArrowIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ArrowRight className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatCatalogFlaskIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <FlaskConical className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatReflexBoltIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Zap className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}
