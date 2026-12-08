import { useEffect, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import type { Account } from '@/features/accounting/types';
import { hrApi } from './api';
import type {
  AttendanceStatus,
  BiometricImportResult,
  BiometricPunchRow,
  PayrollItem,
  PayrollRunDetail,
  ShiftCode,
} from './types';

/* ── Edit DRAFT Payroll Item Modal ──────────────────────────────────────── */

interface EditPayrollItemModalProps {
  runId: number | null;
  item: PayrollItem | null;
  onClose: () => void;
  onUpdated: (detail: PayrollRunDetail) => void;
}

export function EditPayrollItemModal({ runId, item, onClose, onUpdated }: EditPayrollItemModalProps) {
  const toast = useToast();
  const [otHours, setOtHours] = useState('0');
  const [nightAllow, setNightAllow] = useState('0');
  const [bonus, setBonus] = useState('0');
  const [festivalBonus, setFestivalBonus] = useState('0');
  const [advanceRecovery, setAdvanceRecovery] = useState('0');
  const [otherDeductions, setOtherDeductions] = useState('0');
  const [manualTds, setManualTds] = useState('');
  const [clearManualTds, setClearManualTds] = useState(false);
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!item) return;
    setOtHours(String(item.overtimeHours ?? 0));
    setNightAllow(String(item.nightShiftAllowance ?? 0));
    setBonus(String(item.bonus ?? 0));
    setFestivalBonus(String(item.festivalBonus ?? 0));
    setAdvanceRecovery(String(item.advanceRecovery ?? 0));
    setOtherDeductions(String(item.otherDeductions ?? 0));
    setManualTds(item.manualTdsOverride ? String(item.tdsTax) : '');
    setClearManualTds(false);
    setRemarks(item.adjustmentRemarks ?? '');
  }, [item]);

  if (!item || !runId) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await hrApi.updatePayrollItem(runId, item.id, {
        overtimeHours: Number(otHours) || 0,
        nightShiftAllowance: Number(nightAllow) || 0,
        bonus: Number(bonus) || 0,
        festivalBonus: Number(festivalBonus) || 0,
        advanceRecovery: Number(advanceRecovery) || 0,
        otherDeductions: Number(otherDeductions) || 0,
        manualTdsTax: !clearManualTds && manualTds.trim() !== '' ? Number(manualTds) : undefined,
        clearManualTds,
        adjustmentRemarks: remarks.trim() || undefined,
      });
      toast.success(`Recalculated payslip for ${item.employeeName}`);
      onUpdated(updated);
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to update payroll item');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(item)}
      onClose={onClose}
      title={`Adjust Payslip — ${item.employeeName}`}
      description={`${item.employeeCode} · ${item.designation} · Tax & Net Pay recalculate automatically`}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={handleSave} loading={saving}>Save & Recalculate</Button>
        </>
      }
    >
      <div className="space-y-3.5">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Input label="Overtime Hours" type="number" min="0" step="0.5" value={otHours} onChange={(e) => setOtHours(e.target.value)} />
          <Input label="Night-Shift Allow." type="number" min="0" value={nightAllow} onChange={(e) => setNightAllow(e.target.value)} />
          <Input label="Bonus / Incentive" type="number" min="0" value={bonus} onChange={(e) => setBonus(e.target.value)} />
          <Input label="Dashain / Festival" type="number" min="0" value={festivalBonus} onChange={(e) => setFestivalBonus(e.target.value)} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input label="Advance EMI Recovery" type="number" min="0" value={advanceRecovery} onChange={(e) => setAdvanceRecovery(e.target.value)} />
          <Input label="Other Deductions" type="number" min="0" value={otherDeductions} onChange={(e) => setOtherDeductions(e.target.value)} />
          <Input
            label="Manual TDS Override (optional)"
            type="number"
            min="0"
            placeholder="Auto IRD slab"
            value={manualTds}
            onChange={(e) => {
              setManualTds(e.target.value);
              setClearManualTds(false);
            }}
          />
        </div>
        {item.manualTdsOverride && (
          <label className="inline-flex items-center gap-2 text-xs text-muted cursor-pointer">
            <input
              type="checkbox"
              checked={clearManualTds}
              onChange={(e) => {
                setClearManualTds(e.target.checked);
                if (e.target.checked) setManualTds('');
              }}
              className="h-4 w-4 accent-primary"
            />
            Reset to automatic Nepal IRD slab tax calculation
          </label>
        )}
        <Input
          label="Adjustment Remarks (Printed on Payslip)"
          placeholder="e.g. Dashain festival allowance + OT adjustment"
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
        />
      </div>
    </Modal>
  );
}

