import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
  hint?: ReactNode;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, label, hint, id, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    return (
      <div className="flex items-start gap-2.5">
        <input
          ref={ref}
          id={inputId}
          type="checkbox"
          className={cn(
            'mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-input accent-primary text-primary transition-colors',
            'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
            className,
          )}
          {...props}
        />
        <label htmlFor={inputId} className="cursor-pointer text-[13px] leading-snug text-foreground">
          {label}
          {hint && <span className="mt-0.5 block text-xs text-muted">{hint}</span>}
        </label>
      </div>
    );
  },
);
Checkbox.displayName = 'Checkbox';
