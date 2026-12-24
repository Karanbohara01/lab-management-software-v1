import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, CheckCircle2, FileText, QrCode, ShieldCheck, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { buttonClasses } from './buttonStyles';

type ReportTab = 'cbc' | 'culture';

const CBC_ROWS = [
  { name: 'Hemoglobin (HGB)', value: '12.6', unit: 'g/dL', range: '11.5 – 16.0', flag: 'NORMAL' as const },
  { name: 'Total Leukocyte Count (WBC)', value: '13.4', unit: '10*3/uL', range: '4.0 – 11.0', flag: 'HIGH' as const },
  { name: 'Neutrophils (%)', value: '78.2', unit: '%', range: '40.0 – 75.0', flag: 'HIGH' as const },
  { name: 'Platelet Count (PLT)', value: '248', unit: '10*3/uL', range: '150 – 450', flag: 'NORMAL' as const },
  { name: 'Fasting Blood Glucose', value: '118', unit: 'mg/dL', range: '70 – 100', flag: 'HIGH' as const },
  { name: 'Serum Creatinine', value: '0.84', unit: 'mg/dL', range: '0.60 – 1.10', flag: 'NORMAL' as const },
];

const CULTURE_ANTIBIOGRAM = [
  { sensitive: 'Nitrofurantoin', resistant: 'Ampicillin', intermediate: 'Meropenem' },
  { sensitive: 'Colistin', resistant: 'Ciprofloxacin', intermediate: 'Cefuroxime' },
  { sensitive: 'Polymyxin-B', resistant: 'Ceftriaxone', intermediate: '' },
  { sensitive: 'Amikacin', resistant: 'Co-trimoxazole', intermediate: '' },
];

/**
 * Interactive preview of an authentic LIMS Nepal letterhead report (CBC + Biochemistry and
 * Urine Culture & Sensitivity with 3-column S/R/I table & QR verification badge).
 * Renders as a native mobile bottom sheet on < sm and a crisp centered modal on desktop.
 */
