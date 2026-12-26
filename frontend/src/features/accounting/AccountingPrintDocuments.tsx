import { PrintLetterhead } from '@/components/print';
import { formatMoney } from '@/lib/money';
import { adToBs } from '@/lib/nepaliDate';
import { amountInWordsNpr } from '@/lib/numberToWords';
import type {
  AccountLedgerReport,
  AgingReport,
  BalanceSheetReport,
  BankReconciliationReport,
  CashFlowReport,
  DepartmentPlReport,
  JournalDetail,
  ProfitLossReport,
  TaxSummaryReport,
  TrialBalanceReport,
} from './types';

function fmtDateWithBs(iso: string): string {
  const bs = adToBs(iso)?.formatted;
  return bs ? `${iso} (${bs} BS)` : iso;
}

/** Official Printable Accounting Voucher (JV / PV / RV / CV / REV / CL) with Signature Blocks. */
export function VoucherPrintDocument({ voucher }: { voucher: JournalDetail }) {
  const titleMap: Record<string, string> = {
    PAYMENT: 'PAYMENT VOUCHER',
    RECEIPT: 'RECEIPT VOUCHER',
    CONTRA: 'CONTRA VOUCHER',
    REVERSAL: 'REVERSAL VOUCHER',
    CLOSING: 'YEAR-END CLOSING VOUCHER',
  };
  const docTitle = titleMap[voucher.voucherType] ?? 'JOURNAL VOUCHER';

  return (
    <div id="report-print" className="bg-white text-black p-6 text-xs leading-relaxed">
      <PrintLetterhead variant="full" documentTitle={docTitle} />

      <div className="mt-3 mb-4 grid grid-cols-2 gap-3 border border-slate-400 rounded p-3 text-[11px]">
        <div className="space-y-0.5">
          <div><strong>Voucher No.:</strong> <span className="font-mono font-bold">{voucher.voucherNumber}</span></div>
          <div><strong>Voucher Type:</strong> {voucher.voucherType}</div>
          <div><strong>Fiscal Year:</strong> {voucher.fiscalYearCode || '—'}</div>
        </div>
        <div className="space-y-0.5 text-right">
          <div><strong>Entry Date:</strong> {fmtDateWithBs(voucher.entryDate)}</div>
          <div><strong>Status:</strong> {voucher.status}</div>
          {voucher.referenceType && (
            <div><strong>Reference:</strong> {voucher.referenceType}{voucher.referenceId ? ` #${voucher.referenceId}` : ''}</div>
          )}
        </div>
      </div>

      <table className="w-full border-collapse border border-slate-400 text-[11px]">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-slate-400 px-2 py-1.5 text-center w-8">#</th>
            <th className="border border-slate-400 px-2 py-1.5 text-left">Account Code &amp; Name</th>
            <th className="border border-slate-400 px-2 py-1.5 text-left">Particulars / Dept</th>
            <th className="border border-slate-400 px-2 py-1.5 text-right w-28">Debit (NPR)</th>
            <th className="border border-slate-400 px-2 py-1.5 text-right w-28">Credit (NPR)</th>
          </tr>
        </thead>
        <tbody>
          {voucher.lines.map((l) => (
            <tr key={l.id}>
              <td className="border border-slate-300 px-2 py-1.5 text-center">{l.lineNo}</td>
              <td className="border border-slate-300 px-2 py-1.5 font-medium">
                <span className="font-mono">{l.accountCode}</span> — {l.accountName}
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-slate-700">
                {l.description || '—'}
                {l.departmentCode ? ` [${l.departmentCode}]` : ''}
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                {l.debitAmount > 0 ? formatMoney(l.debitAmount) : ''}
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                {l.creditAmount > 0 ? formatMoney(l.creditAmount) : ''}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="bg-slate-100 font-bold">
            <td colSpan={3} className="border border-slate-400 px-2 py-1.5 text-right">Total:</td>
            <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatMoney(voucher.totalDebit)}</td>
            <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatMoney(voucher.totalCredit)}</td>
          </tr>
        </tfoot>
      </table>

      <div className="mt-3 rounded border border-slate-300 bg-slate-50 p-2.5 text-[11px] space-y-1">
        <div><strong>Amount in Words:</strong> {amountInWordsNpr(voucher.totalDebit)}</div>
        <div><strong>Narration:</strong> {voucher.narration}</div>
      </div>

      <div className="mt-14 grid grid-cols-4 gap-5 text-center text-[10.5px]">
        <div className="border-t border-slate-600 pt-1">
          <div className="font-semibold">Prepared By</div>
          <div className="text-slate-500">{voucher.createdBy || 'Accounts'}</div>
        </div>
        <div className="border-t border-slate-600 pt-1">
          <div className="font-semibold">Checked / Verified</div>
          <div className="text-slate-500">{voucher.postedBy || 'Accountant'}</div>
        </div>
        <div className="border-t border-slate-600 pt-1">
          <div className="font-semibold">Approved By</div>
          <div className="text-slate-500">Finance / Director</div>
        </div>
        <div className="border-t border-slate-600 pt-1">
          <div className="font-semibold">Received By</div>
          <div className="text-slate-500">Signature &amp; Date</div>
        </div>
      </div>
    </div>
  );
}

export type StatementPrintPayload =
  | { kind: 'trial-balance'; data: TrialBalanceReport }
  | { kind: 'profit-loss'; data: ProfitLossReport }
  | { kind: 'department-pl'; data: DepartmentPlReport }
  | { kind: 'balance-sheet'; data: BalanceSheetReport }
  | { kind: 'cash-flow'; data: CashFlowReport }
  | { kind: 'ledger'; data: AccountLedgerReport }
  | { kind: 'tax-summary'; data: TaxSummaryReport }
  | { kind: 'aging'; data: AgingReport }
  | { kind: 'reconciliation'; data: BankReconciliationReport; bankStmtBalance?: number | null };

/** Official Printable Financial Statements for Statutory Audit & IRD Filing. */
export function FinancialStatementPrintDocument({ payload }: { payload: StatementPrintPayload }) {
  const titleByKind: Record<StatementPrintPayload['kind'], string> = {
    'trial-balance': 'TRIAL BALANCE',
    'profit-loss': 'STATEMENT OF PROFIT & LOSS',
    'department-pl': 'DEPARTMENT-WISE PROFIT & LOSS',
    'balance-sheet': 'BALANCE SHEET',
    'cash-flow': 'CASH FLOW STATEMENT',
    ledger: 'GENERAL LEDGER STATEMENT',
    'tax-summary': 'IRD VAT & TDS TAX REGISTER',
    aging: 'ACCOUNTS RECEIVABLE & PAYABLE AGING REPORT',
    reconciliation: 'BANK RECONCILIATION STATEMENT',
  };

  return (
    <div id="report-print" className="bg-white text-black p-6 text-xs leading-relaxed">
      <PrintLetterhead variant="full" documentTitle={titleByKind[payload.kind]} />

      {payload.kind === 'trial-balance' && (
        <div className="mt-4 space-y-3">
          <div className="text-center font-semibold">
            Period: {fmtDateWithBs(payload.data.fromDate)} to {fmtDateWithBs(payload.data.toDate)}
          </div>
          <table className="w-full border-collapse border border-slate-400 text-[10.5px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-400 px-2 py-1.5 text-left">Code</th>
                <th className="border border-slate-400 px-2 py-1.5 text-left">Account Name</th>
                <th className="border border-slate-400 px-2 py-1.5 text-right">Opening DR</th>
                <th className="border border-slate-400 px-2 py-1.5 text-right">Opening CR</th>
                <th className="border border-slate-400 px-2 py-1.5 text-right">Period DR</th>
                <th className="border border-slate-400 px-2 py-1.5 text-right">Period CR</th>
                <th className="border border-slate-400 px-2 py-1.5 text-right">Closing DR</th>
                <th className="border border-slate-400 px-2 py-1.5 text-right">Closing CR</th>
              </tr>
            </thead>
            <tbody>
              {payload.data.rows.map((r) => (
                <tr key={r.accountId}>
                  <td className="border border-slate-300 px-2 py-1 font-mono">{r.code}</td>
                  <td className="border border-slate-300 px-2 py-1">{r.name}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(r.openingDebit)}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(r.openingCredit)}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(r.periodDebit)}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(r.periodCredit)}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono font-semibold">{formatMoney(r.closingDebit)}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono font-semibold">{formatMoney(r.closingCredit)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold">
                <td colSpan={2} className="border border-slate-400 px-2 py-1.5 text-right">Totals:</td>
                <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatMoney(payload.data.totalOpeningDebit)}</td>
                <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatMoney(payload.data.totalOpeningCredit)}</td>
                <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatMoney(payload.data.totalPeriodDebit)}</td>
                <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatMoney(payload.data.totalPeriodCredit)}</td>
                <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatMoney(payload.data.totalClosingDebit)}</td>
                <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatMoney(payload.data.totalClosingCredit)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {payload.kind === 'profit-loss' && (
        <div className="mt-4 space-y-4">
          <div className="text-center font-semibold">
            Period: {fmtDateWithBs(payload.data.fromDate)} to {fmtDateWithBs(payload.data.toDate)}
          </div>
          <table className="w-full border-collapse border border-slate-400 text-[11px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-400 px-2 py-1.5 text-left">Code</th>
                <th className="border border-slate-400 px-2 py-1.5 text-left">Income / Expense Head</th>
                <th className="border border-slate-400 px-2 py-1.5 text-right">Amount (NPR)</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-slate-50 font-bold"><td colSpan={3} className="border border-slate-300 px-2 py-1">OPERATING INCOME</td></tr>
              {payload.data.incomeRows.map((r) => (
                <tr key={r.accountId}>
                  <td className="border border-slate-300 px-2 py-1 font-mono">{r.code}</td>
                  <td className="border border-slate-300 px-2 py-1">{r.name}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(r.amount)}</td>
                </tr>
              ))}
              <tr className="font-bold">
                <td colSpan={2} className="border border-slate-400 px-2 py-1 text-right">Total Income</td>
                <td className="border border-slate-400 px-2 py-1 text-right font-mono">{formatMoney(payload.data.totalIncome)}</td>
              </tr>
              <tr className="bg-slate-50 font-bold"><td colSpan={3} className="border border-slate-300 px-2 py-1">OPERATING EXPENSES</td></tr>
              {payload.data.expenseRows.map((r) => (
                <tr key={r.accountId}>
                  <td className="border border-slate-300 px-2 py-1 font-mono">{r.code}</td>
                  <td className="border border-slate-300 px-2 py-1">{r.name}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(r.amount)}</td>
                </tr>
              ))}
              <tr className="font-bold">
                <td colSpan={2} className="border border-slate-400 px-2 py-1 text-right">Total Expenses</td>
                <td className="border border-slate-400 px-2 py-1 text-right font-mono">{formatMoney(payload.data.totalExpense)}</td>
              </tr>
              <tr className="bg-slate-100 font-black text-sm">
                <td colSpan={2} className="border border-slate-400 px-2 py-2 text-right">Net Profit / (Loss)</td>
                <td className="border border-slate-400 px-2 py-2 text-right font-mono">{formatMoney(payload.data.netProfit)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {payload.kind === 'department-pl' && (
        <div className="mt-4 space-y-3">
          <div className="text-center font-semibold">
            Period: {fmtDateWithBs(payload.data.fromDate)} to {fmtDateWithBs(payload.data.toDate)}
          </div>
          <table className="w-full border-collapse border border-slate-400 text-[11px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-400 px-2 py-1.5 text-left">Department / Cost Center</th>
                <th className="border border-slate-400 px-2 py-1.5 text-right">Revenue</th>
                <th className="border border-slate-400 px-2 py-1.5 text-right">Direct Expense</th>
                <th className="border border-slate-400 px-2 py-1.5 text-right">Net Profit</th>
                <th className="border border-slate-400 px-2 py-1.5 text-right">Margin %</th>
              </tr>
            </thead>
            <tbody>
              {payload.data.rows.map((r) => (
                <tr key={r.departmentCode}>
                  <td className="border border-slate-300 px-2 py-1 font-semibold">{r.departmentCode}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(r.revenue)}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(r.expense)}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono font-semibold">{formatMoney(r.netProfit)}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{r.marginPercent.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold">
                <td className="border border-slate-400 px-2 py-1.5">Total All Departments</td>
                <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatMoney(payload.data.totalRevenue)}</td>
                <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatMoney(payload.data.totalExpense)}</td>
                <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatMoney(payload.data.totalNetProfit)}</td>
                <td className="border border-slate-400 px-2 py-1.5" />
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {payload.kind === 'balance-sheet' && (
        <div className="mt-4 space-y-3">
          <div className="text-center font-semibold">As of {fmtDateWithBs(payload.data.asOfDate)}</div>
          <div className="grid grid-cols-2 gap-4">
            <table className="w-full border-collapse border border-slate-400 text-[11px] self-start">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 px-2 py-1.5 text-left">Assets</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {payload.data.assetRows.map((r) => (
                  <tr key={r.accountId}>
                    <td className="border border-slate-300 px-2 py-1">{r.code} — {r.name}</td>
                    <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(r.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-bold">
                  <td className="border border-slate-400 px-2 py-1.5">Total Assets</td>
                  <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatMoney(payload.data.totalAssets)}</td>
                </tr>
              </tfoot>
            </table>
            <table className="w-full border-collapse border border-slate-400 text-[11px] self-start">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 px-2 py-1.5 text-left">Liabilities &amp; Equity</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {payload.data.liabilityRows.map((r) => (
                  <tr key={r.accountId}>
                    <td className="border border-slate-300 px-2 py-1">{r.code} — {r.name}</td>
                    <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(r.amount)}</td>
                  </tr>
                ))}
                {payload.data.equityRows.map((r) => (
                  <tr key={r.accountId}>
                    <td className="border border-slate-300 px-2 py-1">{r.code} — {r.name}</td>
                    <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(r.amount)}</td>
                  </tr>
                ))}
                <tr className="font-medium">
                  <td className="border border-slate-300 px-2 py-1">Current Unclosed Earnings</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(payload.data.currentEarnings)}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-bold">
                  <td className="border border-slate-400 px-2 py-1.5">Total Liabilities &amp; Equity</td>
                  <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatMoney(payload.data.totalEquityAndEarnings)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {payload.kind === 'cash-flow' && (
        <div className="mt-4 space-y-3">
          <div className="text-center font-semibold">
            Period: {fmtDateWithBs(payload.data.fromDate)} to {fmtDateWithBs(payload.data.toDate)}
          </div>
          <table className="w-full border-collapse border border-slate-400 text-[11px]">
            <tbody>
              <tr className="bg-slate-50 font-bold">
                <td className="border border-slate-300 px-2 py-1.5">Opening Cash, Bank &amp; Wallet Balance</td>
                <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">{formatMoney(payload.data.openingCash)}</td>
              </tr>
              <tr className="bg-slate-100 font-bold"><td colSpan={2} className="border border-slate-400 px-2 py-1">Operating Activities</td></tr>
              {payload.data.operatingLines.map((l, i) => (
                <tr key={`op-${i}`}>
                  <td className="border border-slate-300 px-4 py-1">{l.label}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(l.amount)}</td>
                </tr>
              ))}
              <tr className="font-bold">
                <td className="border border-slate-400 px-2 py-1 text-right">Net Cash from Operating Activities</td>
                <td className="border border-slate-400 px-2 py-1 text-right font-mono">{formatMoney(payload.data.netOperating)}</td>
              </tr>
              {payload.data.investingLines.length > 0 && (
                <>
                  <tr className="bg-slate-100 font-bold"><td colSpan={2} className="border border-slate-400 px-2 py-1">Investing Activities</td></tr>
                  {payload.data.investingLines.map((l, i) => (
                    <tr key={`inv-${i}`}>
                      <td className="border border-slate-300 px-4 py-1">{l.label}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(l.amount)}</td>
                    </tr>
                  ))}
                </>
              )}
              {payload.data.financingLines.length > 0 && (
                <>
                  <tr className="bg-slate-100 font-bold"><td colSpan={2} className="border border-slate-400 px-2 py-1">Financing Activities</td></tr>
                  {payload.data.financingLines.map((l, i) => (
                    <tr key={`fin-${i}`}>
                      <td className="border border-slate-300 px-4 py-1">{l.label}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(l.amount)}</td>
                    </tr>
                  ))}
                </>
              )}
              <tr className="bg-slate-100 font-black text-sm">
                <td className="border border-slate-400 px-2 py-2">Closing Cash, Bank &amp; Wallet Balance</td>
                <td className="border border-slate-400 px-2 py-2 text-right font-mono">{formatMoney(payload.data.closingCash)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {payload.kind === 'ledger' && (
        <div className="mt-4 space-y-3">
          <div className="flex justify-between font-semibold text-[11px] border border-slate-300 rounded p-2">
            <span>Account: {payload.data.account.code} — {payload.data.account.name}</span>
            <span>Period: {fmtDateWithBs(payload.data.fromDate)} to {fmtDateWithBs(payload.data.toDate)}</span>
            <span>Opening: {formatMoney(payload.data.openingBalance)} · Closing: {formatMoney(payload.data.closingBalance)}</span>
          </div>
          <table className="w-full border-collapse border border-slate-400 text-[10.5px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-400 px-2 py-1 text-left">Date</th>
                <th className="border border-slate-400 px-2 py-1 text-left">Voucher #</th>
                <th className="border border-slate-400 px-2 py-1 text-left">Particulars</th>
                <th className="border border-slate-400 px-2 py-1 text-right">Debit</th>
                <th className="border border-slate-400 px-2 py-1 text-right">Credit</th>
                <th className="border border-slate-400 px-2 py-1 text-right">Running Bal</th>
              </tr>
            </thead>
            <tbody>
              {payload.data.lines.map((l) => (
                <tr key={l.lineId}>
                  <td className="border border-slate-300 px-2 py-1 whitespace-nowrap">{l.entryDate}</td>
                  <td className="border border-slate-300 px-2 py-1 font-mono">{l.voucherNumber}</td>
                  <td className="border border-slate-300 px-2 py-1">{l.lineDescription || l.narration}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{l.debitAmount > 0 ? formatMoney(l.debitAmount) : ''}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{l.creditAmount > 0 ? formatMoney(l.creditAmount) : ''}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono font-semibold">{formatMoney(l.runningBalance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {payload.kind === 'tax-summary' && (
        <div className="mt-4 space-y-4">
          <div className="text-center font-semibold">
            IRD VAT &amp; e-TDS Period: {fmtDateWithBs(payload.data.fromDate)} to {fmtDateWithBs(payload.data.toDate)}
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="border border-slate-300 rounded p-2">
              <div className="text-[10px] uppercase text-slate-500">Output VAT Collected</div>
              <div className="font-mono font-bold text-sm">{formatMoney(payload.data.outputVatCollected)}</div>
            </div>
            <div className="border border-slate-300 rounded p-2">
              <div className="text-[10px] uppercase text-slate-500">Input VAT Credit</div>
              <div className="font-mono font-bold text-sm">{formatMoney(payload.data.inputVatCredit)}</div>
            </div>
            <div className="border border-slate-400 bg-slate-100 rounded p-2">
              <div className="text-[10px] uppercase font-bold">Net VAT Payable / (Credit)</div>
              <div className="font-mono font-black text-sm">{formatMoney(payload.data.netVatPayable)}</div>
            </div>
          </div>
          <table className="w-full border-collapse border border-slate-400 text-[10.5px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-400 px-2 py-1 text-left">Date</th>
                <th className="border border-slate-400 px-2 py-1 text-left">Expense # / Bill Ref</th>
                <th className="border border-slate-400 px-2 py-1 text-left">Vendor Name</th>
                <th className="border border-slate-400 px-2 py-1 text-left">Vendor PAN</th>
                <th className="border border-slate-400 px-2 py-1 text-right">Subtotal</th>
                <th className="border border-slate-400 px-2 py-1 text-right">TDS Withheld</th>
                <th className="border border-slate-400 px-2 py-1 text-right">Net Payable</th>
              </tr>
            </thead>
            <tbody>
              {payload.data.tdsRegister.map((t) => (
                <tr key={t.expenseId}>
                  <td className="border border-slate-300 px-2 py-1">{t.expenseDate}</td>
                  <td className="border border-slate-300 px-2 py-1 font-mono">{t.expenseNumber}{t.billReference ? ` (${t.billReference})` : ''}</td>
                  <td className="border border-slate-300 px-2 py-1">{t.vendorName}</td>
                  <td className="border border-slate-300 px-2 py-1 font-mono">{t.vendorPan || '—'}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(t.grossAmount)}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono font-bold">{formatMoney(t.tdsAmount)}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(t.netPayable)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold">
                <td colSpan={5} className="border border-slate-400 px-2 py-1.5 text-right">
                  Total Vendor TDS ({formatMoney(payload.data.vendorTdsWithheld)}) + Payroll TDS ({formatMoney(payload.data.payrollTdsWithheld)}):
                </td>
                <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatMoney(payload.data.totalTdsPayable)}</td>
                <td className="border border-slate-400 px-2 py-1.5" />
              </tr>
            </tfoot>
          </table>

          {payload.data.vatPurchaseRegister && payload.data.vatPurchaseRegister.length > 0 && (
            <div className="space-y-1.5 pt-2">
              <div className="font-bold uppercase text-[11px]">IRD Purchase VAT / Input Tax Credit (ITC) Register</div>
              <table className="w-full border-collapse border border-slate-400 text-[10.5px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-400 px-2 py-1 text-left">Date</th>
                    <th className="border border-slate-400 px-2 py-1 text-left">Source / Ref</th>
                    <th className="border border-slate-400 px-2 py-1 text-left">Vendor &amp; PAN</th>
                    <th className="border border-slate-400 px-2 py-1 text-right">Taxable</th>
                    <th className="border border-slate-400 px-2 py-1 text-right">Input VAT</th>
                    <th className="border border-slate-400 px-2 py-1 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {payload.data.vatPurchaseRegister.map((v, i) => (
                    <tr key={`${v.referenceNumber}-${i}`}>
                      <td className="border border-slate-300 px-2 py-1">{v.billDate}</td>
                      <td className="border border-slate-300 px-2 py-1 font-mono">{v.sourceType} · {v.referenceNumber}</td>
                      <td className="border border-slate-300 px-2 py-1">{v.vendorName}{v.vendorPan ? ` (PAN: ${v.vendorPan})` : ''}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(v.taxableAmount)}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right font-mono font-bold">{formatMoney(v.vatAmount)}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right font-mono">{formatMoney(v.totalAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {payload.kind === 'aging' && (
        <div className="mt-4 space-y-5">
          <div className="text-center font-semibold">As of: {fmtDateWithBs(payload.data.asOfDate)}</div>
          {[
            { title: 'Accounts Receivable (AR) Aging', summary: payload.data.receivableAging },
            { title: 'Accounts Payable (AP) Aging (Vendors, Lab Suppliers & Pharmacy)', summary: payload.data.payableAging },
          ].map((sec) => (
            <div key={sec.title} className="space-y-2">
              <div className="font-bold uppercase text-[11px]">{sec.title}</div>
              <div className="grid grid-cols-5 gap-2 text-center text-[10px]">
                <div className="border border-slate-300 rounded p-1.5">0–30d<div className="font-mono font-bold">{formatMoney(sec.summary.current0To30)}</div></div>
                <div className="border border-slate-300 rounded p-1.5">31–60d<div className="font-mono font-bold">{formatMoney(sec.summary.days31To60)}</div></div>
                <div className="border border-slate-300 rounded p-1.5">61–90d<div className="font-mono font-bold">{formatMoney(sec.summary.days61To90)}</div></div>
                <div className="border border-slate-300 rounded p-1.5">90+d<div className="font-mono font-bold">{formatMoney(sec.summary.over90Days)}</div></div>
                <div className="border border-slate-400 bg-slate-100 rounded p-1.5 font-bold">Total<div className="font-mono">{formatMoney(sec.summary.totalDue)}</div></div>
              </div>
              <table className="w-full border-collapse border border-slate-400 text-[10.5px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-400 px-2 py-1 text-left">Type</th>
                    <th className="border border-slate-400 px-2 py-1 text-left">Ref #</th>
                    <th className="border border-slate-400 px-2 py-1 text-left">Party Name</th>
                    <th className="border border-slate-400 px-2 py-1 text-left">Due Date</th>
                    <th className="border border-slate-400 px-2 py-1 text-center">Bucket</th>
                    <th className="border border-slate-400 px-2 py-1 text-right">Balance Due</th>
                  </tr>
                </thead>
                <tbody>
                  {sec.summary.items.map((it, idx) => (
                    <tr key={`${it.referenceNumber}-${idx}`}>
                      <td className="border border-slate-300 px-2 py-1">{it.partyType}</td>
                      <td className="border border-slate-300 px-2 py-1 font-mono">{it.referenceNumber}</td>
                      <td className="border border-slate-300 px-2 py-1">{it.partyName}</td>
                      <td className="border border-slate-300 px-2 py-1">{it.dueDate} ({it.daysOverdue}d)</td>
                      <td className="border border-slate-300 px-2 py-1 text-center">{it.bucket}d</td>
                      <td className="border border-slate-300 px-2 py-1 text-right font-mono font-bold">{formatMoney(it.balanceDue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}

      {payload.kind === 'reconciliation' && (
        <div className="mt-4 space-y-4">
          <div className="text-center font-semibold">
            {payload.data.account.code} — {payload.data.account.name} · As of {fmtDateWithBs(payload.data.asOfDate)}
          </div>
          <div className="grid grid-cols-4 gap-2 text-center text-[10.5px]">
            <div className="border border-slate-300 rounded p-2">Book Balance<div className="font-mono font-bold">{formatMoney(payload.data.bookBalance)}</div></div>
            <div className="border border-slate-300 rounded p-2">Cleared ({payload.data.reconciledCount})<div className="font-mono font-bold">{formatMoney(payload.data.clearedBalance)}</div></div>
            <div className="border border-slate-300 rounded p-2">Uncleared Deposits<div className="font-mono font-bold">{formatMoney(payload.data.unclearedDeposits)}</div></div>
            <div className="border border-slate-300 rounded p-2">Uncleared Payments<div className="font-mono font-bold">{formatMoney(payload.data.unclearedPayments)}</div></div>
          </div>
          {payload.bankStmtBalance != null && (
            <div className="border border-slate-400 bg-slate-100 rounded p-2 flex justify-between font-bold text-[11px]">
              <span>Bank Statement Balance: {formatMoney(payload.bankStmtBalance)}</span>
              <span>Variance: {formatMoney(payload.bankStmtBalance - payload.data.clearedBalance)}</span>
            </div>
          )}
          <table className="w-full border-collapse border border-slate-400 text-[10.5px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-400 px-2 py-1 text-left">Date</th>
                <th className="border border-slate-400 px-2 py-1 text-left">Voucher #</th>
                <th className="border border-slate-400 px-2 py-1 text-left">Particulars</th>
                <th className="border border-slate-400 px-2 py-1 text-right">Deposit (DR)</th>
                <th className="border border-slate-400 px-2 py-1 text-right">Withdrawal (CR)</th>
                <th className="border border-slate-400 px-2 py-1 text-center">Cleared</th>
              </tr>
            </thead>
            <tbody>
              {payload.data.lines.map((l) => (
                <tr key={l.lineId}>
                  <td className="border border-slate-300 px-2 py-1">{l.entryDate}</td>
                  <td className="border border-slate-300 px-2 py-1 font-mono">{l.voucherNumber}</td>
                  <td className="border border-slate-300 px-2 py-1">{l.lineDescription || l.narration}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{l.debitAmount > 0 ? formatMoney(l.debitAmount) : ''}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono">{l.creditAmount > 0 ? formatMoney(l.creditAmount) : ''}</td>
                  <td className="border border-slate-300 px-2 py-1 text-center">{l.reconciled ? `✓ ${l.reconciledDate || ''}` : 'Uncleared'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-12 flex justify-between text-[10.5px]">
        <div className="text-slate-500">Generated on {new Date().toLocaleString()}</div>
        <div className="w-56 border-t border-slate-600 pt-1 text-center">
          <div className="font-semibold">Chartered Accountant / Finance Officer</div>
        </div>
      </div>
    </div>
  );
}
