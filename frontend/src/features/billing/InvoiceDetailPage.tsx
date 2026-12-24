import { useEffect, useState } from 'react';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import { Ban, Banknote, CreditCard, Pencil, Printer, Receipt, RotateCcw, Send } from 'lucide-react';
import QRCode from 'qrcode';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Alert } from '@/components/ui/Alert';
import { Modal } from '@/components/ui/Modal';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { Select } from '@/components/ui/Select';
import { Checkbox } from '@/components/ui/Checkbox';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { LinkFrom, useBackTarget } from '@/lib/navigation';
import { useAuth } from '@/features/auth/useAuth';
import { netPaid } from './invoiceMoney';
import { PERMISSIONS } from '@/features/auth/permissions';
import { patientsApi } from '@/features/patients/api';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { invoicesApi } from './api';
import {
  INVOICE_STATUS_TONE,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_TONE,
  REFUND_STATUS_TONE,
} from './types';
import { AdjustInvoiceModal, RecordPaymentModal, RequestRefundModal } from './InvoiceActionModals';
import { InvoiceIrdCard } from './InvoiceIrdCard';
import { InvoiceVatRefundCard } from './InvoiceVatRefundCard';
import { InvoiceCommissionCard } from './InvoiceCommissionCard';
import { InvoicePrintDocument } from './InvoicePrintDocument';
import { CompactReceiptPrintDocument } from './CompactReceiptPrintDocument';
import { PayOnlineModal } from '@/features/payments/PayOnlineModal';
import { paymentGatewaysApi } from '@/features/payments/api';
import { useT, translate, getLocale, LOCALE_TAG } from '@/i18n';

function dt(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString(LOCALE_TAG[getLocale()], { dateStyle: 'medium', timeStyle: 'short' }) : '—';
}

