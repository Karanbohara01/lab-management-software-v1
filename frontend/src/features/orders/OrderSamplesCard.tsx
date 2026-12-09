import { useState } from 'react';
import { FlaskConical, Printer, TestTubes } from 'lucide-react';
import { Card, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { LinkFrom } from '@/lib/navigation';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { SPECIMEN_LABELS } from '@/features/catalog/types';
import { SAMPLE_STATUS_LABEL, SAMPLE_STATUS_TONE, type SampleListItem } from '@/features/samples/types';
import { ThermalLabelModal } from '@/features/samples/ThermalLabelModal';
import { useT } from '@/i18n';

/**
 * Displays all specimens for an order with batch Print All Labels, Collect All, and Receive All
 * shortcuts right in the header alongside individual per-tube controls.
 */
export function OrderSamplesCard({
  samples,
  patientGender,
  patientAge,
  onCollect,
  onReceive,
  onCollectAll,
  onReceiveAll,
}: {
  samples: SampleListItem[];
  patientGender?: string | null;
  patientAge?: string | number | null;
  onCollect: (sample: SampleListItem) => void;
  onReceive: (sample: SampleListItem) => void;
  onCollectAll?: (awaiting: SampleListItem[]) => void;
  onReceiveAll?: (collected: SampleListItem[]) => void;
}) {
  const t = useT();
  const { hasPermission } = useAuth();
  const [printingSample, setPrintingSample] = useState<SampleListItem | null>(null);
  const [printingAll, setPrintingAll] = useState(false);

  if (samples.length === 0) return null;

  const awaiting = samples.filter((s) => s.status === 'AWAITING_COLLECTION');
  const collected = samples.filter((s) => s.status === 'COLLECTED');
  const printable = samples.filter((s) => s.status !== 'REJECTED');

  return (
    <Card>
      <CardHeader
        title={t('Samples')}
        description={t('{received}/{total} received', {
          received: samples.filter((s) => s.status === 'RECEIVED').length,
          total: samples.length,
        })}
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            {printable.length > 0 && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setPrintingAll(true)}
                title={t('Print thermal barcode labels for all tubes')}
              >
                <Printer className="h-3.5 w-3.5" aria-hidden />
                {printable.length > 1 ? t('Print All Labels ({n})', { n: printable.length }) : t('Print Label')}
              </Button>
            )}
            {awaiting.length > 0 && hasPermission(PERMISSIONS.SAMPLE_COLLECT) && onCollectAll && (
              <Button size="sm" variant="secondary" onClick={() => onCollectAll(awaiting)}>
                <TestTubes className="h-3.5 w-3.5" aria-hidden />
                {awaiting.length > 1 ? t('Collect All ({n})', { n: awaiting.length }) : t('Collect')}
              </Button>
            )}
            {collected.length > 0 && hasPermission(PERMISSIONS.SAMPLE_RECEIVE) && onReceiveAll && (
              <Button size="sm" onClick={() => onReceiveAll(collected)}>
                <FlaskConical className="h-3.5 w-3.5" aria-hidden />
                {collected.length > 1 ? t('Receive All ({n})', { n: collected.length }) : t('Receive')}
              </Button>
            )}
          </div>
        }
      />
      <ul className="divide-y divide-border">
        {samples.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
            <div className="min-w-0">
              <LinkFrom to={`/app/samples/${s.id}`} className="font-mono text-xs font-semibold text-primary hover:underline">
                {s.accessionNumber}
              </LinkFrom>
              <span className="ml-2 text-foreground">{t(SPECIMEN_LABELS[s.specimenType])}</span>
              {s.suggestedContainer && (
                <span className="ml-1.5 text-xs text-muted">({s.suggestedContainer})</span>
              )}
              <span className="ml-2 text-muted">· {t('{count} test(s)', { count: s.testCount })}</span>
              {s.conditionSummary && (
                <span className="ml-2 text-xs text-warning">· {s.conditionSummary}</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={SAMPLE_STATUS_TONE[s.status]}>{t(SAMPLE_STATUS_LABEL[s.status])}</Badge>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setPrintingSample(s)}
                title={t('Print thermal label')}
                aria-label={t('Print label for {acc}', { acc: s.accessionNumber })}
              >
                <Printer className="h-4 w-4" aria-hidden />
              </Button>
              {s.status === 'AWAITING_COLLECTION' && hasPermission(PERMISSIONS.SAMPLE_COLLECT) && (
                <Button size="sm" variant="secondary" onClick={() => onCollect(s)}>
                  {t('Collect')}
                </Button>
              )}
              {s.status === 'COLLECTED' && hasPermission(PERMISSIONS.SAMPLE_RECEIVE) && (
                <Button size="sm" onClick={() => onReceive(s)}>
                  {t('Receive')}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {printingSample && (
        <ThermalLabelModal
          open={!!printingSample}
          onClose={() => setPrintingSample(null)}
          barcodeValue={printingSample.accessionNumber}
          patientName={printingSample.patientName}
          patientMrn={printingSample.patientMrn}
          patientGender={printingSample.patientGender ?? patientGender}
          patientAge={printingSample.patientAgeYears ?? patientAge}
          specimen={t(SPECIMEN_LABELS[printingSample.specimenType])}
          container={printingSample.suggestedContainer}
        />
      )}
      {printingAll && printable.length > 0 && (
        <ThermalLabelModal
          open={printingAll}
          onClose={() => setPrintingAll(false)}
          barcodeValue={printable[0]!.accessionNumber}
          patientName={printable[0]!.patientName}
          patientMrn={printable[0]!.patientMrn}
          patientGender={printable[0]!.patientGender ?? patientGender}
          patientAge={printable[0]!.patientAgeYears ?? patientAge}
          specimen={t(SPECIMEN_LABELS[printable[0]!.specimenType])}
          container={printable[0]!.suggestedContainer}
          batchLabels={printable.map((s) => ({
            barcodeValue: s.accessionNumber,
            patientName: s.patientName,
            patientMrn: s.patientMrn,
            patientGender: s.patientGender ?? patientGender,
            patientAge: s.patientAgeYears ?? patientAge,
            specimen: t(SPECIMEN_LABELS[s.specimenType]),
            container: s.suggestedContainer,
          }))}
        />
      )}
    </Card>
  );
}
