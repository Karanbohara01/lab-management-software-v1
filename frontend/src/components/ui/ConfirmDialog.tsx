import { useState } from 'react';
import { AlertTriangle, HelpCircle } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Modal } from './Modal';
import { useT } from '@/i18n';
import { Button } from './Button';
import { Textarea } from './Textarea';

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void> | void;
  title: string;
  message: string;
  confirmLabel?: string; // defaults to the translated "Confirm"
  tone?: 'primary' | 'danger';
  /** Show a required/optional reason field. */
  reason?: 'none' | 'optional' | 'required';
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  tone = 'primary',
  reason = 'none',
}: ConfirmDialogProps) {
  const t = useT();
  const resolvedConfirmLabel = confirmLabel ?? t('Confirm');
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (reason === 'required' && !value.trim()) {
      setError(t('Please give a reason.'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onConfirm(value.trim());
      setValue('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Action failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={busy}>
            {t('Cancel')}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={submit} loading={busy}>
            {resolvedConfirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3.5">
        <span
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border',
            tone === 'danger'
              ? 'border-danger/20 bg-danger/10 text-danger'
              : 'border-primary/20 bg-primary/10 text-primary',
          )}
          aria-hidden
        >
          {tone === 'danger' ? <AlertTriangle className="h-5 w-5" /> : <HelpCircle className="h-5 w-5" />}
        </span>
        <p className="pt-1 text-sm leading-relaxed text-foreground">{message}</p>
      </div>
      {reason !== 'none' && (
        <div className="mt-4">
          <Textarea
            label={reason === 'required' ? t('Reason') : t('Reason (optional)')}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            error={error ?? undefined}
          />
        </div>
      )}
      {reason === 'none' && error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </Modal>
  );
}
