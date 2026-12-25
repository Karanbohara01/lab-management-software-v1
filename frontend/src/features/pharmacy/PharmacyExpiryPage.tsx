import { useState, useMemo } from 'react';
import { useQuery } from '@/hooks/useQuery';
import { pharmacyApi } from './api';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/toast';
import { useT } from '@/i18n';
import { ApiError } from '@/types/api';
import {
  FaBoxesStacked,
  FaTriangleExclamation,
  FaSkullCrossbones,
  FaHourglassHalf,
  FaCalendarDays,
  FaMagnifyingGlass,
  FaCapsules,
  FaBarcode,
  FaLocationDot,
  FaBuilding,
  FaPrint,
  FaTrashCan,
  FaShieldHalved,
  FaCircleCheck,
  FaArrowRotateRight,
  FaTags,
  FaCircleExclamation,
  FaXmark,
} from 'react-icons/fa6';
import { PharmacyHeader } from './PharmacyHeader';
import {
  PharmacyEmptyState,
  PharmacyFilterPill,
  PharmacyKpiCard,
  PharmacyKpiGrid,
  PharmacyPageMotion,
  PharmacyTableSkeleton,
} from './PharmacyUi';
import {
  FlatAlertWarningIcon,
  FlatCashMoneyIcon,
  FlatCheckShieldIcon,
  FlatExpiryHourglassIcon,
} from './PharmacyFlatIcons';
import { PharmacyThermalLabelModal } from './PharmacyThermalLabelModal';
import { PharmacyBatch } from './types';

