import { Fragment, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { PrintLetterhead } from '@/components/print';
import type { Branding } from '@/features/settings/api';
import { useT } from '@/i18n';
import type { LabHeader, ReportDetail, ReportParameterLine } from './types';
import { adToBs } from '@/lib/nepaliDate';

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

function flagMark(flag: ReportParameterLine['flag']): { text: string; className: string } | null {
  switch (flag) {
    case 'LOW':
      return { text: 'L', className: 'text-amber-600' };
    case 'HIGH':
      return { text: 'H', className: 'text-amber-600' };
    case 'CRITICAL_LOW':
      return { text: 'LL ⚠', className: 'font-bold text-red-600' };
    case 'CRITICAL_HIGH':
      return { text: 'HH ⚠', className: 'font-bold text-red-600' };
    case 'ABNORMAL':
      return { text: '*', className: 'text-amber-600' };
    default:
      return null;
  }
}

function dt(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';
}

export function ReportDocument({ report, isPreview = false }: { report: ReportDetail; isPreview?: boolean }) {
  const t = useT();
  const lab = report.laboratory;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const verificationUrl = `${origin}/verify/${report.verificationToken}`;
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
        {/* A fixed brand-colored masthead bar, not the app's theme-variable `primary` token — see
            InvoicePrintDocument's identical comment for why: a printed document must look the same
            regardless of the viewer's light/dark mode. This only renders once, on page 1 (it isn't
            in a @page margin box), which matches how a real letterhead masthead works — the
            per-test patient-identification row further down is what actually repeats per page. */}
        <div className="h-2 bg-[hsl(var(--brand-600))]" aria-hidden />
        <div className="p-6">
        {/* The clinic identity is the one the report payload carries — the laboratory as it was
            when this report was generated — so a public verify/portal view with no signed-in
            clinic prints the same masthead the issuing desk did. */}
        <PrintLetterhead
          branding={brandingFromLab(lab)}
          preprinted={!lab.printLetterhead}
          documentTitle={report.reportType === 'PRELIMINARY' ? t('PRELIMINARY REPORT') : t('LABORATORY REPORT')}
          documentSubtitle={report.reportNumber}
        />
        {report.reportVersion > 1 && (
          <p className="mt-1 text-right text-xs font-semibold text-red-600">
            {t('Amended · v{version}', { version: report.reportVersion })}
          </p>
        )}

      {report.reportType === 'PRELIMINARY' && (
        <p className="mt-2 border border-red-600 bg-red-50 px-2 py-1 text-center text-[11px] font-bold uppercase text-red-700">
          {t('Preliminary — not all requested tests are reported yet. A final report will follow.')}
        </p>
      )}
      {report.tests.some((test) => test.parameters.some((p) => p.value == null)) && (
        <p className="mt-2 border border-amber-600 bg-amber-50 px-2 py-1 text-center text-[11px] font-semibold text-amber-800">
          {t('Some parameters in this report were not performed — they are marked “Not performed” below.')}
        </p>
      )}

      <section className="mt-3 grid grid-cols-2 gap-x-8 gap-y-1 bg-gray-50 p-2.5 text-xs">
        <Line label={t('Patient')} value={report.patientName} />
        <Line label={t('Referred by')} value={report.referringDoctorName ?? '—'} />
        <Line label={t('MRN')} value={report.patientMrn} />
        <Line label={t('Order no.')} value={report.orderNumber} />
        <Line
          label={t('Age / Sex')}
          value={`${report.patientAgeYears != null ? (report.patientAgeYears === 0 ? t('Infant (<1 yr)') : t('{age} yrs', { age: report.patientAgeYears })) : '—'} / ${report.patientGender}`}
        />
        <Line
          label={t('Report date')}
          value={`${dt(report.generatedAt)}${adToBs(report.generatedAt) ? ` (${adToBs(report.generatedAt)!.formatted} BS)` : ''}`}
        />
      </section>

      {report.hasCritical && (
        <p className="my-2 border border-red-600 bg-red-50 px-2 py-1 text-xs font-semibold text-red-700">
          {t('⚠ Critical value present — verbal notification protocol applies.')}
        </p>
      )}

      {report.tests.map((test) => (
        <section key={test.testCode} className="mt-4">
          <div className="flex items-baseline justify-between border-b-2 border-[hsl(var(--brand-700))] break-after-avoid">
            <h2 className="text-sm font-bold uppercase text-[hsl(var(--brand-900))]">{test.testName}</h2>
            <span className="text-[11px] text-gray-600">{test.departmentName}</span>
          </div>
          <p className="break-after-avoid text-[11px] text-gray-600">
            {[
              test.method && `${t('Method')}: ${test.method}`,
              test.specimen && `${t('Specimen')}: ${test.specimen.replace(/_/g, ' ')}`,
              test.accessionNumber && `${t('Accession')}: ${test.accessionNumber}`,
            ]
              .filter(Boolean)
              .join('   ')}
          </p>
          {(test.collectedAt || test.receivedAt) && (
            <p className="break-after-avoid text-[11px] text-gray-600">
              {[
                test.collectedAt &&
                  `${t('Collected')}: ${dt(test.collectedAt)}${adToBs(test.collectedAt) ? ` (${adToBs(test.collectedAt)!.formatted} BS)` : ''}`,
                test.receivedAt &&
                  `${t('Received')}: ${dt(test.receivedAt)}${adToBs(test.receivedAt) ? ` (${adToBs(test.receivedAt)!.formatted} BS)` : ''}`,
              ]
                .filter(Boolean)
                .join('   ')}
            </p>
          )}

          <table className="mt-1 w-full text-xs">
            <thead>
              {/* Rides on thead's proven repeat-on-every-page print behavior (see the file-level
                  comment above) so the patient stays identified if this test's table — or any
                  test after it — spans onto a continuation page with no other patient info on it.
                  Redundant with the patient block above on page 1 itself; that's an accepted
                  trade-off (a real report showing the name twice is harmless; showing it zero
                  times on a separated page is not). */}
              <tr>
                <td colSpan={4} className="pb-1 text-[9px] uppercase tracking-wide text-gray-400">
                  {report.patientName} · MRN {report.patientMrn} · {report.reportNumber}
                </td>
              </tr>
              <tr className="border-b-2 border-[hsl(var(--brand-700))] bg-[hsl(var(--brand-50))] text-left">
                <th className="py-1 pl-1 text-[hsl(var(--brand-900))]">{t('Investigation')}</th>
                <th className="py-1 text-[hsl(var(--brand-900))]">{t('Result')}</th>
                <th className="py-1 text-[hsl(var(--brand-900))]">{t('Unit')}</th>
                <th className="py-1 text-[hsl(var(--brand-900))]">{t('Reference range')}</th>
              </tr>
            </thead>
            <tbody>
              {test.parameters.map((p, i) => {
                const mark = flagMark(p.flag);
                const previousHeading = i > 0 ? (test.parameters[i - 1]?.groupHeading ?? null) : null;
                const showHeading = p.groupHeading && p.groupHeading !== previousHeading;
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
                    <tr className="break-inside-avoid border-b border-gray-200">
                      <td className={`py-1 ${p.groupHeading ? 'pl-3' : ''}`}>{p.name}</td>
                      <td className="py-1 font-semibold">
                        {/* A parameter only reaches a report without a value through a documented
                            incomplete-result override — say so explicitly, since a bare dash
                            beside a reference range reads like a normal finding. */}
                        {p.value ?? <span className="font-normal italic text-gray-500">{t('Not performed')}</span>}
                        {mark && <span className={`ml-1 ${mark.className}`}>{mark.text}</span>}
                      </td>
                      <td className="py-1">{p.unit ?? ''}</td>
                      {/* No range beside a parameter that wasn't performed — it only invites a comparison. */}
                      <td className="py-1">{p.value == null ? '' : (p.referenceText ?? '')}</td>
                    </tr>
                    {p.comment && (
                      <tr className="break-inside-avoid">
                        <td colSpan={4} className="pb-1 text-[10px] italic text-gray-600">
                          {p.name}: {p.comment}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>

          {test.comment && <p className="mt-1 text-[11px] italic">{t('Comment')}: {test.comment}</p>}
          <p className="mt-1 text-[11px] text-gray-600">
            {t('Verified by')} {test.verifiedBy ?? '—'} · {t('Approved by')} {test.approvedBy ?? '—'}
            {test.approvedAt ? ` · ${dt(test.approvedAt)}` : ''}
          </p>
        </section>
      ))}

      <footer className="mt-6 break-inside-avoid border-t border-[hsl(var(--brand-700))] pt-3 text-[11px] text-gray-700">
        {report.signatories.length > 0 && (
          <div className="mb-6 flex flex-wrap justify-end gap-x-16 gap-y-4">
            {report.signatories.map((s, i) => (
              <div key={`${s.title}-${i}`} className="text-center">
                <div className="flex h-8 w-40 items-end justify-center border-b border-gray-500">
                  {s.signatureDataUri && (
                    <img src={s.signatureDataUri} alt={t('Signature')} className="max-h-8 max-w-full object-contain" />
                  )}
                </div>
                <p>{s.title}</p>
              </div>
            ))}
          </div>
        )}
        {report.signedBy && (
          <p className="mt-1">
            {t('Electronically signed by')} <span className="font-semibold">{report.signedBy}</span>
            {report.signerCredentials ? `, ${report.signerCredentials}` : ''}
            {report.signedAt ? ` ${t('on {date}', { date: new Date(report.signedAt).toLocaleString() })}` : ''}.
          </p>
        )}
        {report.verificationToken && (
          <div className="mt-2 flex items-start gap-3 break-inside-avoid">
            <VerificationQr url={verificationUrl} />
            <p className="flex-1">
              {t('Scan to verify, or visit')}{' '}
              <span className="font-mono">
                {typeof window !== 'undefined' ? window.location.origin : ''}/verify/{report.verificationToken}
              </span>
              {report.contentHash ? (
                <>
                  <br />
                  SHA-256 {report.contentHash.slice(0, 16)}…
                </>
              ) : null}
            </p>
          </div>
        )}
        {lab.reportFooter && <p>{lab.reportFooter}</p>}
        <p className="mt-1">
          {t('Report')} {report.reportNumber} · {report.reportType} · {t('Status')}: {report.status}
          {report.status === 'DELIVERED' && report.deliveryMethod
            ? ` (${report.deliveryMethod}${report.deliveryRecipient ? ` → ${report.deliveryRecipient}` : ''})`
            : ''}
        </p>
      </footer>
      </div>
      </div>
    </>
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
