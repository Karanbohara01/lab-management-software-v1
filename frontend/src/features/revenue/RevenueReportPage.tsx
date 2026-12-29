import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { BackLink } from '@/components/BackLink';
import { usePageTitle } from '@/components/layout/PageTitleContext';
import { useQuery } from '@/hooks/useQuery';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { branchesApi } from '@/features/branches/api';
import { revenueApi, type RevenuePayerMode, type RevenueSourceModule, type RevenueWindow } from './api';
import type { PaymentMethod } from '@/features/billing/types';
import { RevenueReportDocument } from './RevenueReportDocument';
import type { RevenuePreset } from './types';
import { useT } from '@/i18n';

/**
 * The printable report, on its own route so the window it was generated for lives in a shareable
 * URL and so its `@page` rule is the only one mounted. Opens the browser's print dialog by itself
 * once the figures have loaded — the one action anyone arriving here wants.
 */
export function RevenueReportPage() {
  const t = useT();
  const { hasAnyHospitalModule } = useModuleAccess();
  const [searchParams] = useSearchParams();
  const preset = searchParams.get('preset') as RevenuePreset | null;
  const from = searchParams.get('from');
  const to = searchParams.get('to');
  const branchId = searchParams.get('branchId');
  const sourceModule = (searchParams.get('sourceModule') || undefined) as RevenueSourceModule | undefined;
  const payerMode = (searchParams.get('payerMode') || undefined) as RevenuePayerMode | undefined;
  const partnerId = searchParams.get('partnerId');
  const doctorId = searchParams.get('doctorId');
  const payMethod = (searchParams.get('payMethod') || undefined) as PaymentMethod | undefined;
  const cashier = searchParams.get('cashier') || undefined;

  const shared = {
    branchId: branchId ? Number(branchId) : undefined,
    sourceModule,
    payerMode,
    partnerId: partnerId ? Number(partnerId) : undefined,
    doctorId: doctorId ? Number(doctorId) : undefined,
    payMethod,
    cashier,
  };
  const query: RevenueWindow =
    from && to ? { from, to, ...shared } : { preset: preset ?? 'TODAY', ...shared };
  const key = JSON.stringify(query);

  const { data, loading, error, refetch } = useQuery(() => revenueApi.report(query), [key], {
    cacheKey: `revenue-report:${key}`,
  });
  const hospitalSummary = useQuery(
    () => (hasAnyHospitalModule ? revenueApi.hospitalSummary(query) : Promise.resolve(null)),
    [key, hasAnyHospitalModule],
    {
      cacheKey: hasAnyHospitalModule ? `hospital-revenue-report:${key}` : undefined,
    },
  );
  const branches = useQuery(() => branchesApi.list(false), [], { cacheKey: 'revenue:branches:all' });

  const period = data?.summary.period;
  usePageTitle(
    period
      ? t('Revenue {period}', {
          period: period.from === period.to ? period.from : t('{from} to {to}', { from: period.from, to: period.to }),
        })
      : t('Revenue report'),
  );

  // Print once, when the figures first arrive — not on every refetch.
  const printed = useRef(false);
  useEffect(() => {
    if (!data || hospitalSummary.loading || printed.current) return;
    printed.current = true;
    const id = window.setTimeout(() => window.print(), 400);
    return () => window.clearTimeout(id);
  }, [data, hospitalSummary.loading]);

  const branchName = branchId ? (branches.data?.find((b) => b.id === Number(branchId))?.name ?? t('Branch {id}', { id: branchId })) : null;

  return (
    <>
      <div data-print-hide className="mb-4">
        <BackLink to={`/app/revenue${searchParams.toString() ? `?${searchParams.toString()}` : ''}`} className="mb-3">
          {t('Back to Revenue')}
        </BackLink>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-heading-3 text-foreground">{t('Revenue report')}</h1>
            <p className="text-body-sm text-muted">
              {t('Print preview. Use your browser\'s "Save as PDF" destination to keep a copy.')}
            </p>
          </div>
          <Button onClick={() => window.print()} disabled={!data}>
            <Printer className="h-4 w-4" aria-hidden />
            {t('Print')}
          </Button>
        </div>
        {data && (data.payments.truncated || data.outstanding.truncated) && (
          <div className="mt-3">
            <Alert tone="warning">
              {t(
                'This period has more transactions than one report can list. The registers show the first {rows} rows and the summary totals still cover everything — print a shorter period for a complete register.',
                { rows: data.payments.truncated ? data.payments.rows.length : data.outstanding.rows.length },
              )}
            </Alert>
          </div>
        )}
      </div>

      {loading && !data ? (
        <LoadingState label={t('Building the report…')} />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : data ? (
        <RevenueReportDocument
          report={data}
          branchName={branchName}
          hospitalSummary={hospitalSummary.data ?? null}
        />
      ) : null}
    </>
  );
}
