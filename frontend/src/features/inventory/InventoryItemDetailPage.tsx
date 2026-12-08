import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  FlaskConical,
  Minus,
  PackagePlus,
  Pencil,
  Printer,
  ShieldCheck,
  SlidersHorizontal,
  ThermometerSnowflake,
  Trash2,
} from 'lucide-react';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useBackTarget } from '@/lib/navigation';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { formatDate } from '@/features/patients/format';
import { LOCALE_TAG, getLocale, useT } from '@/i18n';
import { inventoryApi } from './api';
import {
  AdjustBatchModal,
  IssueStockModal,
  ItemFormModal,
  OpenVialModal,
  ReagentStickerPrint,
  ReceiveStockModal,
  VerifyLotQcModal,
} from './InventoryModals';
import {
  CATEGORY_LABEL,
  STOCK_STATUS_LABEL,
  STOCK_STATUS_TONE,
  STORAGE_LABEL,
  type InventoryBatch,
} from './types';

const TRANSACTION_TYPE_LABEL: Record<string, string> = {
  RECEIPT: 'Receipt',
  ISSUE: 'Issue',
  ADJUSTMENT: 'Adjustment',
  WASTAGE: 'Wastage',
  RETURN: 'Return',
};

export function InventoryItemDetailPage() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const { back } = useBackTarget();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.INVENTORY_WRITE);

  const [editOpen, setEditOpen] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [issueOpen, setIssueOpen] = useState(false);
  const [discard, setDiscard] = useState<InventoryBatch | null>(null);
  const [adjusting, setAdjusting] = useState<InventoryBatch | null>(null);
  const [verifying, setVerifying] = useState<InventoryBatch | null>(null);
  const [opening, setOpening] = useState<InventoryBatch | null>(null);
  const [printingSticker, setPrintingSticker] = useState<InventoryBatch | null>(null);

  const { data: item, loading, error, refetch } = useQuery(() => inventoryApi.get(Number(id)), [id]);
  const txns = useQuery(() => inventoryApi.transactions(Number(id)), [id]);

  useEffect(() => {
    if (!printingSticker) return;
    const timer = window.setTimeout(() => {
      window.print();
      setPrintingSticker(null);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [printingSticker]);

  if (loading && !item) return <LoadingState label={t('Loading item…')} />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (!item) return null;

  const refreshAll = () => {
    refetch();
    txns.refetch();
  };

  const doDiscard = async (reason: string) => {
    if (!discard) return;
    try {
      await inventoryApi.discardBatch(discard.id, reason);
      toast.success('Batch written off as wastage & posted to Accounting GL');
      refreshAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to discard'));
      throw err;
    }
  };

  return (
    <>
      <SectionWorkspaceHeader
        section="operations"
        active="inventory"
        back={back}
        title={item.name}
        description={`${item.code} · ${t(CATEGORY_LABEL[item.category])}${item.manufacturer ? ` · ${item.manufacturer}` : ''}${item.departmentName ? ` · ${item.departmentName}` : ''} · ${STORAGE_LABEL[item.storageCondition]}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={STOCK_STATUS_TONE[item.status]}>{t(STOCK_STATUS_LABEL[item.status])}</Badge>
            {item.requiresLotQc && <Badge tone="info">ISO Lot QC Gate</Badge>}
            {canWrite && (
              <>
                <Button variant="secondary" onClick={() => setEditOpen(true)}>
                  <Pencil className="h-4 w-4" aria-hidden />
                  {t('Edit')}
                </Button>
                <Button variant="secondary" onClick={() => setIssueOpen(true)} disabled={item.quantityOnHand <= 0}>
                  <Minus className="h-4 w-4" aria-hidden />
                  {t('Issue')}
                </Button>
                <Button onClick={() => setReceiveOpen(true)}>
                  <PackagePlus className="h-4 w-4" aria-hidden />
                  {t('Receive')}
                </Button>
              </>
            )}
          </div>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Usable Stock" value={`${item.quantityOnHand} ${item.unit}`} tone="emerald" />
        <Stat label="Quarantined (QC)" value={`${item.quarantinedQuantity} ${item.unit}`} tone={item.quarantinedQuantity > 0 ? 'amber' : undefined} />
        <Stat label="Expired (Blocked)" value={`${item.expiredQuantity} ${item.unit}`} tone={item.expiredQuantity > 0 ? 'rose' : undefined} />
        <Stat label="Usable Value" value={formatMoney(item.stockValuation)} />
        <Stat label="Min / Reorder" value={`${item.minimumStock} / ${item.reorderQuantity || 'Auto'}`} />
        <Stat label="Open Stability" value={item.openStabilityDays ? `${item.openStabilityDays} days` : 'Mfr. Expiry'} />
      </div>

      {(item.catalogNumber || item.analyzerName || item.preferredSupplierName) && (
        <div className="mb-4 flex flex-wrap items-center gap-4 rounded-lg border border-border bg-surface-muted/30 px-4 py-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1 text-foreground font-medium">
            <ThermometerSnowflake className="h-3.5 w-3.5 text-sky-500" /> {STORAGE_LABEL[item.storageCondition]}
          </span>
          {item.catalogNumber && <span>Cat #: <strong className="text-foreground font-mono">{item.catalogNumber}</strong></span>}
          {item.analyzerName && <span>Analyzer: <strong className="text-foreground">{item.analyzerName}</strong></span>}
          {item.preferredSupplierName && <span>Preferred Supplier: <strong className="text-foreground">{item.preferredSupplierName}</strong></span>}
          {item.latestUnitCost > 0 && <span>Latest Unit Cost: <strong className="text-foreground">{formatMoney(item.latestUnitCost)}</strong></span>}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="min-w-0 lg:col-span-3">
          <CardHeader title={`Lots & Batches (${item.batches.length})`} description="Sorted by effective expiry (open-vial stability overrides manufacturer expiry)" />
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-left uppercase text-muted bg-surface-muted/40">
                  <th className="px-4 py-2">Batch / Location</th>
                  <th className="px-3 py-2">QC Status</th>
                  <th className="px-3 py-2">Effective Expiry</th>
                  <th className="px-3 py-2 text-right">Remaining / Value</th>
                  <th className="px-4 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {item.batches.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-muted">
                      {t('No batches — receive stock to add one.')}
                    </td>
                  </tr>
                ) : (
                  item.batches.map((b) => (
                    <tr key={b.id} className="border-b border-border last:border-0 hover:bg-surface-muted/20">
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-foreground">{b.batchNumber}</div>
                        <div className="text-[11px] text-muted">
                          {b.supplierName || 'Direct'}{b.storageLocation ? ` · ${b.storageLocation}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge
                          tone={
                            b.qcStatus === 'RELEASED'
                              ? 'success'
                              : b.qcStatus === 'QUARANTINE'
                                ? 'warning'
                                : 'danger'
                          }
                        >
                          {b.qcStatus}
                        </Badge>
                        {b.qcVerifiedBy && (
                          <div className="text-[10px] text-muted mt-0.5">by {b.qcVerifiedBy}</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {b.effectiveExpiryDate ? (
                          <span className={b.expired ? 'font-bold text-critical' : b.expiringSoon ? 'font-semibold text-warning' : 'text-foreground'}>
                            {formatDate(b.effectiveExpiryDate)}
                          </span>
                        ) : (
                          '—'
                        )}
                        {b.openedDate && (
                          <div className="text-[10px] text-indigo-600 dark:text-indigo-400">
                            Opened {formatDate(b.openedDate)}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        <div className="font-semibold text-foreground">{b.remainingQuantity} {item.unit}</div>
                        {b.remainingValue > 0 && (
                          <div className="text-[10px] text-muted">{formatMoney(b.remainingValue)}</div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                        <button
                          onClick={() => setPrintingSticker(b)}
                          className="p-1 text-muted hover:text-primary"
                          title="Print 50x30mm Reagent Lot Sticker"
                        >
                          <Printer className="h-3.5 w-3.5 inline" />
                        </button>
                        {canWrite && b.remainingQuantity > 0 && (
                          <>
                            {b.qcStatus === 'QUARANTINE' && (
                              <button
                                onClick={() => setVerifying(b)}
                                className="p-1 text-amber-600 hover:text-emerald-600"
                                title="Verify Lot QC (Release / Reject)"
                              >
                                <ShieldCheck className="h-3.5 w-3.5 inline" />
                              </button>
                            )}
                            {!b.openedDate && !b.expired && (
                              <button
                                onClick={() => setOpening(b)}
                                className="p-1 text-muted hover:text-indigo-600"
                                title="Mark Vial Opened (Start Open-Vial Stability Timer)"
                              >
                                <FlaskConical className="h-3.5 w-3.5 inline" />
                              </button>
                            )}
                            <button
                              onClick={() => setAdjusting(b)}
                              className="p-1 text-muted hover:text-primary"
                              title="Adjust Batch Quantity"
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5 inline" />
                            </button>
                            <button
                              onClick={() => setDiscard(b)}
                              className="p-1 text-muted hover:text-danger"
                              title="Discard Batch as Wastage"
                            >
                              <Trash2 className="h-3.5 w-3.5 inline" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title={t('Stock movements')} description="Immutable audit trail with COGS valuation" />
          <div className="max-h-[460px] overflow-y-auto">
            {txns.loading ? (
              <LoadingState />
            ) : !txns.data || txns.data.content.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted">{t('No movements yet.')}</p>
            ) : (
              <ul className="divide-y divide-border text-xs">
                {txns.data.content.map((txn) => (
                  <li key={txn.id} className="flex items-start justify-between gap-2 px-4 py-2.5">
                    <div className="min-w-0">
                      <span className="font-semibold text-foreground">{t(TRANSACTION_TYPE_LABEL[txn.type] ?? txn.type)}</span>
                      {txn.batchNumber && <span className="ml-1 font-mono text-muted">· {txn.batchNumber}</span>}
                      {txn.reason && <p className="text-muted truncate">{txn.reason}</p>}
                      <p className="text-[11px] text-muted">
                        {new Date(txn.occurredAt).toLocaleString(LOCALE_TAG[getLocale()])} · {txn.performedBy}
                      </p>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <span className={`font-semibold ${txn.quantity < 0 ? 'text-danger' : 'text-success'}`}>
                        {txn.quantity > 0 ? '+' : ''}
                        {txn.quantity}
                      </span>
                      <p className="text-[11px] text-muted">bal {txn.balanceAfter}</p>
                      {txn.totalCost != null && txn.totalCost > 0 && (
                        <p className="text-[10px] text-muted">{formatMoney(txn.totalCost)}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      <ItemFormModal open={editOpen} onClose={() => setEditOpen(false)} item={item} onSaved={refreshAll} />
      <ReceiveStockModal open={receiveOpen} onClose={() => setReceiveOpen(false)} item={item} onDone={refreshAll} />
      <IssueStockModal open={issueOpen} onClose={() => setIssueOpen(false)} item={item} onDone={refreshAll} />
      <AdjustBatchModal batch={adjusting} unit={item.unit} onClose={() => setAdjusting(null)} onDone={refreshAll} />
      <VerifyLotQcModal
        batchId={verifying?.id ?? null}
        batchNumber={verifying?.batchNumber ?? ''}
        itemName={item.name}
        onClose={() => setVerifying(null)}
        onDone={refreshAll}
      />
      <OpenVialModal
        batchId={opening?.id ?? null}
        batchNumber={opening?.batchNumber ?? ''}
        defaultStabilityDays={item.openStabilityDays}
        onClose={() => setOpening(null)}
        onDone={refreshAll}
      />
      {printingSticker && <ReagentStickerPrint item={item} batch={printingSticker} />}

      <ConfirmDialog
        open={!!discard}
        onClose={() => setDiscard(null)}
        onConfirm={doDiscard}
        title={t('Discard batch {batch}?', { batch: discard?.batchNumber ?? '' })}
        message="The full remaining quantity is written off as wastage and posted to Accounting GL (DR 5020 / CR 1200). This cannot be undone."
        confirmLabel={t('Discard batch')}
        tone="danger"
        reason="required"
      />
    </>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'emerald' | 'amber' | 'rose' }) {
  const color =
    tone === 'emerald'
      ? 'text-emerald-600 dark:text-emerald-400'
      : tone === 'amber'
        ? 'text-amber-600 dark:text-amber-400'
        : tone === 'rose'
          ? 'text-rose-600 dark:text-rose-400'
          : 'text-foreground';
  return (
    <div className="card px-3.5 py-3">
      <p className="text-[11px] text-muted">{label}</p>
      <p className={`mt-0.5 text-base font-bold tabular-nums ${color}`}>{value}</p>
    </div>
  );
}
