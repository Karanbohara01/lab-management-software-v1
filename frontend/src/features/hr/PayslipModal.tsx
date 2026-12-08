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

export function PayslipModal({ item, run, onClose }: PayslipModalProps) {
  if (!item || !run) return null;

  return (
    <>
    <Modal
      open={Boolean(item)}
      onClose={onClose}
      title={`Salary Payslip — ${run.periodLabel}`}
      description={`${item.employeeCode} · ${item.employeeName} (${item.designation})`}
      size="md"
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
          <div>
            <span className="text-muted">Employee:</span>{' '}
            <span className="font-semibold text-foreground">{item.employeeName}</span>
          </div>
          <div>
            <span className="text-muted">Code:</span>{' '}
            <span className="font-mono font-semibold">{item.employeeCode}</span>
          </div>
          <div>
            <span className="text-muted">Department:</span>{' '}
            <span className="font-medium">{item.departmentName || 'General'}</span>
          </div>
          <div>
            <span className="text-muted">Attendance:</span>{' '}
            <span className="font-medium">
              {item.presentDays}/{item.workingDays} days ({item.absentDays} absent)
            </span>
          </div>
          {item.bankName && (
            <div className="col-span-2">
              <span className="text-muted">Bank Account:</span>{' '}
              <span className="font-mono">{item.bankName} — {item.bankAccountNumber || '—'}</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-border p-3 space-y-1.5">
            <div className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400">Earnings</div>
            <div className="flex justify-between">
              <span className="text-muted">Basic Salary</span>
              <span className="tabular-nums">{formatMoney(item.basicSalary)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Allowances</span>
              <span className="tabular-nums">{formatMoney(item.allowances)}</span>
            </div>
            {item.overtimePay > 0 && (
              <div className="flex justify-between">
                <span className="text-muted">Overtime ({item.overtimeHours}h)</span>
                <span className="tabular-nums">{formatMoney(item.overtimePay)}</span>
              </div>
            )}
            <div className="border-t border-border pt-1.5 flex justify-between font-bold">
              <span>Gross Earnings</span>
              <span className="tabular-nums">{formatMoney(item.grossSalary)}</span>
            </div>
          </div>

          <div className="rounded-lg border border-border p-3 space-y-1.5">
            <div className="text-xs font-bold uppercase text-rose-700 dark:text-rose-400">Deductions</div>
            <div className="flex justify-between">
              <span className="text-muted">SSF Employee (11%)</span>
              <span className="tabular-nums">{formatMoney(item.ssfEmployee)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Income Tax (TDS/SST)</span>
              <span className="tabular-nums">{formatMoney(item.tdsTax)}</span>
            </div>
            {item.otherDeductions > 0 && (
              <div className="flex justify-between">
                <span className="text-muted">Other Deductions</span>
                <span className="tabular-nums">{formatMoney(item.otherDeductions)}</span>
              </div>
            )}
            <div className="border-t border-border pt-1.5 flex justify-between text-xs text-muted">
              <span>Employer SSF (20%)</span>
              <span className="tabular-nums">{formatMoney(item.ssfEmployer)}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border-2 border-primary/30 bg-primary/5 px-4 py-3">
          <span className="text-sm font-bold text-foreground">Net Take-Home Salary</span>
          <span className="text-xl font-black text-primary tabular-nums">{formatMoney(item.netSalary)}</span>
        </div>
      </div>
    </Modal>

    <PrintPortal>
      <div className="p-8 text-black bg-white text-sm space-y-5">
        <PrintLetterhead
          variant="full"
          documentTitle="SALARY PAYSLIP"
          documentSubtitle={`${run.periodLabel} · Run ${run.runNumber}`}
        />
        <div className="grid grid-cols-2 gap-2 border border-gray-300 rounded p-3 text-xs">
          <div><strong>Employee:</strong> {item.employeeName} ({item.employeeCode})</div>
          <div><strong>Designation:</strong> {item.designation}</div>
          <div><strong>Department:</strong> {item.departmentName || 'General'}</div>
          <div><strong>Attendance:</strong> {item.presentDays}/{item.workingDays} days ({item.absentDays} absent)</div>
          {item.bankName && (
            <div className="col-span-2">
              <strong>Bank Account:</strong> {item.bankName} — {item.bankAccountNumber || '—'}
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="border border-gray-300 rounded p-3 space-y-1.5">
            <div className="text-xs font-bold uppercase border-b border-gray-300 pb-1">Earnings</div>
            <div className="flex justify-between"><span>Basic Salary</span><span>{formatMoney(item.basicSalary)}</span></div>
            <div className="flex justify-between"><span>Allowances</span><span>{formatMoney(item.allowances)}</span></div>
            {item.overtimePay > 0 && (
              <div className="flex justify-between"><span>Overtime ({item.overtimeHours}h)</span><span>{formatMoney(item.overtimePay)}</span></div>
            )}
            <div className="flex justify-between font-bold border-t border-gray-300 pt-1">
              <span>Gross Earnings</span><span>{formatMoney(item.grossSalary)}</span>
            </div>
          </div>
          <div className="border border-gray-300 rounded p-3 space-y-1.5">
            <div className="text-xs font-bold uppercase border-b border-gray-300 pb-1">Deductions</div>
            <div className="flex justify-between"><span>SSF Employee (11%)</span><span>{formatMoney(item.ssfEmployee)}</span></div>
            <div className="flex justify-between"><span>Income Tax (TDS/SST)</span><span>{formatMoney(item.tdsTax)}</span></div>
            {item.otherDeductions > 0 && (
              <div className="flex justify-between"><span>Other Deductions</span><span>{formatMoney(item.otherDeductions)}</span></div>
            )}
            <div className="flex justify-between text-xs text-gray-600 border-t border-gray-300 pt-1">
              <span>Employer SSF (20%)</span><span>{formatMoney(item.ssfEmployer)}</span>
            </div>
          </div>
        </div>
        <div className="flex justify-between items-center border-2 border-gray-800 rounded p-3 bg-gray-50">
          <span className="font-bold">Net Take-Home Salary</span>
          <span className="text-lg font-black">{formatMoney(item.netSalary)}</span>
        </div>
      </div>
    </PrintPortal>
    </>
  );
}