/* ── Payment / Statutory Remittance Modal (Bank/Cash GL Picker) ─────────── */

export type RemitMode = 'PAY_NET' | 'REMIT_SSF' | 'REMIT_TDS';

interface PayrollPaymentModalProps {
  mode: RemitMode | null;
  run: PayrollRunDetail | null;
  cashBankAccounts: Account[];
  onClose: () => void;
  onCompleted: (detail: PayrollRunDetail) => void;
}

export function PayrollPaymentModal({
  mode,
  run,
  cashBankAccounts,
  onClose,
  onCompleted,
}: PayrollPaymentModalProps) {
  const toast = useToast();
  const [accountId, setAccountId] = useState('');
  const [voucherRef, setVoucherRef] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!mode) return;
    const defaultBank =
      cashBankAccounts.find((a) => a.code === '1020') ??
      cashBankAccounts[0];
    setAccountId(defaultBank ? String(defaultBank.id) : '');
    setVoucherRef('');
  }, [mode, cashBankAccounts]);

  if (!mode || !run) return null;

  const totalSsfPfCit =
    run.summary.totalSsfEmployee +
    run.summary.totalSsfEmployer +
    run.summary.totalPfEmployee +
    run.summary.totalPfEmployer +
    run.summary.totalCit;

  const amount =
    mode === 'PAY_NET'
      ? run.summary.totalNetPay
      : mode === 'REMIT_SSF'
        ? totalSsfPfCit
        : run.summary.totalTds;

  const title =
    mode === 'PAY_NET'
      ? `Disburse Net Salaries — ${run.summary.periodLabel}`
      : mode === 'REMIT_SSF'
        ? `Remit SSF / PF / CIT — ${run.summary.periodLabel}`
        : `Deposit IRD e-TDS — ${run.summary.periodLabel}`;

  const desc =
    mode === 'PAY_NET'
      ? 'Clears 2300 Net Salaries Payable and credits the selected Bank/Cash GL account.'
      : mode === 'REMIT_SSF'
        ? 'Clears 2310 SSF / PF / CIT Payable and records official SSF Nepal submission reference.'
        : 'Clears 2110 TDS Payable and records official IRD e-TDS voucher reference.';

  const handleSubmit = async () => {
    if (mode !== 'PAY_NET' && !voucherRef.trim()) {
      toast.error('Please enter the official SSF / IRD voucher reference number');
      return;
    }
    setSaving(true);
    try {
      const payAccId = accountId ? Number(accountId) : undefined;
      let updated: PayrollRunDetail;
      if (mode === 'PAY_NET') {
        updated = await hrApi.markPayrollPaid(run.summary.id, payAccId);
        toast.success('Net salaries disbursed & posted to Accounting GL');
      } else if (mode === 'REMIT_SSF') {
        updated = await hrApi.remitSsf(run.summary.id, {
          paymentAccountId: payAccId,
          voucherRef: voucherRef.trim(),
        });
        toast.success('SSF / PF / CIT remittance recorded & posted to Accounting GL');
      } else {
        updated = await hrApi.remitTds(run.summary.id, {
          paymentAccountId: payAccId,
          voucherRef: voucherRef.trim(),
        });
        toast.success('IRD e-TDS deposit recorded & posted to Accounting GL');
      }
      onCompleted(updated);
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Transaction failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(mode)}
      onClose={onClose}
      title={title}
      description={desc}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={handleSubmit} loading={saving}>Confirm & Post GL</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-primary/25 bg-primary/5 p-3.5 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase text-muted">Amount to Post</span>
          <span className="text-xl font-black text-primary tabular-nums">{formatMoney(amount)}</span>
        </div>

        <Select
          label="Disburse / Pay From GL Account *"
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
          options={
            cashBankAccounts.length > 0
              ? cashBankAccounts.map((a) => ({
                  value: String(a.id),
                  label: `${a.code} — ${a.name}`,
                }))
              : [{ value: '', label: '1020 — Default Operating Bank Account' }]
          }
        />

        {mode !== 'PAY_NET' && (
          <Input
            label={mode === 'REMIT_SSF' ? 'SSF Portal Submission / Bank Voucher No. *' : 'IRD e-TDS EBP / Revenue Voucher No. *'}
            placeholder={mode === 'REMIT_SSF' ? 'e.g. SSF-2083-08-99412' : 'e.g. IRD-ETDS-2083-55410'}
            value={voucherRef}
            onChange={(e) => setVoucherRef(e.target.value)}
          />
        )}
      </div>
    </Modal>
  );
}

