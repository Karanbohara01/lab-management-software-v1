import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowRight, Ban, CheckCircle2, PackageCheck, Printer, RefreshCw } from 'lucide-react';
import { PathologyHeader } from '@/features/pathology/PathologyHeader';
import {
  FlatLabReceiveIcon,
  FlatResultEntryIcon,
  FlatSampleTubeIcon,
} from '@/features/pathology/PathologyFlatIcons';
import {
  PathologyNextStepBanner,
  PathologyPageMotion,
} from '@/features/pathology/PathologyUi';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Alert } from '@/components/ui/Alert';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { LinkFrom, useBackTarget } from '@/lib/navigation';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { SPECIMEN_LABELS } from '@/features/catalog/types';
import { samplesApi } from './api';
import { ReceiveSampleModal } from './ReceiveSampleModal';
import { SAMPLE_STATUS_LABEL, SAMPLE_STATUS_TONE } from './types';
import { StatusStepper, type Step } from '@/components/ui/StatusStepper';
import { BarcodeLabel } from './BarcodeLabel';
import { ThermalLabelModal } from './ThermalLabelModal';
import { SampleTimeline } from './SampleTimeline';
import { CollectSampleModal } from './CollectSampleModal';
import { SampleResultsCard } from './SampleResultsCard';
import { useT, getLocale, LOCALE_TAG } from '@/i18n';

