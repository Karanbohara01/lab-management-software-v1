import { useState } from 'react';
import { AlertTriangle, HelpCircle } from 'lucide-react';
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
      size="sm"
      tone={tone === 'danger' ? 'danger' : 'primary'}
      icon={tone === 'danger' ? <AlertTriangle className="h-4 w-4" /> : <HelpCircle className="h-4 w-4" />}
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
      <p className="text-sm leading-relaxed text-foreground/90">{message}</p>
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
      {reason === 'none' && error && <p className="mt-2 text-xs font-medium text-danger">{error}</p>}
    </Modal>
  );
}
