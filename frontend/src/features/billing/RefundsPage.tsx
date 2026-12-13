import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Pagination } from '@/components/ui/Pagination';
import { LoadingState, ErrorState, EmptyState } from '@/components/ui/PageState';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useListParams } from '@/hooks/useListParams';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { refundsApi } from './api';
import { REFUND_STATUS_TONE, type RefundEntry, type RefundStatus } from './types';
import { useT, getLocale, LOCALE_TAG } from '@/i18n';

const PAGE_SIZE = 20;
/** Lives in the URL, so the filter and page survive leaving the page and coming back. */
const PARAMS = { status: 'REQUESTED', page: 1 };

export function RefundsPage() {
  const t = useT();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canDecide = hasPermission(PERMISSIONS.REFUND_APPROVE);

  const { params, set } = useListParams(PARAMS);
  const [reject, setReject] = useState<RefundEntry | null>(null);
  // Approving pays money out and cannot be undone, so it asks first — it used to be the single
  // unguarded click on this page while Reject, the recoverable action, was the one behind a
  // dialog. The note goes on the record: the API has always accepted one, nothing ever sent it.
  const [approve, setApprove] = useState<RefundEntry | null>(null);

  const { data, loading, error, refetch } = useQuery(
    () =>
      refundsApi.list({
        status: (params.status as RefundStatus) || undefined,
        page: params.page - 1,
        size: PAGE_SIZE,
      }),
    [params.status, params.page],
    { cacheKey: `refunds:${params.status}:${params.page}` },
  );

  const decide = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn();
      toast.success(msg);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Action failed'));
      throw err;
    }
  };

  return (
    <>
      <SectionWorkspaceHeader
        section="finance"
        active="refunds"
        title={t('Refunds')}
        description={t('Review and approve refund requests raised against invoices.')}
      />

      <Card>
        <div className="border-b border-border p-4">
          <div className="sm:w-48">
            <Select
              options={[
                { value: '', label: t('All') },
                { value: 'REQUESTED', label: t('Awaiting decision') },
                { value: 'APPROVED', label: t('Approved') },
                { value: 'REJECTED', label: t('Rejected') },
              ]}
              value={params.status}
              onChange={(e) => set({ status: e.target.value })}
            />
          </div>
        </div>

        {loading && !data ? (
          <LoadingState />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : data && data.content.length === 0 ? (
          <EmptyState title={t('Nothing here')} message={t('No refund requests match this filter.')} />
        ) : (
          data && (
            <>
              <ul className="divide-y divide-border">
                {data.content.map((r) => (
                  <li key={r.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm">
                        <span className="font-semibold text-foreground">{formatMoney(r.amount)}</span>
                        <span className="mx-2 text-muted">·</span>
                        <Link to={`/app/invoices/${r.invoiceId}`} className="font-mono text-xs text-primary">
                          {r.invoiceNumber ?? 'invoice'}
                        </Link>
                        <span className="mx-2 text-muted">·</span>
                        {r.patientName}
                      </p>
                      <p className="text-sm text-muted">{r.reason}</p>
                      <p className="text-xs text-muted">
                        {t('Requested by {name}', { name: r.requestedBy })} · {new Date(r.requestedAt).toLocaleString(LOCALE_TAG[getLocale()])}
                        {r.decidedBy ? ` · ${r.status.toLowerCase()} by ${r.decidedBy}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={REFUND_STATUS_TONE[r.status]}>{r.status}</Badge>
                      {canDecide && r.status === 'REQUESTED' && (
                        <>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setReject(r)}
                          >
                            {t('Reject')}
                          </Button>
                          <Button size="sm" onClick={() => setApprove(r)}>
                            {t('Approve')}
                          </Button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              <Pagination
                page={data.page}
                totalPages={data.totalPages}
                totalElements={data.totalElements}
                onPageChange={(p) => set({ page: p + 1 })}
              />
            </>
          )
        )}
      </Card>

      <ConfirmDialog
        open={!!approve}
        onClose={() => setApprove(null)}
        onConfirm={async (note) => {
          if (approve) await decide(() => refundsApi.approve(approve.id, note || undefined), t('Refund approved'));
        }}
        title={t('Approve this refund?')}
        message={
          approve
            ? t('{amount} will be refunded to {patient} against {invoice}. An approved refund cannot be undone.', {
                amount: formatMoney(approve.amount),
                patient: approve.patientName,
                invoice: approve.invoiceNumber ?? '—',
              })
            : ''
        }
        confirmLabel={t('Approve refund')}
        reason="optional"
      />

      <ConfirmDialog
        open={!!reject}
        onClose={() => setReject(null)}
        onConfirm={async (note) => {
          if (reject) await decide(() => refundsApi.reject(reject.id, note || undefined), t('Refund rejected'));
        }}
        title={t('Reject refund request?')}
        message={t('The requester will need to raise a new request if a refund is still required.')}
        confirmLabel={t('Reject')}
        tone="danger"
        reason="optional"
      />
    </>
  );
}