/* ── Biometric Device CSV Import Modal (ZKTeco / eSSL) ──────────────────── */

interface BiometricImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}

export function BiometricImportModal({ open, onClose, onImported }: BiometricImportModalProps) {
  const toast = useToast();
  const [csvText, setCsvText] = useState('');
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<BiometricImportResult | null>(null);

  const downloadTemplate = () => {
    const sample = [
      'employeeCode,attendanceDate,checkInTime,checkOutTime,status,shiftCode,overtimeHours,remarks',
      `EMP-0001,${new Date().toISOString().slice(0, 10)},08:55,17:30,PRESENT,DAY,0.5,ZKTeco Door 1`,
      `EMP-0002,${new Date().toISOString().slice(0, 10)},20:00,07:00,PRESENT,NIGHT,1.0,Night Lab Duty`,
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'biometric-attendance-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFile = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result ?? ''));
    reader.readAsText(file);
  };

  const parseCsvRows = (text: string): BiometricPunchRow[] => {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return [];
    const firstLine = lines[0] ?? '';
    const startIdx = firstLine.toLowerCase().includes('employeecode') ? 1 : 0;
    const rows: BiometricPunchRow[] = [];
    for (let i = startIdx; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue;
      const cols = line.split(',').map((c) => c.trim());
      if (cols.length < 2 || !cols[0] || !cols[1]) continue;
      rows.push({
        employeeCode: cols[0],
        attendanceDate: cols[1],
        checkInTime: cols[2] || undefined,
        checkOutTime: cols[3] || undefined,
        status: (cols[4]?.toUpperCase() as AttendanceStatus) || 'PRESENT',
        shiftCode: (cols[5]?.toUpperCase() as ShiftCode) || undefined,
        overtimeHours: cols[6] ? Number(cols[6]) || 0 : 0,
        remarks: cols[7] || undefined,
      });
    }
    return rows;
  };

  const handleImport = async () => {
    const rows = parseCsvRows(csvText);
    if (rows.length === 0) {
      toast.error('No valid CSV rows found. Use format: employeeCode,YYYY-MM-DD,checkIn,checkOut,status,shift,otHours');
      return;
    }
    setImporting(true);
    try {
      const res = await hrApi.importBiometric(rows);
      setResult(res);
      toast.success(`Imported ${res.importedCount} punches (${res.skippedCount} skipped)`);
      onImported();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Biometric import failed');
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        setResult(null);
        onClose();
      }}
      title="Import Biometric Attendance CSV (ZKTeco / eSSL)"
      description="Upload or paste daily punch logs to batch-sync attendance, night shifts, and overtime hours."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Close</Button>
          <Button onClick={handleImport} loading={importing}>
            <Upload className="h-4 w-4" /> Import Punches
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted/30 p-3 text-xs">
          <div>
            <div className="font-semibold text-foreground">CSV Columns</div>
            <div className="font-mono text-[11px] text-muted">
              employeeCode, attendanceDate (YYYY-MM-DD), checkIn, checkOut, status, shiftCode, overtimeHours, remarks
            </div>
          </div>
          <Button size="sm" variant="secondary" onClick={downloadTemplate}>
            <Download className="h-3.5 w-3.5" /> Sample CSV
          </Button>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-foreground">Upload CSV File</label>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
            className="block w-full text-xs text-muted file:mr-3 file:rounded-md file:border file:border-border file:bg-surface-muted file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-foreground">Or Paste CSV Rows</label>
          <textarea
            rows={6}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="EMP-0001,2026-12-08,09:00,17:30,PRESENT,DAY,0.5,Biometric"
            className="w-full rounded-lg border border-border bg-surface p-2.5 font-mono text-xs text-foreground focus:border-primary focus:outline-none"
          />
        </div>

        {result && (
          <div className="rounded-lg border border-border bg-surface-muted/40 p-3 text-xs space-y-1">
            <div className="font-semibold text-foreground">
              Result: <span className="text-emerald-600">{result.importedCount} imported</span> ·{' '}
              <span className="text-amber-600">{result.skippedCount} skipped</span>
            </div>
            {result.errors.length > 0 && (
              <ul className="list-disc pl-4 text-rose-600 max-h-24 overflow-y-auto">
                {result.errors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
