import { forwardRef, useId, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, error, hint, id, rows = 3, ...props }, ref) => {
    const generatedId = useId();
    const areaId = id ?? generatedId;
    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label htmlFor={areaId} className="text-[13px] font-medium leading-tight text-foreground/90">
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={areaId}
          rows={rows}
          aria-invalid={!!error || undefined}
          className={cn(
            'w-full rounded-lg border bg-surface px-3 py-2 text-sm text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-150',
            'placeholder:text-muted/70 hover:border-foreground/25 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20',
            'read-only:bg-surface-muted/40 read-only:text-muted-foreground',
            'disabled:cursor-not-allowed disabled:bg-surface-muted/75 disabled:text-muted',
            error ? 'border-danger focus:border-danger focus:ring-danger/20' : 'border-input',
            className,
          )}
          {...props}
        />
        {error ? (
          <p className="text-xs font-medium text-danger">{error}</p>
        ) : hint ? (
          <p className="text-xs leading-relaxed text-muted">{hint}</p>
        ) : null}
      </div>
    );
  },
);
Textarea.displayName = 'Textarea';