export function SampleReportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const titleId = useId();
  const [tab, setTab] = useState<ReportTab>('cbc');

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/60 backdrop-blur-sm sm:items-center sm:p-5"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-border bg-surface shadow-2xl sm:rounded-2xl"
      >
        {/* Brand accent hairline */}
        <div className="h-[3px] w-full shrink-0 bg-gradient-to-r from-primary via-sky-500 to-success" aria-hidden />

        {/* Mobile sheet grab handle */}
        <div className="flex justify-center pt-2 sm:hidden" aria-hidden>
          <span className="h-1 w-10 rounded-full bg-border" />
        </div>

        {/* Modal header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border bg-surface-muted/45 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                <FileText className="h-3 w-3" aria-hidden />
                Live Report Sample
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                <ShieldCheck className="h-3 w-3" aria-hidden />
                QR Verified PDF
              </span>
            </div>
            <h2 id={titleId} className="mt-1 font-display text-heading-4 font-bold text-foreground sm:text-heading-3">
              Exact Letterhead Report Your Patients Receive
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close sample report preview"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-muted transition-colors hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        {/* Report type switcher */}
        <div className="flex shrink-0 items-center gap-2 border-b border-border bg-surface px-4 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={() => setTab('cbc')}
            aria-pressed={tab === 'cbc'}
            className={cn(
              'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all',
              tab === 'cbc'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'bg-surface-muted/70 text-muted-foreground hover:bg-surface-muted hover:text-foreground',
            )}
          >
            CBC &amp; Biochemistry
          </button>
          <button
            type="button"
            onClick={() => setTab('culture')}
            aria-pressed={tab === 'culture'}
            className={cn(
              'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all',
              tab === 'culture'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'bg-surface-muted/70 text-muted-foreground hover:bg-surface-muted hover:text-foreground',
            )}
          >
            Urine Culture &amp; Sensitivity (S/R/I)
          </button>
        </div>

        {/* Simulated A4 Paper Report Preview */}
        <div className="flex-1 overflow-y-auto bg-slate-100/80 p-3 sm:p-5">
          <div className="mx-auto rounded-xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm sm:p-6">
            {/* Letterhead Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-[#0A487F] pb-3.5">
              <div>
                <p className="font-display text-sm font-extrabold tracking-tight text-[#0A487F] sm:text-base">
                  EVEREST DIAGNOSTIC &amp; PATHOLOGY LAB
                </p>
                <p className="text-[11px] text-slate-500">
                  Maharajgunj, Kathmandu · Tel: +977-01-4412890 · NPHL Reg. #0428-KTM
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <QrCode className="h-8 w-8 text-[#0A487F]" aria-hidden />
                <div className="leading-tight">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">QR Authentic</p>
                  <p className="font-mono text-[10px] text-slate-500">Scan for online PDF</p>
                </div>
              </div>
            </div>

            {/* Patient & Specimen Banner */}
            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-lg border border-slate-200 bg-slate-50/75 px-3 py-2.5 text-[11px] sm:grid-cols-4">
              <div>
                <span className="block text-[10px] uppercase text-slate-400">Patient</span>
                <span className="font-semibold text-slate-900">Mrs. Sanjana Thapa</span>
              </div>
              <div>
                <span className="block text-[10px] uppercase text-slate-400">Age / Sex · MRN</span>
                <span className="font-mono font-medium text-slate-800">34Y / F · P001042</span>
              </div>
              <div>
                <span className="block text-[10px] uppercase text-slate-400">Reported (AD / BS)</span>
                <span className="font-mono font-medium text-slate-800">2083-09-09 BS</span>
              </div>
              <div>
                <span className="block text-[10px] uppercase text-slate-400">Referred By</span>
                <span className="font-medium text-slate-800">Dr. R. Adhikari, MD</span>
              </div>
            </div>

            {tab === 'cbc' ? (
              <div className="mt-4 overflow-x-auto">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#0A487F]">
                  Hematology &amp; Clinical Biochemistry
                </p>
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-2 pr-3">Investigation</th>
                      <th className="px-2 py-2 text-right">Result</th>
                      <th className="px-2 py-2">Unit</th>
                      <th className="px-2 py-2">Reference Range</th>
                      <th className="py-2 pl-2 text-right">Flag</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {CBC_ROWS.map((row) => (
                      <tr key={row.name} className={row.flag === 'HIGH' ? 'bg-amber-50/55' : undefined}>
                        <td className="py-2 pr-3 font-medium text-slate-800">{row.name}</td>
                        <td
                          className={cn(
                            'px-2 py-2 text-right font-mono font-bold tabular-nums',
                            row.flag === 'HIGH' ? 'text-amber-700' : 'text-slate-900',
                          )}
                        >
                          {row.value}
                        </td>
                        <td className="px-2 py-2 text-[11px] text-slate-500">{row.unit}</td>
                        <td className="px-2 py-2 font-mono text-[11px] text-slate-500">{row.range}</td>
                        <td className="py-2 pl-2 text-right">
                          <span
                            className={cn(
                              'inline-flex rounded px-1.5 py-0.5 text-[10px] font-bold',
                              row.flag === 'HIGH'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-50 text-emerald-700',
                            )}
                          >
                            {row.flag}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#0A487F]">
                  Microbiology — Urine Culture &amp; Sensitivity (C/S)
                </p>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Culture Result: </span>
                  <span className="font-semibold text-slate-900">
                    Escherichia coli isolated in significant count (&gt;10^5 CFU/mL)
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-slate-200 text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 text-[11px] font-bold text-slate-700">
                        <th className="border border-slate-200 px-3 py-2 text-emerald-800">Sensitive Antibiotics</th>
                        <th className="border border-slate-200 px-3 py-2 text-rose-800">Resistant Antibiotics</th>
                        <th className="border border-slate-200 px-3 py-2 text-amber-800">Intermediate Antibiotics</th>
                      </tr>
                    </thead>
                    <tbody>
                      {CULTURE_ANTIBIOGRAM.map((r, idx) => (
                        <tr key={idx}>
                          <td className="border border-slate-200 px-3 py-1.5 font-medium text-slate-800">{r.sensitive}</td>
                          <td className="border border-slate-200 px-3 py-1.5 text-slate-700">{r.resistant}</td>
                          <td className="border border-slate-200 px-3 py-1.5 text-slate-600">{r.intermediate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Pathologist Sign-off Footer */}
            <div className="mt-5 flex flex-wrap items-end justify-between gap-4 border-t border-slate-200 pt-3 text-[11px]">
              <div className="flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="font-medium">Two-step Technician Verified &amp; Pathologist Approved</span>
              </div>
              <div className="text-right leading-tight">
                <p className="font-display font-bold text-slate-900">Dr. S. K. Shrestha, MD (Pathology)</p>
                <p className="font-mono text-[10px] text-slate-500">NMC No. 14820 · Digitally Signed</p>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Footer CTA */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-t border-border bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-3.5">
          <p className="text-xs text-muted">
            Customize with your lab letterhead, digital signatures, and auto WhatsApp/SMS delivery.
          </p>
          <Link
            to="/signup"
            onClick={onClose}
            className={buttonClasses({ variant: 'primary', size: 'md', className: 'w-full rounded-xl sm:w-auto sm:rounded-lg' })}
          >
            Start 14-day free trial
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </div>
    </div>,
    document.body,
  );
}
