import { useEffect, useState } from 'react';
import { CheckSquare, FlaskConical, TestTubes } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Checkbox } from '@/components/ui/Checkbox';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { SPECIMEN_LABELS } from '@/features/catalog/types';
import { samplesApi } from './api';
import { COLLECTION_SITE_PRESETS } from './CollectSampleModal';
import { SPECIMEN_CONDITION_FLAGS, type SampleListItem, type SpecimenConditionInput } from './types';
import { useT } from '@/i18n';

const EMPTY_CONDITION: SpecimenConditionInput = {
  haemolysed: false,
  lipaemic: false,
  icteric: false,
  clotted: false,
  insufficientVolume: false,
  wrongContainer: false,
  note: '',
};

/**
 * Consolidated single-dialog phlebotomy collection & lab accessioning for multi-tube orders.
 * Replaces walking through 3–5 sequential popups while preserving per-sample container, site,
 * condition flags, payment gate enforcement, and ISO 15189 audit trails.
 */
export function BatchSampleActionModal({
  open,
  mode,
  samples,
  onClose,
  onDone,
}: {
  open: boolean;
  mode: 'collect' | 'receive';
  samples: SampleListItem[];
  onClose: () => void;
  onDone: () => void;
}) {
  const t = useT();
  const toast = useToast();

  const [selected, setSelected] = useState<Record<number, boolean>>({});
  const [containers, setContainers] = useState<Record<number, string>>({});
  const [site, setSite] = useState('Left antecubital vein');
  const [note, setNote] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [paymentBlocked, setPaymentBlocked] = useState(false);
  const [condition, setCondition] = useState<SpecimenConditionInput>(EMPTY_CONDITION);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const sel: Record<number, boolean> = {};
    const cont: Record<number, string> = {};
    for (const s of samples) {
      sel[s.id] = true;
      cont[s.id] = s.suggestedContainer ?? '';
    }
    setSelected(sel);
    setContainers(cont);
    setSite(samples.every((s) => s.specimenType === 'URINE') ? 'Midstream urine' : 'Left antecubital vein');
    setNote('');
    setOverrideReason('');
    setPaymentBlocked(false);
    setCondition(EMPTY_CONDITION);
    setError(null);
  }, [open, samples]);

  const checkedSamples = samples.filter((s) => selected[s.id]);
  const anyCondFlag =
    SPECIMEN_CONDITION_FLAGS.some((f) => condition[f.key]) || !!condition.note?.trim();

  const submit = async () => {
    if (checkedSamples.length === 0) return;
    setBusy(true);
    setError(null);
    let succeeded = 0;
    let firstError: unknown = null;

    for (const s of checkedSamples) {
      try {
        if (mode === 'collect') {
          await samplesApi.collect(s.id, {
            collectionSite: site.trim() || undefined,
            container: (containers[s.id] ?? '').trim() || undefined,
            note: note.trim() || undefined,
            paymentOverrideReason: paymentBlocked ? overrideReason.trim() || undefined : undefined,
          });
        } else {
          await samplesApi.receive(s.id, {
            condition: anyCondFlag ? condition : undefined,
            note: note.trim() || undefined,
          });
        }
        succeeded++;
      } catch (err) {
        if (!firstError) firstError = err;
        if (mode === 'collect' && err instanceof ApiError && err.status === 409) {
          setPaymentBlocked(true);
          setError(err.message);
          break;
        }
      }
    }

    setBusy(false);

    if (succeeded > 0 && !firstError) {
      toast.success(
        mode === 'collect'
          ? t('Collected {count} sample(s) successfully', { count: succeeded })
          : t('Received {count} sample(s) into lab — result worklist ready', { count: succeeded }),
      );
      onDone();
      return;
    }

    if (succeeded > 0 && firstError) {
      toast.info(t('{count} sample(s) processed before an error occurred', { count: succeeded }));
      onDone();
    }

    if (firstError && !(mode === 'collect' && firstError instanceof ApiError && firstError.status === 409)) {
      setError(firstError instanceof ApiError ? firstError.message : t('Unable to process samples'));
    }
  };

  if (!open || samples.length === 0) return null;

  const first = samples[0]!;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        mode === 'collect'
          ? t('Collect Samples ({count} tube(s))', { count: checkedSamples.length })
          : t('Receive Samples into Lab ({count} tube(s))', { count: checkedSamples.length })
      }
      description={`${first.patientName} · ${first.patientMrn} · ${t('Order')} ${first.orderNumber}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={busy}>
            {t('Cancel')}
          </Button>
          <Button
            onClick={submit}
            loading={busy}
            disabled={checkedSamples.length === 0 || (paymentBlocked && !overrideReason.trim())}
          >
            {mode === 'collect' ? (
              <TestTubes className="h-4 w-4" aria-hidden />
            ) : (
              <FlaskConical className="h-4 w-4" aria-hidden />
            )}
            {mode === 'collect'
              ? paymentBlocked
                ? t('Collect {count} Anyway', { count: checkedSamples.length })
                : t('Mark {count} Collected', { count: checkedSamples.length })
              : t('Receive {count} into Lab', { count: checkedSamples.length })}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}

        {mode === 'collect' && paymentBlocked && (
          <Input
            label={t('Reason to collect without payment')}
            placeholder={t('e.g. Doctor authorised, payment to follow')}
            value={overrideReason}
            onChange={(e) => setOverrideReason(e.target.value)}
          />
        )}

        {/* Tube Checklist */}
        <div className="rounded-xl border border-border overflow-hidden">
          <div className="flex items-center justify-between border-b border-border bg-surface-muted/40 px-3.5 py-2 text-xs font-semibold text-muted">
            <span className="inline-flex items-center gap-1.5">
              <CheckSquare className="h-3.5 w-3.5 text-primary" aria-hidden />
              {t('Specimens to {verb}', { verb: mode === 'collect' ? t('collect') : t('receive') })}
            </span>
            <span>{t('{sel}/{total} selected', { sel: checkedSamples.length, total: samples.length })}</span>
          </div>
          <ul className="divide-y divide-border">
            {samples.map((s) => (
              <li key={s.id} className="flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    checked={!!selected[s.id]}
                    onChange={(e) => setSelected((prev) => ({ ...prev, [s.id]: e.target.checked }))}
                    className="h-4 w-4 rounded border-input text-primary focus:ring-primary"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-primary">{s.accessionNumber}</span>
                      <span className="font-medium text-foreground">{t(SPECIMEN_LABELS[s.specimenType])}</span>
                      <Badge tone="neutral">{t('{count} test(s)', { count: s.testCount })}</Badge>
                    </div>
                    <p className="text-xs text-muted">{s.departments.join(', ')}</p>
                  </div>
                </label>

                {mode === 'collect' && (
                  <div className="sm:w-56">
                    <Input
                      inputSize="sm"
                      placeholder={t('Container / tube')}
                      value={containers[s.id] ?? ''}
                      onChange={(e) => setContainers((prev) => ({ ...prev, [s.id]: e.target.value }))}
                      disabled={!selected[s.id]}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>

        {mode === 'collect' ? (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Input
                label={t('Collection site')}
                placeholder={t('e.g. Left antecubital vein')}
                value={site}
                onChange={(e) => setSite(e.target.value)}
              />
              <div className="flex flex-wrap gap-1.5">
                {COLLECTION_SITE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSite(preset)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                      site === preset
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-surface text-muted hover:bg-surface-muted hover:text-foreground'
                    }`}
                  >
                    {t(preset)}
                  </button>
                ))}
              </div>
            </div>
            <Textarea
              label={t('Phlebotomy note (optional)')}
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-muted">
              {t('Leave condition boxes unchecked for acceptable specimens. Any checked flag carries onto the lab report.')}
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {SPECIMEN_CONDITION_FLAGS.map((f) => (
                <Checkbox
                  key={f.key}
                  label={t(f.label)}
                  checked={condition[f.key] as boolean}
                  onChange={(e) => setCondition((c) => ({ ...c, [f.key]: e.target.checked }))}
                />
              ))}
            </div>
            <Textarea
              label={t('Accessioning / condition note (optional)')}
              rows={2}
              value={condition.note ?? ''}
              onChange={(e) => setCondition((c) => ({ ...c, note: e.target.value }))}
            />
          </div>
        )}
      </div>
    </Modal>
  );
}
