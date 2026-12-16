import { Fragment, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { PrintLetterhead } from '@/components/print';
import { Code128Barcode } from '@/components/print/ReportCodes';
import type { Branding } from '@/features/settings/api';
import { useT } from '@/i18n';
import type { LabHeader, ReportDetail, ReportParameterLine, ReportTestBlock } from './types';
import { REPORT_STATUS_LABEL, REPORT_TYPE_LABEL } from './types';
import type { ReportPageLayout } from './types';
import { genderLabel } from '@/features/patients/constants';
import { adToBs } from '@/lib/nepaliDate';
import { councilRegistration, signatoryName, signatoryRole } from '@/lib/signatory';

interface CutoffBand {
  min?: number;
  max?: number;
  range: string;
  symbol: string;
  label: string;
}

const DEFAULT_LINE_BLOT_CUTOFFS: CutoffBand[] = [
  { max: 10, range: '0 – 10', symbol: 'o', label: 'Negative' },
  { min: 11, max: 15, range: '11 – 15', symbol: '(+)', label: 'Borderline' },
  { min: 16, max: 30, range: '16 – 30', symbol: '+', label: 'Positive' },
  { min: 31, max: 50, range: '31 – 50', symbol: '++', label: 'Positive' },
  { min: 51, range: '> 50', symbol: '+++', label: 'Strong Positive' },
];

function parseCutoffs(json: string | null | undefined): CutoffBand[] {
  if (!json) return DEFAULT_LINE_BLOT_CUTOFFS;
  try {
    const parsed = JSON.parse(json) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter(
        (b): b is CutoffBand =>
          typeof b === 'object' && b !== null && 'symbol' in b && 'label' in b && 'range' in b,
      );
    }
  } catch {
    // fall back to default line-blot cutoffs
  }
  return DEFAULT_LINE_BLOT_CUTOFFS;
}

function evaluateSemiQuant(
  value: string | null,
  cutoffs: CutoffBand[],
): { symbol: string; percent: number; tier: 'neg' | 'borderline' | 'pos' | 'strong' } {
  if (value == null || value.trim() === '') {
    return { symbol: '—', percent: 0, tier: 'neg' };
  }
  const trimmed = value.trim();
  const num = Number(trimmed);
  if (!Number.isNaN(num)) {
    let matchedIdx = -1;
    for (let i = 0; i < cutoffs.length; i++) {
      const b = cutoffs[i]!;
      const geMin = b.min == null || num >= b.min;
      const leMax = b.max == null || num <= b.max;
      if (geMin && leMax) {
        matchedIdx = i;
        break;
      }
    }
    if (matchedIdx < 0) {
      matchedIdx = num <= (cutoffs[0]?.max ?? 10) ? 0 : cutoffs.length - 1;
    }
    const band = cutoffs[matchedIdx]!;
    const total = Math.max(cutoffs.length, 5);
    const bandWidth = 100 / total;
    const low = band.min ?? 0;
    const high = band.max ?? low + 50;
    const within = high > low ? Math.min(1, Math.max(0.15, (num - low) / (high - low))) : 0.85;
    const percent = Math.min(100, Math.max(4, Math.round((matchedIdx + within) * bandWidth)));
    const sym = band.symbol;
    const tier =
      sym === '+++' || matchedIdx >= 4
        ? 'strong'
        : sym === '++' || sym === '+' || matchedIdx >= 2
          ? 'pos'
          : sym === '(+)' || matchedIdx === 1
            ? 'borderline'
            : 'neg';
    return { symbol: sym, percent, tier };
  }
  // Qualitative text fallback (e.g. "Negative", "Borderline", "+", "++", "+++", "Positive")
  if (/^\+{3}|strong/i.test(trimmed)) return { symbol: '+++', percent: 94, tier: 'strong' };
  if (/^\+{2}/i.test(trimmed)) return { symbol: '++', percent: 74, tier: 'pos' };
  if (/^\+$|positive|reactive/i.test(trimmed) && !/non-?reactive/i.test(trimmed))
    return { symbol: '+', percent: 54, tier: 'pos' };
  if (/^\(\+\)|borderline|equivocal|weak/i.test(trimmed))
    return { symbol: '(+)', percent: 34, tier: 'borderline' };
  return { symbol: 'o', percent: 10, tier: 'neg' };
}

function parseInterpretationTable(
  text: string | null | undefined,
): { rows: Array<{ left: string; right: string }>; prose: string[] } | null {
  if (!text || !text.trim()) return null;
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const rows: Array<{ left: string; right: string }> = [];
  const prose: string[] = [];
  for (const line of lines) {
    if (line.includes('|')) {
      const [left, ...rest] = line.split('|');
      const right = rest.join('|').trim();
      if (left?.trim() && right) {
        rows.push({ left: left.trim(), right });
        continue;
      }
    }
    prose.push(line);
  }
  return { rows, prose };
}

/**
 * The laboratory header the report payload carries — the clinic as it was when the report was
 * generated — in the shape the shared print letterhead reads. A public page (the verify route, the
 * patient portal) has no signed-in clinic, so this payload copy is the only identity it can print.
 */
function brandingFromLab(lab: LabHeader): Branding {
  return {
    name: lab.name,
    logoDataUri: lab.logoDataUri,
    addressLine: lab.addressLine,
    city: lab.city,
    phone: lab.phone,
    email: lab.email,
    panNumber: lab.panNumber,
    accreditationNumber: lab.accreditationNumber,
    reportFooter: lab.reportFooter,
    printReportLetterhead: lab.printLetterhead,
    printInvoiceLetterhead: lab.printLetterhead,
  };
}