export function SampleDetailPage() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const { back } = useBackTarget();
  const toast = useToast();
  const { hasPermission } = useAuth();

  const [collectOpen, setCollectOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [recollectOpen, setRecollectOpen] = useState(false);
  const [labelModalOpen, setLabelModalOpen] = useState(false);

  const { data: sample, loading, error, refetch } = useQuery(() => samplesApi.get(Number(id)), [id]);

  if (loading && !sample) return <LoadingState label={t('Loading sample…')} />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (!sample) return null;

  const canCollect = hasPermission(PERMISSIONS.SAMPLE_COLLECT);
  const canReceive = hasPermission(PERMISSIONS.SAMPLE_RECEIVE);
  const canReject = hasPermission(PERMISSIONS.SAMPLE_REJECT);


  const doReject = async (reason: string) => {
    try {
      await samplesApi.reject(sample.id, reason);
      toast.success(t('Sample rejected'));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to reject sample'));
      throw err;
    }
  };

  const doRecollect = async (note: string) => {
    try {
      await samplesApi.recollect(sample.id, note || undefined);
      toast.success(t('Recollection requested'));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to request recollection'));
      throw err;
    }
  };

  const sampleSteps: Step[] = [
    {
      id: 'AWAITING_COLLECTION',
      label: t('Awaiting collection'),
      timestamp: sample.events.find((e) => e.eventType === 'CREATED')?.occurredAt
        ? new Date(sample.events.find((e) => e.eventType === 'CREATED')!.occurredAt).toLocaleString(LOCALE_TAG[getLocale()], {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
        : null,
    },
    {
      id: 'COLLECTED',
      label: t('Collected'),
      timestamp: sample.collectedAt
        ? new Date(sample.collectedAt).toLocaleString(LOCALE_TAG[getLocale()], {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
        : null,
      actor: sample.collectedBy,
    },
    {
      id: 'RECEIVED',
      label: t('Received in Lab'),
      timestamp: sample.receivedAt
        ? new Date(sample.receivedAt).toLocaleString(LOCALE_TAG[getLocale()], {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
        : null,
      actor: sample.receivedBy,
    },
  ];

  return (
    <PathologyPageMotion>
      <PathologyHeader />
      <PageHeader
        back={back}
        title={sample.accessionNumber}
        description={`${sample.patientName} · ${sample.patientMrn} · ${t(SPECIMEN_LABELS[sample.specimenType])}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {sample.priority !== 'ROUTINE' && (
              <Badge tone={sample.priority === 'STAT' ? 'critical' : 'warning'}>{sample.priority}</Badge>
            )}
            <Badge tone={SAMPLE_STATUS_TONE[sample.status]} variant="subtle" dot={sample.status !== 'REJECTED'}>
              {t(SAMPLE_STATUS_LABEL[sample.status])}
            </Badge>
            <Button variant="secondary" onClick={() => setLabelModalOpen(true)}>
              <Printer className="h-4 w-4" aria-hidden />
              {t('Print label')}
            </Button>
            {canCollect && sample.status === 'AWAITING_COLLECTION' && (
              <Button onClick={() => setCollectOpen(true)}>
                <PackageCheck className="h-4 w-4" aria-hidden />
                {t('Collect')}
              </Button>
            )}
            {canReceive && sample.status === 'COLLECTED' && (
              <Button onClick={() => setReceiveOpen(true)}>
                <CheckCircle2 className="h-4 w-4" aria-hidden />
                {t('Receive')}
              </Button>
            )}
            {canReject && (sample.status === 'COLLECTED' || sample.status === 'RECEIVED') && (
              <Button variant="danger" onClick={() => setRejectOpen(true)}>
                <Ban className="h-4 w-4" aria-hidden />
                {t('Reject')}
              </Button>
            )}
            {canReject && sample.status === 'REJECTED' && (
              <Button onClick={() => setRecollectOpen(true)}>
                <RefreshCw className="h-4 w-4" aria-hidden />
                {t('Request recollection')}
              </Button>
            )}
          </div>
        }
      />

      {sample.status === 'REJECTED' && (
        <div className="mb-4">
          <Alert tone="danger" title={t('Sample rejected')}>
            {sample.rejectionReason} · {t('by {name}', { name: sample.rejectedBy ?? '' })}
          </Alert>
        </div>
      )}

      <Card className="mb-4 p-4 sm:p-5">
        <StatusStepper
          steps={sampleSteps}
          currentStepId={sample.status}
          isFailed={sample.status === 'REJECTED'}
          failedLabel={t('Rejected')}
        />
      </Card>

      {sample.status === 'AWAITING_COLLECTION' && canCollect && (
        <PathologyNextStepBanner
          title={t('Next Step: Collect Specimen & Apply Barcode Label')}
          description={t('Verify patient identity, collect {specimen}, and mark collected.', { specimen: t(SPECIMEN_LABELS[sample.specimenType]) })}
          icon={<FlatSampleTubeIcon className="h-5 w-5" />}
          action={
            <Button size="sm" onClick={() => setCollectOpen(true)} className="gap-1.5">
              <PackageCheck className="h-3.5 w-3.5" aria-hidden />
              {t('Collect sample')}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Button>
          }
        />
      )}

      {sample.status === 'COLLECTED' && canReceive && (
        <PathologyNextStepBanner
          title={t('Next Step: Receive Sample into Laboratory')}
          description={t('Inspect specimen integrity and receive accession {acc} to unlock result entry.', { acc: sample.accessionNumber })}
          icon={<FlatLabReceiveIcon className="h-5 w-5" />}
          action={
            <Button size="sm" onClick={() => setReceiveOpen(true)} className="gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
              {t('Receive into lab')}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Button>
          }
        />
      )}

      {sample.status === 'RECEIVED' && (
        <PathologyNextStepBanner
          title={t('Sample Received — Ready for Analytical Testing')}
          description={t('Proceed to Result Entry below or open the Results Queue to enter & verify values.')}
          icon={<FlatResultEntryIcon className="h-5 w-5" />}
          action={
            <LinkFrom
              to="/app/results?status=PENDING"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground shadow-sm hover:opacity-95"
            >
              {t('Open Pending Results')}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </LinkFrom>
          }
        />
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <Card>
            <CardHeader
              title={t('Tests on this sample')}
              description={t('{count} test(s)', { count: sample.items.length })}
            />
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-label uppercase text-muted">
                    <th scope="col" className="px-5 py-2">{t('Test')}</th>
                    <th scope="col" className="px-5 py-2">{t('Department')}</th>
                  </tr>
                </thead>
                <tbody>
                  {sample.items.map((item) => (
                    <tr key={item.id} className="border-b border-border last:border-0">
                      <td className="px-5 py-2">
                        <span className="font-medium text-foreground">{item.testName}</span>
                        <span className="ml-2 font-mono text-xs text-muted">{item.testCode}</span>
                      </td>
                      <td className="px-5 py-2 text-muted">{item.departmentName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {(sample.status === 'RECEIVED' || sample.status === 'REJECTED') && (
            <SampleResultsCard sampleId={sample.id} />
          )}

          <Card>
            <CardHeader title={t('Tracking timeline')} />
            <CardBody>
              <SampleTimeline events={sample.events} />
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title={t('Label')} />
            <CardBody>
              <BarcodeLabel
                value={sample.barcodeValue}
                patientName={sample.patientName}
                patientMrn={sample.patientMrn}
                specimen={t(SPECIMEN_LABELS[sample.specimenType])}
                container={sample.container}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Collection')} />
            <CardBody className="space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-muted">{t('Order')}</span>
                <LinkFrom
                  to={`/app/orders/${sample.orderId}`}
                  className="text-right text-foreground hover:underline"
                >
                  {sample.orderNumber}
                </LinkFrom>
              </div>
              <Row label={t('Container')} value={sample.container} />
              <Row label={t('Collection site')} value={sample.collectionSite} />
              <Row label={t('Collected')} value={fmt(sample.collectedAt, sample.collectedBy)} />
              <Row label={t('Received')} value={fmt(sample.receivedAt, sample.receivedBy)} />
            </CardBody>
          </Card>
        </div>
      </div>

      <CollectSampleModal
        open={collectOpen}
        onClose={() => setCollectOpen(false)}
        sample={sample}
        onDone={() => {
          setCollectOpen(false);
          refetch();
        }}
      />
      <ReceiveSampleModal
        open={receiveOpen}
        onClose={() => setReceiveOpen(false)}
        sampleId={sample.id}
        accession={sample.accessionNumber}
        onReceived={() => {
          setReceiveOpen(false);
          refetch();
        }}
      />
      <ConfirmDialog
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        onConfirm={doReject}
        title={t('Reject this sample?')}
        message={t('The sample will be marked rejected. A recollection can be requested afterwards.')}
        confirmLabel={t('Reject sample')}
        tone="danger"
        reason="required"
      />
      <ConfirmDialog
        open={recollectOpen}
        onClose={() => setRecollectOpen(false)}
        onConfirm={doRecollect}
        title={t('Request recollection?')}
        message={t('This reopens the sample for collection with the same accession number.')}
        confirmLabel={t('Request recollection')}
        reason="optional"
      />
      {labelModalOpen && (
        <ThermalLabelModal
          open={labelModalOpen}
          onClose={() => setLabelModalOpen(false)}
          barcodeValue={sample.barcodeValue}
          patientName={sample.patientName}
          patientMrn={sample.patientMrn}
          patientGender={sample.patientGender}
          patientAge={sample.patientAgeYears}
          specimen={t(SPECIMEN_LABELS[sample.specimenType])}
          container={sample.container}
          tests={sample.items.map((i) => i.testName).join(', ')}
          collectedAt={sample.collectedAt}
        />
      )}
    </PathologyPageMotion>
  );
}

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted">{label}</span>
      <span className="text-right text-foreground">{value || '—'}</span>
    </div>
  );
}

function fmt(iso: string | null, by: string | null): string | null {
  if (!iso) return null;
  const when = new Date(iso).toLocaleString(LOCALE_TAG[getLocale()], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${when}${by ? ` · ${by}` : ''}`;
}
