import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Download, Printer, RefreshCw, Send, ShieldCheck, MessageCircle } from 'lucide-react';
import { BackLink } from '@/components/BackLink';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Badge } from '@/components/ui/Badge';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useToast } from '@/components/ui/toast';
import { useQuery } from '@/hooks/useQuery';
import { usePageTitle } from '@/components/layout/PageTitleContext';
import { LinkFrom, useBackTarget } from '@/lib/navigation';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { reportsApi } from './api';
import { REPORT_STATUS_TONE } from './types';
import { ReportDocument } from './ReportDocument';
import { DeliverReportModal } from './DeliverReportModal';
import { ReportGenerationModal } from './ReportGenerationModal';
import { SignAndReleaseModal } from './SignAndReleaseModal';
import { PathologyHeader } from '@/features/pathology/PathologyHeader';
import { PathologyJourneyBar, PathologyPageMotion } from '@/features/pathology/PathologyUi';
import { useT } from '@/i18n';

export function ReportViewPage() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const { back } = useBackTarget();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const [deliverOpen, setDeliverOpen] = useState(false);
  const [deliverMethod, setDeliverMethod] = useState<string | undefined>(undefined);
  const [signOpen, setSignOpen] = useState(false);
  const [generateConfig, setGenerateConfig] = useState<{ preliminary: boolean } | null>(null);
  const [regenerateConfirmPreliminary, setRegenerateConfirmPreliminary] = useState<boolean | null>(null);

  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const { data: report, loading, error, refetch } = useQuery(() => reportsApi.get(Number(id)), [id]);
  // This page draws its own print-aware header rather than PageHeader, so it publishes its title itself.
  usePageTitle(report?.reportNumber);

  if (loading && !report) return <LoadingState label={t('Loading report…')} />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (!report) return null;

  const canGenerate = hasPermission(PERMISSIONS.REPORT_GENERATE);
  const canDeliver = hasPermission(PERMISSIONS.REPORT_DELIVER);

  const downloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      await reportsApi.downloadPdf(report.id, report.reportNumber);
    } catch {
      toast.error(t('Could not produce the PDF. Print this page instead while it is looked into.'));
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <PathologyPageMotion>
      <PathologyHeader />
      <div data-print-hide>
        <BackLink to={back.href} className="mb-3">
          {t('Back to {label}', { label: back.label })}
        </BackLink>
        <div className="mb-4">
          <PathologyJourneyBar mode="report" status={report.status} variant="full" />
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h1 className="mr-2 text-heading-3 text-foreground">{report.reportNumber}</h1>
          <Badge tone={REPORT_STATUS_TONE[report.status]}>{report.status}</Badge>
          {report.reportType === 'PRELIMINARY' && <Badge tone="warning">{t('Preliminary')}</Badge>}
          {report.reportVersion > 1 && <Badge tone="warning">v{report.reportVersion}</Badge>}
          {report.signedBy && <Badge tone="success">{t('Signed')}</Badge>}
          <LinkFrom to={`/app/orders/${report.orderId}`} className="text-sm text-muted hover:underline">
            {t('Order {number}', { number: report.orderNumber })}
          </LinkFrom>
          <div className="flex-1" />
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden />
            {t('Print')}
          </Button>
          {/* The server's own document, not a screenshot of this page — the same file the lab
              emails to a referring clinic, so what is filed matches what was sent. */}
          <Button variant="secondary" onClick={() => void downloadPdf()} loading={downloadingPdf}>
            <Download className="h-4 w-4" aria-hidden />
            {t('Download PDF')}
          </Button>
          {canGenerate && (
            <Button
              variant="secondary"
              onClick={() => {
                if (report.status === 'RELEASED' || report.status === 'DELIVERED') {
                  setRegenerateConfirmPreliminary(false);
                } else {
                  setGenerateConfig({ preliminary: false });
                }
              }}
            >
              <RefreshCw className="h-4 w-4" aria-hidden />
              {t('Regenerate (final)')}
            </Button>
          )}
          {canGenerate && report.reportType === 'PRELIMINARY' && (
            <Button
              variant="secondary"
              onClick={() => {
                if (report.status === 'RELEASED' || report.status === 'DELIVERED') {
                  setRegenerateConfirmPreliminary(true);
                } else {
                  setGenerateConfig({ preliminary: true });
                }
              }}
            >
              <RefreshCw className="h-4 w-4" aria-hidden />
              {t('Update preliminary')}
            </Button>
          )}
          {canGenerate && report.status === 'GENERATED' && (
            <Button onClick={() => setSignOpen(true)}>
              <ShieldCheck className="h-4 w-4" aria-hidden />
              {t('Sign & release')}
            </Button>
          )}
          {canDeliver && report.status !== 'GENERATED' && (
            <Button
              variant="secondary"
              onClick={() => {
                setDeliverMethod('WHATSAPP_DIRECT');
                setDeliverOpen(true);
              }}
              className="border-emerald-500/40 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800 dark:border-emerald-500/30 dark:text-emerald-400 dark:hover:bg-emerald-950/30"
            >
              <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden />
              {t('WhatsApp')}
            </Button>
          )}
          {canDeliver && report.status !== 'GENERATED' && (
            <Button
              onClick={() => {
                setDeliverMethod(undefined);
                setDeliverOpen(true);
              }}
            >
              <Send className="h-4 w-4" aria-hidden />
              {t('Record delivery')}
            </Button>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-border shadow-card">
        <ReportDocument report={report} />
      </div>

      <DeliverReportModal
        open={deliverOpen}
        onClose={() => setDeliverOpen(false)}
        reportId={report.id}
        reportNumber={report.reportNumber}
        patientName={report.patientName}
        patientPhone={report.patientPhone}
        verificationToken={report.verificationToken}
        labName={report.laboratory?.name}
        initialMethod={deliverMethod}
        onDone={refetch}
      />

      <SignAndReleaseModal
        open={signOpen}
        onClose={() => setSignOpen(false)}
        reportId={report.id}
        reportNumber={report.reportNumber}
        patientName={report.patientName}
        signatories={report.signatories}
        onReleased={refetch}
      />

      <ConfirmDialog
        open={regenerateConfirmPreliminary !== null}
        onClose={() => setRegenerateConfirmPreliminary(null)}
        onConfirm={() => {
          setGenerateConfig({ preliminary: regenerateConfirmPreliminary ?? false });
        }}
        title={t('Regenerate this released report?')}
        message={t(
          'This report was already signed and {verb}. Regenerating it rebuilds the content from the current results, returns it to GENERATED, and clears its signature and verification link — it will need to be signed & released again before anyone can verify it.',
          { verb: report.status === 'DELIVERED' ? t('delivered') : t('released') },
        )}
        confirmLabel={t('Regenerate')}
        tone="danger"
        reason="none"
      />

      {generateConfig && (
        <ReportGenerationModal
          open={!!generateConfig}
          orderId={report.orderId}
          preliminary={generateConfig.preliminary}
          orderNumber={report.orderNumber}
          patientName={report.patientName}
          onClose={() => setGenerateConfig(null)}
          onSuccess={() => {
            setGenerateConfig(null);
            refetch();
          }}
        />
      )}
    </PathologyPageMotion>
  );
}
