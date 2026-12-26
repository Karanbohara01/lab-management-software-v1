import { useEffect, useState } from 'react';
import { ExternalLink, FlaskConical, Plus, RefreshCw, ScanLine } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';
import { ordersApi } from '@/features/orders/api';
import type { OrderListItem } from '@/features/orders/types';
import { radiologyApi } from '@/features/radiology/api';
import type { RadiologyOrder } from '@/features/radiology/types';

export interface DiagnosticsPanelProps {
  patientId?: number | null;
  onOrderLab: (patientId: number) => void;
  onOrderImaging: (patientId: number) => void;
  onOpenLabOrder: (orderId: number) => void;
  onOpenRadiology: () => void;
}

/**
 * Inline Diagnostics (Lab & Radiology) tab inside the Inpatient Workstation.
 * Lets rounding clinicians review active & reported Lab/Radiology orders without leaving the chart.
 */
export function DiagnosticsPanel({
  patientId,
  onOrderLab,
  onOrderImaging,
  onOpenLabOrder,
  onOpenRadiology,
}: DiagnosticsPanelProps) {
  const t = useT();
  const [labOrders, setLabOrders] = useState<OrderListItem[]>([]);
  const [radOrders, setRadOrders] = useState<RadiologyOrder[]>([]);
  const [loading, setLoading] = useState(false);

  const loadDiagnostics = async () => {
    if (!patientId) return;
    setLoading(true);
    try {
      const [labs, rads] = await Promise.all([
        ordersApi.list({ patientId, size: 25 }).then((r) => r.content || []).catch(() => [] as OrderListItem[]),
        radiologyApi.orders.byPatient(patientId).catch(() => [] as RadiologyOrder[]),
      ]);
      setLabOrders(labs);
      setRadOrders(rads);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDiagnostics();
  }, [patientId]);

  if (!patientId) {
    return (
      <div className="p-12 bg-surface rounded-xl border border-border text-center text-xs text-muted-foreground">
        {t('This admission is not linked to a registered patient record yet.')}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{t('Inline Lab & Radiology Orders')}</h3>
          <p className="text-xs text-muted-foreground">
            {t('Review pathology and imaging orders during ward rounds, or place new orders billed to the IPD folio')}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => void loadDiagnostics()}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-border bg-surface hover:bg-surface-muted text-xs font-medium text-foreground cursor-pointer transition-colors"
          >
            <RefreshCw className={cn('h-3.5 w-3.5 text-muted-foreground', loading && 'animate-spin')} />
            {t('Refresh')}
          </button>
          <button
            type="button"
            onClick={() => onOrderLab(patientId)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold cursor-pointer transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('Order Lab')}
          </button>
          <button
            type="button"
            onClick={() => onOrderImaging(patientId)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border bg-surface hover:bg-surface-muted text-foreground text-xs font-semibold cursor-pointer transition-colors"
          >
            <Plus className="h-3.5 w-3.5 text-primary" />
            {t('Order Imaging')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Pathology / Laboratory Orders */}
        <section className="rounded-xl border border-border bg-surface overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-surface-muted/40 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-primary" />
              <h4 className="text-xs font-semibold text-foreground">{t('Pathology / Lab Orders')}</h4>
            </div>
            <span className="text-[11px] text-muted-foreground tabular-nums">{labOrders.length}</span>
          </div>

          {loading ? (
            <div className="p-4 space-y-2.5">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-14 rounded-lg bg-surface-muted/60 animate-pulse" />
              ))}
            </div>
          ) : labOrders.length === 0 ? (
            <div className="p-10 text-center text-xs text-muted-foreground">
              {t('No laboratory orders recorded for this patient.')}
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {labOrders.map((ord) => (
                <div
                  key={ord.id}
                  onClick={() => onOpenLabOrder(ord.id)}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-surface-muted/40 transition-colors cursor-pointer text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-foreground">{ord.orderNumber}</span>
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-full text-[10px] font-semibold',
                          ord.status === 'CONFIRMED'
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : ord.status === 'CANCELLED'
                            ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                            : 'bg-surface-muted border border-border text-muted-foreground',
                        )}
                      >
                        {ord.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                      {new Date(ord.orderedAt).toLocaleString()} · {ord.itemCount} {t('test(s)')}
                    </p>
                  </div>
                  <ExternalLink className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Radiology / Imaging Orders */}
        <section className="rounded-xl border border-border bg-surface overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-surface-muted/40 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ScanLine className="h-4 w-4 text-primary" />
              <h4 className="text-xs font-semibold text-foreground">{t('Radiology / Imaging Orders')}</h4>
            </div>
            <span className="text-[11px] text-muted-foreground tabular-nums">{radOrders.length}</span>
          </div>

          {loading ? (
            <div className="p-4 space-y-2.5">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-14 rounded-lg bg-surface-muted/60 animate-pulse" />
              ))}
            </div>
          ) : radOrders.length === 0 ? (
            <div className="p-10 text-center text-xs text-muted-foreground">
              {t('No radiology imaging orders recorded for this patient.')}
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {radOrders.map((rad) => (
                <div
                  key={rad.id}
                  onClick={onOpenRadiology}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-surface-muted/40 transition-colors cursor-pointer text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-foreground truncate">
                        {rad.items.length > 0
                          ? rad.items.map((item) => item.procedureName).join(', ')
                          : rad.orderNumber}
                      </span>
                      {rad.items[0]?.modalityCode && (
                        <span className="px-1.5 py-0.5 rounded bg-surface-muted border border-border text-[10px] font-mono text-muted-foreground">
                          {rad.items[0].modalityCode}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                      {rad.orderNumber} · {rad.status.replace(/_/g, ' ')}
                      {rad.createdAt ? ` · ${new Date(rad.createdAt).toLocaleDateString()}` : ''}
                    </p>
                  </div>
                  <ExternalLink className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
