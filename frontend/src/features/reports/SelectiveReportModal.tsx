import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, FileCheck2, FileText } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Checkbox } from '@/components/ui/Checkbox';
import { useT } from '@/i18n';
import type { ResultListItem } from '@/features/results/types';
import { ReportGenerationModal } from './ReportGenerationModal';
import type { ReportDetail } from './types';

export interface SelectiveReportModalProps {
  open: boolean;
  orderId: number;
  orderNumber?: string;
  patientName?: string;
  results: ResultListItem[];
  existingReports: ReportDetail[];
  /** Optional preset: 'remaining' pre-checks approved tests not yet in any report; 'all' pre-checks every approved test. */
  defaultMode?: 'remaining' | 'all';
  onClose: () => void;
  onSuccess?: (report: ReportDetail) => void;
  onDeliverWhatsApp?: (report: ReportDetail) => void;
}

/**
 * Option C selective report generator:
 * - Pre-selects approved tests not yet included in an issued report (or all approved tests when
 *   requested for a combined final report).
 * - Shows already-reported tests with their existing report number so staff can optionally include
 *   them for a combined reprint without losing or invalidating prior standalone reports.
 * - Shows still-pending tests grayed out, with an optional footer note listing them on the PDF.
 */
export function SelectiveReportModal({
  open,
  orderId,
  orderNumber,
  patientName,
  results,
  existingReports,
  defaultMode = 'remaining',
  onClose,
  onSuccess,
  onDeliverWhatsApp,
}: SelectiveReportModalProps) {
  const t = useT();

  const reportedMap = useMemo(() => {
    const byResultId = new Map<number, string>();
    const byTestCode = new Map<string, string>();
    for (const rep of existingReports) {
      for (const blk of rep.tests) {
        if (blk.sourceResultId != null && !byResultId.has(blk.sourceResultId)) {
          byResultId.set(blk.sourceResultId, rep.reportNumber);
        }
        if (blk.testCode && !byTestCode.has(blk.testCode.toUpperCase())) {
          byTestCode.set(blk.testCode.toUpperCase(), rep.reportNumber);
        }
      }
    }
    return { byResultId, byTestCode };
  }, [existingReports]);

  const reportNumberFor = (r: ResultListItem): string | null =>
    reportedMap.byResultId.get(r.id) ??
    (r.testCode ? reportedMap.byTestCode.get(r.testCode.toUpperCase()) ?? null : null);

  const approvedResults = useMemo(
    () => results.filter((r) => r.status === 'APPROVED'),
    [results],
  );
  const pendingResults = useMemo(
    () => results.filter((r) => r.status !== 'APPROVED'),
    [results],
  );
  const readyUnreported = useMemo(
    () => approvedResults.filter((r) => !reportNumberFor(r)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [approvedResults, reportedMap],
  );
  const alreadyReported = useMemo(
    () => approvedResults.filter((r) => !!reportNumberFor(r)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [approvedResults, reportedMap],
  );

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [includePendingNote, setIncludePendingNote] = useState(true);
  const [markPreliminary, setMarkPreliminary] = useState(false);
  const [generatingConfig, setGeneratingConfig] = useState<{
    resultIds: number[];
    preliminary: boolean;
    includePendingNote: boolean;
    createNew: boolean;
  } | null>(null);

  useEffect(() => {
    if (!open) {
      setGeneratingConfig(null);
      return;
    }
    if (defaultMode === 'all' || readyUnreported.length === 0) {
      setSelectedIds(approvedResults.map((r) => r.id));
    } else {
      setSelectedIds(readyUnreported.map((r) => r.id));
    }
    setIncludePendingNote(pendingResults.length > 0);
    setMarkPreliminary(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, orderId, defaultMode]);

  const toggle = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  if (generatingConfig) {
    return (
      <ReportGenerationModal
        open={open}
        orderId={orderId}
        orderNumber={orderNumber}
        patientName={patientName}
        preliminary={generatingConfig.preliminary}
        resultIds={generatingConfig.resultIds}
        createNew={generatingConfig.createNew}
        includePendingNote={generatingConfig.includePendingNote}
        onClose={onClose}
        onSuccess={onSuccess}
        onDeliverWhatsApp={onDeliverWhatsApp}
      />
    );
  }

  const allApprovedSelected =
    approvedResults.length > 0 && selectedIds.length === approvedResults.length;
  const allOrderApproved = pendingResults.length === 0 && approvedResults.length > 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Generate Diagnostic Report')}
      description={
        patientName && orderNumber
          ? `${patientName} · ${orderNumber} · ${approvedResults.length} of ${results.length} test(s) approved`
          : `${approvedResults.length} of ${results.length} test(s) approved`
      }
      size="lg"
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={() =>
              setGeneratingConfig({
                resultIds: selectedIds,
                preliminary: markPreliminary,
                includePendingNote: pendingResults.length > 0 && includePendingNote,
                createNew: true,
              })
            }
          >
            <FileText className="h-4 w-4" aria-hidden />
            {allOrderApproved && allApprovedSelected
              ? t('Generate Final Report (All {count})', { count: selectedIds.length })
              : t('Generate Report ({count} Selected)', { count: selectedIds.length })}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Quick selection bar */}
        {approvedResults.length > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted/40 px-3 py-2 text-xs">
            <span className="font-medium text-foreground">
              {selectedIds.length} of {approvedResults.length} approved test(s) selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {readyUnreported.length > 0 && alreadyReported.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds(readyUnreported.map((r) => r.id))}
                  className="font-semibold text-primary hover:underline"
                >
                  Only new ready ({readyUnreported.length})
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(allApprovedSelected ? [] : approvedResults.map((r) => r.id))
                }
                className="font-semibold text-primary hover:underline"
              >
                {allApprovedSelected
                  ? t('Clear selection')
                  : `Select all approved (${approvedResults.length})`}
              </button>
            </div>
          </div>
        )}

        {/* Ready & not yet reported */}
        {readyUnreported.length > 0 && (
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
              Ready to report ({readyUnreported.length})
            </div>
            <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
              {readyUnreported.map((r) => {
                const checked = selectedIds.includes(r.id);
                return (
                  <li key={r.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-surface-muted/40">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(r.id)}
                        className="h-4 w-4 rounded border-input accent-primary"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-foreground">{r.testName}</span>
                          <span className="font-mono text-xs text-muted">{r.testCode}</span>
                        </div>
                        <p className="text-xs text-muted">{r.departmentName}</p>
                      </div>
                      <Badge tone="success" variant="subtle">
                        Approved
                      </Badge>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Already included in a previous report */}
        {alreadyReported.length > 0 && (
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              <FileCheck2 className="h-3.5 w-3.5" aria-hidden />
              Already issued in a previous report ({alreadyReported.length})
            </div>
            <ul className="divide-y divide-border rounded-lg border border-border bg-surface-muted/20">
              {alreadyReported.map((r) => {
                const checked = selectedIds.includes(r.id);
                const prevRpt = reportNumberFor(r);
                return (
                  <li key={r.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-surface-muted/50">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(r.id)}
                        className="h-4 w-4 rounded border-input accent-primary"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-foreground">{r.testName}</span>
                          <span className="font-mono text-xs text-muted">{r.testCode}</span>
                        </div>
                        <p className="text-xs text-muted">{r.departmentName}</p>
                      </div>
                      {prevRpt && (
                        <Badge tone="info" variant="subtle">
                          In {prevRpt}
                        </Badge>
                      )}
                    </label>
                  </li>
                );
              })}
            </ul>
            <p className="mt-1 text-[11px] text-muted">
              Leave unchecked to issue a clean standalone report for only the newly ready test(s), or check to include them in a combined report. Existing released reports stay valid.
            </p>
          </div>
        )}

        {/* Still pending tests on this order */}
        {pendingResults.length > 0 && (
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
              <Clock className="h-3.5 w-3.5" aria-hidden />
              Still waiting for result / approval ({pendingResults.length})
            </div>
            <ul className="divide-y divide-border rounded-lg border border-dashed border-border bg-surface-muted/30">
              {pendingResults.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2 opacity-75">
                  <div className="min-w-0">
                    <span className="text-sm text-foreground">{r.testName}</span>
                    <span className="ml-2 font-mono text-xs text-muted">{r.testCode}</span>
                  </div>
                  <Badge tone="neutral" variant="subtle">
                    {r.status}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Partial-order presentation options */}
        {pendingResults.length > 0 && (
          <div className="space-y-2 rounded-lg border border-border bg-surface-muted/30 p-3">
            <Checkbox
              label="Show pending tests note on report"
              hint={`Prints at bottom: "Pending Tests (To Follow): ${pendingResults.map((r) => r.testName).join(', ')}"`}
              checked={includePendingNote}
              onChange={(e) => setIncludePendingNote(e.target.checked)}
            />
            <Checkbox
              label='Stamp header as "PRELIMINARY REPORT"'
              hint="Leave unchecked to issue the finished test(s) cleanly as Final with the pending note below."
              checked={markPreliminary}
              onChange={(e) => setMarkPreliminary(e.target.checked)}
            />
          </div>
        )}
      </div>
    </Modal>
  );
}
