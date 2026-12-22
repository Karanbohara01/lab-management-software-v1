import { TrendingUp } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { ORGANIZATION_TYPE_LABEL, type RevenueIntelligenceResponse } from './types';

function npr(amount: number): string {
  return `NPR ${Math.round(amount).toLocaleString()}`;
}

export function RevenueIntelligenceCard({ data }: { data: RevenueIntelligenceResponse }) {
  const hasOverdue = data.overdueAging.overdueInvoiceCount > 0;

  return (
    <Card className="mb-5">
      <CardHeader
        title="SaaS Revenue Intelligence"
        description="ARR, unit economics, trial conversion, revenue by facility type, and subscription aging."
        action={
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
            <TrendingUp className="h-4 w-4" aria-hidden />
            Live ledger
          </span>
        }
      />
      <CardBody className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-border bg-surface-muted/40 p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">Annual Run Rate (ARR)</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-foreground">{npr(data.arr)}</div>
            <div className="mt-0.5 text-[11px] text-muted">12 × MRR ({npr(data.mrr)}/mo)</div>
          </div>
          <div className="rounded-lg border border-border bg-surface-muted/40 p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">ARPU (Paying Clinic)</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-foreground">{npr(data.arpu)}</div>
            <div className="mt-0.5 text-[11px] text-muted">{data.activePayingClinics} paying tenant(s)</div>
          </div>
          <div className="rounded-lg border border-border bg-surface-muted/40 p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">Paid Conversion</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-foreground">{data.trialToPaidRatePercent}%</div>
            <div className="mt-0.5 text-[11px] text-muted">
              {data.activePayingClinics} paid · {data.trialClinics} on trial
            </div>
          </div>
          <div className="rounded-lg border border-border bg-surface-muted/40 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">Overdue Invoices</span>
              <Badge tone={hasOverdue ? 'danger' : 'success'} variant="subtle">
                {data.overdueAging.overdueInvoiceCount}
              </Badge>
            </div>
            <div className={`mt-1 text-xl font-bold tabular-nums ${hasOverdue ? 'text-danger' : 'text-foreground'}`}>
              {npr(data.overdueAging.totalOverdueAmount)}
            </div>
            <div className="mt-0.5 text-[11px] tabular-nums text-muted">
              0–30d: {Math.round(data.overdueAging.bucket0To30).toLocaleString()} · 31–60d:{' '}
              {Math.round(data.overdueAging.bucket31To60).toLocaleString()} · 60d+:{' '}
              {Math.round(data.overdueAging.bucket61Plus).toLocaleString()}
            </div>
          </div>
        </div>

        {data.revenueByType.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 text-xs">
            <span className="font-semibold text-muted">MRR by facility type:</span>
            {data.revenueByType.map((row) => (
              <span
                key={row.organizationType}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1 tabular-nums"
              >
                <span className="font-medium text-foreground">
                  {ORGANIZATION_TYPE_LABEL[row.organizationType] ?? row.organizationType}
                </span>
                <span className="text-muted">({row.payingCount}/{row.clinicCount})</span>
                <strong className="text-primary">{npr(row.mrr)}</strong>
              </span>
            ))}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
