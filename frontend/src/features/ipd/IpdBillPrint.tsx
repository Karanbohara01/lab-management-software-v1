import { useEffect } from 'react';
import { TaxDocumentFrame, type TaxDocumentMeta, type TaxDocumentTotal } from '@/components/print';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { useT } from '@/i18n';
import { formatMoney } from '@/lib/money';
import { amountInWordsNpr } from '@/lib/numberToWords';
import type { IpdAdmission, IpdCharge, IpdDeposit } from './types';

interface IpdBillPrintProps {
  admission: IpdAdmission | null;
  charges: IpdCharge[];
  deposits: IpdDeposit[];
  onClose: () => void;
}

/**
 * The A4 inpatient folio bill — a tax document, so the clinic identity, title band and
 * totals come from the shared {@link TaxDocumentFrame} rather than a bespoke fetch of the
 * laboratory profile (which needs `SETTINGS_READ` and fails for a nurse printing a bill at
 * the bedside).
 */
export function IpdBillPrint({ admission, charges, deposits, onClose }: IpdBillPrintProps) {
  const t = useT();

  useEffect(() => {
    if (!admission) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [admission, onClose]);

  if (!admission) return null;

  const activeCharges = charges.filter((c) => !c.isVoided);
  const gross = admission.runningChargesTotal || 0;
  const discount = admission.discountAmount || 0;
  const netBillable = Math.max(0, gross - discount);
  const totalPaid = admission.totalDepositsPaid ?? admission.initialDepositAmount ?? 0;
  const balance = netBillable - totalPaid;
  const isSettled = admission.billingStatus === 'SETTLED' || balance <= 0;

  const meta: TaxDocumentMeta[] = [
    { label: t('Admission No. / MRN'), value: `${admission.admissionNumber} / ${admission.patientMrn || t('N/A')}` },
    { label: t('Ward & Bed'), value: `${admission.wardName} — ${admission.bedNumber}` },
    { label: t('Stay / Consultant'), value: t('{days} Days • {doctor}', { days: admission.losDays, doctor: admission.attendingDoctorName }) },
    { label: t('Bill Date'), value: new Date().toLocaleString() },
  ];

  const totals: TaxDocumentTotal[] = [{ label: t('Gross Hospital Charges'), value: formatMoney(gross) }];
  if (discount > 0) {
    totals.push({
      label: admission.discountReason ? t('Less: Discount ({reason})', { reason: admission.discountReason }) : t('Less: Discount'),
      value: `- ${formatMoney(discount)}`,
    });
  }
  totals.push({ label: t('Net Billable Amount'), value: formatMoney(netBillable) });
  totals.push({ label: t('Less: Total Payments / Deposits'), value: `- ${formatMoney(totalPaid)}` });
  totals.push({
    label: balance > 0 ? t('Balance Payable') : balance < 0 ? t('Refundable Credit') : t('Balance Due'),
    value: formatMoney(Math.abs(balance)),
    emphasis: true,
  });

  const billDocument = (
    <TaxDocumentFrame
      title={admission.finalBillNumber ? t('Final IPD Bill') : t('Interim IPD Bill')}
      subtitle={admission.finalBillNumber || undefined}
      meta={meta}
      buyer={{ name: admission.patientName, phone: admission.patientPhone }}
      totals={totals}
      amountInWords={amountInWordsNpr(netBillable)}
      footerNote={
        isSettled ? (
          <p className="rounded border border-emerald-300 bg-emerald-50 py-1.5 text-center font-bold uppercase tracking-wider text-emerald-700">
            {t('Paid in Full / Settled')}
          </p>
        ) : undefined
      }
      signatures={[
        t('Patient / Attendant Signature'),
        t('Billing Officer ({name})', { name: admission.settledBy || t('Accounts Desk') }),
        t('Authorized Signatory'),
      ]}
    >
      <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[hsl(var(--brand-900))]">
        {t('Itemized Hospital Services & Charges')}
      </h4>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-[hsl(var(--brand-700))] text-white">
            <th className="rounded-l py-1.5 pl-2 text-left">#</th>
            <th className="py-1.5 text-left">{t('Date')}</th>
            <th className="py-1.5 text-left">{t('Category')}</th>
            <th className="py-1.5 text-left">{t('Description')}</th>
            <th className="py-1.5 text-center">{t('Qty')}</th>
            <th className="py-1.5 text-right">{t('Rate')}</th>
            <th className="rounded-r py-1.5 pr-2 text-right">{t('Amount')}</th>
          </tr>
        </thead>
        <tbody>
          {activeCharges.map((c, idx) => (
            <tr key={c.id} className="border-b border-gray-200 even:bg-gray-50/70">
              <td className="py-1.5 pl-2 text-gray-500">{idx + 1}</td>
              <td className="py-1.5 whitespace-nowrap">{new Date(c.chargeDate).toLocaleDateString()}</td>
              <td className="py-1.5 font-semibold">{c.chargeType.replace(/_/g, ' ')}</td>
              <td className="py-1.5">{c.description}</td>
              <td className="py-1.5 text-center">{c.quantity}</td>
              <td className="py-1.5 text-right">{c.unitPrice.toLocaleString()}</td>
              <td className="py-1.5 pr-2 text-right font-bold">{c.totalAmount.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h4 className="mb-2 mt-4 text-[11px] font-bold uppercase tracking-wider text-gray-700">
        {t('Advance Deposits & Payments Received')}
      </h4>
      {deposits.length === 0 ? (
        <p className="text-[11px] italic text-gray-500">{t('No payments recorded yet.')}</p>
      ) : (
        <table className="w-full min-w-[320px] border-collapse border border-gray-200 text-left text-[11px]">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50 font-bold uppercase text-gray-600">
              <th className="px-2 py-1.5">{t('Receipt #')}</th>
              <th className="px-2 py-1.5">{t('Method')}</th>
              <th className="px-2 py-1.5">{t('Date')}</th>
              <th className="px-2 py-1.5 text-right">{t('Amount')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {deposits.map((d) => (
              <tr key={d.id}>
                <td className="px-2 py-1.5 font-bold">{d.receiptNumber}</td>
                <td className="px-2 py-1.5">{d.paymentMethod}</td>
                <td className="px-2 py-1.5">{new Date(d.receivedAt).toLocaleDateString()}</td>
                <td className="px-2 py-1.5 text-right font-bold">{formatMoney(d.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </TaxDocumentFrame>
  );

  return (
    <>
      <div
        data-print-hide
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4"
        onClick={onClose}
      >
        <div
          className="bg-surface text-foreground rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-border overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-border bg-surface">
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-foreground truncate">
                {admission.finalBillNumber ? t('Official IPD Final Tax Bill / Receipt') : t('IPD Interim Itemized Bill')}
              </h3>
              <p className="text-xs text-muted-foreground hidden sm:block">
                {t('A4 Hospital Itemized Statement & Payment Summary')}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => window.print()}
                className="px-3.5 sm:px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
              >
                {t('Print Bill')}
              </button>
              <button
                onClick={onClose}
                className="px-3 py-2 bg-surface-muted hover:bg-surface-muted/80 text-foreground text-xs font-medium rounded-lg cursor-pointer"
              >
                {t('Close')}
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-surface-muted/40">
            <div className="rounded-xl border border-border shadow-xs">{billDocument}</div>
          </div>
        </div>
      </div>

      <PrintPortal>
        <div id="ipd-bill-print" className="max-w-[210mm] mx-auto">
          {billDocument}
        </div>
      </PrintPortal>
    </>
  );
}
