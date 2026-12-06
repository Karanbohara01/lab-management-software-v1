import { useNavigate } from 'react-router-dom';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { PrintLetterhead } from '@/components/print';
import { useT } from '@/i18n';
import { formatMoney } from '@/lib/money';
import { ArrowRight } from 'lucide-react';
import {
  FlatPrinterReceiptIcon,
  FlatTokenTicketIcon,
  FlatTriageVitalsIcon,
} from './OpdFlatIcons';
import { opdPriorityLabel, opdVisitTypeLabel } from './OpdUi';
import type { OpdVisit } from './types';

/**
 * The slip handed to the patient at the desk. The clinic block is the shared compact letterhead,
 * read from the signed-in clinic's branding — never a typed-in clinic name.
 */
function TokenSlipBody({ visit }: { visit: OpdVisit }) {
  const t = useT();
  const due = Math.max(0, (visit.netFee || 0) - (visit.paidAmount || 0));
  return (
    <div className="mx-auto max-w-[380px] rounded-xl border border-slate-300 bg-white p-5 text-slate-900 shadow-sm print:max-w-none print:border-0 print:shadow-none">
      <PrintLetterhead variant="compact" />
      <div className="pt-2 text-center">
        <p className="inline-block rounded bg-slate-900 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-white">
          {t('OPD Consultation Token & Receipt')}
        </p>
      </div>

      <div className="my-4 rounded-xl border-2 border-dashed border-slate-400 bg-slate-50 py-3 text-center">
        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">{t('Queue Token Number')}</p>
        <p className="mt-0.5 text-4xl font-black tracking-tight text-slate-900 tabular-nums">{visit.tokenDisplay}</p>
        <p className="mt-1 text-xs font-semibold text-slate-700">
          {visit.departmentName || t('General Medicine')} · {visit.roomNumber || 'OPD-101'}
        </p>
      </div>

      <dl className="space-y-1.5 text-xs border-b border-slate-200 pb-3">
        <div className="flex justify-between gap-2">
          <dt className="text-slate-500">{t('Visit No:')}</dt>
          <dd className="font-mono font-semibold text-slate-900">{visit.visitNumber}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-slate-500">{t('Patient:')}</dt>
          <dd className="font-bold text-slate-900 text-right">{visit.patientName}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-slate-500">{t('MRN / Age:')}</dt>
          <dd className="font-medium text-slate-800">
            {visit.patientMrn || t('WALK-IN')}
            {visit.patientAgeGender ? ` · ${visit.patientAgeGender}` : ''}
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-slate-500">{t('Consultant:')}</dt>
          <dd className="font-semibold text-slate-900 text-right">{visit.doctorName}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-slate-500">{t('Visit Type / Priority:')}</dt>
          <dd className="font-medium text-slate-800">
            {t(opdVisitTypeLabel(visit.visitType))} · {t(opdPriorityLabel(visit.triagePriority))}
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-slate-500">{t('Checked In:')}</dt>
          <dd className="text-slate-700">{new Date(visit.checkedInAt).toLocaleString()}</dd>
        </div>
      </dl>

      <div className="mt-3 space-y-1 text-xs border-b border-slate-200 pb-3">
        <div className="flex justify-between">
          <span className="text-slate-500">{t('Consultation Fee')}</span>
          <span className="font-medium tabular-nums">{formatMoney(visit.consultationFee)}</span>
        </div>
        {visit.discountAmount > 0 && (
          <div className="flex justify-between text-slate-600">
            <span>{t('Discount')}</span>
            <span className="tabular-nums">- {formatMoney(visit.discountAmount)}</span>
          </div>
        )}
        <div className="flex justify-between font-bold text-slate-900">
          <span>{t('Net Payable')}</span>
          <span className="tabular-nums">{formatMoney(visit.netFee)}</span>
        </div>
        <div className="flex justify-between text-emerald-700 font-semibold">
          <span>{t('Paid ({method})', { method: visit.paymentMethod || t('N/A') })}</span>
          <span className="tabular-nums">{formatMoney(visit.paidAmount)}</span>
        </div>
        {due > 0 && (
          <div className="flex justify-between text-rose-700 font-bold">
            <span>{t('Balance Due')}</span>
            <span className="tabular-nums">{formatMoney(due)}</span>
          </div>
        )}
      </div>

      <p className="mt-3 text-center text-[10px] text-slate-500">
        {t('Flow: Registration → Nursing Triage → {room} · {doctor}', {
          room: visit.roomNumber || t('OPD Room'),
          doctor: visit.doctorName,
        })}
      </p>
    </div>
  );
}

export function OpdTokenSlipPrint({
  visit,
  open,
  onClose,
}: {
  visit: OpdVisit | null;
  open: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const navigate = useNavigate();
  if (!visit) return null;

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={t('OPD Token Slip & Receipt')}
        size="md"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            <Button
              variant="secondary"
              onClick={() => {
                onClose();
                navigate(`/app/opd/triage?visitId=${visit.id}`);
              }}
              className="gap-1.5"
            >
              <FlatTriageVitalsIcon className="h-4 w-4" />
              {t('Next Step: Nursing Triage')}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={onClose}>{t('Close')}</Button>
              <Button onClick={() => window.print()} className="gap-1.5">
                <FlatPrinterReceiptIcon className="h-4 w-4" />
                {t('Print Token Slip')}
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-lg bg-surface-muted px-3 py-2 text-xs text-muted">
            <FlatTokenTicketIcon className="h-5 w-5 shrink-0" />
            <span>{t('Preview ready — print slip or advance patient directly to Nursing Triage.')}</span>
          </div>
          <TokenSlipBody visit={visit} />
        </div>
      </Modal>

      {open && (
        <PrintPortal>
          <div className="p-4">
            <TokenSlipBody visit={visit} />
          </div>
        </PrintPortal>
      )}
    </>
  );
}
