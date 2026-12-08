import { Printer } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { PrintLetterhead } from '@/components/print';
import { formatMoney } from '@/lib/money';
import type { PayrollItem, PayrollRunSummary } from './types';

interface PayslipModalProps {
  item: PayrollItem | null;
  run: PayrollRunSummary | null;
  onClose: () => void;
}

function PrintablePayslipSheet({ item, run }: { item: PayrollItem; run: PayrollRunSummary }) {
  const totalDeductions =
    item.ssfEmployee +
    item.pfEmployee +
    item.citDeduction +
    item.tdsTax +
    item.advanceRecovery +
    item.otherDeductions;

  return (
    <div className="p-8 text-black bg-white text-sm space-y-5 break-after-page">
      <PrintLetterhead
        variant="full"
        documentTitle="SALARY PAYSLIP"
        documentSubtitle={`${run.periodLabel} · Run ${run.runNumber}${run.festivalRun ? ' · Festival Run' : ''}`}
      />
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 border border-gray-300 rounded p-3 text-xs">
        <div><strong>Employee:</strong> {item.employeeName} ({item.employeeCode})</div>
        <div><strong>Designation:</strong> {item.designation}</div>
        <div><strong>Department:</strong> {item.departmentName || item.departmentCode || 'General'}</div>
        <div><strong>PAN / SSF ID:</strong> {item.panNumber || '—'} / {item.ssfNumber || '—'}</div>
        <div>
          <strong>Attendance:</strong> {item.presentDays}/{item.workingDays}d (Abs: {item.absentDays}d
          {item.unpaidLeaveDays > 0 ? `, Unpaid Lv: ${item.unpaidLeaveDays}d` : ''}
          {item.leaveDays > 0 ? `, Paid Lv: ${item.leaveDays}d` : ''})
        </div>
        <div>
          <strong>OT / Nights:</strong> {item.overtimeHours}h OT · {item.nightShiftsCount} Night Shifts
        </div>
        {item.bankName && (
          <div className="col-span-2">
            <strong>Bank Account:</strong> {item.bankName} — {item.bankAccountNumber || '—'}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="border border-gray-300 rounded p-3 space-y-1.5 text-xs">
          <div className="text-xs font-bold uppercase border-b border-gray-300 pb-1">Earnings</div>
          <div className="flex justify-between"><span>Basic Salary</span><span>{formatMoney(item.basicSalary)}</span></div>
          <div className="flex justify-between"><span>Allowances</span><span>{formatMoney(item.allowances)}</span></div>
          {item.overtimePay > 0 && (
            <div className="flex justify-between"><span>Overtime ({item.overtimeHours}h @ 1.5x)</span><span>{formatMoney(item.overtimePay)}</span></div>
          )}
          {item.nightShiftAllowance > 0 && (
            <div className="flex justify-between"><span>Night-Shift Allowance ({item.nightShiftsCount})</span><span>{formatMoney(item.nightShiftAllowance)}</span></div>
          )}
          {item.bonus > 0 && (
            <div className="flex justify-between"><span>Bonus / Incentive</span><span>{formatMoney(item.bonus)}</span></div>
          )}
          {item.festivalBonus > 0 && (
            <div className="flex justify-between"><span>Dashain / Festival Allowance</span><span>{formatMoney(item.festivalBonus)}</span></div>
          )}
          <div className="flex justify-between font-bold border-t border-gray-300 pt-1.5 text-sm">
            <span>Gross Earnings</span><span>{formatMoney(item.grossSalary)}</span>
          </div>
        </div>

        <div className="border border-gray-300 rounded p-3 space-y-1.5 text-xs">
          <div className="text-xs font-bold uppercase border-b border-gray-300 pb-1">Deductions</div>
          {item.ssfEmployee > 0 && (
            <div className="flex justify-between"><span>SSF Employee (11%)</span><span>{formatMoney(item.ssfEmployee)}</span></div>
          )}
          {item.pfEmployee > 0 && (
            <div className="flex justify-between"><span>EPF / PF Employee (10%)</span><span>{formatMoney(item.pfEmployee)}</span></div>
          )}
          {item.citDeduction > 0 && (
            <div className="flex justify-between"><span>CIT Contribution</span><span>{formatMoney(item.citDeduction)}</span></div>
          )}
          {item.sstTax > 0 && (
            <div className="flex justify-between"><span>1% Social Security Tax (SST)</span><span>{formatMoney(item.sstTax)}</span></div>
          )}
          <div className="flex justify-between">
            <span>Income Tax (TDS){item.manualTdsOverride ? ' *' : ''}</span>
            <span>{formatMoney(item.incomeTaxTds)}</span>
          </div>
          {item.advanceRecovery > 0 && (
            <div className="flex justify-between"><span>Salary Advance EMI Recovery</span><span>{formatMoney(item.advanceRecovery)}</span></div>
          )}
          {item.otherDeductions > 0 && (
            <div className="flex justify-between"><span>Other Deductions</span><span>{formatMoney(item.otherDeductions)}</span></div>
          )}
          <div className="flex justify-between font-bold border-t border-gray-300 pt-1.5 text-sm">
            <span>Total Deductions</span><span>{formatMoney(totalDeductions)}</span>
          </div>
        </div>
      </div>

      <div className="flex justify-between items-center border-2 border-gray-800 rounded p-3 bg-gray-50">
        <div>
          <div className="font-bold text-sm">Net Take-Home Salary</div>
          <div className="text-[11px] text-gray-600">
            Employer Statutory: SSF 20% {formatMoney(item.ssfEmployer)}
            {item.pfEmployer > 0 ? ` · EPF 10% ${formatMoney(item.pfEmployer)}` : ''}
            {item.femaleTaxRebate > 0 ? ` · Female 10% Rebate Applied: ${formatMoney(item.femaleTaxRebate)}` : ''}
          </div>
        </div>
        <span className="text-xl font-black">{formatMoney(item.netSalary)}</span>
      </div>

      {item.adjustmentRemarks && (
        <div className="text-xs text-gray-700 border border-gray-200 rounded p-2">
          <strong>Remarks:</strong> {item.adjustmentRemarks}
        </div>
      )}

      <div className="grid grid-cols-2 gap-12 pt-8 text-xs text-gray-700">
        <div className="border-t border-gray-400 pt-1.5 text-center">Employee Signature</div>
        <div className="border-t border-gray-400 pt-1.5 text-center">HR / Finance Authorized Signatory</div>
      </div>
    </div>
  );
}

export function PayslipModal({ item, run, onClose }: PayslipModalProps) {
  if (!item || !run) return null;

  const totalDeductions =
    item.ssfEmployee +
    item.pfEmployee +
    item.citDeduction +
    item.tdsTax +
    item.advanceRecovery +
    item.otherDeductions;

  return (
    <>
      <Modal
        open={Boolean(item)}
        onClose={onClose}
        title={`Salary Payslip — ${run.periodLabel}`}
        description={`${item.employeeCode} · ${item.employeeName} (${item.designation})`}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>Close</Button>
            <Button onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print Payslip
            </Button>
          </>
        }
      >
        <div className="space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-surface-muted/30 p-3 text-xs">
            <div><span className="text-muted">Employee:</span> <span className="font-semibold text-foreground">{item.employeeName}</span></div>
            <div><span className="text-muted">Code:</span> <span className="font-mono font-semibold">{item.employeeCode}</span></div>
            <div><span className="text-muted">Department:</span> <span className="font-medium">{item.departmentName || item.departmentCode || 'General'}</span></div>
            <div><span className="text-muted">PAN / SSF:</span> <span className="font-mono">{item.panNumber || '—'} / {item.ssfNumber || '—'}</span></div>
            <div>
              <span className="text-muted">Attendance:</span>{' '}
              <span className="font-medium">
                {item.presentDays}/{item.workingDays}d (Abs: {item.absentDays}d
                {item.unpaidLeaveDays > 0 ? `, Unpaid: ${item.unpaidLeaveDays}d` : ''})
              </span>
            </div>
            <div>
              <span className="text-muted">OT / Nights:</span>{' '}
              <span className="font-medium">{item.overtimeHours}h OT · {item.nightShiftsCount} nights</span>
            </div>
            {item.bankName && (
              <div className="col-span-2">
                <span className="text-muted">Bank Account:</span>{' '}
                <span className="font-mono">{item.bankName} — {item.bankAccountNumber || '—'}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-border p-3 space-y-1.5 text-xs">
              <div className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400">Earnings</div>
              <div className="flex justify-between"><span className="text-muted">Basic Salary</span><span className="tabular-nums">{formatMoney(item.basicSalary)}</span></div>
              <div className="flex justify-between"><span className="text-muted">Allowances</span><span className="tabular-nums">{formatMoney(item.allowances)}</span></div>
              {item.overtimePay > 0 && (
                <div className="flex justify-between"><span className="text-muted">Overtime ({item.overtimeHours}h)</span><span className="tabular-nums">{formatMoney(item.overtimePay)}</span></div>
              )}
              {item.nightShiftAllowance > 0 && (
                <div className="flex justify-between"><span className="text-muted">Night-Shift ({item.nightShiftsCount})</span><span className="tabular-nums">{formatMoney(item.nightShiftAllowance)}</span></div>
              )}
              {item.bonus > 0 && (
                <div className="flex justify-between"><span className="text-muted">Bonus / Incentive</span><span className="tabular-nums">{formatMoney(item.bonus)}</span></div>
              )}
              {item.festivalBonus > 0 && (
                <div className="flex justify-between"><span className="text-muted">Dashain / Festival Bonus</span><span className="tabular-nums">{formatMoney(item.festivalBonus)}</span></div>
              )}
              <div className="border-t border-border pt-1.5 flex justify-between font-bold text-sm">
                <span>Gross Earnings</span><span className="tabular-nums">{formatMoney(item.grossSalary)}</span>
              </div>
            </div>

            <div className="rounded-lg border border-border p-3 space-y-1.5 text-xs">
              <div className="text-xs font-bold uppercase text-rose-700 dark:text-rose-400">Deductions</div>
              {item.ssfEmployee > 0 && (
                <div className="flex justify-between"><span className="text-muted">SSF Employee (11%)</span><span className="tabular-nums">{formatMoney(item.ssfEmployee)}</span></div>
              )}
              {item.pfEmployee > 0 && (
                <div className="flex justify-between"><span className="text-muted">EPF Employee (10%)</span><span className="tabular-nums">{formatMoney(item.pfEmployee)}</span></div>
              )}
              {item.citDeduction > 0 && (
                <div className="flex justify-between"><span className="text-muted">CIT Deduction</span><span className="tabular-nums">{formatMoney(item.citDeduction)}</span></div>
              )}
              {item.sstTax > 0 && (
                <div className="flex justify-between"><span className="text-muted">1% Social Security Tax</span><span className="tabular-nums">{formatMoney(item.sstTax)}</span></div>
              )}
              <div className="flex justify-between">
                <span className="text-muted">Income Tax (TDS){item.manualTdsOverride ? ' (Manual)' : ''}</span>
                <span className="tabular-nums">{formatMoney(item.incomeTaxTds)}</span>
              </div>
              {item.advanceRecovery > 0 && (
                <div className="flex justify-between"><span className="text-muted">Advance EMI Recovery</span><span className="tabular-nums">{formatMoney(item.advanceRecovery)}</span></div>
              )}
              {item.otherDeductions > 0 && (
                <div className="flex justify-between"><span className="text-muted">Other Deductions</span><span className="tabular-nums">{formatMoney(item.otherDeductions)}</span></div>
              )}
              <div className="border-t border-border pt-1.5 flex justify-between font-bold text-sm">
                <span>Total Deductions</span><span className="tabular-nums">{formatMoney(totalDeductions)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-primary/30 bg-primary/5 px-4 py-3">
            <div>
              <div className="text-sm font-bold text-foreground">Net Take-Home Salary</div>
              <div className="text-[11px] text-muted">
                Employer SSF (20%): {formatMoney(item.ssfEmployer)}
                {item.pfEmployer > 0 ? ` · Employer PF (10%): ${formatMoney(item.pfEmployer)}` : ''}
                {item.femaleTaxRebate > 0 ? ` · 10% Female Rebate: ${formatMoney(item.femaleTaxRebate)}` : ''}
              </div>
            </div>
            <span className="text-xl font-black text-primary tabular-nums">{formatMoney(item.netSalary)}</span>
          </div>

          {item.adjustmentRemarks && (
            <div className="rounded-lg border border-border bg-surface-muted/30 px-3 py-2 text-xs text-muted">
              <strong className="text-foreground">Adjustment Notes:</strong> {item.adjustmentRemarks}
            </div>
          )}
        </div>
      </Modal>

      <PrintPortal>
        <PrintablePayslipSheet item={item} run={run} />
      </PrintPortal>
    </>
  );
}

export function BulkPayslipsPrint({ items, run }: { items: PayrollItem[]; run: PayrollRunSummary }) {
  return (
    <PrintPortal>
      <div>
        {items.map((item) => (
          <PrintablePayslipSheet key={item.id} item={item} run={run} />
        ))}
      </div>
    </PrintPortal>
  );
}
