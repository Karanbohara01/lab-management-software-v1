import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: ReactNode;
  leadingIcon?: ReactNode;
  inputSize?: 'sm' | 'md';
  /** Set true to suppress the automatic eye visibility toggle on type="password" fields. */
  hidePasswordToggle?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, hint, leadingIcon, inputSize = 'md', hidePasswordToggle, type, id, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;
    const isPassword = type === 'password' && !hidePasswordToggle;
    const [showPassword, setShowPassword] = useState(false);
    const effectiveType = isPassword ? (showPassword ? 'text' : 'password') : type;

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label htmlFor={inputId} className="text-[13px] font-medium leading-tight text-foreground/90">
            {label}
          </label>
        )}
        <div className="relative">
          {leadingIcon && (
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
              {leadingIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            type={effectiveType}
            aria-invalid={!!error || undefined}
            aria-describedby={describedBy}
            className={cn(
              'w-full rounded-lg border bg-surface text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-150',
              'placeholder:text-muted/70 hover:border-foreground/25 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20',
              'read-only:bg-surface-muted/40 read-only:text-muted-foreground',
              'disabled:cursor-not-allowed disabled:border-border/80 disabled:bg-surface-muted/75 disabled:text-muted disabled:shadow-none',
              '[&::-ms-clear]:hidden [&::-ms-reveal]:hidden',
              inputSize === 'sm' ? 'h-9 px-2.5 text-sm' : 'h-10 px-3 text-sm',
              leadingIcon && 'pl-9',
              isPassword && 'pr-10',
              error ? 'border-danger focus:border-danger focus:ring-danger/20' : 'border-input',
              className,
            )}
            {...props}
          />
          {isPassword && (
            <button
              type="button"
              disabled={props.disabled}
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
            >
              {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
            </button>
          )}
        </div>
        {error ? (
          <p id={`${inputId}-error`} className="text-xs font-medium text-danger">
            {error}
          </p>
        ) : hint ? (
          <p id={`${inputId}-hint`} className="text-xs leading-relaxed text-muted">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);
Input.displayName = 'Input';
