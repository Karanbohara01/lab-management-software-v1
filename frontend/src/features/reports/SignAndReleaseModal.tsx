import { useEffect, useState } from 'react';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { reportsApi } from './api';
import type { ReportDetail, ReportSignatoryLine } from './types';
import { useT } from '@/i18n';

const CRED_STORAGE_KEY = 'lims:signer_credentials';

export function getSavedSignerCredentials(): string {
  try {
    return localStorage.getItem(CRED_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveSignerCredentials(val: string) {
  try {
    if (val.trim()) {
      localStorage.setItem(CRED_STORAGE_KEY, val.trim());
    }
  } catch {
    /* ignore */
  }
}

/**
 * Replaces raw browser window.prompt() dialogs across the entire report release flow.
 * Remembers the pathologist's credentials locally and offers 1-click chips from lab signatories.
 */
export function SignAndReleaseModal({
  open,
  onClose,
  reportId,
  reportNumber,
  patientName,
  signatories,
  onReleased,
}: {
  open: boolean;
  onClose: () => void;
  reportId: number;
  reportNumber: string;
  patientName?: string;
  signatories?: ReportSignatoryLine[];
  onReleased: (report: ReportDetail) => void;
}) {
  const t = useT();
  const toast = useToast();
  const [credentials, setCredentials] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const presetChips = (signatories ?? [])
    .map((s) => [s.qualification, s.councilRegNo].filter(Boolean).join(', '))
    .filter((v, idx, arr) => v.length > 0 && arr.indexOf(v) === idx);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const saved = getSavedSignerCredentials();
    setCredentials(saved || presetChips[0] || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reportId]);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const trimmed = credentials.trim();
    try {
      if (remember && trimmed) {
        saveSignerCredentials(trimmed);
      }
      const released = await reportsApi.release(reportId, trimmed || undefined);
      toast.success(t('Report {number} signed & released', { number: reportNumber }));
      onReleased(released);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('Unable to sign & release report'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Sign & Release Report')}
      description={
        patientName
          ? `${reportNumber} · ${patientName}`
          : reportNumber
      }
      size="sm"
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={busy}>
            {t('Cancel')}
          </Button>
          <Button type="button" onClick={submit} loading={busy}>
            <ShieldCheck className="h-4 w-4" aria-hidden />
            {t('Sign & Release')}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="space-y-4"
      >
        {error && <Alert tone="danger">{error}</Alert>}

        <p className="text-xs text-muted leading-relaxed">
          {t(
            'Signing locks the report content hash and makes it visible on the QR verification page, patient portal, and WhatsApp delivery.',
          )}
        </p>

        <Input
          label={t('Signing credentials (optional)')}
          placeholder={t('e.g. MBBS, MD Pathology, NMC-14210')}
          value={credentials}
          onChange={(e) => setCredentials(e.target.value)}
          autoFocus
        />

        {presetChips.length > 0 && (
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted">
              <Sparkles className="h-3 w-3 text-primary" aria-hidden />
              {t('Lab signatories:')}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {presetChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setCredentials(chip)}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                    credentials === chip
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-surface text-muted hover:bg-surface-muted hover:text-foreground'
                  }`}
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>
        )}

        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-input text-primary focus:ring-primary"
          />
          <span>{t('Remember my signing credentials on this device')}</span>
        </label>
      </form>
    </Modal>
  );
}