/**
 * Renders the report's verification URL as a scannable QR code, generated entirely client-side
 * (no external QR-generation API) — a printed clinical report must never depend on a network call
 * just to render its own authenticity check. Silently omits itself if generation fails (e.g. an
 * unexpected token format) rather than breaking the rest of the report.
 */
function VerificationQr({ url }: { url: string }) {
  const [dataUri, setDataUri] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(url, { margin: 0, width: 88, errorCorrectionLevel: 'M' })
      .then((uri) => {
        if (!cancelled) setDataUri(uri);
      })
      .catch(() => {
        if (!cancelled) setDataUri(null);
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  const t = useT();
  if (!dataUri) return null;
  return <img src={dataUri} alt={t('Scan to verify this report')} className="h-[70px] w-[70px]" />;
}

interface FlagPresentation {
  label: string;
  className: string;
  rowClass: string;
  /**
   * Printed against the value itself. On a forty-row panel the reader finds the abnormal numbers
   * by the marker next to them, not by a badge sitting at the far edge of the page.
   */
  arrow: '↑' | '↓' | null;
  critical: boolean;
}

const AMBER_FLAG = 'border border-amber-300 bg-amber-50 text-amber-800';
const RED_FLAG = 'border border-red-400 bg-red-100 font-bold text-red-800';

function flagBadge(flag: ReportParameterLine['flag']): FlagPresentation | null {
  switch (flag) {
    case 'LOW':
      return { label: 'Low', className: AMBER_FLAG, rowClass: 'bg-amber-50/30', arrow: '↓', critical: false };
    case 'HIGH':
      return { label: 'High', className: AMBER_FLAG, rowClass: 'bg-amber-50/30', arrow: '↑', critical: false };
    case 'CRITICAL_LOW':
      return { label: 'Critical Low', className: RED_FLAG, rowClass: 'bg-red-50/50', arrow: '↓', critical: true };
    case 'CRITICAL_HIGH':
      return { label: 'Critical High', className: RED_FLAG, rowClass: 'bg-red-50/50', arrow: '↑', critical: true };
    case 'ABNORMAL':
      // Out of range with no direction to point in — a qualitative result, so no arrow.
      return { label: 'Abnormal', className: AMBER_FLAG, rowClass: 'bg-amber-50/30', arrow: null, critical: false };
    default:
      return null;
  }
}

interface AbnormalFinding {
  testName: string;
  name: string;
  value: string;
  unit: string | null;
  arrow: '↑' | '↓' | null;
  critical: boolean;
  label: string;
}

/**
 * Below this many parameters the table is still one glance, and a summary would do nothing but
 * repeat a row a few centimetres further down.
 */
/** {@link ReportTestBlock.reportLayout} value for a descriptive test printed as prose. */
const NARRATIVE_LAYOUT = 'NARRATIVE';

const SUMMARY_MIN_PARAMETERS = 10;

function collectAbnormal(report: ReportDetail): AbnormalFinding[] {
  const found: AbnormalFinding[] = [];
  for (const test of report.tests) {
    if (test.reportLayout === NARRATIVE_LAYOUT) continue;
    for (const p of test.parameters) {
      // A parameter that was never run is not a finding — it is already called out by its own banner.
      if (p.value == null) continue;
      const badge = flagBadge(p.flag);
      if (!badge) continue;
      found.push({
        testName: test.testName,
        name: p.name,
        value: p.value,
        unit: p.unit,
        arrow: badge.arrow,
        critical: badge.critical,
        label: badge.label,
      });
    }
  }
  return found;
}

interface FindingGroup {
  testName: string;
  findings: AbnormalFinding[];
  hasCritical: boolean;
}

/**
 * One row per panel rather than one per finding. Tagging each finding with its panel name repeated
 * "Complete Blood Count" nine times down the block, so the summary meant to cut scanning became
 * something to scan. Criticals sort first at both levels — within a panel and between panels — so
 * what may need a phone call is the first thing read, not whatever the panel happened to list
 * first. Both sorts are stable, so everything else keeps report order.
 */
function groupAbnormal(findings: AbnormalFinding[]): FindingGroup[] {
  const byTest = new Map<string, AbnormalFinding[]>();
  for (const f of findings) {
    const existing = byTest.get(f.testName);
    if (existing) existing.push(f);
    else byTest.set(f.testName, [f]);
  }
  return [...byTest.entries()]
    .map(([testName, list]) => ({
      testName,
      findings: [...list].sort((a, b) => Number(b.critical) - Number(a.critical)),
      hasCritical: list.some((f) => f.critical),
    }))
    .sort((a, b) => Number(b.hasCritical) - Number(a.hasCritical));
}

/**
 * Every time on a report is the laboratory's local time, never the reader's.
 *
 * <p>Collection and reporting times are clinical facts about when something happened at the bench.
 * Formatting them in the viewer's timezone meant the same report showed different collection times
 * depending on who opened it, while the backend pins Asia/Kathmandu everywhere else.
 */
const LAB_TIME_ZONE = 'Asia/Kathmandu';

function dt(iso: string | null): string {
  return iso
    ? new Date(iso).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: LAB_TIME_ZONE,
      })
    : '—';
}

