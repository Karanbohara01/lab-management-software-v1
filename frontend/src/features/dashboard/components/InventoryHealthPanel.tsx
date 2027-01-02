import { ArrowRight, CheckCircle2, FlaskConical } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { inventoryApi } from '@/features/inventory/api';
import { STOCK_STATUS_LABEL, type StockStatus } from '@/features/inventory/types';
import { useNavigateFrom } from '@/lib/navigation';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { useT } from '@/i18n';

const RISK_ORDER: StockStatus[] = ['OUT_OF_STOCK', 'LOW_STOCK', 'EXPIRED', 'EXPIRING_SOON'];

const DOT_COLOR: Record<StockStatus, string> = {
  OUT_OF_STOCK: 'bg-rose-500',
  EXPIRED: 'bg-rose-600',
  LOW_STOCK: 'bg-amber-500',
  EXPIRING_SOON: 'bg-sky-500',
  IN_STOCK: 'bg-emerald-500',
};

export function InventoryHealthPanel() {
  const navigate = useNavigateFrom();
  const t = useT();
  const { hasPathology } = useModuleAccess();
  const { data, loading, error, refetch } = useQuery(() => inventoryApi.summary(), []);

  const atRisk = data ? RISK_ORDER.reduce((sum, s) => sum + (data.statusCounts[s] ?? 0), 0) : 0;
  const inStock = data ? (data.statusCounts.IN_STOCK ?? 0) : 0;
  const totalItems = inStock + atRisk;
  const healthyPct = totalItems > 0 ? Math.round((inStock / totalItems) * 100) : 100;

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (healthyPct / 100) * circumference;
  const ringStroke = healthyPct >= 75 ? '#10b981' : healthyPct >= 40 ? '#f59e0b' : '#ef4444';

  return (
    <Card className="min-w-0 rounded-2xl border-border/80 p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <FlaskConical className="h-4 w-4 shrink-0 text-primary" aria-hidden />
          <h3 className="truncate text-sm font-semibold text-foreground">{t('Inventory Health')}</h3>
        </div>
        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-primary" onClick={() => navigate('/app/inventory')}>
          {t('View all')}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Button>
      </div>

      {loading && !data ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : !data ? null : (
        <div className="space-y-4">
          <div className="flex items-center gap-5">
            {/* Live Donut Ring */}
            <div className="relative h-24 w-24 shrink-0">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
                <circle
                  cx="48"
                  cy="48"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="10"
                  className="text-surface-muted"
                />
                <circle
                  cx="48"
                  cy="48"
                  r={radius}
                  fill="none"
                  stroke={ringStroke}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  style={{ transition: 'stroke-dashoffset 600ms ease-out' }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-bold tabular-nums text-foreground">{healthyPct}%</span>
                <span className="text-[10px] font-medium text-muted">
                  {healthyPct >= 75 ? t('Healthy') : healthyPct >= 40 ? t('Fair') : t('Low')}
                </span>
              </div>
            </div>

            {/* Clean Dot Legend */}
            <div className="min-w-0 flex-1 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
                  {t('In stock')}
                </span>
                <span className="font-semibold tabular-nums text-foreground">{inStock}</span>
              </div>
              {RISK_ORDER.filter((s) => (data.statusCounts[s] ?? 0) > 0).map((s) => (
                <div key={s} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <span className={`h-2 w-2 rounded-full ${DOT_COLOR[s]}`} aria-hidden />
                    {t(STOCK_STATUS_LABEL[s])}
                  </span>
                  <span className="font-semibold tabular-nums text-foreground">{data.statusCounts[s]}</span>
                </div>
              ))}
              {atRisk === 0 && (
                <div className="flex items-center gap-1.5 pt-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                  {t('All stock healthy')}
                </div>
              )}
            </div>
          </div>

          <p className="text-[11px] text-muted-foreground">
            {hasPathology
              ? t('Reagents and consumables tracked across {total} active items.', { total: totalItems })
              : t('Clinical supplies tracked across {total} active items.', { total: totalItems })}
          </p>
        </div>
      )}
    </Card>
  );
}
