import { PrintPortal } from '@/components/ui/PrintPortal';
import { PrintLetterhead } from '@/components/print/PrintLetterhead';
import { formatMoney } from '@/lib/money';
import type { CommissionEntryRow, CommissionPayoutRow, DoctorCommissionSummary } from './types';
import { PAYMENT_METHOD_LABEL } from './types';

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const ENTRY_TYPE_LABEL: Record<string, string> = {
  EARNED: 'Referral Earned',
  CLAWBACK: 'Invoice Cancel Clawback',
  REFUND_ADJUSTMENT: 'Refund Adjustment',
  MANUAL_BONUS: 'Manual Bonus',
  MANUAL_DEDUCTION: 'Manual Deduction',
};

export function DoctorStatementPrintView({
  summary,
  entries,
  payouts,
  fromDate,
  toDate,
}: {
  summary: DoctorCommissionSummary;
  entries: CommissionEntryRow[];
  payouts: CommissionPayoutRow[];
  fromDate?: string;
  toDate?: string;
}) {
  const periodLabel =
    fromDate || toDate
      ? `${fromDate || 'Beginning'} to ${toDate || 'Present'}`
      : 'All-Time Statement';

  return (
    <PrintPortal>
      <div className="mx-auto max-w-[820px] p-6 text-[11px] leading-snug text-black">
        <PrintLetterhead
          documentTitle="DOCTOR COMMISSION STATEMENT"
          documentSubtitle={`Period: ${periodLabel}`}
        />

        <div className="mt-4 grid grid-cols-2 gap-4 rounded border border-gray-300 p-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Referring Physician</p>
            <p className="text-sm font-bold text-black">{summary.doctorName}</p>
            {summary.specialization && <p className="text-gray-700">{summary.specialization}</p>}
            <p className="mt-1 text-gray-700">
              NMC No: <span className="font-mono font-semibold">{summary.nmcNumber || '—'}</span>
              {' · '}
              IRD PAN: <span className="font-mono font-semibold">{summary.panNumber || 'Not Provided'}</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Settlement & Tax Profile</p>
            <p>
              Default Rate: <strong>{summary.commissionRate != null ? `${summary.commissionRate}%` : 'Rule-based'}</strong>
              {' · '}
              IRD TDS Rate: <strong>{summary.tdsRate}%</strong>
            </p>
            <p className="mt-0.5 text-gray-700">
              Bank: {summary.bankName || '—'} {summary.bankAccountNumber ? `(${summary.bankAccountNumber})` : ''}
            </p>
            <p className="mt-0.5 text-gray-500">Generated: {fmtDateTime(new Date().toISOString())}</p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-5 gap-2 text-center">
          <div className="rounded border border-gray-300 p-2">
            <p className="text-[9px] uppercase text-gray-500">Gross Earned</p>
            <p className="text-xs font-bold">{formatMoney(summary.grossEarned)}</p>
          </div>
          <div className="rounded border border-gray-300 p-2">
            <p className="text-[9px] uppercase text-gray-500">Clawbacks</p>
            <p className="text-xs font-bold text-red-700">-{formatMoney(summary.totalClawbacks)}</p>
          </div>
          <div className="rounded border border-gray-300 p-2">
            <p className="text-[9px] uppercase text-gray-500">Net Earned</p>
            <p className="text-xs font-bold">{formatMoney(summary.totalEarned)}</p>
          </div>
          <div className="rounded border border-gray-300 p-2">
            <p className="text-[9px] uppercase text-gray-500">Paid (Gross / TDS)</p>
            <p className="text-xs font-bold">{formatMoney(summary.totalPaid)}</p>
            <p className="text-[9px] text-gray-600">TDS: {formatMoney(summary.totalTdsWithheld)}</p>
          </div>
          <div className="rounded border-2 border-gray-800 bg-gray-50 p-2">
            <p className="text-[9px] font-bold uppercase text-gray-700">Current Payable</p>
            <p className="text-xs font-bold">{formatMoney(summary.outstanding)}</p>
          </div>
        </div>

        <h3 className="mt-5 mb-1.5 text-xs font-bold uppercase tracking-wide border-b border-gray-400 pb-1">
          1. Referral Commission & Adjustment Ledger ({entries.length} entries)
        </h3>
        <table className="w-full border-collapse text-[10px]">
          <thead>
            <tr className="border-b border-gray-400 bg-gray-100 text-left">
              <th className="px-1.5 py-1">Date</th>
              <th className="px-1.5 py-1">Type</th>
              <th className="px-1.5 py-1">Invoice / Ref</th>
              <th className="px-1.5 py-1">Patient / Narration</th>
              <th className="px-1.5 py-1 text-right">Taxable Base</th>
              <th className="px-1.5 py-1 text-right">Eff. Rate</th>
              <th className="px-1.5 py-1 text-right">Commission</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id} className="border-b border-gray-200">
                <td className="px-1.5 py-1 whitespace-nowrap">{fmtDate(e.earnedAt)}</td>
                <td className="px-1.5 py-1">{ENTRY_TYPE_LABEL[e.entryType] ?? e.entryType}</td>
                <td className="px-1.5 py-1 font-mono">{e.invoiceNumber || e.reference || '—'}</td>
                <td className="px-1.5 py-1">
                  {e.patientName && <span className="font-medium">{e.patientName}</span>}
                  {e.description && (
                    <span className="block text-[9px] text-gray-600">{e.description}</span>
                  )}
                </td>
                <td className="px-1.5 py-1 text-right">{formatMoney(e.baseAmount)}</td>
                <td className="px-1.5 py-1 text-right">{e.rate}%</td>
                <td className="px-1.5 py-1 text-right font-semibold">{formatMoney(e.commissionAmount)}</td>
              </tr>
            ))}
            {entries.length === 0 && (
              <tr>
                <td colSpan={7} className="px-2 py-3 text-center text-gray-500">
                  No commission entries in selected period.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <h3 className="mt-5 mb-1.5 text-xs font-bold uppercase tracking-wide border-b border-gray-400 pb-1">
          2. Settlements & Nepal IRD TDS Withholdings ({payouts.length} payouts)
        </h3>
        <table className="w-full border-collapse text-[10px]">
          <thead>
            <tr className="border-b border-gray-400 bg-gray-100 text-left">
              <th className="px-1.5 py-1">Date</th>
              <th className="px-1.5 py-1">Voucher #</th>
              <th className="px-1.5 py-1">Method / Ref</th>
              <th className="px-1.5 py-1 text-right">Gross Settled</th>
              <th className="px-1.5 py-1 text-right">TDS %</th>
              <th className="px-1.5 py-1 text-right">TDS Withheld</th>
              <th className="px-1.5 py-1 text-right">Net Disbursed</th>
            </tr>
          </thead>
          <tbody>
            {payouts.map((p) => (
              <tr key={p.id} className="border-b border-gray-200">
                <td className="px-1.5 py-1 whitespace-nowrap">{fmtDate(p.paidAt)}</td>
                <td className="px-1.5 py-1 font-mono">{p.voucherNumber || `#${p.id}`}</td>
                <td className="px-1.5 py-1">
                  {PAYMENT_METHOD_LABEL[p.method] ?? p.method}
                  {p.reference ? ` (${p.reference})` : ''}
                </td>
                <td className="px-1.5 py-1 text-right">{formatMoney(p.amount)}</td>
                <td className="px-1.5 py-1 text-right">{p.tdsRate}%</td>
                <td className="px-1.5 py-1 text-right">{formatMoney(p.tdsAmount)}</td>
                <td className="px-1.5 py-1 text-right font-semibold">{formatMoney(p.netPaidAmount)}</td>
              </tr>
            ))}
            {payouts.length === 0 && (
              <tr>
                <td colSpan={7} className="px-2 py-3 text-center text-gray-500">
                  No settlements recorded in selected period.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="mt-10 grid grid-cols-3 gap-6 pt-4 text-center text-[10px]">
          <div>
            <div className="border-t border-gray-500 pt-1">Prepared By (Accounts)</div>
          </div>
          <div>
            <div className="border-t border-gray-500 pt-1">Verified By (Lab Director / Finance)</div>
          </div>
          <div>
            <div className="border-t border-gray-500 pt-1">Acknowledged By ({summary.doctorName})</div>
          </div>
        </div>
      </div>
    </PrintPortal>
  );
}

export function PayoutVoucherPrintView({ payout }: { payout: CommissionPayoutRow }) {
  return (
    <PrintPortal>
      <div className="mx-auto max-w-[760px] p-6 text-xs text-black">
        <PrintLetterhead
          documentTitle="COMMISSION PAYMENT & TDS VOUCHER"
          documentSubtitle={`Voucher No: ${payout.voucherNumber || `CMP-${payout.id}`} · Nepal Income Tax Act Sec 88`}
        />

        <div className="mt-5 grid grid-cols-2 gap-4 rounded border border-gray-400 p-4">
          <div className="space-y-1">
            <p className="text-[10px] font-bold uppercase text-gray-500">Paid To (Payee)</p>
            <p className="text-sm font-bold">{payout.doctorName}</p>
            <p>
              IRD PAN: <span className="font-mono font-semibold">{payout.doctorPan || 'Not on file'}</span>
            </p>
            {(payout.bankName || payout.bankAccountNumber) && (
              <p className="text-gray-700">
                Bank: {payout.bankName || '—'} · A/C: <span className="font-mono">{payout.bankAccountNumber || '—'}</span>
              </p>
            )}
          </div>
          <div className="space-y-1 text-right">
            <p className="text-[10px] font-bold uppercase text-gray-500">Voucher Details</p>
            <p>
              Voucher #: <strong className="font-mono">{payout.voucherNumber || `CMP-${payout.id}`}</strong>
            </p>
            <p>Payment Date: <strong>{fmtDateTime(payout.paidAt)}</strong></p>
            <p>
              Mode: <strong>{PAYMENT_METHOD_LABEL[payout.method] ?? payout.method}</strong>
              {payout.paymentAccountName ? ` (${payout.paymentAccountName})` : ''}
            </p>
            {payout.reference && <p>Reference / Cheque: <span className="font-mono">{payout.reference}</span></p>}
            {payout.journalEntryId && <p>Accounting GL JE: <span className="font-mono">JE #{payout.journalEntryId}</span></p>}
          </div>
        </div>

        <table className="mt-5 w-full border-collapse border border-gray-400 text-xs">
          <thead>
            <tr className="bg-gray-100 border-b border-gray-400 text-left">
              <th className="p-2.5">Particulars</th>
              <th className="p-2.5 text-right">GL Account</th>
              <th className="p-2.5 text-right">Amount (NPR)</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-gray-300">
              <td className="p-2.5 font-medium">Gross Referring Doctor Commission Settled</td>
              <td className="p-2.5 text-right font-mono text-gray-600">2200 Commission Payable (DR)</td>
              <td className="p-2.5 text-right font-semibold">{formatMoney(payout.amount)}</td>
            </tr>
            <tr className="border-b border-gray-300">
              <td className="p-2.5">
                Less: Tax Deducted at Source — IRD Section 88 Commission TDS ({payout.tdsRate}%)
              </td>
              <td className="p-2.5 text-right font-mono text-gray-600">2110 TDS Payable (CR)</td>
              <td className="p-2.5 text-right text-red-700 font-semibold">-{formatMoney(payout.tdsAmount)}</td>
            </tr>
            <tr className="bg-gray-50 font-bold text-sm">
              <td className="p-3">Net Disbursed Amount</td>
              <td className="p-3 text-right font-mono text-xs text-gray-700">
                {payout.paymentAccountName || PAYMENT_METHOD_LABEL[payout.method]} (CR)
              </td>
              <td className="p-3 text-right">{formatMoney(payout.netPaidAmount)}</td>
            </tr>
          </tbody>
        </table>

        {payout.note && (
          <p className="mt-3 rounded border border-gray-300 bg-gray-50 p-2.5 text-xs">
            <strong>Narration:</strong> {payout.note}
          </p>
        )}

        <p className="mt-4 text-[10px] text-gray-600">
          This voucher certifies that TDS of <strong>{formatMoney(payout.tdsAmount)}</strong> ({payout.tdsRate}%) has been
          withheld under Section 88 of the Nepal Income Tax Act, 2058 and will be deposited to the Inland Revenue Department
          (IRD) under the payee&apos;s PAN ({payout.doctorPan || 'pending update'}).
        </p>

        <div className="mt-12 grid grid-cols-3 gap-6 text-center text-[11px]">
          <div>
            <div className="border-t border-gray-500 pt-1">Prepared By ({payout.paidBy})</div>
          </div>
          <div>
            <div className="border-t border-gray-500 pt-1">Approved By (Accounts / Director)</div>
          </div>
          <div>
            <div className="border-t border-gray-500 pt-1">Received By ({payout.doctorName})</div>
          </div>
        </div>
      </div>
    </PrintPortal>
  );
}
