import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Ban, PackageCheck, Pencil, Printer, Send } from 'lucide-react';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Alert } from '@/components/ui/Alert';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { PrintLetterhead } from '@/components/print';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useBackTarget } from '@/lib/navigation';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { formatDate } from '@/features/patients/format';
import { useT } from '@/i18n';
import { purchaseOrdersApi } from './api';
import { PurchaseOrderBuilderModal, ReceivePurchaseOrderModal } from './PurchaseOrderModals';
import { PO_STATUS_TONE, type PurchaseOrderStatus } from './types';

const PO_STATUS_LABEL: Record<PurchaseOrderStatus, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  PARTIALLY_RECEIVED: 'Partially received',
  RECEIVED: 'Received',
  CANCELLED: 'Cancelled',
};

export function PurchaseOrderDetailPage() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const { back } = useBackTarget();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.INVENTORY_WRITE);

  const [editOpen, setEditOpen] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const { data: po, loading, error, refetch } = useQuery(() => purchaseOrdersApi.get(Number(id)), [id]);

  if (loading && !po) return <LoadingState label={t('Loading purchase order…')} />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (!po) return null;

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(msg);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Action failed'));
    } finally {
      setBusy(false);
    }
  };

  const canReceive = po.status === 'SUBMITTED' || po.status === 'PARTIALLY_RECEIVED';

  return (
    <>
      <SectionWorkspaceHeader
        section="operations"
        active="purchase-orders"
        back={back}
        title={po.poNumber}
        description={`${po.supplierName}${po.supplierPan ? ` · PAN: ${po.supplierPan}` : ''}${po.expectedDate ? ` · expected ${formatDate(po.expectedDate)}` : ''}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={PO_STATUS_TONE[po.status]}>{t(PO_STATUS_LABEL[po.status])}</Badge>
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden /> Print PO / GRN
            </Button>
            {canWrite && po.status === 'DRAFT' && (
              <>
                <Button variant="secondary" onClick={() => setEditOpen(true)}>
                  <Pencil className="h-4 w-4" aria-hidden />
                  {t('Edit')}
                </Button>
                <Button loading={busy} onClick={() => act(() => purchaseOrdersApi.submit(po.id), t('Purchase order submitted'))}>
                  <Send className="h-4 w-4" aria-hidden />
                  {t('Submit')}
                </Button>
              </>
            )}
            {canWrite && canReceive && (
              <Button onClick={() => setReceiveOpen(true)}>
                <PackageCheck className="h-4 w-4" aria-hidden />
                Receive GRN
              </Button>
            )}
            {canWrite && po.status !== 'RECEIVED' && po.status !== 'CANCELLED' && (
              <Button variant="danger" onClick={() => setCancelOpen(true)}>
                <Ban className="h-4 w-4" aria-hidden />
                {t('Cancel')}
              </Button>
            )}
          </div>
        }
      />

      {po.status === 'CANCELLED' && (
        <div className="mb-4">
          <Alert tone="danger" title={t('Cancelled')}>
            {po.cancelReason}
          </Alert>
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="card px-3.5 py-2.5">
          <div className="text-[11px] text-muted">Subtotal</div>
          <div className="font-bold text-foreground tabular-nums">{formatMoney(po.subtotalAmount)}</div>
        </div>
        <div className="card px-3.5 py-2.5">
          <div className="text-[11px] text-muted">VAT ({po.vatRate}%)</div>
          <div className="font-bold text-foreground tabular-nums">{formatMoney(po.vatAmount)}</div>
        </div>
        <div className="card px-3.5 py-2.5">
          <div className="text-[11px] text-muted">Grand Total</div>
          <div className="font-bold text-primary tabular-nums">{formatMoney(po.grandTotal)}</div>
        </div>
        <div className="card px-3.5 py-2.5">
          <div className="text-[11px] text-muted">GRN / Supplier Invoice</div>
          <div className="font-mono text-xs font-semibold text-foreground">
            {po.grnNumber || 'Pending'}{po.supplierInvoiceNo ? ` / ${po.supplierInvoiceNo}` : ''}
          </div>
        </div>
        <div className="card px-3.5 py-2.5">
          <div className="text-[11px] text-muted">Accounting GL</div>
          <div className="font-mono text-xs font-semibold text-emerald-600">
            {po.journalEntryId ? `Posted (JE #${po.journalEntryId})` : 'Not posted yet'}
          </div>
        </div>
      </div>

      <Card>
        <CardHeader title={t('Lines')} />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-label uppercase text-muted">
                <th className="px-5 py-2">{t('Item')}</th>
                <th className="px-5 py-2 text-right">{t('Ordered')}</th>
                <th className="px-5 py-2 text-right">{t('Received')}</th>
                <th className="px-5 py-2 text-right">{t('Unit Cost')}</th>
                <th className="px-5 py-2 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {po.lines.map((l) => {
                const lineTotal = (l.estimatedUnitCost ?? 0) * l.quantityOrdered;
                return (
                  <tr key={l.id} className="border-b border-border last:border-0">
                    <td className="px-5 py-2">
                      <span className="font-medium text-foreground">{l.itemName}</span>
                      <span className="ml-2 font-mono text-xs text-muted">{l.itemCode}</span>
                    </td>
                    <td className="px-5 py-2 text-right">{l.quantityOrdered} {l.unit}</td>
                    <td className="px-5 py-2 text-right">
                      <span className={l.quantityReceived >= l.quantityOrdered ? 'text-success font-semibold' : ''}>
                        {l.quantityReceived} {l.unit}
                      </span>
                    </td>
                    <td className="px-5 py-2 text-right">{l.estimatedUnitCost != null ? formatMoney(l.estimatedUnitCost) : '—'}</td>
                    <td className="px-5 py-2 text-right font-semibold">{lineTotal > 0 ? formatMoney(lineTotal) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {po.notes && <CardBody className="text-sm text-muted border-t border-border">{po.notes}</CardBody>}
      </Card>

      {/* Official Printable Purchase Order / GRN Document */}
      <PrintPortal>
        <div className="p-8 bg-white text-black text-sm space-y-5">
          <PrintLetterhead
            variant="full"
            documentTitle={po.grnNumber ? 'PURCHASE ORDER / GOODS RECEIPT NOTE (GRN)' : 'PURCHASE ORDER'}
            documentSubtitle={`${po.poNumber}${po.grnNumber ? ` · GRN: ${po.grnNumber}` : ''} · Status: ${PO_STATUS_LABEL[po.status]}`}
          />
          <div className="grid grid-cols-2 gap-3 border border-gray-300 rounded p-3 text-xs">
            <div><strong>Supplier:</strong> {po.supplierName}</div>
            <div><strong>Supplier PAN:</strong> {po.supplierPan || '—'}</div>
            <div><strong>Address / Phone:</strong> {po.supplierAddress || '—'} {po.supplierPhone ? `(${po.supplierPhone})` : ''}</div>
            <div><strong>Expected Delivery:</strong> {po.expectedDate ? formatDate(po.expectedDate) : '—'}</div>
            {po.supplierInvoiceNo && <div><strong>Supplier Invoice:</strong> {po.supplierInvoiceNo}</div>}
            {po.journalEntryId && <div><strong>Accounting Voucher:</strong> JE #{po.journalEntryId}</div>}
          </div>

          <table className="w-full text-xs border-collapse border border-gray-400">
            <thead>
              <tr className="bg-gray-100">
                <th className="border border-gray-400 px-2 py-1.5 text-left">#</th>
                <th className="border border-gray-400 px-2 py-1.5 text-left">Code</th>
                <th className="border border-gray-400 px-2 py-1.5 text-left">Item Description</th>
                <th className="border border-gray-400 px-2 py-1.5 text-right">Ordered</th>
                <th className="border border-gray-400 px-2 py-1.5 text-right">Received</th>
                <th className="border border-gray-400 px-2 py-1.5 text-right">Unit Cost</th>
                <th className="border border-gray-400 px-2 py-1.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {po.lines.map((l, idx) => (
                <tr key={l.id}>
                  <td className="border border-gray-400 px-2 py-1.5">{idx + 1}</td>
                  <td className="border border-gray-400 px-2 py-1.5 font-mono">{l.itemCode}</td>
                  <td className="border border-gray-400 px-2 py-1.5">{l.itemName}</td>
                  <td className="border border-gray-400 px-2 py-1.5 text-right">{l.quantityOrdered} {l.unit}</td>
                  <td className="border border-gray-400 px-2 py-1.5 text-right">{l.quantityReceived} {l.unit}</td>
                  <td className="border border-gray-400 px-2 py-1.5 text-right">{l.estimatedUnitCost != null ? formatMoney(l.estimatedUnitCost) : '—'}</td>
                  <td className="border border-gray-400 px-2 py-1.5 text-right">{formatMoney((l.estimatedUnitCost ?? 0) * l.quantityOrdered)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex justify-end">
            <div className="w-64 space-y-1 text-xs border border-gray-300 rounded p-3">
              <div className="flex justify-between"><span>Subtotal:</span><span>{formatMoney(po.subtotalAmount)}</span></div>
              <div className="flex justify-between"><span>VAT ({po.vatRate}%):</span><span>{formatMoney(po.vatAmount)}</span></div>
              <div className="flex justify-between font-bold text-sm border-t border-gray-400 pt-1">
                <span>Grand Total:</span><span>{formatMoney(po.grandTotal)}</span>
              </div>
            </div>
          </div>

          {po.notes && <div className="text-xs border border-gray-200 rounded p-2"><strong>Notes:</strong> {po.notes}</div>}

          <div className="grid grid-cols-3 gap-8 pt-10 text-xs text-center">
            <div className="border-t border-gray-500 pt-1">Prepared By ({po.submittedBy || 'Store'})</div>
            <div className="border-t border-gray-500 pt-1">Received / QC Checked ({po.receivedBy || '—'})</div>
            <div className="border-t border-gray-500 pt-1">Approved By (Lab Director)</div>
          </div>
        </div>
      </PrintPortal>

      <PurchaseOrderBuilderModal open={editOpen} onClose={() => setEditOpen(false)} po={po} onSaved={() => refetch()} />
      <ReceivePurchaseOrderModal open={receiveOpen} onClose={() => setReceiveOpen(false)} po={po} onDone={refetch} />
      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={async (reason) => {
          await act(() => purchaseOrdersApi.cancel(po.id, reason), t('Purchase order cancelled'));
          setCancelOpen(false);
        }}
        title={t('Cancel this purchase order?')}
        message={t('Already-received stock stays in inventory. Outstanding lines are cancelled.')}
        confirmLabel={t('Cancel PO')}
        tone="danger"
        reason="required"
      />
    </>
  );
}
