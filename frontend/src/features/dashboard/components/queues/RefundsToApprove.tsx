import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/toast';
import { useQuery } from '@/hooks/useQuery';
import { ApiError } from '@/types/api';
import { refundsApi } from '@/features/billing/api';
import type { RefundEntry } from '@/features/billing/types';
import { formatMoney } from '@/lib/money';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { useNavigateFrom } from '@/lib/navigation';
import { QueueShell } from './QueueShell';
import { useT } from '@/i18n';

/** Accounts worklist: refund requests awaiting the segregated approval step. */
export function RefundsToApprove() {
  const navigate = useNavigateFrom();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const t = useT();
  const [busyId, setBusyId] = useState<number | null>(null);
  // The segregated second-person approval for money leaving the till was a `window.prompt`:
  // pressing Enter on the empty note approved the refund outright, with nothing on screen saying
  // how much was going out or to whom. RefundsPage has always done this properly — same dialogs,
  // same wording, so the two screens cannot disagree about what approving a refund asks for.
  const [approveTarget, setApproveTarget] = useState<RefundEntry | null>(null);
  const [rejectTarget, setRejectTarget] = useState<RefundEntry | null>(null);
  const { data, loading, error, refetch } = useQuery(
    () => refundsApi.list({ status: 'REQUESTED', size: 8 }),
    [],
  );

  const decide = async (id: number, approve: boolean, note: string) => {
    setBusyId(id);
    try {
      if (approve) await refundsApi.approve(id, note.trim() || undefined);
      else await refundsApi.reject(id, note.trim());
      toast.success(approve ? t('Refund approved') : t('Refund rejected'));
      refetch();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t('Action failed'));
      // Rethrown so the dialog stays open with the message rather than closing as though the money
      // had moved.
      throw e;
    } finally {
      setBusyId(null);
    }
  };

  return (
    <QueueShell
      title="Refunds to approve"
      description="Requested by another staff member — approval requires a second person."
      count={data?.totalElements}
      viewAllTo="/app/refunds"
      loading={loading && !data}
      error={error}
      onRetry={refetch}
      isEmpty={!!data && data.content.length === 0}
      emptyMessage="No refund requests are waiting on approval."
    >
      <ul className="divide-y divide-border">
        {data?.content.map((r) => (
          <li key={r.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
            <button
              type="button"
              onClick={() => navigate(`/app/invoices/${r.invoiceId}`)}
              className="min-w-0 flex-1 text-left hover:underline"
            >
              <p className="truncate text-sm font-medium text-foreground">
                {r.patientName} <span className="font-mono text-xs text-muted">{formatMoney(r.amount)}</span>
              </p>
              <p className="truncate text-xs text-muted">
                {r.reason} · {t('requested by {name}', { name: r.requestedBy })}
              </p>
            </button>
            {hasPermission(PERMISSIONS.REFUND_APPROVE) && (
              <>
                <Button size="sm" variant="secondary" loading={busyId === r.id} onClick={() => setRejectTarget(r)}>
                  {t('Reject')}
                </Button>
                <Button size="sm" loading={busyId === r.id} onClick={() => setApproveTarget(r)}>
                  {t('Approve')}
                </Button>
              </>
            )}
          </li>
        ))}
      </ul>

      <ConfirmDialog
        open={!!approveTarget}
        onClose={() => setApproveTarget(null)}
        onConfirm={async (note) => {
          if (approveTarget) await decide(approveTarget.id, true, note);
        }}
        title={t('Approve this refund?')}
        message={
          approveTarget
            ? t('{amount} will be refunded to {patient} against {invoice}. An approved refund cannot be undone.', {
                amount: formatMoney(approveTarget.amount),
                patient: approveTarget.patientName,
                invoice: approveTarget.invoiceNumber ?? '—',
              })
            : ''
        }
        confirmLabel={t('Approve refund')}
        reason="optional"
      />

      <ConfirmDialog
        open={!!rejectTarget}
        onClose={() => setRejectTarget(null)}
        onConfirm={async (note) => {
          if (rejectTarget) await decide(rejectTarget.id, false, note);
        }}
        title={t('Reject refund request?')}
        message={t('The requester will need to raise a new request if a refund is still required.')}
        confirmLabel={t('Reject')}
        tone="danger"
        reason="required"
      />
    </QueueShell>
  );
}
