import { ArrowRight, ArrowRightLeft, BedDouble } from 'lucide-react';
import { useT } from '@/i18n';
import type { IpdAdmission, IpdBedTransfer } from '../types';

export interface TransfersPanelProps {
  admission: IpdAdmission;
  transfers: IpdBedTransfer[];
  onTransfer: () => void;
}

/** TAB 6: Chronological bed & ward journey timeline. */
export function TransfersPanel({ admission, transfers, onTransfer }: TransfersPanelProps) {
  const t = useT();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{t('Bed & Ward Transfer Audit Trail')}</h3>
          <p className="text-xs text-muted-foreground">
            {t('Complete chronological movement history across hospital wards and beds')}
          </p>
        </div>
        {admission.status === 'ADMITTED' && (
          <button
            type="button"
            onClick={onTransfer}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-xs cursor-pointer transition-colors"
          >
            <ArrowRightLeft className="h-3.5 w-3.5" />
            {t('Transfer Bed')}
          </button>
        )}
      </div>

      {transfers.length === 0 ? (
        <div className="p-12 bg-surface rounded-xl border border-border text-center text-muted-foreground">
          <BedDouble className="h-7 w-7 text-muted-foreground/40 mx-auto mb-2" />
          <p className="font-semibold text-xs text-foreground">
            {t('Patient has remained in initial bed since admission.')}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1">
            {admission.wardName} · {admission.bedNumber}
          </p>
        </div>
      ) : (
        <div className="relative pl-5 space-y-3 before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-border">
          {transfers.map((tr) => (
            <div
              key={tr.id}
              className="relative bg-surface rounded-xl border border-border p-4 flex flex-wrap items-center justify-between gap-4 text-xs"
            >
              <span
                className="absolute -left-[18px] top-5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-primary"
                aria-hidden
              />
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap font-semibold text-foreground">
                  <span className="px-2 py-0.5 rounded-md border border-border bg-surface-muted/60">
                    {tr.fromWardName} · {tr.fromBedNumber}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="px-2 py-0.5 rounded-md border border-primary/25 bg-primary/8 text-primary">
                    {tr.toWardName} · {tr.toBedNumber}
                  </span>
                </div>
                <p className="text-muted-foreground">
                  {t('Reason')}: <span className="font-medium text-foreground">{tr.transferReason}</span>
                </p>
              </div>
              <div className="text-right text-[11px] text-muted-foreground tabular-nums">
                <div className="font-mono">{new Date(tr.transferredAt).toLocaleString()}</div>
                <div>
                  {t('Authorized by')}: <strong className="text-foreground">{tr.transferredBy}</strong>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
