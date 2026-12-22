import { useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { Ban, CheckCircle2, Eye, FileText, Pencil, Plus, Printer, TestTubes, X } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Alert } from '@/components/ui/Alert';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { LinkFrom, useBackTarget, useNavigateFrom } from '@/lib/navigation';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { formatDate } from '@/features/patients/format';
import { adToBs } from '@/lib/nepaliDate';
import { samplesApi } from '@/features/samples/api';
import type { SampleListItem } from '@/features/samples/types';
import { CollectSampleModal } from '@/features/samples/CollectSampleModal';
import { ReceiveSampleModal } from '@/features/samples/ReceiveSampleModal';
import { BatchSampleActionModal } from '@/features/samples/BatchSampleActionModal';
import { ThermalLabelModal } from '@/features/samples/ThermalLabelModal';
import { SPECIMEN_LABELS } from '@/features/catalog/types';
import { resultsApi } from '@/features/results/api';
import { approveWithPrompts, verifyWithPrompts } from '@/features/results/overrides';
import { useOverrideReason } from '@/features/results/useOverrideReason';
import { reportsApi } from '@/features/reports/api';
import type { ReportDetail } from '@/features/reports/types';
import { DeliverReportModal } from '@/features/reports/DeliverReportModal';
import { ReportGenerationModal } from '@/features/reports/ReportGenerationModal';
import { SelectiveReportModal } from '@/features/reports/SelectiveReportModal';
import { SignAndReleaseModal } from '@/features/reports/SignAndReleaseModal';
import { invoicesApi } from '@/features/billing/api';
import type { InvoiceDetail } from '@/features/billing/types';
import { CompactReceiptPrintDocument } from '@/features/billing/CompactReceiptPrintDocument';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { useT } from '@/i18n';
import { ordersApi } from './api';
import { ORDER_STATUS_TONE, type OrderStatus } from './types';
import { PricingSummary } from './PricingSummary';
import { OrderSamplesCard } from './OrderSamplesCard';
import { OrderResultsCard } from './OrderResultsCard';
import { OrderReportCard } from './OrderReportCard';
import { OrderInvoiceCard } from './OrderInvoiceCard';
import { PrescriptionViewerModal } from './PrescriptionViewerModal';
import { OrderWorkflow, computeStage, type WorkflowAction } from './OrderWorkflow';

/** OrderStatus has no shared label map (just a tone map) — the raw value doubles as the label. */
const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  DRAFT: 'Draft',
  CONFIRMED: 'Confirmed',
  CANCELLED: 'Cancelled',
};

