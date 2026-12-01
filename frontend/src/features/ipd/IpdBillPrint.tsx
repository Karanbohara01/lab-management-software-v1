import { useEffect, useState } from 'react';
import { FaHospital, FaCircleCheck } from 'react-icons/fa6';
import { settingsApi, type LaboratoryProfile } from '@/features/settings/api';
import type { IpdAdmission, IpdCharge, IpdDeposit } from './types';

interface IpdBillPrintProps {
  admission: IpdAdmission | null;
  charges: IpdCharge[];
  deposits: IpdDeposit[];
  onClose: () => void;
}

export function IpdBillPrint({ admission, charges, deposits, onClose }: IpdBillPrintProps) {
  const [profile, setProfile] = useState<LaboratoryProfile | null>(null);

  useEffect(() => {
    settingsApi
      .getLaboratory()
      .then(setProfile)
      .catch(() => undefined);
  }, []);

  if (!admission) return null;

  const activeCharges = charges.filter((c) => !c.isVoided);
  const gross = admission.runningChargesTotal || 0;
  const discount = admission.discountAmount || 0;
  const netBillable = Math.max(0, gross - discount);
  const totalPaid = admission.totalDepositsPaid ?? admission.initialDepositAmount ?? 0;
  const balance = netBillable - totalPaid;
  const isSettled = admission.billingStatus === 'SETTLED' || balance <= 0;

  const hospitalName = profile?.name || 'HOSPITAL & CLINICAL CENTER';
  const addressParts = [profile?.addressLine, profile?.city].filter(Boolean).join(', ');
  const contactParts = [
    profile?.phone ? `Tel: ${profile.phone}` : null,
    profile?.email ? `Email: ${profile.email}` : null,
    profile?.panNumber ? `PAN: ${profile.panNumber}` : null,
  ]
    .filter(Boolean)
    .join(' • ');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-surface text-foreground rounded-2xl max-w-4xl w-full p-6 shadow-2xl border border-border my-8">
        <div className="flex items-center justify-between pb-4 border-b border-border" data-print-hide>
          <div>
            <h3 className="text-base font-bold text-foreground">
              {admission.finalBillNumber ? 'Official IPD Final Tax Bill / Receipt' : 'IPD Interim Itemized Bill'}
            </h3>
            <p className="text-xs text-muted-foreground">A4 Hospital Itemized Statement &amp; Payment Summary</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
            >
              Print Bill
            </button>
            <button
              onClick={onClose}
              className="px-3 py-2 bg-surface-muted hover:bg-surface-muted/80 text-foreground text-xs font-medium rounded-lg cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet */}
        <div
          id="ipd-bill-print"
          className="bg-white p-8 mt-4 rounded-xl border border-neutral-200 text-neutral-900 text-xs leading-relaxed"
          style={{ minHeight: '1000px' }}
        >
          {/* Hospital Header */}
          <div className="border-b-2 border-teal-700 pb-4 mb-5 flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              {profile?.logoDataUri ? (
                <img
                  src={profile.logoDataUri}
                  alt={hospitalName}
                  className="w-12 h-12 rounded-xl object-contain border border-neutral-200 bg-white p-1"
                />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-teal-600 text-white flex items-center justify-center text-2xl font-bold">
                  <FaHospital />
                </div>
              )}
              <div>
                <h1 className="text-xl font-black uppercase tracking-wide text-teal-900">{hospitalName}</h1>
                <p className="text-[11px] font-semibold text-neutral-600">Inpatient Billing &amp; Accounts Department</p>
                {(addressParts || contactParts) && (
                  <p className="text-[10px] text-neutral-500">{[addressParts, contactParts].filter(Boolean).join(' • ')}</p>
                )}
              </div>
            </div>
            <div className="text-right shrink-0">
              <span
                className={`inline-block px-3 py-1 font-extrabold text-xs uppercase tracking-wider rounded border ${
                  isSettled
                    ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                    : 'bg-amber-50 border-amber-600 text-amber-900'
                }`}
              >
                {admission.finalBillNumber ? 'FINAL IPD BILL' : 'INTERIM IPD BILL'}
              </span>
              {admission.finalBillNumber && (
                <p className="text-[11px] font-mono font-bold text-neutral-900 mt-1">{admission.finalBillNumber}</p>
              )}
              <p className="text-[10px] text-neutral-500 font-mono">Date: {new Date().toLocaleString()}</p>
            </div>
          </div>

          {/* Patient Details */}
          <div className="bg-neutral-50 border border-neutral-300 rounded-lg p-3.5 mb-5 grid grid-cols-2 md:grid-cols-4 gap-3 text-[11px]">
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">Patient Name</span>
              <span className="font-extrabold text-neutral-950 uppercase">{admission.patientName}</span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">IPD # / MRN</span>
              <span className="font-bold font-mono">
                {admission.admissionNumber} / {admission.patientMrn || 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">Ward &amp; Bed</span>
              <span className="font-bold">
                {admission.wardName} — {admission.bedNumber}
              </span>
            </div>
            <div>
              <span className="text-neutral-500 block text-[9px] uppercase font-bold">Stay / Consultant</span>
              <span className="font-semibold">
                {admission.losDays} Days • {admission.attendingDoctorName}
              </span>
            </div>
          </div>

          {/* Itemized Charges Table */}
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-teal-900 mb-2">
            Itemized Hospital Services &amp; Charges
          </h4>
          <table className="w-full text-left border-collapse border border-neutral-300 text-[11px] mb-6">
            <thead>
              <tr className="bg-neutral-100 border-b border-neutral-300 text-[10px] uppercase font-bold text-neutral-700">
                <th className="py-2 px-3 border-r border-neutral-300">#</th>
                <th className="py-2 px-3 border-r border-neutral-300">Date</th>
                <th className="py-2 px-3 border-r border-neutral-300">Category</th>
                <th className="py-2 px-3 border-r border-neutral-300">Description</th>
                <th className="py-2 px-2 text-center border-r border-neutral-300">Qty</th>
                <th className="py-2 px-3 text-right border-r border-neutral-300">Rate (NPR)</th>
                <th className="py-2 px-3 text-right">Amount (NPR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {activeCharges.map((c, idx) => (
                <tr key={c.id}>
                  <td className="py-2 px-3 border-r border-neutral-200 text-neutral-500">{idx + 1}</td>
                  <td className="py-2 px-3 border-r border-neutral-200 whitespace-nowrap">
                    {new Date(c.chargeDate).toLocaleDateString()}
                  </td>
                  <td className="py-2 px-3 border-r border-neutral-200 font-semibold">
                    {c.chargeType.replace(/_/g, ' ')}
                  </td>
                  <td className="py-2 px-3 border-r border-neutral-200">{c.description}</td>
                  <td className="py-2 px-2 text-center border-r border-neutral-200 font-mono">{c.quantity}</td>
                  <td className="py-2 px-3 text-right border-r border-neutral-200 font-mono">
                    {c.unitPrice.toLocaleString()}
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-bold">{c.totalAmount.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Payment Receipts + Financial Totals Side-by-Side */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <div>
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-700 mb-2">
                Advance Deposits &amp; Payments Received
              </h4>
              {deposits.length === 0 ? (
                <p className="text-[11px] text-neutral-500 italic">No payments recorded yet.</p>
              ) : (
                <table className="w-full text-left border-collapse border border-neutral-200 text-[10px]">
                  <thead>
                    <tr className="bg-neutral-50 border-b border-neutral-200 uppercase font-bold text-neutral-600">
                      <th className="py-1.5 px-2">Receipt #</th>
                      <th className="py-1.5 px-2">Method</th>
                      <th className="py-1.5 px-2">Date</th>
                      <th className="py-1.5 px-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 font-mono">
                    {deposits.map((d) => (
                      <tr key={d.id}>
                        <td className="py-1.5 px-2 font-bold">{d.receiptNumber}</td>
                        <td className="py-1.5 px-2 font-sans">{d.paymentMethod}</td>
                        <td className="py-1.5 px-2 font-sans">{new Date(d.receivedAt).toLocaleDateString()}</td>
                        <td className="py-1.5 px-2 text-right font-bold">NPR {d.amount.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="border-2 border-neutral-800 rounded-xl p-4 bg-neutral-50 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-neutral-600">Gross Hospital Charges:</span>
                <strong className="font-mono">NPR {gross.toLocaleString()}</strong>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-emerald-800">
                  <span>Less: Discount {admission.discountReason ? `(${admission.discountReason})` : ''}:</span>
                  <strong className="font-mono">- NPR {discount.toLocaleString()}</strong>
                </div>
              )}
              <div className="flex justify-between border-t border-neutral-300 pt-1.5 font-bold">
                <span>Net Billable Amount:</span>
                <span className="font-mono">NPR {netBillable.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-emerald-800">
                <span>Less: Total Payments / Deposits:</span>
                <strong className="font-mono">- NPR {totalPaid.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between border-t-2 border-neutral-800 pt-2 text-sm font-black">
                <span>{balance > 0 ? 'Balance Payable:' : balance < 0 ? 'Refundable Credit:' : 'Balance Due:'}</span>
                <span className={`font-mono ${balance > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                  NPR {Math.abs(balance).toLocaleString()}
                </span>
              </div>
              {isSettled && (
                <div className="pt-2 flex items-center justify-center gap-1.5 text-emerald-700 font-black uppercase tracking-wider text-[11px] bg-emerald-100 rounded-lg py-1.5 border border-emerald-300">
                  <FaCircleCheck /> PAID IN FULL / SETTLED
                </div>
              )}
            </div>
          </div>

          {/* Signatures */}
          <div className="pt-10 mt-10 border-t border-neutral-300 grid grid-cols-3 gap-4 text-center text-[10px]">
            <div>
              <div className="h-8 border-b border-neutral-400 mb-1" />
              <p className="font-bold">Patient / Attendant Signature</p>
            </div>
            <div>
              <div className="h-8 border-b border-neutral-400 mb-1" />
              <p className="font-bold">Billing Officer</p>
              <p className="text-neutral-500">{admission.settledBy || 'Accounts Desk'}</p>
            </div>
            <div>
              <div className="h-8 border-b border-neutral-400 mb-1" />
              <p className="font-bold">Authorized Signatory</p>
              <p className="text-neutral-500">{hospitalName}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
