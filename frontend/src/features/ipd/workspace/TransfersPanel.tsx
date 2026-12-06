import { FaArrowsTurnToDots, FaArrowRightArrowLeft } from 'react-icons/fa6';
import { useT } from '@/i18n';
import type { IpdAdmission, IpdBedTransfer } from '../types';

export interface TransfersPanelProps {
  admission: IpdAdmission;
  transfers: IpdBedTransfer[];
  onTransfer: () => void;
}

/** TAB 6: the bed and ward transfer audit trail. */
export function TransfersPanel({ admission, transfers, onTransfer }: TransfersPanelProps) {
  const t = useT();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-foreground">{t('Bed & Ward Transfer Audit Trail')}</h3>
          <p className="text-xs text-muted-foreground">
            {t('Complete chronological movement history across hospital wards and beds')}
          </p>
        </div>
        {admission.status === 'ADMITTED' && (
          <button
            onClick={onTransfer}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            <FaArrowRightArrowLeft />
            {t('Transfer Bed Now')}
          </button>
        )}
      </div>

      {transfers.length === 0 ? (
        <div className="p-12 bg-surface rounded-2xl border border-border text-center text-muted-foreground">
          <FaArrowsTurnToDots className="text-3xl text-border mx-auto mb-2" />
          <p className="font-semibold text-xs">
            {t('Patient has remained in initial bed since admission.')}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {transfers.map((tr) => (
            <div
              key={tr.id}
              className="bg-surface rounded-xl border border-border p-4 shadow-xs flex flex-wrap items-center justify-between gap-4 text-xs"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 font-bold text-foreground">
                  <span className="px-2 py-0.5 rounded bg-surface-muted">
                    {tr.fromWardName} • {tr.fromBedNumber}
                  </span>
                  <span className="text-teal-600">→</span>
                  <span className="px-2 py-0.5 rounded bg-teal-500/15 text-teal-700 dark:text-teal-300">
                    {tr.toWardName} • {tr.toBedNumber}
                  </span>
                </div>
                <p className="text-muted-foreground">
                  {t('Reason:')} <strong className="text-foreground">{tr.transferReason}</strong>
                </p>
              </div>
              <div className="text-right text-[11px] text-muted-foreground">
                <div className="font-mono">{new Date(tr.transferredAt).toLocaleString()}</div>
                <div>{t('Authorized by:')} <strong className="text-foreground">{tr.transferredBy}</strong></div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