export function InvoiceDetailPage() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const { back } = useBackTarget();
  const toast = useToast();
  const { hasPermission } = useAuth();

  const [payOpen, setPayOpen] = useState(false);
  const [payOnlineOpen, setPayOnlineOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [printMode, setPrintMode] = useState<'tax' | 'compact'>('tax');
  const [printDoc, setPrintDoc] = useState<import('./types').InvoiceDetail | null>(null);
  const [compactPreviewOpen, setCompactPreviewOpen] = useState(false);
  const [sampleCollectedAt, setSampleCollectedAt] = useState('In-Lab');
  const [patientCopy, setPatientCopy] = useState(true);
  const [portalUrl, setPortalUrl] = useState<string | null>(null);
  const [portalQrDataUri, setPortalQrDataUri] = useState<string | null>(null);
  const [verifyingGateway, setVerifyingGateway] = useState(false);

  const { data: inv, loading, error, refetch } = useQuery(() => invoicesApi.get(Number(id)), [id]);

  // Returned from a gateway's hosted checkout page — always re-verify server-to-server before
  // trusting anything, regardless of what gatewayResult claims.
  useEffect(() => {
    const onlinePaymentId = searchParams.get('onlinePaymentId');
    if (!onlinePaymentId) return;
    setVerifyingGateway(true);
    paymentGatewaysApi
      .verify(Number(onlinePaymentId))
      .then((result) => {
        if (result.status === 'VERIFIED') {
          toast.success(t('Payment confirmed via {provider}', { provider: result.provider }));
        } else {
          toast.error(t('Payment not confirmed: {reason}', { reason: result.failureReason ?? t('unknown reason') }));
        }
        refetch();
      })
      .catch((err) => toast.error(err instanceof ApiError ? err.message : t('Unable to verify payment')))
      .finally(() => {
        setVerifyingGateway(false);
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete('onlinePaymentId');
            next.delete('gatewayResult');
            return next;
          },
          // Carry the router state over — without it this rewrite drops the origin and the
          // "Back to …" link falls back to the invoice list.
          { replace: true, state: location.state },
        );
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading && !inv) return <LoadingState label={t('Loading invoice…')} />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (!inv) return null;

  const canWrite = hasPermission(PERMISSIONS.INVOICE_WRITE);
  const canCancel = hasPermission(PERMISSIONS.INVOICE_CANCEL);
  const canPay = hasPermission(PERMISSIONS.PAYMENT_WRITE);
  const canRefund = hasPermission(PERMISSIONS.REFUND_REQUEST);

  const settled = netPaid(inv);

  const issue = async () => {
    setBusy(true);
    try {
      const updated = await invoicesApi.issue(inv.id);
      toast.success(t('Invoice {number} issued', { number: updated.invoiceNumber ?? '' }));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to issue invoice'));
    } finally {
      setBusy(false);
    }
  };

  const print = async (mode: 'tax' | 'compact' = 'tax') => {
    setPrinting(true);
    setPrintMode(mode);
    try {
      const updated = await invoicesApi.markPrinted(inv.id);
      setPrintDoc(updated);
      refetch();
      // let the new printCount (and its "Copy of Original" watermark, if a reprint) render first.
      requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to print'));
    } finally {
      setPrinting(false);
    }
  };

  const openCompactReceipt = async () => {
    setPrintMode('compact');
    setCompactPreviewOpen(true);
    const fallbackUrl =
      typeof window !== 'undefined' ? `${window.location.origin}/verify` : 'https://limssoftwarenepal.com/verify';
    let targetUrl = fallbackUrl;
    try {
      const res = await patientsApi.portalLink(inv.patientId);
      if (res?.url) targetUrl = res.url;
    } catch {
      // Patient portal link is optional — fall back to verification portal
    }
    setPortalUrl(targetUrl);
    try {
      const dataUri = await QRCode.toDataURL(targetUrl, { margin: 1, width: 112, errorCorrectionLevel: 'M' });
      setPortalQrDataUri(dataUri);
    } catch {
      setPortalQrDataUri(null);
    }
  };

  const cancel = async (reason: string) => {
    try {
      await invoicesApi.cancel(inv.id, reason);
      toast.success(t('Invoice cancelled'));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to cancel'));
      throw err;
    }
  };

  return (
    <>
      <div data-print-hide>
        <SectionWorkspaceHeader
          section="finance"
          active="invoices"
          back={back}
          title={inv.invoiceNumber ?? t('Draft invoice')}
          description={`${inv.patientName} · ${inv.patientMrn}`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={INVOICE_STATUS_TONE[inv.status]}>{inv.status}</Badge>
              <Badge tone={PAYMENT_STATUS_TONE[inv.paymentStatus]}>{inv.paymentStatus}</Badge>
              {inv.status !== 'DRAFT' && (
                <>
                  <Button variant="secondary" loading={printing && printMode === 'tax'} onClick={() => print('tax')}>
                    <Printer className="h-4 w-4" aria-hidden />
                    {inv.printCount > 0 ? t('Reprint Tax Invoice') : t('Tax Invoice')}
                  </Button>
                  <Button variant="secondary" onClick={openCompactReceipt}>
                    <Receipt className="h-4 w-4" aria-hidden />
                    {t('Compact Receipt')}
                  </Button>
                </>
              )}
              {canWrite && inv.status === 'DRAFT' && (
                <>
                  <Button variant="secondary" onClick={() => setAdjustOpen(true)}>
                    <Pencil className="h-4 w-4" aria-hidden />
                    {t('Adjust')}
                  </Button>
                  <Button loading={busy} onClick={issue}>
                    <Send className="h-4 w-4" aria-hidden />
                    {t('Issue')}
                  </Button>
                </>
              )}
              {canPay && inv.status === 'ISSUED' && inv.balance > 0 && (
                <>
                  <Button variant="secondary" onClick={() => setPayOnlineOpen(true)} loading={verifyingGateway}>
                    <CreditCard className="h-4 w-4" aria-hidden />
                    {t('Pay online')}
                  </Button>
                  <Button onClick={() => setPayOpen(true)}>
                    <Banknote className="h-4 w-4" aria-hidden />
                    {t('Record payment')}
                  </Button>
                </>
              )}
              {canRefund && settled > 0 && (
                <Button variant="secondary" onClick={() => setRefundOpen(true)}>
                  <RotateCcw className="h-4 w-4" aria-hidden />
                  {t('Refund')}
                </Button>
              )}
              {canCancel && inv.status !== 'CANCELLED' && settled <= 0 && (
                <Button variant="danger" onClick={() => setCancelOpen(true)}>
                  <Ban className="h-4 w-4" aria-hidden />
                  {t('Cancel')}
                </Button>
              )}
            </div>
          }
        />
      </div>

      {inv.status === 'CANCELLED' && (
        <div className="mb-4" data-print-hide>
          <Alert tone="danger" title={t('Invoice cancelled')}>
            {inv.cancelReason}
          </Alert>
        </div>
      )}

      {/* IRD-compliant printable Tax Invoice (Anusuchi-6) — active when Compact Receipt preview is closed */}
      {!compactPreviewOpen && (
        <div id="report-print" className="hidden print:block">
          <InvoicePrintDocument invoice={printDoc ?? inv} />
        </div>
      )}

      {/* Compact Half-A4 Receipt prints via PrintPortal so modal backdrop never interferes */}
      {compactPreviewOpen && (
        <PrintPortal>
          <div id="report-print">
            <CompactReceiptPrintDocument
              invoice={printDoc ?? inv}
              portalUrl={portalUrl}
              qrDataUri={portalQrDataUri}
              sampleCollectedAt={sampleCollectedAt}
              patientCopy={inv.billToClientId != null && patientCopy}
            />
          </div>
        </PrintPortal>
      )}

      <div className="grid gap-4 lg:grid-cols-3" data-print-hide>
        <Card className="min-w-0 lg:col-span-2">
          <CardHeader
            title={t('Line items')}
            description={
              inv.orderId != null ? (
                <LinkFrom to={`/app/orders/${inv.orderId}`} className="hover:underline">
                  {t('Order {number}', { number: inv.orderNumber ?? '' })}
                </LinkFrom>
              ) : (
                <span>
                  {inv.sourceModule === 'DERMATOLOGY'
                    ? t('Dermatology Ref')
                    : inv.sourceModule === 'DENTAL'
                      ? t('Dental Ref')
                      : t('Ref')}{' '}
                  {inv.orderNumber ?? '—'}
                </span>
              )
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-label uppercase text-muted">
                  <th className="px-5 py-2">{t('Test')}</th>
                  <th className="px-5 py-2 text-right">{t('Rate')}</th>
                  <th className="px-5 py-2 text-center">{t('Qty')}</th>
                  <th className="px-5 py-2 text-right">{t('Disc.')}</th>
                  <th className="px-5 py-2 text-right">{t('Amount')}</th>
                </tr>
              </thead>
              <tbody>
                {inv.items.map((item) => (
                  <tr key={item.id} className="border-b border-border last:border-0">
                    <td className="px-5 py-2">
                      <span className="font-medium text-foreground">{item.testName}</span>
                      <span className="ml-2 font-mono text-xs text-muted">{item.testCode}</span>
                    </td>
                    <td className="px-5 py-2 text-right">{formatMoney(item.unitPrice)}</td>
                    <td className="px-5 py-2 text-center">{item.quantity}</td>
                    <td className="px-5 py-2 text-right">{item.lineDiscount > 0 ? `− ${formatMoney(item.lineDiscount)}` : '—'}</td>
                    <td className="px-5 py-2 text-right font-medium">{formatMoney(item.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <CardBody>
            {(() => {
              const b2bDisc = inv.b2bDiscountAmount ?? 0;
              const hasB2bLedgerSplit = inv.billToClientId != null && b2bDisc > 0;
              const ledgerCharge =
                inv.netLedgerAmount ?? Math.max(0, Math.round((inv.totalAmount - b2bDisc) * 100) / 100);
              return (
                <div className="ml-auto max-w-xs space-y-1 text-sm">
                  <Row label={t('Subtotal')} value={formatMoney(inv.subtotal)} />
                  {inv.discountAmount > 0 && <Row label={t('Discount')} value={`− ${formatMoney(inv.discountAmount)}`} />}
                  {inv.taxRate > 0 && <Row label={t('Tax ({rate}%)', { rate: inv.taxRate })} value={formatMoney(inv.taxAmount)} />}
                  <div className="border-t border-border pt-1">
                    <Row
                      label={hasB2bLedgerSplit ? t('Total (Billed)') : t('Total')}
                      value={formatMoney(inv.totalAmount)}
                      strong
                    />
                  </div>
                  {hasB2bLedgerSplit ? (
                    <div className="mt-2 rounded-md border border-emerald-200 bg-emerald-50/70 p-2.5 space-y-1 text-xs dark:border-emerald-800/50 dark:bg-emerald-950/30">
                      <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                        {t('B2B Client Ledger')}
                      </div>
                      <Row label={t('B2B client discount')} value={`− ${formatMoney(b2bDisc)}`} />
                      <Row label={t('Client ledger charge')} value={formatMoney(ledgerCharge)} strong />
                      <Row label={t('Paid')} value={formatMoney(inv.amountPaid)} />
                      {inv.amountRefunded > 0 && (
                        <Row label={t('Refunded')} value={`− ${formatMoney(inv.amountRefunded)}`} />
                      )}
                      <div className="border-t border-emerald-200/70 pt-1 dark:border-emerald-800/50">
                        <Row label={t('Client balance due')} value={formatMoney(inv.balance)} strong />
                      </div>
                    </div>
                  ) : (
                    <>
                      <Row label={t('Paid')} value={formatMoney(inv.amountPaid)} />
                      {inv.amountRefunded > 0 && <Row label={t('Refunded')} value={`− ${formatMoney(inv.amountRefunded)}`} />}
                      <Row label={t('Balance')} value={formatMoney(inv.balance)} strong />
                    </>
                  )}
                </div>
              );
            })()}
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card data-print-hide>
            <CardHeader title={t('Payments')} />
            {inv.payments.length === 0 ? (
              <div className="px-5 py-4 text-sm text-muted">
                <p>{t('No payments recorded.')}</p>
                {inv.status === 'DRAFT' && <p className="mt-1">{t('Issue this invoice to enable recording a payment.')}</p>}
              </div>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {inv.payments.map((p) => (
                  <li key={p.id} className="px-5 py-3">
                    <div className="flex justify-between">
                      <span className={p.reversed ? 'text-muted line-through' : 'font-medium text-foreground'}>
                        {formatMoney(p.amount)}
                      </span>
                      <span className="text-muted">{translate(getLocale(), PAYMENT_METHOD_LABEL[p.method])}</span>
                    </div>
                    <p className="text-xs text-muted">
                      {dt(p.receivedAt)} · {p.receivedBy}
                      {p.reference ? ` · ${p.reference}` : ''}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {inv.status !== 'DRAFT' && <InvoiceVatRefundCard invoiceId={inv.id} />}

          {inv.status !== 'DRAFT' && <div data-print-hide><InvoiceIrdCard invoiceId={inv.id} /></div>}

          <InvoiceCommissionCard invoice={inv} />

          {inv.refunds.length > 0 && (
            <Card data-print-hide>
              <CardHeader title={t('Refunds')} />
              <ul className="divide-y divide-border text-sm">
                {inv.refunds.map((r) => (
                  <li key={r.id} className="px-5 py-3">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-foreground">{formatMoney(r.amount)}</span>
                      <Badge tone={REFUND_STATUS_TONE[r.status]}>{r.status}</Badge>
                    </div>
                    <p className="text-xs text-muted">{r.reason}</p>
                    <p className="text-xs text-muted">
                      {t('Requested {date}', { date: dt(r.requestedAt) })} · {r.requestedBy}
                      {r.decidedBy ? ` · ${t('decided by {name}', { name: r.decidedBy })}` : ''}
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      <Modal
        open={compactPreviewOpen}
        onClose={() => setCompactPreviewOpen(false)}
        title={t('Compact Half-A4 Bill Receipt')}
        size="xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCompactPreviewOpen(false)}>
              {t('Close')}
            </Button>
            <Button loading={printing && printMode === 'compact'} onClick={() => print('compact')}>
              <Printer className="h-4 w-4" aria-hidden />
              {t('Print Compact Receipt')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 rounded-lg border border-border bg-surface-muted/40 p-3">
            <div className="flex flex-wrap items-end gap-4">
              <div className="w-full sm:w-60">
                <Select
                  label={t('Sample Collected At')}
                  value={sampleCollectedAt}
                  onChange={(e) => setSampleCollectedAt(e.target.value)}
                  options={[
                    { value: 'In-Lab', label: 'In-Lab (Counter / Phlebotomy)' },
                    { value: 'Home Collection', label: 'Home Collection' },
                    { value: 'B2B Collection Center', label: 'B2B / Partner Center' },
                    { value: 'Ward / Bedside', label: 'Ward / Bedside' },
                  ]}
                />
              </div>
              {inv.billToClientId != null && (
                <div className="pb-1.5">
                  <Checkbox
                    label={t('Patient Copy (Contract Rate — hide B2B discount)')}
                    checked={patientCopy}
                    onChange={(e) => setPatientCopy(e.target.checked)}
                  />
                </div>
              )}
            </div>
            <p className="text-xs text-muted">
              {t('QR code links directly to this patient’s online report portal with bilingual English + Nepali instructions.')}
            </p>
          </div>
          <div className="overflow-x-auto rounded border border-border bg-gray-100 p-4">
            <CompactReceiptPrintDocument
              invoice={inv}
              portalUrl={portalUrl}
              qrDataUri={portalQrDataUri}
              sampleCollectedAt={sampleCollectedAt}
              patientCopy={inv.billToClientId != null && patientCopy}
            />
          </div>
        </div>
      </Modal>

      <RecordPaymentModal open={payOpen} onClose={() => setPayOpen(false)} invoice={inv} onDone={refetch} />
      <PayOnlineModal open={payOnlineOpen} onClose={() => setPayOnlineOpen(false)} invoiceId={inv.id} balance={inv.balance} />
      <AdjustInvoiceModal open={adjustOpen} onClose={() => setAdjustOpen(false)} invoice={inv} onDone={refetch} />
      <RequestRefundModal open={refundOpen} onClose={() => setRefundOpen(false)} invoice={inv} onDone={refetch} />
      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={cancel}
        title={t('Cancel this invoice?')}
        message={t('The invoice will be voided. This is only possible before any payment is recorded.')}
        confirmLabel={t('Cancel invoice')}
        tone="danger"
        reason="required"
      />
    </>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? 'font-semibold text-foreground' : 'text-muted'}`}>
      <span>{label}</span>
      <span className={strong ? '' : 'text-foreground'}>{value}</span>
    </div>
  );
}
