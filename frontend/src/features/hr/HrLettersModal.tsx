import { useEffect, useState } from 'react';
import { Award, FileCheck2, FileText, Printer, Receipt } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { PrintLetterhead } from '@/components/print';
import { useBranding } from '@/hooks/useBranding';
import { formatMoney } from '@/lib/money';
import { printThenClear } from '@/lib/print';
import { hrApi } from './api';
import type { AnnualTaxCertificate, HrEmployee } from './types';

type LetterType = 'APPOINTMENT' | 'INCREMENT' | 'EXPERIENCE' | 'TAX_CERTIFICATE';

interface Props {
  employee: HrEmployee | null;
  onClose: () => void;
}

export function HrLettersModal({ employee, onClose }: Props) {
  const { branding } = useBranding();
  const [letterType, setLetterType] = useState<LetterType>('APPOINTMENT');
  const [taxYear, setTaxYear] = useState<number>(new Date().getFullYear());
  const [taxCert, setTaxCert] = useState<AnnualTaxCertificate | null>(null);
  const [loadingTax, setLoadingTax] = useState(false);
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (!employee || letterType !== 'TAX_CERTIFICATE') return;
    let active = true;
    setLoadingTax(true);
    hrApi
      .annualTaxCertificate(employee.id, taxYear)
      .then((data) => {
        if (active) setTaxCert(data);
      })
      .catch(() => {
        if (active) setTaxCert(null);
      })
      .finally(() => {
        if (active) setLoadingTax(false);
      });
    return () => {
      active = false;
    };
  }, [employee, letterType, taxYear]);

  if (!employee) return null;

  const orgName = branding?.name || 'Hospital & Diagnostic Center';
  const today = new Date().toISOString().slice(0, 10);
  const monthlyGross = employee.basicSalary + employee.allowances;

  const renderLetterContent = () => {
    if (letterType === 'APPOINTMENT') {
      return (
        <div className="p-8 bg-white text-black text-sm space-y-5 leading-relaxed">
          <PrintLetterhead
            variant="full"
            documentTitle="LETTER OF APPOINTMENT"
            documentSubtitle={`Ref: HR/APPT/${employee.employeeCode} · Date: ${today}`}
          />
          <div className="space-y-1 text-xs">
            <div className="font-bold text-sm">{employee.fullName}</div>
            <div>Employee Code: <span className="font-mono">{employee.employeeCode}</span></div>
            {employee.phone && <div>Phone: {employee.phone}</div>}
            {employee.citizenshipNumber && <div>Citizenship No.: {employee.citizenshipNumber}</div>}
          </div>
          <p className="font-bold">Subject: Appointment as {employee.designation}</p>
          <p>
            Dear <strong>{employee.fullName}</strong>,
          </p>
          <p>
            We are pleased to formally appoint you to the position of <strong>{employee.designation}</strong>
            {employee.departmentName ? ` in the ${employee.departmentName} Department` : ''} at{' '}
            <strong>{orgName}</strong>, effective from <strong>{employee.joinDate}</strong> on a{' '}
            <strong>{employee.employmentType.replace('_', ' ')}</strong> basis in accordance with the Nepal Labor Act, 2074.
          </p>
          <div className="rounded border border-gray-300 p-4 text-xs space-y-1.5">
            <div className="font-bold uppercase text-gray-700 border-b border-gray-200 pb-1">
              Compensation & Statutory Terms
            </div>
            <div className="flex justify-between"><span>Monthly Basic Salary</span><span className="font-mono font-bold">{formatMoney(employee.basicSalary)}</span></div>
            <div className="flex justify-between"><span>Monthly Allowances</span><span className="font-mono font-bold">{formatMoney(employee.allowances)}</span></div>
            <div className="flex justify-between border-t border-gray-200 pt-1 font-bold"><span>Total Monthly Gross</span><span className="font-mono">{formatMoney(monthlyGross)}</span></div>
            <div className="flex justify-between text-gray-700"><span>Statutory Coverage</span><span>{employee.ssfEnrolled ? 'SSF Enrolled (11% Emp + 20% Empr)' : employee.pfEnrolled ? 'EPF (10% + 10%)' : 'Standard TDS'}</span></div>
            <div className="flex justify-between text-gray-700"><span>Default Shift</span><span>{employee.defaultShift}</span></div>
            {employee.probationEndDate && (
              <div className="flex justify-between text-gray-700"><span>Probation Review Date</span><span>{employee.probationEndDate}</span></div>
            )}
          </div>
          <p>
            You are expected to uphold clinical confidentiality, patient safety protocols, and organizational standards at all times.
            Please sign and return a duplicate copy of this letter as token of your acceptance.
          </p>
          <div className="grid grid-cols-2 gap-8 pt-10 text-xs">
            <div>
              <div className="border-t border-gray-700 pt-1 font-semibold">Authorized Signatory</div>
              <div className="text-gray-600">{orgName}</div>
            </div>
            <div>
              <div className="border-t border-gray-700 pt-1 font-semibold">Accepted By ({employee.fullName})</div>
              <div className="text-gray-600">Signature & Date</div>
            </div>
          </div>
        </div>
      );
    }

    if (letterType === 'INCREMENT') {
      return (
        <div className="p-8 bg-white text-black text-sm space-y-5 leading-relaxed">
          <PrintLetterhead
            variant="full"
            documentTitle="SALARY REVISION / INCREMENT LETTER"
            documentSubtitle={`Ref: HR/REV/${employee.employeeCode} · Date: ${today}`}
          />
          <div className="text-xs space-y-0.5">
            <div className="font-bold text-sm">{employee.fullName} ({employee.employeeCode})</div>
            <div>{employee.designation}{employee.departmentName ? ` · ${employee.departmentName}` : ''}</div>
          </div>
          <p>
            Dear <strong>{employee.fullName}</strong>,
          </p>
          <p>
            In recognition of your dedicated clinical and operational contributions to <strong>{orgName}</strong>,
            management is pleased to confirm your revised monthly compensation structure as detailed below:
          </p>
          <div className="rounded border border-gray-300 p-4 text-xs space-y-1.5">
            <div className="flex justify-between"><span>Revised Basic Salary</span><span className="font-mono font-bold">{formatMoney(employee.basicSalary)}</span></div>
            <div className="flex justify-between"><span>Revised Monthly Allowances</span><span className="font-mono font-bold">{formatMoney(employee.allowances)}</span></div>
            <div className="flex justify-between border-t border-gray-200 pt-1.5 text-sm font-bold">
              <span>Revised Monthly Gross</span>
              <span className="font-mono">{formatMoney(monthlyGross)}</span>
            </div>
            <div className="flex justify-between text-gray-600"><span>Annualized Gross (12 Months)</span><span className="font-mono">{formatMoney(monthlyGross * 12)}</span></div>
          </div>
          <p>All other terms and conditions of your employment remain unchanged. We look forward to your continued excellence.</p>
          <div className="pt-10 text-xs">
            <div className="w-56 border-t border-gray-700 pt-1 font-semibold">Hospital Administration / HR</div>
            <div className="text-gray-600">{orgName}</div>
          </div>
        </div>
      );
    }

    if (letterType === 'EXPERIENCE') {
      return (
        <div className="p-8 bg-white text-black text-sm space-y-5 leading-relaxed">
          <PrintLetterhead
            variant="full"
            documentTitle="EXPERIENCE & RELIEVING CERTIFICATE"
            documentSubtitle={`Ref: HR/EXP/${employee.employeeCode} · Date: ${today}`}
          />
          <p className="text-center font-bold uppercase tracking-wide underline">TO WHOM IT MAY CONCERN</p>
          <p>
            This is to certify that <strong>{employee.fullName}</strong> (Employee Code:{' '}
            <span className="font-mono">{employee.employeeCode}</span>
            {employee.citizenshipNumber ? `, Citizenship No.: ${employee.citizenshipNumber}` : ''}
            {employee.licenseNumber ? `, ${employee.licenseCouncil || 'Council'} Reg. No.: ${employee.licenseNumber}` : ''})
            was employed with <strong>{orgName}</strong> as <strong>{employee.designation}</strong>
            {employee.departmentName ? ` in the ${employee.departmentName} Department` : ''} from{' '}
            <strong>{employee.joinDate}</strong> to <strong>{employee.exitDate || today}</strong>.
          </p>
          <p>
            During their tenure with us, we found <strong>{employee.fullName}</strong> to be sincere, diligent,
            professionally competent, and committed to patient care. They have completed all handover responsibilities
            and have no pending dues against the organization.
          </p>
          <p>We wish them every success in their future endeavors.</p>
          <div className="pt-12 text-xs">
            <div className="w-60 border-t border-gray-700 pt-1 font-semibold">Medical Director / HR Manager</div>
            <div className="text-gray-600">{orgName}</div>
          </div>
        </div>
      );
    }

    // ANNUAL IRD TAX CERTIFICATE
    return (
      <div className="p-8 bg-white text-black text-xs space-y-4">
        <PrintLetterhead
          variant="full"
          documentTitle="ANNUAL SALARY & IRD TAX WITHHELD CERTIFICATE"
          documentSubtitle={`Income Tax Act 2058 (Nepal) · Calendar Year ${taxYear} · Issued ${today}`}
        />
        <div className="grid grid-cols-2 gap-2 rounded border border-gray-300 p-3">
          <div><strong>Employee:</strong> {employee.fullName} ({employee.employeeCode})</div>
          <div><strong>Designation:</strong> {employee.designation}</div>
          <div><strong>PAN Number:</strong> <span className="font-mono">{employee.panNumber || 'Not Registered'}</span></div>
          <div><strong>SSF SSID:</strong> <span className="font-mono">{employee.ssfNumber || '—'}</span></div>
          <div><strong>Marital Status:</strong> {employee.maritalStatus}</div>
          <div><strong>Months Paid ({taxYear}):</strong> {taxCert?.monthsPaid ?? 0}</div>
        </div>

        {loadingTax ? (
          <div className="py-8 text-center text-gray-500">Aggregating payroll records…</div>
        ) : !taxCert || taxCert.monthsPaid === 0 ? (
          <div className="rounded border border-gray-300 p-4 text-center text-gray-600">
            No approved or paid payroll runs found for {employee.fullName} in {taxYear}.
          </div>
        ) : (
          <>
            <table className="w-full border-collapse border border-gray-300 text-[11px]">
              <thead className="bg-gray-100">
                <tr>
                  <th className="border border-gray-300 px-2 py-1.5 text-left">Period</th>
                  <th className="border border-gray-300 px-2 py-1.5 text-right">Gross</th>
                  <th className="border border-gray-300 px-2 py-1.5 text-right">SSF / PF</th>
                  <th className="border border-gray-300 px-2 py-1.5 text-right">CIT</th>
                  <th className="border border-gray-300 px-2 py-1.5 text-right">1% SST (11111)</th>
                  <th className="border border-gray-300 px-2 py-1.5 text-right">TDS (11112)</th>
                  <th className="border border-gray-300 px-2 py-1.5 text-right">Net Paid</th>
                </tr>
              </thead>
              <tbody>
                {taxCert.monthlyBreakdown.map((m, idx) => (
                  <tr key={idx}>
                    <td className="border border-gray-300 px-2 py-1">{m.periodLabel}</td>
                    <td className="border border-gray-300 px-2 py-1 text-right font-mono">{formatMoney(m.grossSalary)}</td>
                    <td className="border border-gray-300 px-2 py-1 text-right font-mono">{formatMoney(m.ssfOrPfEmployee)}</td>
                    <td className="border border-gray-300 px-2 py-1 text-right font-mono">{formatMoney(m.citDeduction)}</td>
                    <td className="border border-gray-300 px-2 py-1 text-right font-mono">{formatMoney(m.sstTax)}</td>
                    <td className="border border-gray-300 px-2 py-1 text-right font-mono">{formatMoney(m.incomeTaxTds)}</td>
                    <td className="border border-gray-300 px-2 py-1 text-right font-mono font-semibold">{formatMoney(m.netSalary)}</td>
                  </tr>
                ))}
                <tr className="bg-gray-100 font-bold">
                  <td className="border border-gray-300 px-2 py-1.5">TOTAL ({taxYear})</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{formatMoney(taxCert.totalGross)}</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">
                    {formatMoney(taxCert.totalSsfEmployee + taxCert.totalPfEmployee)}
                  </td>
                  <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{formatMoney(taxCert.totalCit)}</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{formatMoney(taxCert.totalSst)}</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{formatMoney(taxCert.totalIncomeTax)}</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{formatMoney(taxCert.totalNetPaid)}</td>
                </tr>
              </tbody>
            </table>

            <div className="rounded border-2 border-gray-800 bg-gray-50 p-3 flex items-center justify-between">
              <div>
                <div className="font-bold">Total Income Tax &amp; SST Deducted at Source (e-TDS)</div>
                <div className="text-[11px] text-gray-600">
                  Employer SSF Contribution (20%): {formatMoney(taxCert.totalSsfEmployer)}
                </div>
              </div>
              <div className="font-mono text-base font-black">{formatMoney(taxCert.totalTaxWithheld)}</div>
            </div>
          </>
        )}

        <div className="pt-8 text-xs">
          <div className="w-60 border-t border-gray-700 pt-1 font-semibold">Finance / Accounts Authorized Signatory</div>
          <div className="text-gray-600">{orgName}</div>
        </div>
      </div>
    );
  };

  return (
    <>
      <Modal
        open={Boolean(employee)}
        onClose={onClose}
        title={`Official HR Letters & Tax Certificate · ${employee.fullName}`}
        size="xl"
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap gap-1 rounded-xl border border-border bg-surface-muted/40 p-1">
              {[
                { key: 'APPOINTMENT' as const, label: 'Appointment Letter', icon: FileText },
                { key: 'INCREMENT' as const, label: 'Increment Letter', icon: Award },
                { key: 'EXPERIENCE' as const, label: 'Experience / Relieving', icon: FileCheck2 },
                { key: 'TAX_CERTIFICATE' as const, label: 'IRD Annual Tax Cert', icon: Receipt },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setLetterType(t.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                      letterType === t.key
                        ? 'bg-foreground text-surface shadow-sm'
                        : 'text-muted hover:text-foreground'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              {letterType === 'TAX_CERTIFICATE' && (
                <select
                  value={taxYear}
                  onChange={(e) => setTaxYear(Number(e.target.value))}
                  className="h-8 rounded-lg border border-border bg-surface px-2 text-xs font-mono"
                >
                  {[new Date().getFullYear(), new Date().getFullYear() - 1, new Date().getFullYear() - 2].map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              )}
              <Button
                size="sm"
                onClick={() => {
                  setPrinting(true);
                  printThenClear(() => setPrinting(false));
                }}
              >
                <Printer className="h-3.5 w-3.5" /> Print A4 Letterhead
              </Button>
            </div>
          </div>

          <div className="max-h-[65vh] overflow-y-auto rounded-xl border border-border shadow-inner">
            {renderLetterContent()}
          </div>
        </div>
      </Modal>
      {printing && <PrintPortal>{renderLetterContent()}</PrintPortal>}
    </>
  );
}
