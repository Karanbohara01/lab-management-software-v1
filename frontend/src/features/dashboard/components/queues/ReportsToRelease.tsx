import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/toast';
import { useQuery } from '@/hooks/useQuery';
import { ApiError } from '@/types/api';
import { reportsApi } from '@/features/reports/api';
import { SignAndReleaseModal } from '@/features/reports/SignAndReleaseModal';
import type { ReportDetail, ReportListItem } from '@/features/reports/types';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { useNavigateFrom } from '@/lib/navigation';
import { QueueShell } from './QueueShell';
import { useT } from '@/i18n';

/** Pathologist worklist: generated reports waiting on an electronic signature. */
export function ReportsToRelease() {
  const navigate = useNavigateFrom();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const t = useT();
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [signingRow, setSigningRow] = useState<ReportListItem | null>(null);
  const [signingDetail, setSigningDetail] = useState<ReportDetail | null>(null);
  const { data, loading, error, refetch } = useQuery(() => reportsApi.list({ status: 'GENERATED', size: 8 }), []);

  const openSignModal = async (row: ReportListItem) => {
    setLoadingId(row.id);
    try {
      const detail = await reportsApi.get(row.id);
      setSigningDetail(detail);
      setSigningRow(row);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t('Unable to load report details'));
    } finally {
      setLoadingId(null);
    }
  };

  const closeSignModal = () => {
    setSigningRow(null);
    setSigningDetail(null);
  };

  return (
    <>
      <QueueShell
        title="Reports to sign & release"
        description="Generated and waiting on your electronic signature."
        count={data?.totalElements}
        viewAllTo="/app/reports?status=GENERATED"
        loading={loading && !data}
        error={error}
        onRetry={refetch}
        isEmpty={!!data && data.content.length === 0}
        emptyMessage="No reports are waiting on release."
      >
        <ul className="divide-y divide-border">
          {data?.content.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              <button
                type="button"
                onClick={() => navigate(`/app/reports/${r.id}`)}
                className="min-w-0 flex-1 text-left hover:underline"
              >
                <p className="flex items-center gap-1.5 truncate text-sm font-medium text-foreground">
                  {r.reportNumber}
                  {r.reportType === 'PRELIMINARY' && <Badge tone="warning">{t('Preliminary')}</Badge>}
                </p>
                <p className="truncate text-xs text-muted">
                  {r.patientName} <span className="font-mono">{r.patientMrn}</span> · {t('Order')} {r.orderNumber}
                </p>
              </button>
              {hasPermission(PERMISSIONS.REPORT_GENERATE) && (
                <Button size="sm" loading={loadingId === r.id} onClick={() => void openSignModal(r)}>
                  {t('Sign & release')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </QueueShell>

      {signingRow && signingDetail && (
        <SignAndReleaseModal
          open={!!signingRow}
          onClose={closeSignModal}
          reportId={signingRow.id}
          reportNumber={signingRow.reportNumber}
          patientName={signingRow.patientName}
          signatories={signingDetail.signatories}
          onReleased={() => {
            refetch();
            closeSignModal();
          }}
        />
      )}
    </>
  );
}
