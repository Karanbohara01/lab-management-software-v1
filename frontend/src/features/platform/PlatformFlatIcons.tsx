import {
  AlertTriangle,
  Award,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  FlaskConical,
  Layers,
  MessageSquare,
  Shield,
  TrendingUp,
} from 'lucide-react';
import { cn } from '@/lib/cn';

export interface FlatIconProps {
  className?: string;
}

const SW = 1.75;

export function FlatPlatformCrownIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Crown className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatPlatformClinicsIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Building2 className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatPlatformActiveIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <CheckCircle2 className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatPlatformTrialIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Clock className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatPlatformAlertIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <AlertTriangle className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatPlatformMrrIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <TrendingUp className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatPlatformPlansIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Layers className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatPlatformCatalogIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <FlaskConical className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatPlatformBillingIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <CreditCard className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatPlatformRolesIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Shield className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatPlatformLeadershipIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <Award className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}

export function FlatPlatformInquiriesIcon({ className = 'h-5 w-5' }: FlatIconProps) {
  return <MessageSquare className={cn('shrink-0', className)} strokeWidth={SW} aria-hidden="true" />;
}
