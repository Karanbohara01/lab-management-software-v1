import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, Printer } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useT } from '@/i18n';
import { ReportDocument } from '@/features/reports/ReportDocument';
import { reportsApi } from '@/features/reports/api';
import { portalApi } from './api';

/** Public — reuses the same ReportDocument the authenticated staff view renders, fed from the token-scoped portal endpoint instead of a login-gated one. */
export function PortalReportPage() {
  const t = useT();
  const { token, reportId } = useParams<{ token: string; reportId: string }>();
  const { data: report, loading, error } = useQuery(
    () => portalApi.report(token!, Number(reportId)),
    [token, reportId],
  );

  const [downloading, setDownloading] = useState(false);

  if (loading && !report) return <LoadingState label={t('Loading report…')} />;
  if (error) return <ErrorState message={error} />;
  if (!report) return null;

  const downloadPdf = async () => {
    setDownloading(true);
    try {
      await reportsApi.downloadPdfByToken(report.verificationToken!, report.reportNumber);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-muted px-4 py-8">
      <div className="mx-auto w-full max-w-3xl">
        <div data-print-hide className="mb-4 flex items-center gap-2">
          <Link to={`/portal/${token}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground">
            <ArrowLeft className="h-4 w-4" aria-hidden />
            {t('Back')}
          </Link>
          <div className="flex-1" />
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden />
            {t('Print')}
          </Button>
          {/* Patients are usually here to keep or forward the report, not to print it — give them
              the laboratory's own PDF rather than a print of this web page. */}
          {report.verificationToken && (
            <Button variant="secondary" onClick={() => void downloadPdf()} loading={downloading}>
              <Download className="h-4 w-4" aria-hidden />
              {t('Download PDF')}
            </Button>
          )}
        </div>
        <div className="rounded-lg border border-border bg-white shadow-card">
          <ReportDocument report={report} />
        </div>
      </div>
    </div>
  );
}
