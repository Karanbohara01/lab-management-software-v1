import { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { accountingApi } from './api';
import type { JournalDetail } from './types';

interface JournalDetailModalProps {
  journalId: number | null;
  onClose: () => void;
  onUpdated: () => void;
}

export function JournalDetailModal({ journalId, onClose, onUpdated }: JournalDetailModalProps) {
  const toast = useToast();
  const [detail, setDetail] = useState<JournalDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [acting, setActing] = useState(false);

  useEffect(() => {
    if (!journalId) {
      setDetail(null);
      return;
    }
    setLoading(true);
    accountingApi
      .getJournal(journalId)
      .then(setDetail)
      .catch((err) => toast.error(err instanceof ApiError ? err.message : 'Failed to load voucher'))
      .finally(() => setLoading(false));
  }, [journalId, toast]);

  const handlePost = async () => {
    if (!detail) return;
    setActing(true);
    try {
      const updated = await accountingApi.postJournal(detail.id);
      setDetail(updated);
      toast.success(`Posted ${updated.voucherNumber}`);
      onUpdated();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to post voucher');
    } finally {
      setActing(false);
    }
  };

  const handleReverse = async () => {
    if (!detail) return;
    setActing(true);
    try {
      const rev = await accountingApi.reverseJournal(detail.id, 'Manual reversal');
      toast.success(`Reversed via ${rev.voucherNumber}`);
      onUpdated();
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to reverse voucher');
    } finally {
      setActing(false);
    }
  };

  return (
    <Modal
      open={journalId !== null}
      onClose={onClose}
      title={detail ? `Voucher ${detail.voucherNumber}` : 'Journal Voucher'}
      description={detail ? `${detail.voucherType} · ${detail.entryDate} · FY ${detail.fiscalYearCode ?? ''}` : undefined}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          {detail?.status === 'DRAFT' && (
            <Button onClick={handlePost} loading={acting}>
              Post to Ledger
            </Button>
          )}
          {detail?.status === 'POSTED' && (
            <Button variant="danger" onClick={handleReverse} loading={acting}>
              Reverse Voucher
            </Button>
          )}
        </>
      }
    >
      {loading || !detail ? (
        <div className="py-8 text-center text-sm text-muted">Loading voucher details…</div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted/30 p-3 text-sm">
            <div>
              <div className="text-xs text-muted">Narration</div>
              <div className="font-medium text-foreground">{detail.narration}</div>
            </div>
            <Badge
              tone={
                detail.status === 'POSTED' ? 'success' : detail.status === 'REVERSED' ? 'danger' : 'warning'
              }
            >
              {detail.status}
            </Badge>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-surface-muted/50 text-xs uppercase text-muted">
                <tr>
                  <th className="px-3 py-2 text-left">Account</th>
                  <th className="px-3 py-2 text-left">Description</th>
                  <th className="px-3 py-2 text-right">Debit</th>
                  <th className="px-3 py-2 text-right">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {detail.lines.map((l) => (
                  <tr key={l.id}>
                    <td className="px-3 py-2 font-medium text-foreground">
                      <span className="font-mono text-xs text-muted mr-1.5">{l.accountCode}</span>
                      {l.accountName}
                    </td>
                    <td className="px-3 py-2 text-xs text-muted">{l.description || '—'}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {l.debitAmount > 0 ? formatMoney(l.debitAmount) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {l.creditAmount > 0 ? formatMoney(l.creditAmount) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-border bg-surface-muted/40 font-bold">
                <tr>
                  <td colSpan={2} className="px-3 py-2 text-right text-xs uppercase text-muted">
                    Total
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatMoney(detail.totalDebit)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatMoney(detail.totalCredit)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}
