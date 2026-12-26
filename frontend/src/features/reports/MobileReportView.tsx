import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  FlaskConical,
  ShieldCheck,
  Smartphone,
  User,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/cn';
import { genderLabel } from '@/features/patients/constants';
import { adToBs } from '@/lib/nepaliDate';
import { useT } from '@/i18n';
import type { ResultFlag } from '@/features/results/types';
import { ReportDocument } from './ReportDocument';
import type { ReportDetail, ReportPageLayout, ReportParameterLine, ReportTestBlock } from './types';
import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE } from './types';

function isFlagAbnormal(flag: ResultFlag | string | null | undefined): boolean {
  return (
    flag === 'LOW' ||
    flag === 'HIGH' ||
    flag === 'CRITICAL_LOW' ||
    flag === 'CRITICAL_HIGH' ||
    flag === 'ABNORMAL'
  );
}

function isFlagCritical(flag: ResultFlag | string | null | undefined): boolean {
  return flag === 'CRITICAL_LOW' || flag === 'CRITICAL_HIGH';
}

function flagMeta(flag: ResultFlag | string | null | undefined): {
  arrow: string;
  label: string;
  valueClass: string;
  pillClass: string;
} {
  switch (flag) {
    case 'CRITICAL_HIGH':
      return {
        arrow: '↑↑',
        label: 'CRIT HIGH',
        valueClass: 'text-danger font-extrabold',
        pillClass: 'bg-danger text-white',
      };
    case 'CRITICAL_LOW':
      return {
        arrow: '↓↓',
        label: 'CRIT LOW',
        valueClass: 'text-danger font-extrabold',
        pillClass: 'bg-danger text-white',
      };
    case 'HIGH':
      return {
        arrow: '↑',
        label: 'HIGH',
        valueClass: 'text-amber-600 dark:text-amber-400 font-bold',
        pillClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30',
      };
    case 'LOW':
      return {
        arrow: '↓',
        label: 'LOW',
        valueClass: 'text-amber-600 dark:text-amber-400 font-bold',
        pillClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30',
      };
    case 'ABNORMAL':
      return {
        arrow: '!',
        label: 'ABNORMAL',
        valueClass: 'text-amber-600 dark:text-amber-400 font-bold',
        pillClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30',
      };
    default:
      return {
        arrow: '',
        label: '',
        valueClass: 'text-foreground font-bold',
        pillClass: '',
      };
  }
}

function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const ad = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const bs = adToBs(d);
  return bs ? `${ad} (${bs} BS)` : ad;
}

interface ParsedCulture {
  outcome?: string;
  organism?: string;
  colonyCount?: string;
  comment?: string;
  antibiogram?: Array<{ antibiotic?: string; name?: string; sensitivity?: string; result?: string; mic?: string }>;
}

function parseCulture(raw: string | null | undefined): ParsedCulture | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ParsedCulture;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Auto-scaled Fit-to-Screen A4 Report Preview for narrow phones.
 * Measures container width via ResizeObserver and scales the 794px A4 document smoothly
 * so the entire sheet fits edge-to-edge with zero horizontal scrolling.
 */
