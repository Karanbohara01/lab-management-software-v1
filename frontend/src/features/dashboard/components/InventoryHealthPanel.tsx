import { CheckCircle2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { inventoryApi } from '@/features/inventory/api';
import { STOCK_STATUS_LABEL, type StockStatus } from '@/features/inventory/types';
import { useNavigateFrom } from '@/lib/navigation';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { FlatCatalogFlaskIcon } from '@/features/pathology/PathologyFlatIcons';
import { SectionHeader } from './SectionHeader';
import { useT } from '@/i18n';

const RISK_ORDER: StockStatus[] = ['EXPIRED', 'OUT_OF_STOCK', 'LOW_STOCK', 'EXPIRING_SOON'];

export function InventoryHealthPanel() {
  const navigate = useNavigateFrom();
  const t = useT();
  const { hasPathology } = useModuleAccess();
  const { data, loading, error, refetch } = useQuery(() => inventoryApi.summary(), []);

  const atRisk = data ? RISK_ORDER.reduce((sum, s) => sum + (data.statusCounts[s] ?? 0), 0) : 0;

  return (
    <Card className="min-w-0 p-5">
      <SectionHeader
        icon={FlatCatalogFlaskIcon}
        title="Inventory health"
        description={
          hasPathology
            ? 'Reagents and consumables needing action.'
            : 'Clinical supplies and consumables needing action.'
        }
        action={
          <Button size="sm" variant="ghost" onClick={() => navigate('/app/inventory')}>
            {t('View all')}
          </Button>
        }
      />
      {loading && !data ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : !data ? null : (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            {RISK_ORDER.filter((s) => (data.statusCounts[s] ?? 0) > 0).map((s) => (
              <span
                key={s}
                className="inline-flex items-center gap-1.5 rounded-md border border-border/80 bg-surface-muted/40 px-2 py-0.5 text-[11px] font-medium text-foreground"
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    s === 'OUT_OF_STOCK' || s === 'EXPIRED' ? 'bg-danger' : 'bg-warning'
                  }`}
                  aria-hidden
                />
                {data.statusCounts[s]} {t(STOCK_STATUS_LABEL[s])}
              </span>
            ))}
          </div>
          {atRisk === 0 ? (
            <div className="flex items-center gap-2 text-sm text-success">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
              {t('All stock levels are healthy.')}
            </div>
          ) : (
            <ul className="divide-y divide-border/70">
              {data.alerts.slice(0, 5).map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{item.name}</p>
                    <p className="truncate text-xs text-muted">
                      {t('{qty} {unit} on hand · min {min}', {
                        qty: item.quantityOnHand,
                        unit: item.unit,
                        min: item.minimumStock,
                      })}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border/80 bg-surface-muted/40 px-2 py-0.5 text-[11px] font-medium text-foreground">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        item.status === 'OUT_OF_STOCK' || item.status === 'EXPIRED' ? 'bg-danger' : 'bg-warning'
                      }`}
                      aria-hidden
                    />
                    {t(STOCK_STATUS_LABEL[item.status])}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}
