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
  const [selectedSignatoryIds, setSelectedSignatoryIds] = useState<number[]>([]);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectableSignatories = (signatories ?? []).filter(
    (s): s is ReportSignatoryLine & { id: number } => typeof s.id === 'number',
  );

  const presetChips = (signatories ?? [])
    .map((s) => [s.qualification, s.councilRegNo].filter(Boolean).join(', '))
    .filter((v, idx, arr) => v.length > 0 && arr.indexOf(v) === idx);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const saved = getSavedSignerCredentials();
    setCredentials(saved || presetChips[0] || '');
    // Pre-check everyone with a signature on file, matching how every report looked before this
    // screen could narrow it: the previous default of auto-checking only when exactly one
    // signatory had an image meant a lab with two or more configured signatories (our own GM
    // Diagnostic has two) opened with nothing checked, and releasing without noticing shipped a
    // report with no visible signature at all. Unchecking is now the deliberate, per-report
    // exclusion — not remembering to check is no longer the way to lose a signature.
    const withSignature = selectableSignatories.filter((s) => Boolean(s.signatureDataUri));
    setSelectedSignatoryIds(withSignature.map((s) => s.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reportId]);

  const toggleSignatory = (sig: ReportSignatoryLine & { id: number }) => {
    setSelectedSignatoryIds((prev) => {
      const exists = prev.includes(sig.id);
      const next = exists ? prev.filter((id) => id !== sig.id) : [...prev, sig.id];
      if (!exists && !credentials.trim()) {
        const cred = [sig.qualification, sig.councilRegNo].filter(Boolean).join(', ');
        if (cred) setCredentials(cred);
      }
      return next;
    });
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    const trimmed = credentials.trim();
    try {
      if (remember && trimmed) {
        saveSignerCredentials(trimmed);
      }
      const released = await reportsApi.release(
        reportId,
        trimmed || undefined,
        selectableSignatories.length > 0 ? selectedSignatoryIds : undefined,
      );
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

        {selectableSignatories.length > 0 && (
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-foreground">
              {t('Include signature on report (optional)')}
            </span>
            <p className="text-[11px] text-muted">
              {t('All signatory names remain printed; only selected doctors show their signature image.')}
            </p>
            <div className="space-y-1.5">
              {selectableSignatories.map((sig) => {
                const checked = selectedSignatoryIds.includes(sig.id);
                return (
                  <label
                    key={sig.id}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-xs transition-colors ${
                      checked
                        ? 'border-primary bg-primary/5 text-foreground'
                        : 'border-border bg-surface text-muted hover:bg-surface-muted'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSignatory(sig)}
                        className="h-3.5 w-3.5 rounded border-input text-primary focus:ring-primary"
                      />
                      <span className="truncate font-medium text-foreground">
                        {sig.signatoryName || sig.title}
                      </span>
                      {sig.signatoryName && (
                        <span className="truncate text-[11px] text-muted">· {sig.title}</span>
                      )}
                    </span>
                    {!sig.signatureDataUri && (
                      <span className="shrink-0 text-[10px] text-muted">{t('No signature')}</span>
                    )}
                  </label>
                );
              })}
            </div>
          </div>
        )}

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