function AutoFitA4Sheet({
  report,
  pageLayout,
  isPreview,
}: {
  report: ReportDetail;
  pageLayout?: ReportPageLayout;
  isPreview?: boolean;
}) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.45);
  const [scaledHeight, setScaledHeight] = useState<number | null>(null);

  const A4_WIDTH = 794;

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    const recalc = () => {
      const avail = outer.clientWidth;
      if (avail <= 0) return;
      const nextScale = Math.min(1, avail / A4_WIDTH);
      setScale(nextScale);
      const naturalH = inner.scrollHeight;
      if (naturalH > 0) {
        setScaledHeight(Math.ceil(naturalH * nextScale));
      }
    };

    recalc();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(recalc) : null;
    ro?.observe(outer);
    ro?.observe(inner);
    return () => ro?.disconnect();
  }, [report, pageLayout]);

  return (
    <div
      ref={outerRef}
      className="w-full overflow-hidden rounded-2xl border border-border bg-white shadow-card"
      style={scaledHeight ? { height: `${scaledHeight}px` } : undefined}
    >
      <div
        ref={innerRef}
        style={{
          width: `${A4_WIDTH}px`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      >
        <ReportDocument report={report} pageLayout={pageLayout} isPreview={isPreview} />
      </div>
    </div>
  );
}

/**
 * Native Mobile Clinical Report Reader (Apple Health / LabCorp style).
 * Stacks analyte name + reference range cleanly on the left and bold color-coded value + unit
 * on the right — zero horizontal scrolling, crisp native typography in both light & dark modes.
 */
function MobileReportCards({ report }: { report: ReportDetail }) {
  const t = useT();
  const [onlyAbnormal, setOnlyAbnormal] = useState(false);

  const tests = report.tests ?? [];
  const signatories = report.signatories ?? [];

  const stats = useMemo(() => {
    let total = 0;
    let abnormal = 0;
    let critical = 0;
    for (const test of tests) {
      for (const p of test.parameters ?? []) {
        total++;
        if (isFlagAbnormal(p.flag)) abnormal++;
        if (isFlagCritical(p.flag)) critical++;
      }
    }
    return { total, abnormal, critical };
  }, [tests]);

  return (
    <div className="space-y-3">
      {/* Patient & Report Header Card */}
      <div className="rounded-2xl border border-border bg-surface p-3.5 shadow-card space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20">
              <User className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-bold text-foreground truncate">
                {report.patientName}
              </h2>
              <p className="text-[11px] text-muted truncate">
                {report.patientMrn} ·{' '}
                {report.patientAgeYears != null ? `${report.patientAgeYears} yrs` : '—'} ·{' '}
                {genderLabel(report.patientGender)}
              </p>
            </div>
          </div>
          <Badge tone={REPORT_STATUS_TONE[report.status]}>{t(REPORT_STATUS_LABEL[report.status])}</Badge>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface-muted/60 p-2.5 text-[11px]">
          <div className="min-w-0">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted">
              {t('Order No.')}
            </span>
            <span className="font-mono font-bold text-foreground truncate block">{report.orderNumber}</span>
          </div>
          <div className="min-w-0">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted">
              {t('Referred By')}
            </span>
            <span className="font-semibold text-foreground truncate block">
              {report.referringDoctorName || t('Self')}
            </span>
          </div>
          <div className="col-span-2 min-w-0">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted">
              {t('Report Date')}
            </span>
            <span className="font-medium text-foreground">{formatDateShort(report.releasedAt ?? report.generatedAt)}</span>
          </div>
        </div>

        {/* Abnormal Findings Summary & Quick Filter */}
        {stats.total > 0 && (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            {stats.abnormal > 0 ? (
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold',
                  stats.critical > 0
                    ? 'bg-danger/15 text-danger'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
                )}
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {t('{n} abnormal of {total}', { n: stats.abnormal, total: stats.total })}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-success/12 px-2.5 py-1 text-[11px] font-bold text-success">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {t('All {total} values in range', { total: stats.total })}
              </span>
            )}

            {stats.abnormal > 0 && (
              <div className="inline-flex rounded-xl border border-border bg-surface-muted/70 p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setOnlyAbnormal(false)}
                  className={cn(
                    'rounded-lg px-2 py-1 transition-colors',
                    !onlyAbnormal ? 'bg-surface text-foreground shadow-xs' : 'text-muted',
                  )}
                >
                  {t('All')}
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyAbnormal(true)}
                  className={cn(
                    'rounded-lg px-2 py-1 transition-colors',
                    onlyAbnormal ? 'bg-amber-500 text-white shadow-xs' : 'text-muted',
                  )}
                >
                  {t('Flagged')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Per-Test Clinical Result Cards */}
      {tests.map((test, testIdx) => (
        <MobileTestCard key={`${test.testCode}-${testIdx}`} test={test} onlyAbnormal={onlyAbnormal} />
      ))}

      {/* Signatories / Verification Card */}
      {(report.signedBy || signatories.length > 0) && (
        <div className="rounded-2xl border border-border bg-surface p-3.5 shadow-card space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-foreground">
            <ShieldCheck className="h-4 w-4 text-success shrink-0" />
            <span>{t('Verified & Signed Off')}</span>
          </div>
          {report.signedBy && (
            <p className="text-xs text-muted">
              <strong className="text-foreground">{report.signedBy}</strong>
              {report.signerCredentials ? ` · ${report.signerCredentials}` : ''}
            </p>
          )}
          {signatories.length > 0 && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              {signatories.map((sig, i) => (
                <div key={sig.id ?? i} className="rounded-xl bg-surface-muted/50 p-2 text-[11px]">
                  <p className="font-bold text-foreground truncate">{sig.signatoryName || sig.title}</p>
                  <p className="text-[10px] text-muted truncate">{sig.title}</p>
                  {sig.councilRegNo && (
                    <p className="font-mono text-[10px] text-muted truncate">{sig.councilRegNo}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function MobileTestCard({ test, onlyAbnormal }: { test: ReportTestBlock; onlyAbnormal: boolean }) {
  const t = useT();
  const culture = parseCulture(test.cultureJson);

  const params = test.parameters ?? [];
  const visibleParams = onlyAbnormal
    ? params.filter((p) => isFlagAbnormal(p.flag))
    : params;

  // Group parameters preserving order while displaying group headings cleanly
  const grouped = useMemo(() => {
    const sections: Array<{ heading: string | null; rows: ReportParameterLine[] }> = [];
    for (const p of visibleParams) {
      const h = p.groupHeading?.trim() || null;
      const last = sections[sections.length - 1];
      if (!last || last.heading !== h) {
        sections.push({ heading: h, rows: [p] });
      } else {
        last.rows.push(p);
      }
    }
    return sections;
  }, [visibleParams]);

  if (onlyAbnormal && visibleParams.length === 0 && !culture) {
    return null;
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
      {/* Test Header */}
      <div className="border-b border-border bg-surface-muted/40 px-3.5 py-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-5 w-1 shrink-0 rounded-full bg-primary" />
            <h3 className="font-display text-xs font-extrabold uppercase tracking-wide text-foreground truncate">
              {test.testName}
            </h3>
          </div>
          <span className="shrink-0 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted">
            {test.departmentName}
          </span>
        </div>
        {(test.specimen || test.accessionNumber) && (
          <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted truncate">
            <FlaskConical className="h-3 w-3 shrink-0 text-primary" />
            <span>
              {[test.specimen, test.accessionNumber ? `#${test.accessionNumber}` : null]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </p>
        )}
      </div>

      {/* Culture & Sensitivity Block */}
      {culture && (
        <div className="p-3.5 space-y-2.5 border-b border-border">
          <div className="flex flex-wrap items-center gap-2">
            {culture.outcome && <Badge tone="info">{culture.outcome}</Badge>}
            {culture.organism && <span className="text-xs font-bold text-foreground">{culture.organism}</span>}
            {culture.colonyCount && <span className="text-[11px] text-muted">({culture.colonyCount})</span>}
          </div>
          {culture.antibiogram && culture.antibiogram.length > 0 && (
            <div className="divide-y divide-border/70 rounded-xl border border-border overflow-hidden">
              {culture.antibiogram.map((ab, idx) => {
                const res = (ab.sensitivity ?? ab.result ?? '').toUpperCase();
                return (
                  <div key={idx} className="flex items-center justify-between px-3 py-2 text-xs">
                    <span className="font-medium text-foreground">{ab.antibiotic ?? ab.name}</span>
                    <span
                      className={cn(
                        'rounded-md px-2 py-0.5 text-[10px] font-extrabold',
                        res.startsWith('S')
                          ? 'bg-success/15 text-success'
                          : res.startsWith('R')
                            ? 'bg-danger/15 text-danger'
                            : 'bg-warning/15 text-warning',
                      )}
                    >
                      {res || '—'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          {culture.comment && <p className="text-xs text-muted leading-relaxed">{culture.comment}</p>}
        </div>
      )}

      {/* Stacked Parameter Rows */}
      {grouped.length > 0 && (
        <div>
          {grouped.map((sec, sIdx) => (
            <div key={sIdx}>
              {sec.heading && (
                <div className="bg-surface-muted/60 px-3.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-muted border-y border-border/60">
                  {sec.heading}
                </div>
              )}
              <div className="divide-y divide-border/60">
                {sec.rows.map((p, pIdx) => {
                  const meta = flagMeta(p.flag);
                  const abnormal = isFlagAbnormal(p.flag);
                  return (
                    <div
                      key={`${p.name}-${pIdx}`}
                      className={cn(
                        'flex items-start justify-between gap-3 px-3.5 py-2.5',
                        isFlagCritical(p.flag)
                          ? 'bg-danger/[0.05]'
                          : abnormal
                            ? 'bg-amber-500/[0.04]'
                            : undefined,
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-foreground leading-snug">{p.name}</p>
                        {p.referenceText && (
                          <p className="mt-0.5 text-[11px] text-muted leading-snug">
                            {t('Ref')}: {p.referenceText}
                          </p>
                        )}
                        {p.comment && (
                          <p className="mt-0.5 text-[11px] italic text-muted leading-snug">{p.comment}</p>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="flex items-baseline justify-end gap-1 tabular-nums">
                          <span className={cn('text-sm leading-tight', meta.valueClass)}>
                            {p.value ?? '—'}
                            {meta.arrow ? ` ${meta.arrow}` : ''}
                          </span>
                          {p.unit && <span className="text-[11px] text-muted">{p.unit}</span>}
                        </div>
                        {meta.label && (
                          <span
                            className={cn(
                              'mt-1 inline-block rounded px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide',
                              meta.pillClass,
                            )}
                          >
                            {meta.label}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Test Comment / Clinical Interpretation */}
      {(test.comment || test.clinicalInterpretation) && (
        <div className="border-t border-border bg-surface-muted/35 px-3.5 py-2.5 text-[11px] text-muted space-y-1">
          {test.comment && (
            <p>
              <strong className="text-foreground">{t('Note')}:</strong> {test.comment}
            </p>
          )}
          {test.clinicalInterpretation && (
            <p className="whitespace-pre-line leading-relaxed">{test.clinicalInterpretation}</p>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * Dual-mode Clinical Report Viewer:
 * - Mobile (`< sm`, screen only): Segmented `Mobile View | A4 Sheet` toggle — defaults to
 *   zero-horizontal-scroll Mobile Clinical Cards, with 1-tap auto-scaled Fit-to-Screen A4 Sheet.
 * - Desktop (`sm+`) & Print (`print:block`): Renders the exact official A4 `<ReportDocument>`.
 */
export function ResponsiveReportViewer({
  report,
  pageLayout,
  isPreview = false,
}: {
  report: ReportDetail;
  pageLayout?: ReportPageLayout;
  isPreview?: boolean;
}) {
  const t = useT();
  const [mobileMode, setMobileMode] = useState<'cards' | 'a4'>('cards');

  return (
    <>
      {/* Mobile Interactive Switcher + View (< sm, hidden during print) */}
      <div className="space-y-3 sm:hidden print:hidden">
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-border bg-surface p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setMobileMode('cards')}
            className={cn(
              'flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all active:scale-[0.98]',
              mobileMode === 'cards'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>{t('Mobile View')}</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMode('a4')}
            className={cn(
              'flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all active:scale-[0.98]',
              mobileMode === 'a4'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{t('A4 Sheet')}</span>
          </button>
        </div>

        {mobileMode === 'cards' ? (
          <MobileReportCards report={report} />
        ) : (
          <AutoFitA4Sheet report={report} pageLayout={pageLayout} isPreview={isPreview} />
        )}
      </div>

      {/* Official Full A4 Document (Desktop + All Printing) */}
      <div
        className={cn(
          'hidden sm:block print:block',
          isPreview
            ? 'mx-auto max-w-4xl rounded-md bg-white p-6 text-neutral-900 shadow-md'
            : 'rounded-lg border border-border shadow-card print:border-0 print:shadow-none',
        )}
      >
        <ReportDocument report={report} pageLayout={pageLayout} isPreview={isPreview} />
      </div>
    </>
  );
}
