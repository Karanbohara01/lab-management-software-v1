import { useState } from 'react';
import { useQuery } from '@/hooks/useQuery';
import { pharmacyApi } from './api';
import type { SaleReceipt } from './types';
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
  FlatCashMoneyIcon,
  FlatInvoiceReceiptIcon,
} from './PharmacyFlatIcons';
import { FcStatistics } from 'react-icons/fc';
import { PharmacyReceiptPrint } from './PharmacyReceiptPrint';
import { PharmacyThermalLabelModal } from './PharmacyThermalLabelModal';
import type { PharmacyThermalLabelData } from './PharmacyThermalLabel';
import { ErrorState } from '@/components/ui/PageState';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { useT } from '@/i18n';
import {
  Search,
  Printer,
  Calendar,
  CreditCard,
  User,
  Phone,
  Stethoscope,
  Filter,
  Tag,
} from 'lucide-react';

export function PharmacySalesPage() {
  const t = useT();

  const [search, setSearch] = useState('');
  const [selectedPaymentMode, setSelectedPaymentMode] = useState<string>('ALL');
  const [activeReceipt, setActiveReceipt] = useState<SaleReceipt | null>(null);
  const [labelModalItems, setLabelModalItems] = useState<PharmacyThermalLabelData[] | null>(null);

  const handlePrintInvoiceLabels = (receipt: SaleReceipt) => {
    if (!receipt.items || receipt.items.length === 0) return;
    const items: PharmacyThermalLabelData[] = receipt.items.map((it) => ({
      patientName: receipt.customerName || 'Walk-in Patient',
      patientMrn: receipt.patientId ? `MRN-${receipt.patientId}` : 'WALKIN',
      doctorName: receipt.doctorName || undefined,
      drugName: it.itemName,
      genericName: it.genericName || undefined,
      dispensedQty: it.quantity,
      batchNumber: it.batchNumber || 'NA',
      expiryDate: it.expiryDate || 'NA',
      dispenseDate: (receipt.createdAt || new Date().toISOString()).split('T')[0],
      instructionsEn: it.dosageInstruction || '1 Tablet Twice Daily After Meals',
      instructionsNp: 'बिहान-बेलुका १-१ चक्की खानापछि',
    }));
    setLabelModalItems(items);
  };

  // Load Sales Data
  // `error` was dropped here, so a failed sales fetch rendered "No pharmacy sales found" — a
  // clean till rather than a broken one.
  const { data: salesPage, loading, error, refetch } = useQuery(
    () => pharmacyApi.dispense.listSales({ size: 50 }),
    []
  );

  // Client-side filtering for fast interactive searching
  const filteredSales = (salesPage?.content || []).filter((sale) => {
    const matchesSearch =
      sale.invoiceNumber.toLowerCase().includes(search.toLowerCase()) ||
      sale.customerName.toLowerCase().includes(search.toLowerCase()) ||
      (sale.customerPhone && sale.customerPhone.includes(search)) ||
      (sale.doctorName && sale.doctorName.toLowerCase().includes(search.toLowerCase()));

    const matchesMode =
      selectedPaymentMode === 'ALL' || sale.paymentMethod === selectedPaymentMode;

    return matchesSearch && matchesMode;
  });

  const totalSalesCount = filteredSales.length;
  const totalRevenue = filteredSales.reduce((acc, s) => acc + s.netTotal, 0);
  const totalVatCollected = filteredSales.reduce((acc, s) => acc + s.vatAmount, 0);

  return (
    <PharmacyPageMotion>
      <PharmacyHeader />

      {/* KPI Summary Cards */}
      <PharmacyKpiGrid className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <PharmacyKpiCard
          label={t('Total Invoices')}
          value={totalSalesCount}
          numericValue={totalSalesCount}
          loading={loading && !salesPage}
          icon={<FlatInvoiceReceiptIcon className="h-5 w-5" />}
          tone="primary"
          subtitle={t('Dispense receipts & tax bills')}
        />
        <PharmacyKpiCard
          label={t('Total Revenue')}
          value={`Rs. ${totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          numericValue={totalRevenue}
          formatValue={(n) => `Rs. ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          loading={loading && !salesPage}
          icon={<FlatCashMoneyIcon className="h-5 w-5" />}
          tone="success"
          highlight
          subtitle={t('Net billed pharmacy collections')}
        />
        <PharmacyKpiCard
          label={t('VAT Collected (13%)')}
          value={`Rs. ${totalVatCollected.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          numericValue={totalVatCollected}
          formatValue={(n) => `Rs. ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          loading={loading && !salesPage}
          icon={<FcStatistics className="h-5 w-5" />}
          tone="warning"
          subtitle={t('Taxable derm, surgical & OTC goods')}
        />
      </PharmacyKpiGrid>

      {/* Search and Filters Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3 shadow-card"
        data-print-hide
      >
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
            <Input
              placeholder={t('Search by invoice no, customer name, phone, or doctor...')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 text-xs"
            />
          </div>

          <div className="touch-scroll no-scrollbar flex items-center gap-1.5 overflow-x-auto sm:flex-wrap">
            <Filter className="h-3.5 w-3.5 shrink-0 text-muted ml-1" />
            <span className="shrink-0 text-xs text-muted font-medium mr-1">{t('Mode')}:</span>
            {(['ALL', 'CASH', 'QR_FONEPAY', 'CARD', 'CREDIT'] as const).map((mode) => (
              <PharmacyFilterPill
                key={mode}
                active={selectedPaymentMode === mode}
                onClick={() => setSelectedPaymentMode(mode)}
                className="shrink-0 whitespace-nowrap"
              >
                {mode === 'ALL' ? t('All') : mode === 'QR_FONEPAY' ? 'Fonepay' : mode}
              </PharmacyFilterPill>
            ))}
          </div>
        </div>

        <Button variant="secondary" size="sm" onClick={() => refetch()} loading={loading} className="w-full sm:w-auto h-9 sm:h-8 text-xs justify-center">
          {t('Refresh List')}
        </Button>
      </div>

      {/* Mobile Sales Cards (< md) */}
      <div className="space-y-2.5 md:hidden" data-print-hide>
        {loading && !salesPage ? (
          <div className="rounded-xl border border-border bg-surface p-4 text-center text-xs text-muted">
            {t('Loading sales…')}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : filteredSales.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface">
            <PharmacyEmptyState
              icon={<FlatInvoiceReceiptIcon className="h-8 w-8" />}
              title={t('No pharmacy sales found')}
              subtitle={
                search
                  ? t('Try adjusting your search criteria.')
                  : t('Dispense medicines at the POS counter to generate invoices.')
              }
            />
          </div>
        ) : (
          filteredSales.map((sale) => (
            <div key={sale.id} className="rounded-xl border border-border bg-surface p-3.5 shadow-card space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono text-xs font-bold text-primary">{sale.invoiceNumber}</div>
                  <div className="font-bold text-sm text-foreground truncate">{sale.customerName}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted tabular-nums">
                    <span>{new Date(sale.createdAt).toLocaleDateString()}</span>
                    <span>·</span>
                    <span>
                      {sale.items.length} {sale.items.length === 1 ? 'item' : 'items'}
                    </span>
                    {sale.customerPhone && (
                      <>
                        <span>·</span>
                        <span>{sale.customerPhone}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0 space-y-1">
                  <div className="font-mono text-sm font-extrabold tabular-nums text-foreground">
                    Rs. {sale.netTotal.toFixed(2)}
                  </div>
                  <Badge
                    variant="subtle"
                    tone={
                      sale.paymentMethod === 'CASH'
                        ? 'success'
                        : sale.paymentMethod === 'QR_FONEPAY'
                          ? 'info'
                          : sale.paymentMethod === 'CARD'
                            ? 'neutral'
                            : 'warning'
                    }
                  >
                    {sale.paymentMethod}
                  </Badge>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-border/70 pt-2.5">
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-9 text-xs font-semibold justify-center"
                  onClick={() => handlePrintInvoiceLabels(sale)}
                >
                  <Tag className="h-3.5 w-3.5 text-primary" />
                  {t('Labels')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-9 text-xs font-semibold justify-center"
                  onClick={() => setActiveReceipt(sale)}
                >
                  <Printer className="h-3.5 w-3.5" />
                  {t('Receipt')}
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Invoices List Table (Desktop md+) */}
      <div className="hidden md:block overflow-hidden rounded-xl border border-border bg-surface shadow-card" data-print-hide>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-muted/60 text-[11px] font-bold uppercase tracking-wider text-muted">
                <th className="py-3 px-4">{t('Invoice No.')}</th>
                <th className="py-3 px-4">{t('Date & Time')}</th>
                <th className="py-3 px-4">{t('Customer / Patient')}</th>
                <th className="py-3 px-4">{t('Doctor Prescriber')}</th>
                <th className="py-3 px-4 text-center">{t('Items')}</th>
                <th className="py-3 px-4">{t('Payment Mode')}</th>
                <th className="py-3 px-4">{t('Return Status')}</th>
                <th className="py-3 px-4 text-right">{t('Net Total')}</th>
                <th className="py-3 px-4 text-right">{t('Action')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading && !salesPage ? (
                <PharmacyTableSkeleton columns={9} rows={6} />
              ) : error ? (
                <tr>
                  <td colSpan={9} className="p-0">
                    <ErrorState message={error} onRetry={refetch} />
                  </td>
                </tr>
              ) : filteredSales.length === 0 ? (
                <tr>
                  <td colSpan={9}>
                    <PharmacyEmptyState
                      icon={<FlatInvoiceReceiptIcon className="h-8 w-8" />}
                      title={t('No pharmacy sales found')}
                      subtitle={
                        search
                          ? t('Try adjusting your search criteria.')
                          : t('Dispense medicines at the POS counter to generate invoices.')
                      }
                    />
                  </td>
                </tr>
              ) : (
                filteredSales.map((sale) => (
                  <tr
                    key={sale.id}
                    className="hover:bg-surface-muted/40 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-bold text-primary">
                      {sale.invoiceNumber}
                    </td>
                    <td className="py-3 px-4 text-muted whitespace-nowrap tabular-nums">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3 w-3" />
                        <span>{new Date(sale.createdAt).toLocaleDateString()}</span>
                        <span className="text-[10px] text-muted/80">
                          {new Date(sale.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5 font-semibold text-foreground">
                        <User className="h-3.5 w-3.5 text-muted" />
                        <span>{sale.customerName}</span>
                      </div>
                      {sale.customerPhone && (
                        <div className="flex items-center gap-1 text-[11px] text-muted tabular-nums">
                          <Phone className="h-2.5 w-2.5" />
                          <span>{sale.customerPhone}</span>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-muted">
                      {sale.doctorName ? (
                        <div className="flex items-center gap-1 text-foreground">
                          <Stethoscope className="h-3 w-3 text-muted" />
                          <span>{sale.doctorName}</span>
                        </div>
                      ) : (
                        <span className="italic text-muted">{t('Direct OTC')}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="rounded-full bg-surface-muted border border-border px-2 py-0.5 text-[11px] font-semibold text-foreground tabular-nums">
                        {sale.items.length} {sale.items.length === 1 ? 'item' : 'items'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <Badge
                        variant="subtle"
                        tone={
                          sale.paymentMethod === 'CASH'
                            ? 'success'
                            : sale.paymentMethod === 'QR_FONEPAY'
                            ? 'info'
                            : sale.paymentMethod === 'CARD'
                            ? 'neutral'
                            : 'warning'
                        }
                      >
                        <CreditCard className="mr-1 h-3 w-3 inline" />
                        {sale.paymentMethod}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">
                      {sale.returnStatus === 'FULL' ? (
                        <Badge variant="subtle" tone="danger">{t('Fully Returned')}</Badge>
                      ) : sale.returnStatus === 'PARTIAL' ? (
                        <Badge variant="subtle" tone="warning">{t('Partial Return')}</Badge>
                      ) : (
                        <Badge variant="subtle" tone="neutral">{t('Dispensed')}</Badge>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-foreground tabular-nums">
                      Rs. {sale.netTotal.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="secondary"
                          className="h-7 px-2 text-xs font-semibold"
                          title={t('Print Thermal Medication Labels')}
                          onClick={() => handlePrintInvoiceLabels(sale)}
                        >
                          <Tag className="h-3.5 w-3.5 text-primary" />
                          <span className="hidden sm:inline ml-1">{t('Labels')}</span>
                        </Button>
                        <Button
                          variant="secondary"
                          className="h-7 px-2.5 text-xs font-semibold"
                          onClick={() => setActiveReceipt(sale)}
                        >
                          <Printer className="mr-1.5 h-3.5 w-3.5" />
                          {t('Receipt')}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invoice Detail / Print Modal */}
      {activeReceipt && (
        <Modal
          open={true}
          onClose={() => setActiveReceipt(null)}
          title={t('Invoice #{inv}', { inv: activeReceipt.invoiceNumber })}
          size="lg"
        >
          <div className="space-y-4">
            <div className="max-h-[65vh] overflow-auto rounded-lg border border-border bg-surface-muted p-3 shadow-inner">
              <PharmacyReceiptPrint receipt={activeReceipt} />
            </div>

            <div className="flex flex-wrap gap-2 pt-2" data-print-hide>
              <Button
                variant="secondary"
                className="min-w-[8.5rem] flex-1"
                onClick={() => window.print()}
              >
                <Printer className="h-4 w-4" />
                {t('Print Invoice')}
              </Button>
              <Button
                variant="secondary"
                className="min-w-[8.5rem] flex-1 font-semibold"
                onClick={() => handlePrintInvoiceLabels(activeReceipt)}
              >
                <Tag className="h-4 w-4 text-primary" />
                {t('Print Labels')}
              </Button>
              <Button className="min-w-[7rem] flex-1" onClick={() => setActiveReceipt(null)}>
                {t('Close')}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Dedicated Printable Receipt for Browser window.print() */}
      {activeReceipt && (
        <div className="hidden print:block">
          <PharmacyReceiptPrint receipt={activeReceipt} isPrintDocument={true} />
        </div>
      )}

      {/* Bedside Thermal Medication Label Generator Modal */}
      {labelModalItems && (
        <PharmacyThermalLabelModal
          open={Boolean(labelModalItems)}
          onClose={() => setLabelModalItems(null)}
          initialItems={labelModalItems}
        />
      )}
    </PharmacyPageMotion>
  );
}

export default PharmacySalesPage;