export function ReportDocument({
  report,
  isPreview = false,
  pageLayout = 'CONTINUOUS',
}: {
  report: ReportDetail;
  isPreview?: boolean;
  /**
   * How a multi-test report is broken across sheets. Labs differ and both are legitimate: a clinic
   * reporting a whole panel wants it compact, while a lab that distributes results by department —
   * or hands a referring doctor only the test they asked for — needs each test to start its own
   * sheet, so a page can be separated without cutting a test in half.
   */
  pageLayout?: ReportPageLayout;
}) {
  const t = useT();
  const lab = report.laboratory;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const verificationUrl = `${origin}/verify/${report.verificationToken}`;
  const abnormal = collectAbnormal(report);
  const abnormalGroups = groupAbnormal(abnormal);
  const totalParameters = report.tests.reduce((n, test) => n + test.parameters.length, 0);
  const showAbnormalSummary = abnormal.length > 0 && totalParameters >= SUMMARY_MIN_PARAMETERS;
  // With one test the parameter name is unambiguous; across bundled panels the same analyte can
  // appear twice, so say which panel each finding came from.
  const qualifyFindings = report.tests.length > 1;
  return (
    <>
      {/* Scoped to this route's own print context (always opened in its own tab) — Chromium's
          print engine supports @page margin boxes for running page numbers, so a multi-page
          report (e.g. several bundled tests) prints "Page X of Y" without any JS pagination.
          A position:fixed running header was tried first for patient identification on page 2+
          but proved unreliable across page boundaries in real PDF output (verified live — it
          landed at inconsistent vertical positions per page instead of repeating at the same
          spot). Replaced with the row added inside each test's own <thead> below, which rides on
          thead's already-proven repeat-per-page behavior (the column headers themselves already
          repeat correctly — same mechanism, just one more row). */}
      {!isPreview && (
        <style>{'@media print { @page { margin: 16mm 12mm; @bottom-right { content: "Page " counter(page) " of " counter(pages); font-size: 9px; color: #666; } } }'}</style>
      )}
      <div
        {...(!isPreview ? { id: 'report-print' } : {})}
        className="mx-auto max-w-3xl bg-white text-[13px] text-black"
      >
        {/* The whole document sits in one frame table so the letterhead and the standing footer
            repeat on every printed page. The letterhead used to print once, on page 1, leaving a
            two-page report's second sheet with no laboratory identity at all — and pages get
            separated, so a sheet of results that names no lab is not a document anyone can act on.

            thead/tfoot repetition is the mechanism, not position:fixed. A fixed running header was
            tried here before and landed at inconsistent vertical positions per page in real PDF
            output; the per-test patient row already proved thead repeats reliably. Being real rows
            they also occupy flow space, so results can never run underneath them. */}
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <td className="p-0">
                {/* A fixed brand-colored masthead bar, not the app's theme-variable `primary`
                    token — see InvoicePrintDocument's identical comment for why: a printed
                    document must look the same regardless of the viewer's light/dark mode. */}
                {lab.printLetterhead && <div className="h-2 bg-[hsl(var(--brand-600))]" aria-hidden />}
                <div className="px-6 pt-5">
                  {/* The clinic identity is the one the report payload carries — the laboratory as
                      it was when this report was generated — so a public verify/portal view with
                      no signed-in clinic prints the same masthead the issuing desk did. */}
                  <PrintLetterhead
                    branding={brandingFromLab(lab)}
                    preprinted={!lab.printLetterhead}
                    documentTitle={
                      report.reportType === 'PRELIMINARY'
                        ? t('PRELIMINARY REPORT')
                        : t('LABORATORY REPORT')
                    }
                    documentSubtitle={report.reportNumber}
                  />
                  {report.reportVersion > 1 && (
                    <p className="mt-1 text-right text-xs font-semibold text-red-600">
                      {t('Amended · v{version}', { version: report.reportVersion })}
                    </p>
                  )}
                </div>
              </td>
            </tr>
          </thead>
          <tfoot>
            <tr>
              <td className="p-0">
                <div className="mx-6 mt-2 border-t border-gray-300 pb-3 pt-1.5 text-[9px] leading-snug text-gray-500">
                  {lab.reportFooter && <div>{lab.reportFooter}</div>}
                  <div>
                    {report.reportNumber} · {t(REPORT_TYPE_LABEL[report.reportType])} ·{' '}
                    {report.patientName} · {t('MRN')} {report.patientMrn}
                  </div>
                </div>
              </td>
            </tr>
          </tfoot>
          <tbody>
            <tr>
              <td className="p-0">
        <div className="px-6 pb-2 pt-3">

      {report.reportType === 'PRELIMINARY' && (
        <p className="mt-2 border border-red-600 bg-red-50 px-2 py-1 text-center text-[11px] font-bold uppercase text-red-700">
          {t('Preliminary — not all requested tests are reported yet. A final report will follow.')}
        </p>
      )}
      {/* Narrative tests are excluded: an unfilled section is simply left out of a prose report,
          so the banner would promise a "Not performed" marking that appears nowhere below it. */}
      {report.tests.some(
        (test) =>
          test.reportLayout !== NARRATIVE_LAYOUT && test.parameters.some((p) => p.value == null),
      ) && (
        <p className="mt-2 border border-amber-600 bg-amber-50 px-2 py-1 text-center text-[11px] font-semibold text-amber-800">
          {t('Some parameters in this report were not performed — they are marked “Not performed” below.')}
        </p>
      )}

      <section className="mt-3 flex items-center justify-between gap-4 rounded-md border border-gray-300 bg-gray-50/80 px-3 py-2.5 text-xs">
        <div className="grid flex-1 grid-cols-2 gap-x-6 gap-y-1">
          <Line label={t('Patient')} value={report.patientName} />
          <Line label={t('Referred by')} value={report.referringDoctorName ?? '—'} />
          <Line label={t('MRN')} value={report.patientMrn} />
          <Line label={t('Order no.')} value={report.orderNumber} />
          <Line
            label={t('Age / Sex')}
            value={`${report.patientAgeYears != null ? (report.patientAgeYears === 0 ? t('Infant (<1 yr)') : t('{age} yrs', { age: report.patientAgeYears })) : '—'} / ${genderLabel(report.patientGender)}`}
          />
          <Line
            label={t('Report date')}
            value={`${dt(report.generatedAt)}${adToBs(report.generatedAt) ? ` (${adToBs(report.generatedAt)!.formatted} BS)` : ''}`}
          />
        </div>
        <div className="shrink-0 border-l border-gray-300 pl-3 flex flex-col items-center justify-center">
          <Code128Barcode
            value={report.reportNumber}
            label={report.orderNumber ? `Order: ${report.orderNumber}` : undefined}
            height={30}
          />
        </div>
      </section>

      {report.hasCritical && (
        <div className="my-2 break-inside-avoid border border-red-600 bg-red-50 px-2 py-1 text-xs text-red-700">
          <p className="font-semibold">{t('⚠ Critical value present — verbal notification protocol applies.')}</p>
          {/* The warning above is only half the record. What the lab is asked to prove is that
              somebody actually made the call, so the log goes on the document itself rather than
              living only in the system. */}
          {report.criticalNotices && report.criticalNotices.length > 0 ? (
            <ul className="mt-1 space-y-0.5 text-[10.5px] font-normal text-red-900">
              {report.criticalNotices.map((n, i) => (
                <li key={i}>
                  {n.waived ? (
                    <>
                      {n.testName ? <span className="font-semibold">{n.testName}: </span> : null}
                      {t('Callback waived')}
                      {n.waivedReason ? ` — ${n.waivedReason}` : ''}
                      {n.loggedBy ? ` (${t('by')} ${n.loggedBy})` : ''}
                    </>
                  ) : (
                    <>
                      {n.testName ? <span className="font-semibold">{n.testName}: </span> : null}
                      {t('Notified')} {n.notifiedName ?? '—'}
                      {n.notifiedRole ? ` (${n.notifiedRole})` : ''}
                      {n.contactMethod ? ` ${t('by')} ${n.contactMethod.toLowerCase()}` : ''}
                      {n.notifiedAt ? ` ${t('on')} ${dt(n.notifiedAt)}` : ''}
                      {n.readBackConfirmed ? ` · ${t('read-back confirmed')}` : ''}
                      {n.loggedBy ? ` · ${t('logged by')} ${n.loggedBy}` : ''}
                    </>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            // Saying nothing here would read as "no call was needed"; the absence of a record is
            // itself the thing the lab needs to see.
            <p className="mt-1 text-[10.5px] font-normal italic text-red-900">
              {t('No callback has been logged for this report.')}
            </p>
          )}
        </div>
      )}

      {/* Sits below the critical banner, which stays the loudest thing on the page. This is the
          orientation layer under it: on a bundled panel a clinician should not have to read forty
          rows to learn which three are out of range. */}
      {showAbnormalSummary && (
        <section className="mt-2 break-inside-avoid rounded-md border border-gray-300 bg-gray-50/70 px-3 py-2">
          <h2 className="text-[9.5px] font-bold uppercase tracking-wider text-gray-600">
            {t('Out-of-range findings ({count} of {total})', {
              count: abnormal.length,
              total: totalParameters,
            })}
          </h2>
          {/* Each panel's label sits in its own fixed column so the rows line up as a definition
              list — left to wrap inline, a panel whose findings overflow pushes its own label onto
              a separate line and the block loses its alignment from row to row. */}
          <ul className="mt-1 space-y-1 text-[11px]">
            {abnormalGroups.map((group) => (
              <li key={group.testName} className="flex items-baseline gap-x-2">
                {qualifyFindings && (
                  <span className="w-28 shrink-0 text-[9px] font-semibold uppercase leading-snug tracking-wide text-gray-500">
                    {group.testName}
                  </span>
                )}
                <span className="flex flex-1 flex-wrap gap-x-3 gap-y-0.5">
                  {group.findings.map((f) => (
                    <span
                      key={f.name}
                      className={f.critical ? 'font-bold text-red-700' : 'text-amber-900'}
                    >
                      {f.name}{' '}
                      <span className="font-mono font-semibold">
                        {f.value}
                        {f.unit ? ` ${f.unit}` : ''}
                      </span>
                      {f.arrow ? <span className="ml-0.5 font-bold">{f.arrow}</span> : null}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-[9px] italic text-gray-500">
            {t('Orientation only — reference intervals, methods and comments are in the tables below.')}
          </p>
        </section>
      )}

      {report.tests.map((test, testIndex) => {
        const isSemiQuant = test.reportLayout === 'SEMI_QUANT_PROFILE';
        const isNarrative = test.reportLayout === NARRATIVE_LAYOUT;
        const cutoffs = isSemiQuant ? parseCutoffs(test.cutoffLegendJson) : (test.cutoffLegendJson ? parseCutoffs(test.cutoffLegendJson) : null);
        const interpretation = parseInterpretationTable(test.clinicalInterpretation);
        // Never before the first test — that would open the report with a blank sheet. The
        // property only means anything in paged media, so it is inert on screen.
        const startsNewPage = pageLayout === 'TEST_PER_PAGE' && testIndex > 0;

        return (
          <section
            key={test.testCode}
            className={`mt-3.5${startsNewPage ? ' break-before-page' : ''}`}
          >
            <div className="flex items-center justify-between border-l-4 border-[hsl(var(--brand-700))] bg-[hsl(var(--brand-50))]/70 px-2.5 py-1.5 break-after-avoid">
              <h2 className="text-[13px] font-bold uppercase tracking-wide text-[hsl(var(--brand-900))]">{test.testName}</h2>
              <span className="rounded bg-white/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gray-600 border border-gray-200">
                {test.departmentName}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 px-1 text-[10.5px] text-gray-600 break-after-avoid">
              <span>
                {[
                  test.method && `${t('Method')}: ${test.method}`,
                  test.specimen && `${t('Specimen')}: ${test.specimen.replace(/_/g, ' ')}`,
                  test.accessionNumber && `${t('Accession')}: ${test.accessionNumber}`,
                  test.lotNumber && `${t('Lot')}: ${test.lotNumber}`,
                  test.incubationDate &&
                    `${t('Incubation')}: ${test.incubationDate}${adToBs(test.incubationDate) ? ` (${adToBs(test.incubationDate)!.formatted} BS)` : ''}`,
                ]
                  .filter(Boolean)
                  .join('  ·  ')}
              </span>
              {(test.collectedAt || test.receivedAt) && (
                <span>
                  {[
                    test.collectedAt &&
                      `${t('Collected')}: ${dt(test.collectedAt)}${adToBs(test.collectedAt) ? ` (${adToBs(test.collectedAt)!.formatted} BS)` : ''}`,
                    test.receivedAt &&
                      `${t('Received')}: ${dt(test.receivedAt)}${adToBs(test.receivedAt) ? ` (${adToBs(test.receivedAt)!.formatted} BS)` : ''}`,
                  ]
                    .filter(Boolean)
                    .join('  ·  ')}
                </span>
              )}
            </div>

            {/* Optional scanned line-blot / electrophoresis strip image */}
            {test.stripImageDataUri && (
              <div className="mt-2 break-inside-avoid rounded border border-gray-300 bg-gray-50/50 p-2">
                <div className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                  <span>{t('Assay Strip / Gel Reference Scan')}</span>
                  {test.lotNumber && <span className="font-mono">Lot: {test.lotNumber}</span>}
                </div>
                <img
                  src={test.stripImageDataUri}
                  alt={t('Assay strip scan')}
                  className="mx-auto max-h-24 w-full object-contain"
                />
              </div>
            )}

            {isNarrative ? (
              <NarrativeResultBody report={report} test={test} />
            ) : isSemiQuant ? (
              <SemiQuantResultTable report={report} test={test} cutoffs={cutoffs ?? DEFAULT_LINE_BLOT_CUTOFFS} />
            ) : (
              <table className="mt-1.5 w-full table-fixed border-collapse text-xs">
                <colgroup>
                  <col className="w-[38%]" />
                  <col className="w-[15%]" />
                  <col className="w-[13%]" />
                  <col className="w-[21%]" />
                  <col className="w-[13%]" />
                </colgroup>
                <thead>
                  <tr>
                    <td colSpan={5} className="pb-1 text-[9px] uppercase tracking-wide text-gray-400">
                      {report.patientName} · MRN {report.patientMrn} · {report.reportNumber}
                    </td>
                  </tr>
                  <tr className="border-y-2 border-[hsl(var(--brand-700))] bg-[hsl(var(--brand-50))] text-left text-[11px] uppercase tracking-wide">
                    <th scope="col" className="py-1.5 pl-2 text-[hsl(var(--brand-900))]">{t('Investigation')}</th>
                    <th scope="col" className="py-1.5 text-center text-[hsl(var(--brand-900))]">{t('Result')}</th>
                    <th scope="col" className="py-1.5 text-left text-[hsl(var(--brand-900))]">{t('Unit')}</th>
                    <th scope="col" className="py-1.5 text-left text-[hsl(var(--brand-900))]">{t('Biological Ref. Interval')}</th>
                    <th scope="col" className="py-1.5 pr-2 text-right text-[hsl(var(--brand-900))]">{t('Status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {test.parameters.map((p, i) => {
                    const badge = flagBadge(p.flag);
                    const previousHeading = i > 0 ? (test.parameters[i - 1]?.groupHeading ?? null) : null;
                    const showHeading = p.groupHeading && p.groupHeading !== previousHeading;
                    const isCritical = p.flag === 'CRITICAL_LOW' || p.flag === 'CRITICAL_HIGH';
                    const isAbnormal = badge !== null;
                    return (
                      <Fragment key={p.name}>
                        {showHeading && (
                          <tr className="break-inside-avoid break-after-avoid">
                            <td
                              colSpan={5}
                              className="border-l-2 border-[hsl(var(--brand-400))] bg-gray-100/80 py-1 pl-2 pt-1.5 text-[10.5px] font-bold uppercase tracking-wider text-gray-700"
                            >
                              {p.groupHeading}
                            </td>
                          </tr>
                        )}
                        <tr className={`break-inside-avoid border-b border-gray-200 ${badge ? badge.rowClass : i % 2 === 1 ? 'bg-gray-50/40' : ''}`}>
                          <td className={`py-1.5 pr-2 text-gray-900 ${p.groupHeading ? 'pl-3.5' : 'pl-2'}`}>{p.name}</td>
                          <td
                            className={`py-1.5 text-center font-mono ${
                              isCritical
                                ? 'font-extrabold text-red-700'
                                : isAbnormal
                                  ? 'font-bold text-amber-800'
                                  : 'font-semibold text-gray-950'
                            }`}
                          >
                            {p.value ?? <span className="font-sans font-normal italic text-gray-500">{t('Not performed')}</span>}
                            {p.value != null && badge?.arrow ? (
                              <span className="ml-0.5 font-bold" aria-label={t(badge.label)}>
                                {badge.arrow}
                              </span>
                            ) : null}
                          </td>
                          <td className="py-1.5 text-gray-600">{p.unit ?? ''}</td>
                          <td className="py-1.5 font-mono text-[11px] text-gray-700">
                            {p.value == null ? '' : (p.referenceText ?? '—')}
                          </td>
                          {/* Deliberately blank for an in-range result. Labelling all forty normal
                              rows "Normal" spends the reader's attention on the rows that need
                              none and leaves the two that matter competing with the noise. */}
                          <td className="py-1.5 pr-2 text-right">
                            {p.value == null ? (
                              <span className="text-[10px] italic text-gray-400">—</span>
                            ) : badge ? (
                              <span className={`inline-block rounded px-1.5 py-0.5 text-[9.5px] font-semibold leading-none ${badge.className}`}>
                                {t(badge.label)}
                              </span>
                            ) : null}
                          </td>
                        </tr>
                        {p.comment && (
                          <tr className="break-inside-avoid">
                            <td colSpan={5} className="pb-1 pl-3 text-[10px] italic text-gray-600">
                              {p.name}: {p.comment}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            )}

            {/* Reference Cut-Off Legend Table */}
            {cutoffs && cutoffs.length > 0 && (
              <div className="mt-3 break-inside-avoid rounded border border-gray-300 p-2 text-[10.5px]">
                <div className="mb-1 font-bold uppercase tracking-wide text-[hsl(var(--brand-900))]">
                  {t('Reference Cut-Off & Grading Legend')}
                </div>
                <table className="w-full border-collapse text-[10.5px]">
                  <thead>
                    <tr className="border-b border-gray-300 bg-gray-50 text-left text-gray-700">
                      <th scope="col" className="px-2 py-0.5">{t('Signal / Cut-Off Range')}</th>
                      <th scope="col" className="px-2 py-0.5 text-center">{t('Qualitative Grade')}</th>
                      <th scope="col" className="px-2 py-0.5">{t('Interpretation')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cutoffs.map((c, idx) => (
                      <tr key={`${c.symbol}-${idx}`} className="border-b border-gray-200 last:border-b-0">
                        <td className="px-2 py-0.5 font-mono">{c.range}</td>
                        <td className="px-2 py-0.5 text-center font-bold">{c.symbol}</td>
                        <td className="px-2 py-0.5">{c.label}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Clinical Interpretation / Disease Association Reference Table */}
            {interpretation && (interpretation.rows.length > 0 || interpretation.prose.length > 0) && (
              <div className="mt-3 break-inside-avoid overflow-hidden rounded-md border border-gray-300 text-[10.5px]">
                <div className="border-b border-gray-300 bg-gray-100/80 px-2.5 py-1 font-bold uppercase tracking-wide text-[hsl(var(--brand-900))]">
                  {isSemiQuant
                    ? t('Clinical Interpretation & Disease Association')
                    : t('Clinical Interpretation')}
                </div>
                <div className="p-2">
                {interpretation.rows.length > 0 && (
                  <table className="w-full border-collapse text-[10px]">
                    <thead>
                      <tr className="border-b border-gray-300 bg-gray-50 text-left text-gray-700">
                        <th scope="col" className="w-44 px-2 py-1">
                          {isSemiQuant ? t('Antigen / Marker') : t('Category / Parameter')}
                        </th>
                        <th scope="col" className="px-2 py-1">
                          {isSemiQuant ? t('Associated Clinical Condition / Notes') : t('Clinical Significance')}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {interpretation.rows.map((row, idx) => (
                        <tr key={idx} className="border-b border-gray-200 last:border-b-0">
                          <td className="px-2 py-1 font-semibold text-gray-900 align-top">{row.left}</td>
                          <td className="px-2 py-1 text-gray-700 align-top">{row.right}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {interpretation.prose.length > 0 && (
                  <div className="mt-1.5 space-y-0.5 text-[10px] leading-snug text-gray-700">
                    {interpretation.prose.map((line, idx) => (
                      <p key={idx}>{line}</p>
                    ))}
                  </div>
                )}
                </div>
              </div>
            )}

            {test.comment && <p className="mt-1.5 text-[11px] italic whitespace-pre-wrap">{t('Comment')}: {test.comment}</p>}
            <p className="mt-1 text-[11px] text-gray-600">
              {t('Verified by')} {test.verifiedBy ?? '—'} · {t('Approved by')} {test.approvedBy ?? '—'}
              {test.approvedAt ? ` · ${dt(test.approvedAt)}` : ''}
            </p>
          </section>
        );
      })}

      {report.pendingTestsNote && (
        <div className="mt-4 rounded border border-slate-300 bg-slate-50 px-3 py-2 text-[10.5px] text-slate-700 break-inside-avoid">
          <div>
            <span className="font-semibold text-slate-900">Pending Tests (To Follow): </span>
            <span>{report.pendingTestsNote}</span>
          </div>
          <p className="mt-0.5 text-[9.5px] text-slate-500">
            Other test(s) from order {report.orderNumber} are still in progress and will be issued once finalized.
          </p>
        </div>
      )}

      <div className="mt-4 flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-gray-400 break-inside-avoid">
        <div className="h-px flex-1 bg-gray-300" />
        <span>*** {t('End of Report')} ***</span>
        <div className="h-px flex-1 bg-gray-300" />
      </div>

      <footer className="mt-3 break-inside-avoid pt-2 text-[11px] text-gray-700">
        {report.signatories.length > 0 && (
          <div
            className={`mb-5 grid gap-x-6 gap-y-4 ${
              report.signatories.length === 1
                ? 'grid-cols-1 justify-items-end'
                : report.signatories.length === 2
                  ? 'grid-cols-2'
                  : report.signatories.length === 3
                    ? 'grid-cols-3'
                    : 'grid-cols-2 sm:grid-cols-4'
            }`}
          >
            {report.signatories.map((s, i) => (
              <div key={`${s.title}-${i}`} className="text-center">
                <div className="mx-auto flex h-10 max-w-[165px] items-end justify-center border-b border-gray-500 pb-0.5">
                  {s.signatureDataUri && (
                    <img src={s.signatureDataUri} alt={t('Signature')} className="max-h-9 max-w-full object-contain" />
                  )}
                </div>
                {s.signatoryName && (
                  <p className="mt-1 text-[11px] font-bold leading-tight text-gray-900">
                    {signatoryName(s.signatoryName, s.title)}
                  </p>
                )}
                {s.qualification && (
                  <p className="text-[9.5px] leading-tight text-gray-700">{s.qualification}</p>
                )}
                {s.councilRegNo && (
                  <p className="font-mono text-[9px] leading-tight text-gray-600">
                    {councilRegistration(s.councilRegNo)}
                  </p>
                )}
                <p className={`text-[10px] leading-tight ${s.signatoryName ? 'text-gray-600' : 'mt-1 font-medium text-gray-800'}`}>
                  {/* An honorific here would only repeat the name printed above it. */}
                  {s.signatoryName ? signatoryRole(s.title, 'Authorised Signatory') : s.title}
                </p>
              </div>
            ))}
          </div>
        )}
        {report.signedBy && (
          <p className="mt-1">
            {t('Electronically signed by')} <span className="font-semibold">{report.signedBy}</span>
            {report.signerCredentials ? `, ${report.signerCredentials}` : ''}
            {report.signedAt ? ` ${t('on {date}', { date: dt(report.signedAt) })}` : ''}.
          </p>
        )}
        {report.verificationToken && (
          <div className="mt-2.5 flex items-center gap-3 rounded-md border border-gray-200 bg-gray-50/70 p-2 break-inside-avoid">
            <VerificationQr url={verificationUrl} />
            <p className="flex-1 text-[10.5px] leading-snug">
              <span className="font-semibold text-gray-900">{t('Verify Report Authenticity')}</span>
              <br />
              {t('Scan QR code or visit')}{' '}
              <span className="font-mono text-[10px] text-gray-800">
                {typeof window !== 'undefined' ? window.location.origin : ''}/verify/{report.verificationToken}
              </span>
              {report.contentHash ? (
                <>
                  <br />
                  <span className="font-mono text-[9.5px] text-gray-500">SHA-256: {report.contentHash.slice(0, 16)}…</span>
                </>
              ) : null}
            </p>
          </div>
        )}
        {/* The lab's standing footnote and the report number now ride in the repeating page
            footer, so what belongs here is only what is true of the document as a whole. */}
        <p className="mt-1">
          {t('Status')}: {t(REPORT_STATUS_LABEL[report.status])}
          {report.status === 'DELIVERED' && report.deliveryMethod
            ? ` (${report.deliveryMethod}${report.deliveryRecipient ? ` → ${report.deliveryRecipient}` : ''})`
            : ''}
        </p>
      </footer>
      </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </>
  );
}

/** The conclusion a referring doctor reads first, so it prints bold. Mirrors ReportPdfHtml. */
function isImpression(name: string): boolean {
  const n = name.trim().toUpperCase();
  return (
    n === 'IMPRESSION' ||
    n === 'CONCLUSION' ||
    n.startsWith('IMPRESSION ') ||
    n.startsWith('FINAL IMPRESSION') ||
    n.startsWith('DIAGNOSIS')
  );
}

/**
 * A descriptive test — a blood smear, a marrow report — rendered as prose.
 *
 * <p>Section heading on the left, the pathologist's paragraph on the right, and none of the
 * result/unit/reference/status columns, which say nothing about a narrative. Kept structurally
 * identical to {@code narrativeBody} in ReportPdfHtml.java so the screen and the PDF agree.
 */
function NarrativeResultBody({ report, test }: { report: ReportDetail; test: ReportTestBlock }) {
  // An unfilled section is left out rather than printed as "Not performed": on a narrative report
  // a silent gap reads better than a row asserting a negative nobody checked.
  const sections = test.parameters.filter((p) => p.value != null && p.value.trim() !== '');

  return (
    <table className="mt-1.5 w-full border-collapse text-xs">
      <thead>
        <tr>
          <td colSpan={2} className="pb-1 text-[9px] uppercase tracking-wide text-gray-400">
            {report.patientName} · MRN {report.patientMrn} · {report.reportNumber}
          </td>
        </tr>
      </thead>
      <tbody>
        {sections.map((p) => (
          <Fragment key={p.name}>
            <tr className="break-inside-avoid border-b border-gray-200">
              <th
                scope="row"
                className="w-[26%] py-2 pr-3 align-top text-left text-[10.5px] font-bold uppercase tracking-wide text-gray-700"
              >
                {p.name}:
              </th>
              <td
                className={`whitespace-pre-wrap py-2 align-top text-[11.5px] leading-relaxed text-gray-900${
                  isImpression(p.name) ? ' font-bold' : ''
                }`}
              >
                {p.value}
              </td>
            </tr>
            {p.comment ? (
              <tr className="break-inside-avoid">
                <td />
                <td className="pb-1.5 text-[10px] italic text-gray-600">{p.comment}</td>
              </tr>
            ) : null}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}

function SemiQuantResultTable({
  report,
  test,
  cutoffs,
}: {
  report: ReportDetail;
  test: ReportTestBlock;
  cutoffs: CutoffBand[];
}) {
  const t = useT();
  const scaleLabels = cutoffs.length === 5 ? cutoffs.map((c) => c.symbol) : ['o', '(+)', '+', '++', '+++'];

  return (
    <table className="mt-1.5 w-full border-collapse text-xs">
      <thead>
        <tr>
          <td colSpan={4} className="pb-1 text-[9px] uppercase tracking-wide text-gray-400">
            {report.patientName} · MRN {report.patientMrn} · {report.reportNumber}
          </td>
        </tr>
        <tr className="border-b-2 border-[hsl(var(--brand-700))] bg-[hsl(var(--brand-50))] text-left text-[11px]">
          <th scope="col" className="py-1.5 pl-1.5 text-[hsl(var(--brand-900))]">{t('Antigen / Marker')}</th>
          <th scope="col" className="w-24 py-1.5 text-right pr-2 text-[hsl(var(--brand-900))]">{t('Quant. Result')}</th>
          <th scope="col" className="w-16 py-1.5 text-center text-[hsl(var(--brand-900))]">{t('Grade')}</th>
          <th scope="col" className="w-52 py-1.5 px-2 text-[hsl(var(--brand-900))]">
            <div className="grid grid-cols-5 text-center font-mono text-[10px]">
              {scaleLabels.map((lbl, idx) => (
                <span key={`${lbl}-${idx}`}>{lbl}</span>
              ))}
            </div>
          </th>
        </tr>
      </thead>
      <tbody>
        {test.parameters.map((p, i) => {
          const evald = evaluateSemiQuant(p.value, cutoffs);
          const previousHeading = i > 0 ? (test.parameters[i - 1]?.groupHeading ?? null) : null;
          const showHeading = p.groupHeading && p.groupHeading !== previousHeading;
          const barColor =
            evald.tier === 'strong'
              ? 'bg-red-600'
              : evald.tier === 'pos'
                ? 'bg-[hsl(var(--brand-600))]'
                : evald.tier === 'borderline'
                  ? 'bg-amber-500'
                  : 'bg-gray-400';
          const badgeColor =
            evald.tier === 'strong'
              ? 'bg-red-100 text-red-800 border-red-300'
              : evald.tier === 'pos'
                ? 'bg-blue-100 text-blue-900 border-blue-300'
                : evald.tier === 'borderline'
                  ? 'bg-amber-100 text-amber-800 border-amber-300'
                  : 'bg-gray-100 text-gray-600 border-gray-200';
          const isPositive = evald.tier === 'pos' || evald.tier === 'strong';

          return (
            <Fragment key={p.name}>
              {showHeading && (
                <tr className="break-inside-avoid break-after-avoid">
                  <td
                    colSpan={4}
                    className="border-l-2 border-[hsl(var(--brand-300))] bg-gray-50 py-1 pl-1.5 pt-2 text-[11px] font-bold uppercase tracking-wide text-gray-700"
                  >
                    {p.groupHeading}
                  </td>
                </tr>
              )}
              <tr className={`break-inside-avoid border-b border-gray-200 ${isPositive ? 'bg-red-50/40' : ''}`}>
                <td className={`py-1 pl-1.5 ${isPositive ? 'font-bold text-gray-950' : 'text-gray-800'} ${p.groupHeading ? 'pl-3' : ''}`}>
                  {p.name}
                </td>
                <td className={`py-1 pr-2 text-right font-mono ${isPositive ? 'font-bold text-gray-950' : 'text-gray-800'}`}>
                  {p.value != null ? (
                    <>
                      {p.value}
                      {p.unit ? <span className="ml-1 text-[10px] font-normal text-gray-500">{p.unit}</span> : null}
                    </>
                  ) : (
                    <span className="font-sans font-normal italic text-gray-500">{t('Not performed')}</span>
                  )}
                </td>
                <td className="py-1 text-center">
                  <span
                    className={`inline-block min-w-[28px] rounded border px-1 py-0.2 font-mono text-[10.5px] font-bold ${badgeColor}`}
                  >
                    {evald.symbol}
                  </span>
                </td>
                <td className="py-1 px-2">
                  <div className="relative h-3.5 w-full overflow-hidden rounded-sm border border-gray-300 bg-gray-100">
                    {/* 5-band vertical threshold dividers */}
                    <div className="pointer-events-none absolute inset-0 grid grid-cols-5">
                      <span className="border-r border-gray-300/80" />
                      <span className="border-r border-gray-300/80" />
                      <span className="border-r border-gray-300/80" />
                      <span className="border-r border-gray-300/80" />
                      <span />
                    </div>
                    {p.value != null && (
                      <div
                        className={`relative h-full ${barColor}`}
                        style={{ width: `${evald.percent}%` }}
                      />
                    )}
                  </div>
                </td>
              </tr>
              {p.comment && (
                <tr className="break-inside-avoid">
                  <td colSpan={4} className="pb-1 pl-2 text-[10px] italic text-gray-600">
                    {p.name}: {p.comment}
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <p>
      <span className="inline-block w-24 font-semibold">{label}</span>
      <span>{value}</span>
    </p>
  );
}
