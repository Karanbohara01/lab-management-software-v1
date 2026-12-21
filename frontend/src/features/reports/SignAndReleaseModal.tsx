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
import { readScoped, writeScoped } from '@/lib/userScopedStorage';

/**
 * Base key for the remembered signing credentials; `userScopedStorage` appends the signed-in
 * user's id.
 *
 * <p>Found alongside the sidebar-pin bleed and scoped for the same reason, but this one mattered
 * more than a preference: the string is pre-filled into the credentials line of a report about to
 * be signed. On a shared origin an unscoped key meant the previous pathologist's qualifications —
 * from another clinic entirely — were waiting in the field for whoever signed next, one Enter away
 * from being printed under someone else's name.
 */
const CRED_STORAGE_KEY = 'lims:signer_credentials';

export function getSavedSignerCredentials(): string {
  return readScoped(CRED_STORAGE_KEY, '') ?? '';
}

export function saveSignerCredentials(val: string) {
  if (val.trim()) {
    writeScoped(CRED_STORAGE_KEY, val.trim());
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
  const signatoriesWithSignature = selectableSignatories.filter((s) => Boolean(s.signatureDataUri));
  const allSignedSelected =
    signatoriesWithSignature.length > 0 &&
    signatoriesWithSignature.every((s) => selectedSignatoryIds.includes(s.id));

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
    setSelectedSignatoryIds(signatoriesWithSignature.map((s) => s.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reportId, signatories]);

  const toggleSignatory = (sig: ReportSignatoryLine & { id: number }) => {
    if (!sig.signatureDataUri) return;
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

  const toggleAllSignatures = () => {
    if (allSignedSelected) {
      setSelectedSignatoryIds([]);
    } else {
      setSelectedSignatoryIds(signatoriesWithSignature.map((s) => s.id));
    }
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
            <div className="flex items-center justify-between gap-2">
              <span className="block text-xs font-medium text-foreground">
                {t('Include signature on report')}
              </span>
              {signatoriesWithSignature.length > 1 && (
                <button
                  type="button"
                  onClick={toggleAllSignatures}
                  className="text-[11px] font-medium text-primary hover:underline"
                >
                  {allSignedSelected ? t('Clear all') : t('Select all')}
                </button>
              )}
            </div>
            <p className="text-[11px] text-muted">
              {signatoriesWithSignature.length > 0
                ? t('All signatory names remain printed; only checked doctors show their signature image ({selected} of {total} selected).', {
                    selected: selectedSignatoryIds.length,
                    total: signatoriesWithSignature.length,
                  })
                : t('All signatory names will be printed; no signature images are uploaded yet.')}
            </p>
            <div className="space-y-1.5">
              {selectableSignatories.map((sig) => {
                const hasSignature = Boolean(sig.signatureDataUri);
                const checked = hasSignature && selectedSignatoryIds.includes(sig.id);
                return (
                  <label
                    key={sig.id}
                    className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-xs transition-colors ${
                      !hasSignature
                        ? 'cursor-not-allowed border-border/60 bg-surface-muted/40 text-muted opacity-70'
                        : checked
                          ? 'cursor-pointer border-primary bg-primary/5 text-foreground'
                          : 'cursor-pointer border-border bg-surface text-muted hover:bg-surface-muted'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!hasSignature}
                        onChange={() => toggleSignatory(sig)}
                        className="h-3.5 w-3.5 rounded border-input text-primary focus:ring-primary disabled:cursor-not-allowed"
                      />
                      <span className="truncate font-medium text-foreground">
                        {sig.signatoryName || sig.title}
                      </span>
                      {sig.signatoryName && (
                        <span className="truncate text-[11px] text-muted">· {sig.title}</span>
                      )}
                    </span>
                    {hasSignature ? (
                      <img
                        src={sig.signatureDataUri!}
                        alt=""
                        className="h-6 max-w-[72px] shrink-0 rounded border border-border/50 bg-white px-1 object-contain"
                      />
                    ) : (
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