export function PharmacyExpiryPage() {
  const t = useT();
  const toast = useToast();
  const [filterMode, setFilterMode] = useState<'30' | '60' | '90' | 'EXPIRED'>('60');
  const [search, setSearch] = useState('');
  const [labelModalOpen, setLabelModalOpen] = useState(false);
  const [selectedBatchForLabel, setSelectedBatchForLabel] = useState<PharmacyBatch | null>(null);

  const { data: batches, loading, refetch } = useQuery(
    () => (filterMode === 'EXPIRED' ? pharmacyApi.batches.expired() : pharmacyApi.batches.expiring(parseInt(filterMode))),
    [filterMode]
  );

  const batchList = batches ?? [];

  const filteredBatches = useMemo(() => {
    if (!search.trim()) return batchList;
    const q = search.toLowerCase();
    return batchList.filter(
      (b) =>
        b.itemName.toLowerCase().includes(q) ||
        b.batchNumber.toLowerCase().includes(q) ||
        (b.genericName && b.genericName.toLowerCase().includes(q)) ||
        (b.wholesalerName && b.wholesalerName.toLowerCase().includes(q)) ||
        (b.rackLocation && b.rackLocation.toLowerCase().includes(q))
    );
  }, [batchList, search]);

  // Comprehensive statistics calculation
  const stats = useMemo(() => {
    const totalCount = filteredBatches.length;
    const totalUnits = filteredBatches.reduce((acc, b) => acc + (b.remainingUnits || 0), 0);
    const estimatedValue = filteredBatches.reduce(
      (acc, b) => acc + (b.remainingUnits || 0) * (b.effectiveCostPerUnit || 0),
      0
    );
    const expiredCount = filteredBatches.filter((b) => b.isExpired).length;
    return { totalCount, totalUnits, estimatedValue, expiredCount };
  }, [filteredBatches]);

  const handleDiscard = async (id: number) => {
    if (!confirm(t('Discard/write-off remaining stock from this batch? This will deduct the remaining units from inventory.')))
      return;
    try {
      await pharmacyApi.batches.discard(id);
      toast.success(t('Batch stock written off successfully'));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to discard batch'));
    }
  };

  const handlePrintBatchLabel = (b: PharmacyBatch) => {
    setSelectedBatchForLabel(b);
    setLabelModalOpen(true);
  };

  const getDaysLabel = (expiryDateStr: string) => {
    try {
      const exp = new Date(expiryDateStr);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const diffMs = exp.getTime() - today.getTime();
      const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

      if (diffDays < 0) {
        return {
          text: `${Math.abs(diffDays)} ${t('days ago')}`,
          isExpired: true,
          tone: 'danger' as const,
        };
      }
      if (diffDays === 0) {
        return {
          text: t('Expires Today!'),
          isExpired: true,
          tone: 'danger' as const,
        };
      }
      if (diffDays <= 30) {
        return {
          text: `${t('in')} ${diffDays} ${t('days')}`,
          isExpired: false,
          tone: 'warning' as const,
        };
      }
      return {
        text: `${t('in')} ${diffDays} ${t('days')}`,
        isExpired: false,
        tone: 'neutral' as const,
      };
    } catch {
      return { text: '', isExpired: false, tone: 'neutral' as const };
    }
  };

  return (
    <PharmacyPageMotion>
      {/* Shared Pharmacy Sub-Navigation */}
      <PharmacyHeader />

      {/* Critical Expired Alert Banner */}
      {filterMode === 'EXPIRED' && batchList.length > 0 && (
        <div className="flex items-start sm:items-center gap-3 rounded-xl border border-danger/40 border-l-4 border-l-danger bg-surface p-4 text-xs text-foreground shadow-card">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-danger/25 bg-danger/10">
            <FlatAlertWarningIcon className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h4 className="font-bold text-sm text-danger flex items-center gap-2">
              <span>{t('CRITICAL COMPLIANCE ALERT: Expired Inventory Detected!')}</span>
              <Badge tone="danger" variant="subtle">
                {batchList.length} {t('Batches')}
              </Badge>
            </h4>
            <p className="mt-0.5 text-xs text-muted">
              {t(
                'These batches have passed their shelf life. Under hospital pharmacy SOPs, immediately quarantine them into the expired-drugs bin to prevent accidental patient dispensing.'
              )}
            </p>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <PharmacyKpiGrid className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <PharmacyKpiCard
          label={t('Batches Monitored')}
          value={stats.totalCount}
          numericValue={stats.totalCount}
          loading={loading && !batches}
          icon={<FlatExpiryHourglassIcon className="h-5 w-5" />}
          tone="primary"
          subtitle={
            <>
              <FaHourglassHalf className="h-3 w-3 text-primary" />
              <span>
                {filterMode === 'EXPIRED'
                  ? t('Already past expiry date')
                  : t('Expiring within {days} days', { days: filterMode })}
              </span>
            </>
          }
        />
        <PharmacyKpiCard
          label={t('Remaining Units at Risk')}
          value={stats.totalUnits.toLocaleString()}
          numericValue={stats.totalUnits}
          formatValue={(n) => Math.round(n).toLocaleString()}
          loading={loading && !batches}
          icon={stats.totalUnits > 0 ? <FlatAlertWarningIcon className="h-5 w-5" /> : <FlatCheckShieldIcon className="h-5 w-5" />}
          tone={stats.totalUnits > 0 ? 'warning' : 'success'}
          highlight={stats.totalUnits > 0}
          subtitle={
            stats.totalUnits > 0 ? (
              <span className="inline-flex items-center gap-1 font-semibold text-warning text-[11px]">
                <FaCircleExclamation className="h-3 w-3" /> {t('Active Quarantine Needed')}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-semibold text-success text-[11px]">
                <FaCircleCheck className="h-3 w-3" /> {t('No units at risk')}
              </span>
            )
          }
        />
        <PharmacyKpiCard
          label={t('Estimated Inventory Value')}
          value={`Rs. ${stats.estimatedValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          numericValue={stats.estimatedValue}
          formatValue={(n) => `Rs. ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          loading={loading && !batches}
          icon={<FlatCashMoneyIcon className="h-5 w-5" />}
          tone="success"
          subtitle={t('At effective purchase acquisition cost')}
        />
      </PharmacyKpiGrid>

      {/* Filter Tabs & Live Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-border bg-surface p-3 shadow-card">
        <div className="flex flex-wrap items-center gap-1.5">
          <PharmacyFilterPill
            active={filterMode === 'EXPIRED'}
            onClick={() => setFilterMode('EXPIRED')}
            tone="danger"
          >
            <FaSkullCrossbones className="h-3 w-3" />
            <span>{t('Already Expired')}</span>
          </PharmacyFilterPill>

          <PharmacyFilterPill
            active={filterMode === '30'}
            onClick={() => setFilterMode('30')}
            tone="warning"
          >
            <FaTriangleExclamation className="h-3 w-3" />
            <span>{t('Within 30 Days')}</span>
          </PharmacyFilterPill>

          <PharmacyFilterPill
            active={filterMode === '60'}
            onClick={() => setFilterMode('60')}
          >
            <FaHourglassHalf className="h-3 w-3" />
            <span>{t('Within 60 Days')}</span>
          </PharmacyFilterPill>

          <PharmacyFilterPill
            active={filterMode === '90'}
            onClick={() => setFilterMode('90')}
          >
            <FaCalendarDays className="h-3 w-3" />
            <span>{t('Within 90 Days')}</span>
          </PharmacyFilterPill>
        </div>

        {/* Search Bar & Quick Sync */}
        <div className="flex w-full sm:w-auto items-center gap-2">
          <div className="relative flex-1 sm:w-72">
            <FaMagnifyingGlass className="absolute left-3 top-3 sm:top-2.5 h-3.5 w-3.5 text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search batch, drug, rack...')}
              className="pl-9 pr-7 text-sm sm:text-xs h-10 sm:h-8 font-medium"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-3 sm:top-2.5 text-muted hover:text-foreground cursor-pointer"
              >
                <FaXmark className="h-3 w-3" />
              </button>
            )}
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => refetch()}
            className="h-10 sm:h-8 gap-1.5 text-xs font-semibold shrink-0"
            title={t('Refresh inventory batches')}
          >
            <FaArrowRotateRight className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{t('Sync')}</span>
          </Button>
        </div>
      </div>

      {/* Mobile Expiring Batches Cards (< md) */}
      <div className="space-y-2.5 md:hidden">
        {loading && !batches ? (
          <div className="rounded-xl border border-border bg-surface p-4 text-center text-xs text-muted">
            {t('Loading batches…')}
          </div>
        ) : filteredBatches.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface">
            <PharmacyEmptyState
              icon={<FlatCheckShieldIcon className="h-8 w-8" />}
              title={t('Formulary is 100% FEFO Compliant')}
              subtitle={
                filterMode === 'EXPIRED'
                  ? t('Zero expired drugs found in dispensing racks.')
                  : t('No batches expiring within {days} days.', { days: filterMode })
              }
            />
          </div>
        ) : (
          filteredBatches.map((b) => {
            const daysInfo = getDaysLabel(b.expiryDate);
            return (
              <div
                key={b.id}
                className={`rounded-xl border border-border bg-surface p-3.5 shadow-card space-y-2.5 ${
                  b.isExpired ? 'border-l-4 border-l-danger' : 'border-l-4 border-l-warning'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-foreground truncate">{b.itemName}</div>
                    {b.genericName && <div className="text-xs text-muted truncate">{b.genericName}</div>}
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                      <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono font-semibold text-foreground">
                        {b.batchNumber}
                      </span>
                      {b.rackLocation && <span>· {b.rackLocation}</span>}
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <Badge tone={b.isExpired ? 'danger' : 'warning'} variant="subtle">
                      {b.isExpired ? t('EXPIRED') : daysInfo.text}
                    </Badge>
                    <div className="font-mono text-xs font-bold tabular-nums text-foreground">
                      {b.remainingUnits} {t('units')}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted">
                  <span>{t('Expiry')}: <strong className="font-mono text-foreground">{b.expiryDate}</strong></span>
                  {b.wholesalerName && <span className="truncate max-w-[150px]">{b.wholesalerName}</span>}
                </div>
                <div className="grid grid-cols-2 gap-2 border-t border-border/70 pt-2.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handlePrintBatchLabel(b)}
                    className="h-9 text-xs font-semibold justify-center"
                  >
                    <FaPrint className="mr-1 h-3 w-3 text-primary" />
                    {t('Label')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDiscard(b.id)}
                    className="h-9 text-xs font-semibold justify-center text-danger hover:bg-danger/10 border border-danger/25"
                  >
                    <FaTrashCan className="mr-1 h-3 w-3" />
                    {t('Write-off')}
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Batches Table (Desktop md+) */}
      <div className="hidden md:block overflow-hidden rounded-xl border border-border bg-surface shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-foreground">
            <thead className="border-b border-border bg-surface-muted/60 text-[11px] font-bold uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <FaCapsules className="h-3 w-3 text-primary" />
                    <span>{t('Medicine / Formulation')}</span>
                  </div>
                </th>
                <th className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <FaBarcode className="h-3 w-3 text-muted" />
                    <span>{t('Batch Number')}</span>
                  </div>
                </th>
                <th className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <FaHourglassHalf className="h-3 w-3 text-warning" />
                    <span>{t('Expiry Date & Window')}</span>
                  </div>
                </th>
                <th className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <FaBoxesStacked className="h-3 w-3 text-muted" />
                    <span>{t('Remaining Stock')}</span>
                  </div>
                </th>
                <th className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <FaBuilding className="h-3 w-3 text-muted" />
                    <span>{t('Supplier Wholesaler')}</span>
                  </div>
                </th>
                <th className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <FaLocationDot className="h-3 w-3 text-muted" />
                    <span>{t('Rack Location')}</span>
                  </div>
                </th>
                <th className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <FaShieldHalved className="h-3 w-3 text-muted" />
                    <span>{t('FEFO Status')}</span>
                  </div>
                </th>
                <th className="px-4 py-3 text-right">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loading && !batches ? (
                <PharmacyTableSkeleton columns={8} rows={6} />
              ) : filteredBatches.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <PharmacyEmptyState
                      icon={<FlatCheckShieldIcon className="h-8 w-8" />}
                      title={t('Formulary is 100% FEFO Compliant')}
                      subtitle={
                        filterMode === 'EXPIRED'
                          ? t('Zero expired drugs found in dispensing racks. All medications are compliant with hospital safety standards.')
                          : t('No batches expiring within {days} days were found. Your hospital stock is safely within shelf-life thresholds.', { days: filterMode })
                      }
                      action={
                        <>
                          {filterMode !== '90' && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setFilterMode('90')}
                              className="h-8 text-xs font-semibold gap-1.5"
                            >
                              <FaCalendarDays className="h-3 w-3 text-primary" />
                              {t('Expand Audit to 90 Days')}
                            </Button>
                          )}
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setSelectedBatchForLabel(null);
                              setLabelModalOpen(true);
                            }}
                            className="h-8 text-xs font-semibold gap-1.5"
                          >
                            <FaTags className="h-3 w-3 text-primary" />
                            {t('Open Thermal Label Maker')}
                          </Button>
                        </>
                      }
                    />
                  </td>
                </tr>
              ) : (
                filteredBatches.map((b) => {
                  const daysInfo = getDaysLabel(b.expiryDate);
                  return (
                    <tr key={b.id} className="hover:bg-surface-muted/40 transition-colors">
                      {/* Medicine Name */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 border border-primary/20 text-primary">
                            <FaCapsules className="h-3.5 w-3.5" />
                          </div>
                          <div>
                            <div className="font-bold text-foreground text-xs leading-snug">{b.itemName}</div>
                            <div className="text-[11px] text-muted">{b.genericName || '—'}</div>
                          </div>
                        </div>
                      </td>

                      {/* Batch Number */}
                      <td className="px-4 py-3 font-mono font-semibold text-xs text-foreground">
                        <span className="inline-flex items-center gap-1 rounded-md bg-surface-muted px-2 py-0.5 border border-border">
                          <FaBarcode className="h-2.5 w-2.5 text-muted" />
                          {b.batchNumber}
                        </span>
                      </td>

                      {/* Expiry Date */}
                      <td className="px-4 py-3 text-xs tabular-nums">
                        <div
                          className={`font-bold ${
                            daysInfo.isExpired
                              ? 'text-danger'
                              : 'text-warning'
                          }`}
                        >
                          {b.expiryDate}
                        </div>
                        <div className="text-[10px] text-muted font-medium">
                          {daysInfo.text}
                        </div>
                      </td>

                      {/* Stock Remaining */}
                      <td className="px-4 py-3 text-xs tabular-nums">
                        <div className="font-bold text-foreground">
                          {b.remainingPacks} {t('Packs')}
                        </div>
                        <div className="text-[10px] text-muted font-medium">
                          ({b.remainingUnits} {t('loose units')})
                        </div>
                      </td>

                      {/* Wholesaler */}
                      <td className="px-4 py-3 text-xs text-muted">
                        <div className="flex items-center gap-1 font-medium">
                          <FaBuilding className="h-2.5 w-2.5 text-muted" />
                          <span>{b.wholesalerName || t('Direct')}</span>
                        </div>
                      </td>

                      {/* Rack Location */}
                      <td className="px-4 py-3 text-xs">
                        {b.rackLocation ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-surface-muted px-2 py-0.5 font-semibold text-foreground border border-border">
                            <FaLocationDot className="h-2.5 w-2.5 text-primary" />
                            {b.rackLocation}
                          </span>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>

                      {/* FEFO Status Badge */}
                      <td className="px-4 py-3">
                        {b.isExpired ? (
                          <Badge tone="danger" variant="subtle" icon={<FaSkullCrossbones className="h-2.5 w-2.5" />}>
                            {t('EXPIRED')}
                          </Badge>
                        ) : (
                          <Badge tone="warning" variant="subtle" icon={<FaHourglassHalf className="h-2.5 w-2.5" />}>
                            {t('EXPIRING SOON')}
                          </Badge>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handlePrintBatchLabel(b)}
                            className="h-7 px-2 text-xs font-semibold"
                            title={t('Print 5-rights barcode thermal label for quarantine rack or bottle')}
                          >
                            <FaPrint className="mr-1 h-3 w-3 text-primary" />
                            {t('Label')}
                          </Button>

                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDiscard(b.id)}
                            className="text-danger hover:bg-danger/10 h-7 px-2 text-xs font-semibold"
                            title={t('Write off remaining stock')}
                          >
                            <FaTrashCan className="mr-1 h-3 w-3" />
                            {t('Write-off')}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Standalone Thermal Label Maker Modal with Pre-populated Batch Info */}
      {labelModalOpen && (
        <PharmacyThermalLabelModal
          open={labelModalOpen}
          onClose={() => {
            setLabelModalOpen(false);
            setSelectedBatchForLabel(null);
          }}
          defaultSize="100x50"
          initialItems={
            selectedBatchForLabel
              ? [
                  {
                    drugName: selectedBatchForLabel.itemName,
                    genericName: selectedBatchForLabel.genericName,
                    patientName: 'QUARANTINE / BEDSIDE WARD',
                    patientMrn: `BATCH-${selectedBatchForLabel.batchNumber}`,
                    batchNumber: selectedBatchForLabel.batchNumber,
                    expiryDate: selectedBatchForLabel.expiryDate,
                    dispensedQty: `${selectedBatchForLabel.remainingUnits} Units (${selectedBatchForLabel.remainingPacks} Packs)`,
                    instructionsEn: selectedBatchForLabel.isExpired
                      ? 'QUARANTINED - DO NOT DISPENSE TO PATIENTS'
                      : 'FEFO EXPIRING SOON - DISPENSE FIRST',
                    instructionsNp: selectedBatchForLabel.isExpired
                      ? 'म्याद सकिएको औषधि - बिरामीलाई नदिनुहोस्'
                      : 'पहिले प्रयोग गर्नुहोस् (FEFO Priority)',
                    advisoryNote: selectedBatchForLabel.isExpired
                      ? 'Quarantined / Expired Batch'
                      : 'Near Expiry Batch Audit',
                  },
                ]
              : []
          }
        />
      )}
    </PharmacyPageMotion>
  );
}

export default PharmacyExpiryPage;
