import { useState } from 'react';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { LoadingState, ErrorState, EmptyState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { formatMoney } from '@/lib/money';
import { useT } from '@/i18n';
import { commissionApi } from './api';
import type { DoctorCommissionSummary } from './types';
import { DoctorCommissionModal } from './DoctorCommissionModal';

export function CommissionPage() {
  const t = useT();
  const { hasPermission } = useAuth();
  const canManage = hasPermission(PERMISSIONS.COMMISSION_MANAGE);
  const { data, loading, error, refetch } = useQuery(() => commissionApi.summary(), []);
  const [selected, setSelected] = useState<DoctorCommissionSummary | null>(null);

  const totals = (data ?? []).reduce(
    (acc, d) => ({
      earned: acc.earned + d.totalEarned,
      paid: acc.paid + d.totalPaid,
      outstanding: acc.outstanding + d.outstanding,
    }),
    { earned: 0, paid: 0, outstanding: 0 },
  );

  return (
    <>
      <SectionWorkspaceHeader
        section="finance"
        active="commission"
        title={t('Referring doctor commission')}
        description={t(
          'Commission earned automatically when an invoice from a referred order is issued, as a % of the taxable amount. Payouts are recorded separately as a running balance, not matched invoice-by-invoice.',
        )}
      />

      <Card>
        {loading && !data ? (
          <LoadingState />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : data && data.length === 0 ? (
          <EmptyState
            title={t('No commission earned yet')}
            message={t("Set a commission rate on a referring doctor's profile, then issue an invoice from an order they referred.")}
          />
        ) : (
          data && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-label uppercase text-muted">
                    <th className="px-4 py-2">{t('Doctor')}</th>
                    <th className="px-4 py-2">{t('Rate')}</th>
                    <th className="px-4 py-2 text-right">{t('Earned')}</th>
                    <th className="px-4 py-2 text-right">{t('Paid')}</th>
                    <th className="px-4 py-2 text-right">{t('Outstanding')}</th>
                    <th className="px-4 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {data.map((d) => (
                    <tr key={d.doctorId} className="border-b border-border last:border-0">
                      <td className="px-4 py-2 font-medium text-foreground">{d.doctorName}</td>
                      <td className="px-4 py-2 text-muted">{d.commissionRate != null ? `${d.commissionRate}%` : '—'}</td>
                      <td className="px-4 py-2 text-right">{formatMoney(d.totalEarned)}</td>
                      <td className="px-4 py-2 text-right">{formatMoney(d.totalPaid)}</td>
                      <td className="px-4 py-2 text-right">
                        {d.outstanding > 0 ? (
                          <Badge tone="warning">{formatMoney(d.outstanding)}</Badge>
                        ) : (
                          <span className="text-muted">{formatMoney(d.outstanding)}</span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-right">
                        <Button variant="secondary" size="sm" onClick={() => setSelected(d)}>
                          {canManage ? t('View / Pay') : t('View')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-border font-semibold">
                    <td className="px-4 py-2" colSpan={2}>
                      {t(data.length === 1 ? 'Total ({count} doctor)' : 'Total ({count} doctors)', { count: data.length })}
                    </td>
                    <td className="px-4 py-2 text-right">{formatMoney(totals.earned)}</td>
                    <td className="px-4 py-2 text-right">{formatMoney(totals.paid)}</td>
                    <td className="px-4 py-2 text-right">{formatMoney(totals.outstanding)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )
        )}
      </Card>

      {selected && (
        <DoctorCommissionModal
          summary={selected}
          canManage={canManage}
          onClose={() => setSelected(null)}
          onPaid={() => {
            refetch();
          }}
        />
      )}
    </>
  );
}
