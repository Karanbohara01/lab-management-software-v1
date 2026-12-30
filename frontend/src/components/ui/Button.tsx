import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-primary text-primary-foreground shadow-[0_1px_2px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-primary/90 hover:shadow-sm disabled:bg-primary/50 disabled:shadow-none',
  secondary:
    'border border-input bg-surface text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-foreground/20 hover:bg-surface-muted/50',
  ghost: 'text-foreground hover:bg-surface-muted/70',
  danger:
    'bg-danger text-danger-foreground shadow-[0_1px_2px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-danger/90 hover:shadow-sm disabled:bg-danger/50 disabled:shadow-none',
};

const SIZES: Record<Size, string> = {
  sm: 'h-9 px-3.5 text-xs font-medium',
  md: 'h-10 px-4 text-sm font-medium',
  lg: 'h-11 px-5 text-base font-semibold',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', loading = false, disabled, children, ...props }, ref) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-all duration-150',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 focus-visible:ring-offset-1 focus-visible:ring-offset-surface',
        'active:scale-[0.985] disabled:cursor-not-allowed disabled:active:scale-100',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  ),
);
Button.displayName = 'Button';