export function OrderDetailPage() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigateFrom();
  const { back } = useBackTarget();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.LAB_ORDER_WRITE);

  const navState =
    location.state && typeof location.state === 'object'
      ? (location.state as {
          expressReady?: { invoiceId: number; invoiceNumber: string | null; paidAmount: number };
        })
      : undefined;
  const [expressBanner, setExpressBanner] = useState(navState?.expressReady ?? null);
  const [expressInvoice, setExpressInvoice] = useState<InvoiceDetail | null>(null);
  const [printingExpressReceipt, setPrintingExpressReceipt] = useState(false);
  const [printingBatchLabels, setPrintingBatchLabels] = useState(false);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [deliverTarget, setDeliverTarget] = useState<ReportDetail | null>(null);
  const [deliverMethod, setDeliverMethod] = useState<string | undefined>(undefined);
  const [reportGenOpen, setReportGenOpen] = useState(false);
  const [signOpen, setSignOpen] = useState(false);
  const [prescriptionModalOpen, setPrescriptionModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyRow, setBusyRow] = useState<number | null>(null);
  // Asks for a verify/approve override reason in a real dialog; this used to be a `window.prompt`.
  const overridePrompt = useOverrideReason();
  const [invoiceRefreshKey, setInvoiceRefreshKey] = useState(0);
  // Single-sample modals (from individual row buttons)
  const [collectRun, setCollectRun] = useState<SampleListItem[]>([]);
  const [receiveRun, setReceiveRun] = useState<SampleListItem[]>([]);
  const [runTotal, setRunTotal] = useState(0);
  // Consolidated batch modal (from workflow bar or "Collect All" / "Receive All")
  const [batchModal, setBatchModal] = useState<{ mode: 'collect' | 'receive'; items: SampleListItem[] } | null>(null);
  const startRun = (setter: typeof setCollectRun, items: SampleListItem[]) => {
    setRunTotal(items.length);
    setter(items);
  };
  const progressOf = (remaining: SampleListItem[]) =>
    runTotal > 1 ? { current: runTotal - remaining.length + 1, total: runTotal } : undefined;

  const { data: order, loading, error, refetch } = useQuery(() => ordersApi.get(Number(id)), [id]);
  const confirmed = !!order && order.status === 'CONFIRMED';

  const samplesQ = useQuery(
    () => (confirmed ? samplesApi.list({ orderId: Number(id), size: 100 }) : Promise.resolve(null)),
    [id, confirmed],
  );
  const resultsQ = useQuery(
    () => (confirmed ? resultsApi.list({ orderId: Number(id), size: 100 }) : Promise.resolve(null)),
    [id, confirmed],
  );
  const reportsQ = useQuery(
    () => (confirmed ? reportsApi.listByOrder(Number(id)).catch(() => [] as ReportDetail[]) : Promise.resolve([] as ReportDetail[])),
    [id, confirmed],
  );

  if (loading && !order) return <LoadingState label={t('Loading order…')} />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (!order) return null;

  const samples = samplesQ.data?.content ?? [];
  const results = resultsQ.data?.content ?? [];
  const reports = reportsQ.data ?? [];
  const report = reports[0] ?? null;

  const reload = () => {
    refetch();
    samplesQ.refetch();
    resultsQ.refetch();
    reportsQ.refetch();
  };

  const stage = computeStage(order, samples, results, report, reports);

  const bulk = async (label: string, work: Promise<unknown>[]) => {
    setBusy(true);
    try {
      const outcomes = await Promise.allSettled(work);
      const failed = outcomes.filter((o) => o.status === 'rejected');
      if (failed.length) {
        const first = failed[0] as PromiseRejectedResult;
        toast.error(
          first.reason instanceof ApiError ? first.reason.message : t('{count} item(s) failed', { count: failed.length }),
        );
      } else {
        toast.success(label);
      }
      reload();
    } finally {
      setBusy(false);
    }
  };

  const runAction = (action: WorkflowAction) => {
    switch (action) {
      case 'confirm':
        return setConfirmOpen(true);
      case 'collect': {
        const awaiting = samples.filter((s) => s.status === 'AWAITING_COLLECTION');
        if (awaiting.length === 0) return;
        return setBatchModal({ mode: 'collect', items: awaiting });
      }
      case 'receive': {
        const collected = samples.filter((s) => s.status === 'COLLECTED');
        if (collected.length === 0) return;
        return setBatchModal({ mode: 'receive', items: collected });
      }
      case 'enter': {
        const first = results.find((r) => r.status === 'PENDING');
        if (first) navigate(`/app/results/${first.id}`);
        return;
      }
      // Bulk never overrides: an incomplete panel needs a documented reason, given one result at
      // a time on its own page, so those are skipped here and said so rather than failing the lot.
      case 'verify': {
        const ready = results.filter((r) => r.status === 'ENTERED');
        const complete = ready.filter((r) => r.complete);
        if (complete.length < ready.length) {
          toast.info(t('{count} incomplete result(s) skipped — open each to verify it as partial.', { count: ready.length - complete.length }));
        }
        if (complete.length === 0) return;
        return bulk(t('Results verified'), complete.map((r) => resultsApi.verify(r.id)));
      }
      case 'approve': {
        const ready = results.filter((r) => r.status === 'VERIFIED');
        const complete = ready.filter((r) => r.complete);
        if (complete.length < ready.length) {
          toast.info(t('{count} incomplete result(s) skipped — open each to approve it as partial.', { count: ready.length - complete.length }));
        }
        if (complete.length === 0) return;
        return bulk(t('Results approved'), complete.map((r) => resultsApi.approve(r.id)));
      }
      case 'report':
        return setReportGenOpen(true);
      case 'release': {
        const pendingSign = reports.find((r) => r.status === 'GENERATED') ?? report;
        if (!pendingSign) return;
        return setSignOpen(true);
      }
      case 'deliver': {
        const pendingDeliver = reports.find((r) => r.status === 'RELEASED') ?? report;
        if (!pendingDeliver) return;
        setDeliverMethod(undefined);
        return setDeliverTarget(pendingDeliver);
      }
    }
  };

  const rowVerify = async (rid: number) => {
    setBusyRow(rid);
    try {
      const outcome = await verifyWithPrompts(
        rid,
        {
          incomplete: t('Give a documented reason for verifying it as partial.'),
          other: t('Give a documented reason for verifying it yourself.'),
        },
        overridePrompt.ask,
      );
      if (outcome.ok) {
        toast.success(outcome.overridden ? t('Result verified with override') : t('Result verified'));
        reload();
      }
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t('Unable to verify'));
    } finally {
      setBusyRow(null);
    }
  };

  const rowApprove = async (rid: number) => {
    setBusyRow(rid);
    try {
      const outcome = await approveWithPrompts(
        rid,
        {
          incomplete: t('Give a documented reason for approving it as partial.'),
          other: t('Give a documented reason for approving it despite the QC failure.'),
        },
        overridePrompt.ask,
      );
      if (outcome.ok) {
        toast.success(outcome.overridden ? t('Result approved with override') : t('Result approved'));
        reload();
      }
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t('Unable to approve'));
    } finally {
      setBusyRow(null);
    }
  };

  const doConfirm = async () => {
    try {
      await ordersApi.confirm(order.id);
      toast.success(t('Order confirmed'));
      reload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to confirm order'));
      throw err;
    }
  };

  const doCancel = async (reason: string) => {
    try {
      await ordersApi.cancel(order.id, reason);
      toast.success(t('Order cancelled'));
      reload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to cancel order'));
      throw err;
    }
  };

  const printExpressReceipt = async () => {
    if (!expressBanner) return;
    try {
      const inv = await invoicesApi.get(expressBanner.invoiceId);
      setExpressInvoice(inv);
      setPrintingExpressReceipt(true);
      if (inv.status === 'ISSUED') {
        await invoicesApi.markPrinted(inv.id).catch(() => undefined);
      }
      setTimeout(() => {
        window.print();
        setTimeout(() => setPrintingExpressReceipt(false), 500);
      }, 250);
    } catch {
      toast.error(t('Unable to load receipt for printing'));
    }
  };

  const printableSamples = samples.filter((s) => s.status !== 'REJECTED');
  const awaitingSamples = samples.filter((s) => s.status === 'AWAITING_COLLECTION');

  return (
    <>
      <PageHeader
        back={back}
        title={t('Order {number}', { number: order.orderNumber })}
        description={t('{patient} · {mrn} · placed {date}', {
          patient: order.patientName,
          mrn: order.patientMrn,
          date: `${formatDate(order.orderedAt)}${adToBs(order.orderedAt) ? ` (${adToBs(order.orderedAt)!.formatted} BS)` : ''}`,
        })}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {order.priority !== 'ROUTINE' && (
              <Badge tone={order.priority === 'STAT' ? 'critical' : 'warning'}>{order.priority}</Badge>
            )}
            <Badge tone={ORDER_STATUS_TONE[order.status]}>{t(ORDER_STATUS_LABEL[order.status])}</Badge>
            {canWrite && order.status === 'DRAFT' && (
              <Button variant="secondary" onClick={() => navigate(`/app/orders/${order.id}/edit`)}>
                <Pencil className="h-4 w-4" aria-hidden />
                {t('Edit')}
              </Button>
            )}
            {canWrite && order.status !== 'CANCELLED' && (
              <Button variant="danger" onClick={() => setCancelOpen(true)}>
                <Ban className="h-4 w-4" aria-hidden />
                {t('Cancel')}
              </Button>
            )}
          </div>
        }
      />

      {expressBanner && order.status === 'CONFIRMED' && (
        <div className="mb-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
              <div>
                <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                  {t('Front-Desk Checkout Complete · {order}', { order: order.orderNumber })}
                </p>
                <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80">
                  {expressBanner.invoiceNumber ? `${t('Invoice')} ${expressBanner.invoiceNumber}` : t('Invoice issued')}
                  {expressBanner.paidAmount > 0
                    ? ` · ${t('Paid')} ${formatMoney(expressBanner.paidAmount)}`
                    : ` · ${t('Issued unpaid')}`}
                  {printableSamples.length > 0
                    ? ` · ${t('{n} tube(s) ready for barcode & draw', { n: printableSamples.length })}`
                    : ''}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" onClick={printExpressReceipt}>
                <Printer className="h-3.5 w-3.5" aria-hidden />
                {t('Print Bill Receipt')}
              </Button>
              {printableSamples.length > 0 && (
                <Button size="sm" variant="secondary" onClick={() => setPrintingBatchLabels(true)}>
                  <Printer className="h-3.5 w-3.5" aria-hidden />
                  {t('Print All Barcodes ({n})', { n: printableSamples.length })}
                </Button>
              )}
              {awaitingSamples.length > 0 && hasPermission(PERMISSIONS.SAMPLE_COLLECT) && (
                <Button
                  size="sm"
                  onClick={() => setBatchModal({ mode: 'collect', items: awaitingSamples })}
                >
                  <TestTubes className="h-3.5 w-3.5" aria-hidden />
                  {t('Collect All Samples')}
                </Button>
              )}
              {canWrite && (
                <Button size="sm" variant="ghost" onClick={() => navigate('/app/orders/new')}>
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                  {t('Next Order')}
                </Button>
              )}
              <button
                type="button"
                onClick={() => setExpressBanner(null)}
                aria-label={t('Dismiss')}
                className="rounded p-1 text-emerald-800/60 hover:bg-emerald-500/15 hover:text-emerald-900 dark:text-emerald-300"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
        </div>
      )}

      {order.status === 'CANCELLED' ? (
        <div className="mb-4">
          <Alert tone="danger" title={t('Order cancelled')}>
            {order.cancelReason || t('No reason recorded.')} · {formatDate(order.cancelledAt)}
          </Alert>
        </div>
      ) : (
        <OrderWorkflow stage={stage} busy={busy} onAction={runAction} />
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <Card>
            <CardHeader title={t('Tests')} description={t('{count} test(s)', { count: order.items.length })} />
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-label uppercase text-muted">
                    <th className="px-5 py-2">{t('Test')}</th>
                    <th className="px-5 py-2">{t('Dept.')}</th>
                    <th className="px-5 py-2 text-right">{t('Rate')}</th>
                    <th className="px-5 py-2 text-center">{t('Qty')}</th>
                    <th className="px-5 py-2 text-right">{t('Discount')}</th>
                    <th className="px-5 py-2 text-right">{t('Line total')}</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item) => (
                    <tr key={item.id} className="border-b border-border last:border-0">
                      <td className="px-5 py-2">
                        <span className="font-medium text-foreground">{item.testName}</span>
                        <span className="ml-2 font-mono text-xs text-muted">{item.testCode}</span>
                      </td>
                      <td className="px-5 py-2 text-muted">{item.departmentName}</td>
                      <td className="px-5 py-2 text-right">{formatMoney(item.unitPrice)}</td>
                      <td className="px-5 py-2 text-center">{item.quantity}</td>
                      <td className="px-5 py-2 text-right">
                        {item.lineDiscount > 0 ? `− ${formatMoney(item.lineDiscount)}` : '—'}
                      </td>
                      <td className="px-5 py-2 text-right font-medium">{formatMoney(item.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {confirmed && (
            <>
              <OrderSamplesCard
                samples={samples}
                patientGender={order.patientGender}
                patientAge={order.patientAgeYears}
                onCollect={(s) => startRun(setCollectRun, [s])}
                onReceive={(s) => startRun(setReceiveRun, [s])}
                onCollectAll={(list) => setBatchModal({ mode: 'collect', items: list })}
                onReceiveAll={(list) => setBatchModal({ mode: 'receive', items: list })}
              />
              <OrderResultsCard
                results={results}
                busyId={busyRow}
                onVerify={rowVerify}
                onApprove={rowApprove}
              />
            </>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title={t('Patient & referral')} />
            <CardBody className="space-y-2 text-sm">
              <div>
                <span className="text-muted">{t('Patient')}</span>
                <p className="font-medium text-foreground">
                  <LinkFrom to={`/app/patients/${order.patientId}`} className="hover:underline">
                    {order.patientName}
                  </LinkFrom>{' '}
                  <span className="font-mono text-xs text-muted">{order.patientMrn}</span>
                </p>
              </div>
              <div>
                <span className="text-muted">{t('Referring doctor')}</span>
                <p className="text-foreground">{order.referringDoctorName ?? '—'}</p>
              </div>
              <div>
                <span className="text-muted">{t('Billed to')}</span>
                <p className="text-foreground">
                  {order.billToClientName
                    ? t('{client} — contract rates', { client: order.billToClientName })
                    : t('Patient (self-pay)')}
                </p>
              </div>
              {order.clinicalNotes && (
                <div>
                  <span className="text-muted">{t('Clinical notes')}</span>
                  <p className="text-foreground">{order.clinicalNotes}</p>
                </div>
              )}
              {order.prescription && (
                <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" />
                    <span className="text-xs font-semibold text-primary">{t('Prescription Attached')}</span>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-foreground truncate">{order.prescription.title}</p>
                    <p className="text-[11px] font-mono text-muted truncate">{order.prescription.fileName}</p>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="w-full h-7 text-xs"
                    onClick={() => setPrescriptionModalOpen(true)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>{t('View Prescription')}</span>
                  </Button>
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Billing')} />
            <CardBody>
              <PricingSummary pricing={order.pricing} />
            </CardBody>
          </Card>

          {confirmed && (
            <>
              <OrderInvoiceCard
                orderId={order.id}
                refreshKey={invoiceRefreshKey}
                onPaid={() => {
                  setInvoiceRefreshKey((k) => k + 1);
                  reload();
                }}
              />
              <OrderReportCard
                orderId={order.id}
                orderNumber={order.orderNumber}
                patientName={order.patientName}
                reports={reports}
                results={results}
                loading={reportsQ.loading && !reportsQ.data}
                onChange={reload}
                onDeliver={(targetReport) => {
                  setDeliverMethod(undefined);
                  setDeliverTarget(targetReport);
                }}
              />
            </>
          )}
        </div>
      </div>

      {collectRun[0] && (
        <CollectSampleModal
          key={collectRun[0].id}
          open
          sample={collectRun[0]}
          progress={progressOf(collectRun)}
          onClose={() => setCollectRun([])}
          onDone={() => {
            reload();
            setCollectRun((r) => r.slice(1));
          }}
        />
      )}
      {receiveRun[0] && (
        <ReceiveSampleModal
          key={receiveRun[0].id}
          open
          sampleId={receiveRun[0].id}
          accession={receiveRun[0].accessionNumber}
          progress={progressOf(receiveRun)}
          onClose={() => setReceiveRun([])}
          onReceived={() => {
            reload();
            setReceiveRun((r) => r.slice(1));
          }}
        />
      )}
      {batchModal && (
        <BatchSampleActionModal
          open
          mode={batchModal.mode}
          samples={batchModal.items}
          onClose={() => setBatchModal(null)}
          onDone={() => {
            setBatchModal(null);
            reload();
          }}
        />
      )}
      {printingBatchLabels && printableSamples.length > 0 && (
        <ThermalLabelModal
          open={printingBatchLabels}
          onClose={() => setPrintingBatchLabels(false)}
          barcodeValue={printableSamples[0]!.accessionNumber}
          patientName={printableSamples[0]!.patientName}
          patientMrn={printableSamples[0]!.patientMrn}
          patientGender={printableSamples[0]!.patientGender ?? order.patientGender}
          patientAge={printableSamples[0]!.patientAgeYears ?? order.patientAgeYears}
          specimen={t(SPECIMEN_LABELS[printableSamples[0]!.specimenType])}
          container={printableSamples[0]!.suggestedContainer}
          batchLabels={printableSamples.map((s) => ({
            barcodeValue: s.accessionNumber,
            patientName: s.patientName,
            patientMrn: s.patientMrn,
            patientGender: s.patientGender ?? order.patientGender,
            patientAge: s.patientAgeYears ?? order.patientAgeYears,
            specimen: t(SPECIMEN_LABELS[s.specimenType]),
            container: s.suggestedContainer,
          }))}
        />
      )}
      {printingExpressReceipt && expressInvoice && (
        <PrintPortal>
          <CompactReceiptPrintDocument
            invoice={expressInvoice}
            patientCopy={expressInvoice.billToClientId != null}
          />
        </PrintPortal>
      )}
      {(() => {
        const signTarget = reports.find((r) => r.status === 'GENERATED') ?? report;
        return signTarget ? (
          <SignAndReleaseModal
            open={signOpen}
            onClose={() => setSignOpen(false)}
            reportId={signTarget.id}
            reportNumber={signTarget.reportNumber}
            patientName={signTarget.patientName}
            signatories={signTarget.signatories}
            onReleased={reload}
          />
        ) : null;
      })()}
      {deliverTarget && (
        <DeliverReportModal
          open={true}
          onClose={() => setDeliverTarget(null)}
          reportId={deliverTarget.id}
          reportNumber={deliverTarget.reportNumber}
          patientName={deliverTarget.patientName}
          patientPhone={deliverTarget.patientPhone ?? order.patientPhone}
          verificationToken={deliverTarget.verificationToken}
          labName={deliverTarget.laboratory?.name}
          initialMethod={deliverMethod}
          onDone={() => {
            setDeliverTarget(null);
            reload();
          }}
        />
      )}
      {reportGenOpen && order && (
        results.length > 1 || reports.length > 0 ? (
          <SelectiveReportModal
            open={reportGenOpen}
            orderId={order.id}
            orderNumber={order.orderNumber}
            patientName={order.patientName}
            results={results}
            existingReports={reports}
            onClose={() => setReportGenOpen(false)}
            onSuccess={() => {
              reload();
            }}
            onDeliverWhatsApp={(rep) => {
              setReportGenOpen(false);
              reload();
              setDeliverMethod('WHATSAPP_DIRECT');
              setDeliverTarget(rep);
            }}
          />
        ) : (
          <ReportGenerationModal
            open={reportGenOpen}
            orderId={order.id}
            orderNumber={order.orderNumber}
            patientName={order.patientName}
            onClose={() => setReportGenOpen(false)}
            onSuccess={() => {
              reload();
            }}
            onDeliverWhatsApp={(rep) => {
              setReportGenOpen(false);
              reload();
              setDeliverMethod('WHATSAPP_DIRECT');
              setDeliverTarget(rep);
            }}
          />
        )
      )}
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={doConfirm}
        title={t('Confirm this order?')}
        message={t('Once confirmed, the order is locked for editing and samples are generated for collection.')}
        confirmLabel={t('Confirm order')}
      />
      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={doCancel}
        title={t('Cancel this order?')}
        message={t('This will cancel the whole order. This cannot be undone.')}
        confirmLabel={t('Cancel order')}
        tone="danger"
        reason="required"
      />
      {order && (
        <PrescriptionViewerModal
          open={prescriptionModalOpen}
          patientId={order.patientId}
          prescription={order.prescription}
          onClose={() => setPrescriptionModalOpen(false)}
        />
      )}
      {overridePrompt.dialog}
    </>
  );
}
