import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FileText, CheckCircle2, AlertCircle, ArrowRight, X, ShieldCheck, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { isTestEnv, SPRING_SMOOTH } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { reportsApi } from './api';
import { SignAndReleaseModal } from './SignAndReleaseModal';
import type { ReportDetail } from './types';

export interface ReportGenerationModalProps {
  open: boolean;
  orderId: number;
  preliminary?: boolean;
  /** Optional subset of approved TestResult IDs to include in a standalone/selective report. */
  resultIds?: number[];
  /** When true, issues a brand-new report number instead of replacing an existing report on this order. */
  createNew?: boolean;
  /** When set, regenerates that specific existing report in place. */
  reportId?: number;
  /** Whether to attach a note listing still-pending tests on this order. */
  includePendingNote?: boolean;
  orderNumber?: string;
  patientName?: string;
  onClose: () => void;
  onSuccess?: (report: ReportDetail) => void;
  onDeliverWhatsApp?: (report: ReportDetail) => void;
}

export function ReportGenerationModal({
  open,
  orderId,
  preliminary = false,
  resultIds,
  createNew,
  reportId,
  includePendingNote,
  orderNumber,
  patientName,
  onClose,
  onSuccess,
  onDeliverWhatsApp,
}: ReportGenerationModalProps) {
  const t = useT();
  const toast = useToast();
  const navigate = useNavigate();

  const [report, setReport] = useState<ReportDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<'generating' | 'completed' | 'error'>('generating');
  const [signOpen, setSignOpen] = useState(false);

  const hasTriggeredRef = useRef(false);
  const inFlightRef = useRef(false);

  const startGeneration = async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;

    setStatus('generating');
    setError(null);
    setReport(null);

    const testMode = isTestEnv();
    const hasOptions =
      (resultIds && resultIds.length > 0) ||
      createNew !== undefined ||
      reportId !== undefined ||
      includePendingNote !== undefined;
    const promise = hasOptions
      ? reportsApi.generate(orderId, preliminary, {
          resultIds,
          createNew,
          reportId,
          includePendingNote,
        })
      : reportsApi.generate(orderId, preliminary);

    if (testMode) {
      try {
        const res = await promise;
        setReport(res);
        setStatus('completed');
        onSuccess?.(res);
      } catch (err) {
        const msg = err instanceof ApiError ? err.message : 'Failed to generate report';
        setError(msg);
        setStatus('error');
      } finally {
        inFlightRef.current = false;
      }
      return;
    }

    try {
      const res = await promise;
      await new Promise((r) => setTimeout(r, 350));
      setReport(res);
      setStatus('completed');
      toast.success(
        preliminary ? t('Preliminary report generated') : t('Report generated successfully'),
      );
      onSuccess?.(res);
    } catch (err) {
      if (!createNew && !(resultIds && resultIds.length > 0)) {
        try {
          const existing = await reportsApi.getByOrder(orderId);
          if (existing && existing.id) {
            setReport(existing);
            setStatus('completed');
            toast.success(
              preliminary ? t('Preliminary report generated') : t('Report generated successfully'),
            );
            onSuccess?.(existing);
            return;
          }
        } catch {
          // ignore fallback error and display original error
        }
      }

      const msg = err instanceof ApiError ? err.message : t('Failed to generate report');
      setError(msg);
      setStatus('error');
    } finally {
      inFlightRef.current = false;
    }
  };

  useEffect(() => {
    if (open && !hasTriggeredRef.current) {
      hasTriggeredRef.current = true;
      startGeneration();
    }
    if (!open) {
      hasTriggeredRef.current = false;
      setSignOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, orderId, preliminary]);

  if (!open) return null;

  if (signOpen && report) {
    return (
      <SignAndReleaseModal
        open={signOpen}
        onClose={() => setSignOpen(false)}
        reportId={report.id}
        reportNumber={report.reportNumber}
        patientName={report.patientName ?? patientName}
        signatories={report.signatories}
        onReleased={(released) => {
          setReport(released);
          setSignOpen(false);
          onSuccess?.(released);
        }}
      />
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
    >
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-background/70 backdrop-blur-sm transition-opacity"
        onClick={status === 'completed' || status === 'error' ? onClose : undefined}
      />

      {/* Modal Card */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={SPRING_SMOOTH}
        className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-border bg-surface p-6 shadow-xl"
      >
        {(status === 'completed' || status === 'error') && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close dialog')}
            className="absolute right-4 top-4 rounded-md p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        )}

        {/* Generating State */}
        {status === 'generating' && (
          <div className="text-center py-4">
            <div className="relative mx-auto mb-5 flex h-16 w-16 items-center justify-center">
              <svg className="h-16 w-16 animate-spin text-primary" viewBox="0 0 50 50">
                <circle
                  className="text-border/60"
                  strokeWidth="3.5"
                  stroke="currentColor"
                  fill="transparent"
                  r="20"
                  cx="25"
                  cy="25"
                />
                <circle
                  className="text-primary"
                  strokeWidth="3.5"
                  strokeDasharray="75, 200"
                  strokeDashoffset="0"
                  strokeLinecap="round"
                  stroke="currentColor"
                  fill="transparent"
                  r="20"
                  cx="25"
                  cy="25"
                />
              </svg>
              <FileText className="absolute h-6 w-6 text-primary" />
            </div>

            <h2 id="report-modal-title" className="text-base font-semibold text-foreground">
              {preliminary ? t('Generating Preliminary Report…') : t('Generating Diagnostic Report…')}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {patientName && orderNumber
                ? t('{patient} · Order {order}', { patient: patientName, order: orderNumber })
                : orderNumber
                  ? t('Order {order}', { order: orderNumber })
                  : t('Compiling verified results and clinical reference ranges')}
            </p>
          </div>
        )}

        {/* Completed State */}
        {status === 'completed' && report && (
          <div className="py-2">
            <div className="mb-4 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 id="report-modal-title" className="text-lg font-semibold text-foreground">
                {t('Report Ready')}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {patientName && orderNumber
                  ? t('{patient} · Order {order}', { patient: patientName, order: orderNumber })
                  : orderNumber
                    ? t('Order {order}', { order: orderNumber })
                    : t('Diagnostic report compiled')}
              </p>
            </div>

            <div className="mb-5 rounded-xl border border-border/70 bg-surface-muted/30 p-3.5 text-center">
              <div className="text-xs text-muted-foreground">{t('Report Number')}</div>
              <div className="mt-0.5 font-mono text-base font-bold text-foreground">
                {report.reportNumber}
              </div>
              <div className="mt-2 flex items-center justify-center gap-2">
                <Badge tone={report.status === 'GENERATED' ? 'info' : 'success'}>{report.status}</Badge>
                {report.reportType === 'PRELIMINARY' && (
                  <Badge tone="warning">{t('Preliminary')}</Badge>
                )}
                {report.tests && report.tests.length > 0 && (
                  <span className="text-xs text-muted-foreground">
                    · {t(report.tests.length === 1 ? '{count} test' : '{count} tests', { count: report.tests.length })}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-2">
              {report.status === 'GENERATED' && (
                <Button className="w-full" onClick={() => setSignOpen(true)}>
                  <ShieldCheck className="h-4 w-4" aria-hidden />
                  <span>{t('Sign & Release')}</span>
                </Button>
              )}

              {report.status !== 'GENERATED' && onDeliverWhatsApp && (
                <Button
                  className="w-full bg-emerald-600 text-white hover:bg-emerald-700"
                  onClick={() => {
                    onClose();
                    onDeliverWhatsApp(report);
                  }}
                >
                  <MessageCircle className="h-4 w-4" aria-hidden />
                  <span>{t('Send Report via WhatsApp')}</span>
                </Button>
              )}

              <div className="flex gap-2">
                <Button
                  variant={report.status === 'GENERATED' ? 'secondary' : 'primary'}
                  className="flex-1"
                  onClick={() => {
                    onClose();
                    navigate(`/app/reports/${report.id}`);
                  }}
                >
                  <FileText className="h-4 w-4" />
                  <span>{t('View Report')}</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button variant="secondary" onClick={onClose}>
                  {t('Done')}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Error State */}
        {status === 'error' && (
          <div className="py-2">
            <div className="mb-4 flex items-start gap-3 rounded-xl border border-destructive/20 bg-destructive/5 p-3.5 text-destructive">
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm">
                <div className="font-semibold">{t('Could not generate report')}</div>
                <p className="mt-1 opacity-90">{error}</p>
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                className="flex-1"
                onClick={() => {
                  inFlightRef.current = false;
                  startGeneration();
                }}
              >
                {t('Try Again')}
              </Button>
              <Button variant="secondary" onClick={onClose}>
                {t('Cancel')}
              </Button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
