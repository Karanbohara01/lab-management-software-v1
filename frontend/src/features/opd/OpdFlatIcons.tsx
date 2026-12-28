import {
  Activity,
  ArrowRight,
  Banknote,
  BedDouble,
  CalendarClock,
  ClipboardList,
  Droplets,
  FileText,
  Gauge,
  HeartPulse,
  Monitor,
  Printer,
  Scale,
  ScanLine,
  ShieldAlert,
  Siren,
  Stethoscope,
  TestTube2,
  Thermometer,
  Ticket,
  UserCheck,
  UserRound,
  Wind,
} from 'lucide-react';
import { cn } from '@/lib/cn';

export interface FlatIconProps {
  className?: string;
}

const SW = 1.75;

export function FlatStethoscopeIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Stethoscope className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatReceptionDeskIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ClipboardList className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatTokenTicketIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Ticket className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatTriageVitalsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <HeartPulse className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatDoctorDeskIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <UserRound className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatRxPadIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <FileText className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatLabTubeIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <TestTube2 className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatScanImagingIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ScanLine className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatBedAdmitIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <BedDouble className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatQueueTvIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Monitor className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatCheckInIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <UserCheck className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatHeartPulseIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <HeartPulse className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatFollowUpIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <CalendarClock className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatFeeCoinIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Banknote className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatClipboardNoteIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ClipboardList className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatBloodPressureIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Activity className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatThermometerIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Thermometer className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatSpO2OximeterIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Activity className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatLungsRespIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Wind className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatBodyScaleIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Scale className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatBloodDropSugarIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Droplets className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatAllergyShieldIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ShieldAlert className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatPainGaugeIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Gauge className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatEmergencySirenIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Siren className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatPrinterReceiptIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Printer className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatFlowArrowIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <ArrowRight className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}
