import { useMemo, useState } from 'react';
import { FileText, Eye, Plus, Layers } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { LoadingState } from '@/components/ui/PageState';
import { LinkFrom } from '@/lib/navigation';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import type { ResultListItem } from '@/features/results/types';
import { REPORT_STATUS_TONE, type ReportDetail, type ReportStatus } from '@/features/reports/types';
import { ReportPreviewModal } from '@/features/reports/ReportPreviewModal';
import { ReportGenerationModal } from '@/features/reports/ReportGenerationModal';
import { SelectiveReportModal } from '@/features/reports/SelectiveReportModal';
import { SignAndReleaseModal } from '@/features/reports/SignAndReleaseModal';
import { useT } from '@/i18n';

/** ReportStatus has no shared label map (just a tone map) — the raw value doubles as the label. */
const REPORT_STATUS_LABEL: Record<ReportStatus, string> = {
  GENERATED: 'Generated',
  RELEASED: 'Released',
  DELIVERED: 'Delivered',
};

export function OrderReportCard({
  orderId,
  orderNumber,
  patientName,
  reports,
  results,
  loading,
  onChange,
  onDeliver,
}: {
  orderId: number;
  orderNumber?: string;
  patientName?: string;
  /** All reports issued for this order (newest first). */
  reports: ReportDetail[];
  /** All test results on this order — used to track ready vs. already-reported vs. pending tests. */
  results: ResultListItem[];
  loading: boolean;
  onChange: () => void;
  /** Opens the parent's DeliverReportModal for a specific report. */
  onDeliver: (report: ReportDetail) => void;
}) {
  const t = useT();
  const { hasPermission } = useAuth();
  const canGenerate = hasPermission(PERMISSIONS.REPORT_GENERATE);
  const canDeliver = hasPermission(PERMISSIONS.REPORT_DELIVER);

  const [signingReport, setSigningReport] = useState<ReportDetail | null>(null);
  const [previewReport, setPreviewReport] = useState<ReportDetail | null>(null);
  const [selectiveMode, setSelectiveMode] = useState<'remaining' | 'all' | null>(null);
  const [directGenConfig, setDirectGenConfig] = useState<{ preliminary: boolean; reportId?: number } | null>(null);

  const approvedResults = useMemo(
    () => results.filter((r) => r.status === 'APPROVED'),
    [results],
  );
  const pendingCount = results.length - approvedResults.length;

  const reportedResultIds = useMemo(() => {
    const ids = new Set<number>();
    const codes = new Set<string>();
    for (const rep of reports) {
      for (const blk of rep.tests) {
        if (blk.sourceResultId != null) ids.add(blk.sourceResultId);
        if (blk.testCode) codes.add(blk.testCode.toUpperCase());
      }
    }
    return { ids, codes };
  }, [reports]);

  const unreportedApproved = useMemo(
    () =>
      approvedResults.filter(
        (r) =>
          !reportedResultIds.ids.has(r.id) &&
          !(r.testCode && reportedResultIds.codes.has(r.testCode.toUpperCase())),
      ),
    [approvedResults, reportedResultIds],
  );

  const hasMultiTests = results.length > 1;
  const hasFullCombinedReport = useMemo(
    () =>
      results.length > 0 &&
      reports.some((rep) => rep.tests.length >= results.length && rep.reportType === 'FINAL'),
    [reports, results.length],
  );

  const handleGeneratePrimary = () => {
    if (hasMultiTests || reports.length > 0) {
      setSelectiveMode('remaining');
    } else {
      setDirectGenConfig({ preliminary: false });
    }
  };

  return (
    <Card>
      <CardHeader
        title={reports.length > 1 ? t('Reports ({count})', { count: reports.length }) : t('Report')}
        action={
          results.length > 1 ? (
            <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-muted tabular-nums">
              {approvedResults.length}/{results.length} {t('approved')}
            </span>
          ) : undefined
        }
      />
      {loading ? (
        <LoadingState />
      ) : (
        <CardBody className="space-y-3">
          {/* Existing reports on this order */}
          {reports.length > 0 && (
            <div className="space-y-2.5">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="space-y-2 rounded-lg border border-border bg-surface-muted/25 p-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-sm font-semibold text-foreground">{rep.reportNumber}</span>
                      {rep.reportType === 'PRELIMINARY' && (
                        <Badge tone="warning" variant="subtle">
                          {t('Preliminary')}
                        </Badge>
                      )}
                      {rep.reportVersion > 1 && (
                        <Badge tone="neutral" variant="subtle">
                          v{rep.reportVersion}
                        </Badge>
                      )}
                    </div>
                    <Badge tone={REPORT_STATUS_TONE[rep.status]}>{t(REPORT_STATUS_LABEL[rep.status])}</Badge>
                  </div>

                  {rep.tests.length > 0 && (
                    <p className="text-xs text-muted line-clamp-2">
                      {rep.tests.map((tb) => tb.testName).join(', ')}
                    </p>
                  )}

                  {rep.status === 'GENERATED' && canGenerate && (
                    <Button size="sm" className="w-full" onClick={() => setSigningReport(rep)}>
                      {t('Sign & release')}
                    </Button>
                  )}
                  {rep.status === 'RELEASED' && canDeliver && (
                    <Button size="sm" className="w-full" onClick={() => onDeliver(rep)}>
                      {t('Deliver report')}
                    </Button>
                  )}

                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      className="flex-1"
                      onClick={() => setPreviewReport(rep)}
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden />
                      {t('Preview')}
                    </Button>
                    <LinkFrom to={`/app/reports/${rep.id}`} className="flex-1">
                      <Button size="sm" variant="ghost" className="w-full">
                        <FileText className="h-3.5 w-3.5" aria-hidden />
                        {t('Open')}
                      </Button>
                    </LinkFrom>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Generation / follow-up report actions */}
          {approvedResults.length === 0 ? (
            <p className="text-sm text-muted">
              {t('A report can be generated once results are approved.')}
            </p>
          ) : canGenerate ? (
            <div className="space-y-2">
              {unreportedApproved.length > 0 && (
                <Button
                  className="w-full"
                  variant={reports.length > 0 ? 'primary' : 'primary'}
                  onClick={handleGeneratePrimary}
                >
                  {reports.length > 0 ? (
                    <Plus className="h-4 w-4" aria-hidden />
                  ) : (
                    <FileText className="h-4 w-4" aria-hidden />
                  )}
                  {reports.length > 0
                    ? `Generate report for ${unreportedApproved.length} ready test${unreportedApproved.length === 1 ? '' : 's'}`
                    : pendingCount > 0
                      ? `Generate report (${approvedResults.length} of ${results.length} ready)`
                      : t('Generate final report')}
                </Button>
              )}

              {/* Offer a combined printout whenever multiple tests exist and no single combined final report exists yet */}
              {reports.length > 0 && hasMultiTests && approvedResults.length > 1 && !hasFullCombinedReport && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full"
                  onClick={() => setSelectiveMode('all')}
                >
                  <Layers className="h-3.5 w-3.5" aria-hidden />
                  {pendingCount === 0
                    ? `Generate combined final report (All ${approvedResults.length})`
                    : `Select tests / combined report (${approvedResults.length} approved)`}
                </Button>
              )}

              {pendingCount > 0 && (
                <p className="text-[11px] text-muted">
                  {pendingCount} test{pendingCount === 1 ? '' : 's'} still waiting — you can issue ready test(s) now and report the remaining later without reprinting.
                </p>
              )}
            </div>
          ) : reports.length === 0 ? (
            <p className="text-sm text-muted">
              {t('Results are approved — a pathologist can generate the report.')}
            </p>
          ) : null}
        </CardBody>
      )}

      {signingReport && (
        <SignAndReleaseModal
          open={true}
          onClose={() => setSigningReport(null)}
          reportId={signingReport.id}
          reportNumber={signingReport.reportNumber}
          patientName={signingReport.patientName}
          signatories={signingReport.signatories}
          onReleased={() => {
            setSigningReport(null);
            onChange();
          }}
        />
      )}

      {previewReport && (
        <ReportPreviewModal
          open={true}
          onClose={() => setPreviewReport(null)}
          report={previewReport}
          onUpdated={() => {
            setPreviewReport(null);
            onChange();
          }}
        />
      )}

      {selectiveMode && (
        <SelectiveReportModal
          open={true}
          orderId={orderId}
          orderNumber={orderNumber}
          patientName={patientName}
          results={results}
          existingReports={reports}
          defaultMode={selectiveMode}
          onClose={() => setSelectiveMode(null)}
          onSuccess={() => {
            onChange();
          }}
          onDeliverWhatsApp={(rep) => {
            setSelectiveMode(null);
            onChange();
            onDeliver(rep);
          }}
        />
      )}

      {directGenConfig && (
        <ReportGenerationModal
          open={true}
          orderId={orderId}
          orderNumber={orderNumber}
          patientName={patientName}
          preliminary={directGenConfig.preliminary}
          reportId={directGenConfig.reportId}
          onClose={() => setDirectGenConfig(null)}
          onSuccess={() => {
            onChange();
          }}
        />
      )}
    </Card>
  );
}
