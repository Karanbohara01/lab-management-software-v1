import { useState } from 'react';
import { useQuery } from '@/hooks/useQuery';
import { pharmacyApi } from './api';
import type { SaleReceipt, SaleReturn, PharmacyBatch, SupplierReturn } from './types';
import { PharmacyHeader } from './PharmacyHeader';
import { PharmacyCreditNotePrint } from './PharmacyCreditNotePrint';
import { PharmacyDebitNotePrint } from './PharmacyDebitNotePrint';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/toast';
import { useT } from '@/i18n';
import {
  FaRotateLeft,
  FaFileInvoiceDollar,
  FaBuilding,
  FaMagnifyingGlass,
  FaPrint,
  FaTrashCan,
  FaBoxesStacked,
  FaReceipt,
  FaPlus,
  FaFileLines,
} from 'react-icons/fa6';

interface ReturnCartLine {
  saleItemId: number;
  itemName: string;
  batchNumber: string;
  expiryDate: string;
  unitType: string;
  dispensedQuantity: number;
  alreadyReturned: number;
  maxReturnable: number;
  returnQuantity: number;
  unitPrice: number;
  isVatApplicable: boolean;
  totalRefund: number;
}

export function PharmacyReturnsPage() {
  const t = useT();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<'SALES_RETURN' | 'SUPPLIER_RETURN'>('SALES_RETURN');

  // Customer Return (Sales Return) State
  const [invoiceQuery, setInvoiceQuery] = useState('');
  const [loadedReceipt, setLoadedReceipt] = useState<SaleReceipt | null>(null);
  const [searchingInvoice, setSearchingInvoice] = useState(false);
  const [returnCart, setReturnCart] = useState<ReturnCartLine[]>([]);
  const [refundMethod, setRefundMethod] = useState<'CASH' | 'ORIGINAL_PAYMENT' | 'STORE_CREDIT' | 'IPD_LEDGER'>('CASH');
  const [returnReason, setReturnReason] = useState('Patient Discharged / Excess Prescription');
  const [returnNotes, setReturnNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [creditNoteReceipt, setCreditNoteReceipt] = useState<SaleReturn | null>(null);

  // Wholesaler Debit Note State
  const [wholesalerId, setWholesalerId] = useState<number | ''>('');
  const [supplierBillNo, setSupplierBillNo] = useState('');
  const [supplierReason, setSupplierReason] = useState('Near Expiry Drug Return to Wholesaler');
  const [supplierNotes, setSupplierNotes] = useState('');
  const [selectedBatchId, setSelectedBatchId] = useState<number | ''>('');
  const [supplierReturnPacks, setSupplierReturnPacks] = useState<number>(1);
  const [supplierReturnItems, setSupplierReturnItems] = useState<
    { batch: PharmacyBatch; returnPacks: number; reason: string }[]
  >([]);
  const [selectedDebitNoteForView, setSelectedDebitNoteForView] = useState<SupplierReturn | null>(null);

  // Fetch Return Logs
  const { data: salesReturnPage, refetch: refetchSaleReturns } = useQuery(
    () => pharmacyApi.returns.listSaleReturns({ size: 15 }),
    []
  );

  const { data: supplierReturnPage, refetch: refetchSupplierReturns } = useQuery(
    () => pharmacyApi.returns.listSupplierReturns({ size: 15 }),
    []
  );

  const { data: wholesalers } = useQuery(() => pharmacyApi.wholesalers.list(), []);
  const { data: batches } = useQuery(() => pharmacyApi.batches.list(), []);

  // Handle Invoice Lookup
  const handleLookupInvoice = async () => {
    if (!invoiceQuery.trim()) {
      toast.error(t('Please enter invoice number'));
      return;
    }

    try {
      setSearchingInvoice(true);
      const sale = await pharmacyApi.dispense.getByInvoice(invoiceQuery.trim());
      setLoadedReceipt(sale);

      // Prepopulate return lines
      const lines: ReturnCartLine[] = sale.items.map((item) => {
        const already = item.returnedQuantity || 0;
        const max = Math.max(0, item.quantity - already);
        return {
          saleItemId: item.id || 0,
          itemName: item.itemName,
          batchNumber: item.batchNumber,
          expiryDate: item.expiryDate,
          unitType: item.unitType,
          dispensedQuantity: item.quantity,
          alreadyReturned: already,
          maxReturnable: max,
          returnQuantity: 0,
          unitPrice: item.unitPrice,
          isVatApplicable: item.isVatApplicable,
          totalRefund: 0,
        };
      });

      setReturnCart(lines);
      toast.success(t('Loaded Invoice #{inv}', { inv: sale.invoiceNumber }));
    } catch {
      toast.error(t('Invoice not found or failed to load.'));
    } finally {
      setSearchingInvoice(false);
    }
  };

  // Adjust return qty in cart
  const handleQtyChange = (saleItemId: number, requestedQty: number) => {
    setReturnCart((prev) =>
      prev.map((line) => {
        if (line.saleItemId !== saleItemId) return line;
        const clampedQty = Math.max(0, Math.min(requestedQty, line.maxReturnable));
        const lineRefund = clampedQty * line.unitPrice;
        return {
          ...line,
          returnQuantity: clampedQty,
          totalRefund: lineRefund,
        };
      })
    );
  };

  // Calculations for Customer Return
  const selectedLines = returnCart.filter((l) => l.returnQuantity > 0);
  const totalRefundAmount = selectedLines.reduce((acc, l) => acc + l.totalRefund, 0);

  // Submit Customer Return (Sales Return)
  const handleSubmitReturn = async () => {
    if (!loadedReceipt || selectedLines.length === 0) {
      toast.error(t('Select at least one medicine with return quantity > 0'));
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await pharmacyApi.returns.createSaleReturn({
        saleId: loadedReceipt.id,
        returnReason,
        refundMethod,
        notes: returnNotes,
        items: selectedLines.map((line) => ({
          saleItemId: line.saleItemId,
          returnQuantity: line.returnQuantity,
        })),
      });

      setCreditNoteReceipt(res);
      toast.success(t('Credit Note {num} issued successfully!', { num: res.creditNoteNumber }));
      setLoadedReceipt(null);
      setReturnCart([]);
      setInvoiceQuery('');
      refetchSaleReturns();
    } catch {
      toast.error(t('Failed to process sales return.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Add Item to Supplier Return Cart
  const handleAddSupplierBatch = () => {
    if (!selectedBatchId) {
      toast.error(t('Select a batch to return'));
      return;
    }

    const b = batches?.find((item) => item.id === Number(selectedBatchId));
    if (!b) return;

    if (supplierReturnPacks <= 0) {
      toast.error(t('Return packs must be greater than 0'));
      return;
    }

    // Check if already in list
    if (supplierReturnItems.some((i) => i.batch.id === b.id)) {
      toast.error(t('Batch already added to return list'));
      return;
    }

    setSupplierReturnItems((prev) => [
      ...prev,
      { batch: b, returnPacks: supplierReturnPacks, reason: supplierReason },
    ]);

    setSelectedBatchId('');
    setSupplierReturnPacks(1);
  };

  // Submit Supplier Debit Note
  const handleSubmitSupplierReturn = async () => {
    if (!wholesalerId || supplierReturnItems.length === 0) {
      toast.error(t('Select distributor and at least one batch item'));
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await pharmacyApi.returns.createSupplierReturn({
        wholesalerId: Number(wholesalerId),
        originalBillNumber: supplierBillNo,
        returnReason: supplierReason,
        notes: supplierNotes,
        items: supplierReturnItems.map((item) => ({
          batchId: item.batch.id,
          returnPacks: item.returnPacks,
        })),
      });

      setSelectedDebitNoteForView(res);
      toast.success(t('Debit Note {num} recorded successfully!', { num: res.debitNoteNumber }));
      setSupplierReturnItems([]);
      setWholesalerId('');
      setSupplierBillNo('');
      refetchSupplierReturns();
    } catch {
      toast.error(t('Failed to create supplier debit note.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filtered batches for supplier return
  const availableBatchesForWholesaler = (batches || []).filter(
    (b: PharmacyBatch) => !wholesalerId || b.wholesalerId === Number(wholesalerId)
  );

  return (
    <div className="space-y-4">
      {/* Shared Pharmacy Sub-Navigation */}
      <PharmacyHeader />

      {/* 3 Modern Flaticon KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3" data-print-hide>
        {/* Card 1: Credit Notes Issued */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted uppercase tracking-wider">
              {t('Customer Credit Notes')}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 border border-red-200/80 text-red-600 dark:bg-red-950/50 dark:border-red-800/50 dark:text-red-300 shadow-2xs">
              <FaRotateLeft className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
            {salesReturnPage?.totalElements || 0}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
            <FaReceipt className="h-3 w-3 text-red-500" />
            <span>{t('IRD Anusuchi-7 sales returns issued')}</span>
          </div>
        </div>

        {/* Card 2: Total Disbursed Refunds */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted uppercase tracking-wider">
              {t('Total Customer Refund Value')}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-600 dark:bg-emerald-950/50 dark:border-emerald-800/50 dark:text-emerald-300 shadow-2xs">
              <FaFileInvoiceDollar className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
            Rs. {(salesReturnPage?.content || [])
              .reduce((acc, c) => acc + (c.netRefundAmount || 0), 0)
              .toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
            <span>{t('Restored to inventory / shelf stock')}</span>
          </div>
        </div>

        {/* Card 3: Supplier Debit Notes */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted uppercase tracking-wider">
              {t('Wholesaler Debit Claims')}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 border border-blue-200/80 text-blue-600 dark:bg-blue-950/50 dark:border-blue-800/50 dark:text-blue-300 shadow-2xs">
              <FaBuilding className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
            {supplierReturnPage?.totalElements || 0}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
            <FaBoxesStacked className="h-3 w-3 text-blue-500" />
            <span>{t('Near-expiry & recall distributor returns')}</span>
          </div>
        </div>
      </div>

      {/* Main Tab Controller & Toolbar */}
      <div
        className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-border/80 bg-surface p-3 shadow-xs"
        data-print-hide
      >
        <div className="inline-flex rounded-xl border border-border bg-surface-muted/60 p-0.5 text-xs shadow-2xs">
          <button
            onClick={() => setActiveTab('SALES_RETURN')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-bold transition cursor-pointer active:scale-95 ${
              activeTab === 'SALES_RETURN'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted hover:text-foreground hover:bg-surface-muted'
            }`}
          >
            <FaRotateLeft className="h-3.5 w-3.5" />
            <span>{t('Customer Credit Note (Sales Return)')}</span>
          </button>
          <button
            onClick={() => setActiveTab('SUPPLIER_RETURN')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-bold transition cursor-pointer active:scale-95 ${
              activeTab === 'SUPPLIER_RETURN'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted hover:text-foreground hover:bg-surface-muted'
            }`}
          >
            <FaBuilding className="h-3.5 w-3.5" />
            <span>{t('Wholesaler Debit Note (Drug Return)')}</span>
          </button>
        </div>

        <div className="text-xs text-muted font-medium">
          {activeTab === 'SALES_RETURN'
            ? t('IRD Anusuchi-7 VAT compliant credit note issuance')
            : t('Distributor invoice deductions for expired / slow stock')}
        </div>
      </div>

      {/* Tab 1: Customer Sales Return */}
      {activeTab === 'SALES_RETURN' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start" data-print-hide>
          {/* Left Column: Invoice Lookup & Return Table */}
          <div className="space-y-4 lg:col-span-8">
            {/* Invoice Finder Card */}
            <div className="rounded-2xl border border-border/80 bg-surface p-4 shadow-xs space-y-3">
              <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wider text-muted">
                <FaMagnifyingGlass className="h-3.5 w-3.5 text-primary" />
                {t('1. Lookup Original Dispense Invoice')}
              </h3>
              <div className="flex gap-2">
                <Input
                  placeholder={t('Enter Invoice Number (e.g. PH-20261125-0001)')}
                  value={invoiceQuery}
                  onChange={(e) => setInvoiceQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleLookupInvoice()}
                  className="flex-1 font-mono uppercase h-8 rounded-xl text-xs font-bold"
                />
                <Button onClick={handleLookupInvoice} loading={searchingInvoice} className="h-8 rounded-xl text-xs font-bold gap-1.5 cursor-pointer">
                  <FaMagnifyingGlass className="h-3 w-3" />
                  {t('Find Invoice')}
                </Button>
              </div>

              {loadedReceipt && (
                <div className="mt-2 rounded-xl bg-surface-muted/40 p-3 border border-border/60 text-xs">
                  <div className="flex flex-wrap justify-between gap-2 border-b border-border/50 pb-2">
                    <div>
                      <span className="text-muted">{t('Customer')}: </span>
                      <strong className="text-foreground">{loadedReceipt.customerName}</strong>
                      {loadedReceipt.customerPhone && <span className="text-muted font-mono"> ({loadedReceipt.customerPhone})</span>}
                    </div>
                    <div>
                      <span className="text-muted">{t('Invoice Total')}: </span>
                      <strong className="text-foreground font-mono">Rs. {loadedReceipt.netTotal.toFixed(2)}</strong>
                      <span className="text-muted"> ({loadedReceipt.paymentMethod})</span>
                    </div>
                  </div>
                  <div className="pt-2 text-[11px] text-muted flex gap-4">
                    <span>Date: {loadedReceipt.createdAt ? new Date(loadedReceipt.createdAt).toLocaleDateString() : 'Today'}</span>
                    <span>Doctor: {loadedReceipt.doctorName || 'Walk-In'}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Return Items Selection Table */}
            {loadedReceipt && (
              <div className="rounded-2xl border border-border/80 bg-surface shadow-xs overflow-hidden">
                <div className="p-3 bg-surface-muted/40 border-b border-border/80 flex items-center justify-between">
                  <h4 className="text-xs font-extrabold text-foreground flex items-center gap-1.5">
                    <FaBoxesStacked className="h-3.5 w-3.5 text-primary" />
                    {t('2. Select Dispensed Quantities to Return')}
                  </h4>
                  <span className="text-[10px] text-muted">
                    {t('Max returnable qty capped to original dispense minus previous returns')}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface-muted/60 text-muted font-black text-[11px] uppercase tracking-wider border-b border-border/80">
                      <tr>
                        <th className="py-2.5 px-3.5">{t('Medicine / Batch')}</th>
                        <th className="py-2.5 px-3.5 text-center">{t('Dispensed')}</th>
                        <th className="py-2.5 px-3.5 text-center">{t('Already Returned')}</th>
                        <th className="py-2.5 px-3.5 text-center">{t('Unit Price')}</th>
                        <th className="py-2.5 px-3.5 text-center w-36">{t('Qty to Return')}</th>
                        <th className="py-2.5 px-3.5 text-right">{t('Line Refund')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {returnCart.map((line) => (
                        <tr key={line.saleItemId} className={line.returnQuantity > 0 ? 'bg-red-50/20 dark:bg-red-950/10' : ''}>
                          <td className="py-2.5 px-3.5">
                            <div className="font-bold text-foreground">{line.itemName}</div>
                            <div className="text-[10px] text-muted font-mono">
                              Batch: {line.batchNumber} · Exp: {line.expiryDate}
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5 text-center text-muted font-mono">
                            {line.dispensedQuantity} {line.unitType}
                          </td>
                          <td className="py-2.5 px-3.5 text-center font-mono">
                            {line.alreadyReturned > 0 ? (
                              <span className="rounded bg-amber-100 px-1.5 py-0.2 text-[10px] font-bold text-amber-900">
                                {line.alreadyReturned} {line.unitType}
                              </span>
                            ) : (
                              '0'
                            )}
                          </td>
                          <td className="py-2.5 px-3.5 text-center font-mono">
                            Rs. {line.unitPrice.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3.5">
                            {line.maxReturnable > 0 ? (
                              <div className="flex items-center justify-center gap-1">
                                <Button
                                  variant="secondary"
                                  className="h-6 w-6 p-0 text-xs font-bold"
                                  onClick={() => handleQtyChange(line.saleItemId, line.returnQuantity - 1)}
                                  disabled={line.returnQuantity <= 0}
                                >
                                  -
                                </Button>
                                <Input
                                  type="number"
                                  min={0}
                                  max={line.maxReturnable}
                                  value={line.returnQuantity}
                                  onChange={(e) => handleQtyChange(line.saleItemId, parseInt(e.target.value) || 0)}
                                  className="h-6 w-12 text-center p-0.5 text-xs font-mono font-bold rounded-md"
                                />
                                <Button
                                  variant="secondary"
                                  className="h-6 w-6 p-0 text-xs font-bold"
                                  onClick={() => handleQtyChange(line.saleItemId, line.returnQuantity + 1)}
                                  disabled={line.returnQuantity >= line.maxReturnable}
                                >
                                  +
                                </Button>
                              </div>
                            ) : (
                              <span className="text-center block text-muted italic text-[11px]">{t('Fully Returned')}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-black text-red-600 font-mono">
                            Rs. {line.totalRefund.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Recent Sales Return Audit Log */}
            <div className="rounded-2xl border border-border/80 bg-surface p-4 shadow-xs space-y-3">
              <h3 className="text-xs font-extrabold text-foreground flex items-center gap-1.5 uppercase tracking-wider text-muted">
                <FaFileLines className="h-3.5 w-3.5 text-primary" />
                {t('Recent Credit Notes (फिर्ता बिल सूची)')}
              </h3>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-muted/60 text-muted font-bold text-[11px] uppercase border-b border-border/80">
                    <tr>
                      <th className="py-2.5 px-3">{t('Credit Note')}</th>
                      <th className="py-2.5 px-3">{t('Ref Invoice')}</th>
                      <th className="py-2.5 px-3">{t('Customer')}</th>
                      <th className="py-2.5 px-3">{t('Refund Mode')}</th>
                      <th className="py-2.5 px-3 text-right">{t('Refund Total')}</th>
                      <th className="py-2.5 px-3 text-right">{t('Action')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {salesReturnPage?.content && salesReturnPage.content.length > 0 ? (
                      salesReturnPage.content.map((cn) => (
                        <tr key={cn.id} className="hover:bg-red-50/20 transition dark:hover:bg-red-950/10">
                          <td className="py-2.5 px-3 font-mono font-black text-red-600">{cn.creditNoteNumber}</td>
                          <td className="py-2.5 px-3 font-mono text-muted">{cn.originalInvoiceNumber}</td>
                          <td className="py-2.5 px-3 font-bold text-foreground">{cn.customerName}</td>
                          <td className="py-2.5 px-3">
                            <span className="rounded bg-surface-muted px-2 py-0.5 text-[10px] font-bold text-foreground">
                              {cn.refundMethod}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-black text-red-600 font-mono">
                            Rs. {cn.netRefundAmount.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <Button
                              variant="secondary"
                              className="h-6 px-2 text-[10px] font-bold gap-1 cursor-pointer"
                              onClick={() => setCreditNoteReceipt(cn)}
                            >
                              <FaPrint className="h-2.5 w-2.5 text-primary" />
                              {t('Print')}
                            </Button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-muted">
                          {t('No customer credit notes recorded yet.')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right Column: Refund Checkout Summary */}
          <div className="space-y-4 lg:col-span-4">
            <div className="sticky top-20 rounded-2xl border border-border/80 bg-surface p-4 shadow-xs space-y-3">
              <h3 className="text-sm font-extrabold text-foreground border-b border-border pb-2 flex items-center gap-1.5">
                <FaReceipt className="h-3.5 w-3.5 text-primary" />
                {t('Credit Note Refund Summary')}
              </h3>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Refund Payment Method')}</label>
                  <select
                    className="h-8 w-full rounded-xl border border-input bg-surface px-2.5 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                    value={refundMethod}
                    onChange={(e: any) => setRefundMethod(e.target.value)}
                  >
                    <option value="CASH">Cash Refund (नगद फिर्ता)</option>
                    <option value="ORIGINAL_PAYMENT">Original Payment Method (Fonepay / Card)</option>
                    <option value="STORE_CREDIT">Store Credit / Patient Deposit Balance</option>
                    <option value="IPD_LEDGER">Inpatient (IPD) Bedside Ledger Adjustment</option>
                  </select>
                </div>

                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Reason for Return')}</label>
                  <select
                    className="h-8 w-full rounded-xl border border-input bg-surface px-2.5 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                  >
                    <option value="Patient Discharged / Excess Prescription">Patient Discharged / Excess Prescription</option>
                    <option value="Doctor Medication Regimen Changed">Doctor Medication Regimen Changed</option>
                    <option value="Allergic Reaction / Adverse Event">Allergic Reaction / Adverse Event</option>
                    <option value="Dispensing Billing Error">Dispensing Billing Error</option>
                    <option value="Damaged / Seal Broken at Counter">Damaged / Seal Broken at Counter</option>
                  </select>
                </div>

                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Internal Notes / Remarks')}</label>
                  <Input
                    placeholder={t('Optional pharmacist remarks')}
                    value={returnNotes}
                    onChange={(e) => setReturnNotes(e.target.value)}
                    className="h-8 rounded-xl text-xs font-medium"
                  />
                </div>
              </div>

              <div className="border-t border-border pt-3 space-y-1.5">
                <div className="flex justify-between text-xs text-muted">
                  <span>{t('Selected Items')}:</span>
                  <span className="font-bold text-foreground">{selectedLines.length}</span>
                </div>
                <div className="flex justify-between text-base font-black text-red-600">
                  <span>{t('Total Refund')}:</span>
                  <span className="font-mono">Rs. {totalRefundAmount.toFixed(2)}</span>
                </div>
              </div>

              <Button
                className="w-full h-9 rounded-xl text-xs font-extrabold gap-1.5 bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-md hover:from-red-700 hover:to-rose-700 active:scale-95 cursor-pointer disabled:opacity-50"
                disabled={!loadedReceipt || selectedLines.length === 0 || isSubmitting}
                onClick={handleSubmitReturn}
              >
                <FaRotateLeft className="h-3 w-3" />
                {isSubmitting ? t('Issuing Credit Note...') : t('Issue Credit Note (फिर्ता बिल जारी)')}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Wholesaler Debit Note */}
      {activeTab === 'SUPPLIER_RETURN' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start" data-print-hide>
          {/* Left Column: Batch Selection & List */}
          <div className="space-y-4 lg:col-span-8">
            {/* Wholesaler & Batch Picker Card */}
            <div className="rounded-2xl border border-border/80 bg-surface p-4 shadow-xs space-y-3">
              <h3 className="text-xs font-extrabold text-foreground flex items-center gap-1.5 uppercase tracking-wider text-muted">
                <FaBuilding className="h-3.5 w-3.5 text-primary" />
                {t('1. Select Distributor & Defective / Near-Expiry Batches')}
              </h3>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Select Wholesaler / Distributor *')}</label>
                  <select
                    className="h-8 w-full rounded-xl border border-input bg-surface px-2.5 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                    value={wholesalerId}
                    onChange={(e) => {
                      setWholesalerId(e.target.value ? Number(e.target.value) : '');
                      setSelectedBatchId('');
                    }}
                  >
                    <option value="">{t('-- Choose Wholesaler --')}</option>
                    {wholesalers?.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} {w.phone ? `(${w.phone})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Original Inward Bill / PO Number')}</label>
                  <Input
                    placeholder="e.g. GRN-2081-0023 / INV-8991"
                    value={supplierBillNo}
                    onChange={(e) => setSupplierBillNo(e.target.value)}
                    className="h-8 rounded-xl text-xs font-mono font-bold"
                  />
                </div>
              </div>

              {/* Batch Selector Row */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-end pt-1">
                <div className="sm:col-span-8">
                  <label className="text-muted block mb-1 font-bold">{t('Select Batch from Inventory *')}</label>
                  <select
                    className="h-8 w-full rounded-xl border border-input bg-surface px-2.5 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                    value={selectedBatchId}
                    onChange={(e) => setSelectedBatchId(e.target.value ? Number(e.target.value) : '')}
                  >
                    <option value="">{t('-- Select Inventory Batch to Return --')}</option>
                    {availableBatchesForWholesaler.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.itemName} · Batch: {b.batchNumber} · Exp: {b.expiryDate} (Stock: {b.remainingUnits} units)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="text-muted block mb-1 font-bold">{t('Packs')}</label>
                  <Input
                    type="number"
                    min={1}
                    value={supplierReturnPacks}
                    onChange={(e) => setSupplierReturnPacks(Math.max(1, parseInt(e.target.value) || 1))}
                    className="h-8 rounded-xl text-xs font-mono font-bold"
                  />
                </div>

                <div className="sm:col-span-2">
                  <Button
                    onClick={handleAddSupplierBatch}
                    variant="secondary"
                    className="h-8 w-full rounded-xl text-xs font-bold gap-1 cursor-pointer"
                  >
                    <FaPlus className="h-2.5 w-2.5" />
                    {t('Add Batch')}
                  </Button>
                </div>
              </div>
            </div>

            {/* Added Batches to Return Table */}
            <div className="rounded-2xl border border-border/80 bg-surface shadow-xs overflow-hidden">
              <div className="p-3 bg-surface-muted/40 border-b border-border/80 flex items-center justify-between">
                <h4 className="text-xs font-extrabold text-foreground flex items-center gap-1.5">
                  <FaBoxesStacked className="h-3.5 w-3.5 text-primary" />
                  {t('2. Batches to Return to Distributor')}
                </h4>
                <span className="text-[10px] text-muted">
                  {supplierReturnItems.length} {t('batches staged for debit claim')}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-muted/60 text-muted font-black text-[11px] uppercase tracking-wider border-b border-border/80">
                    <tr>
                      <th className="py-2.5 px-3.5">{t('Medicine')}</th>
                      <th className="py-2.5 px-3.5">{t('Batch Number')}</th>
                      <th className="py-2.5 px-3.5">{t('Expiry')}</th>
                      <th className="py-2.5 px-3.5 text-center">{t('Return Packs')}</th>
                      <th className="py-2.5 px-3.5 text-right">{t('Purchase Rate')}</th>
                      <th className="py-2.5 px-3.5 text-right">{t('Debit Claim')}</th>
                      <th className="py-2.5 px-3.5 text-center w-12">{t('Remove')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {supplierReturnItems.length > 0 ? (
                      supplierReturnItems.map((item, idx) => (
                        <tr key={idx} className="hover:bg-blue-50/20 transition dark:hover:bg-blue-950/10">
                          <td className="py-2.5 px-3.5 font-bold text-foreground">{item.batch.itemName}</td>
                          <td className="py-2.5 px-3.5 font-mono font-bold text-foreground">{item.batch.batchNumber}</td>
                          <td className="py-2.5 px-3.5 font-mono text-muted">{item.batch.expiryDate}</td>
                          <td className="py-2.5 px-3.5 text-center font-black font-mono">{item.returnPacks}</td>
                          <td className="py-2.5 px-3.5 text-right font-mono text-muted">
                            Rs. {item.batch.purchaseRatePerPack.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-black text-blue-600 font-mono">
                            Rs. {(item.returnPacks * item.batch.purchaseRatePerPack).toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3.5 text-center">
                            <button
                              type="button"
                              onClick={() => setSupplierReturnItems(supplierReturnItems.filter((_, i) => i !== idx))}
                              className="text-muted hover:text-red-600 transition p-1 cursor-pointer"
                            >
                              <FaTrashCan className="h-3 w-3" />
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-muted">
                          {t('No batches selected for supplier return yet.')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent Supplier Debit Notes List */}
            <div className="rounded-2xl border border-border/80 bg-surface p-4 shadow-xs space-y-3">
              <h3 className="text-xs font-extrabold text-foreground flex items-center gap-1.5 uppercase tracking-wider text-muted">
                <FaFileLines className="h-3.5 w-3.5 text-primary" />
                {t('Recent Wholesaler Debit Notes')}
              </h3>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-muted/60 text-muted font-bold text-[11px] uppercase border-b border-border/80">
                    <tr>
                      <th className="py-2.5 px-3">{t('Debit Note')}</th>
                      <th className="py-2.5 px-3">{t('Distributor')}</th>
                      <th className="py-2.5 px-3">{t('Reason')}</th>
                      <th className="py-2.5 px-3 text-right">{t('Debit Amount')}</th>
                      <th className="py-2.5 px-3 text-right">{t('Action')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {supplierReturnPage?.content && supplierReturnPage.content.length > 0 ? (
                      supplierReturnPage.content.map((dn) => (
                        <tr key={dn.id} className="hover:bg-blue-50/20 transition dark:hover:bg-blue-950/10">
                          <td className="py-2.5 px-3 font-mono font-black text-blue-600">{dn.debitNoteNumber}</td>
                          <td className="py-2.5 px-3 font-bold text-foreground">{dn.wholesalerName}</td>
                          <td className="py-2.5 px-3 text-muted">{dn.returnReason}</td>
                          <td className="py-2.5 px-3 text-right font-black text-blue-600 font-mono">
                            Rs. {dn.netRefundAmount.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <Button
                              variant="secondary"
                              className="h-6 px-2 text-[10px] font-bold gap-1 cursor-pointer"
                              onClick={() => setSelectedDebitNoteForView(dn)}
                            >
                              <FaPrint className="h-2.5 w-2.5 text-primary" />
                              {t('Print')}
                            </Button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-muted">
                          {t('No supplier debit notes recorded yet.')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right Column: Supplier Debit Summary */}
          <div className="space-y-4 lg:col-span-4">
            <div className="sticky top-20 rounded-2xl border border-border/80 bg-surface p-4 shadow-xs space-y-3">
              <h3 className="text-sm font-extrabold text-foreground border-b border-border pb-2 flex items-center gap-1.5">
                <FaFileInvoiceDollar className="h-3.5 w-3.5 text-primary" />
                {t('Debit Note Claim Summary')}
              </h3>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Reason for Drug Return')}</label>
                  <select
                    className="h-8 w-full rounded-xl border border-input bg-surface px-2.5 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                    value={supplierReason}
                    onChange={(e) => setSupplierReason(e.target.value)}
                  >
                    <option value="Near Expiry Drug Return to Wholesaler">Near Expiry Drug Return to Wholesaler</option>
                    <option value="Slow Moving / Recall Stock">Slow Moving / Recall Stock</option>
                    <option value="Damaged / Broken Transit Seal">Damaged / Broken Transit Seal</option>
                    <option value="Wrong Drug Supplied by Distributor">Wrong Drug Supplied by Distributor</option>
                  </select>
                </div>

                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Internal Notes / Remarks')}</label>
                  <Input
                    placeholder={t('Optional distributor credit adjustment reference')}
                    value={supplierNotes}
                    onChange={(e) => setSupplierNotes(e.target.value)}
                    className="h-8 rounded-xl text-xs font-medium"
                  />
                </div>
              </div>

              <div className="border-t border-border pt-3">
                <div className="flex justify-between text-base font-black text-blue-600">
                  <span>{t('Total Debit Claim')}:</span>
                  <span className="font-mono">
                    Rs.{' '}
                    {supplierReturnItems
                      .reduce((acc, c) => acc + c.returnPacks * c.batch.purchaseRatePerPack, 0)
                      .toFixed(2)}
                  </span>
                </div>
              </div>

              <Button
                className="w-full h-9 rounded-xl text-xs font-extrabold gap-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md hover:from-blue-700 hover:to-indigo-700 active:scale-95 cursor-pointer disabled:opacity-50"
                disabled={!wholesalerId || supplierReturnItems.length === 0 || isSubmitting}
                onClick={handleSubmitSupplierReturn}
              >
                <FaFileInvoiceDollar className="h-3 w-3" />
                {isSubmitting ? t('Saving Debit Note...') : t('Issue Wholesaler Debit Note')}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Credit Note Print Preview Modal */}
      {creditNoteReceipt && (
        <Modal
          open={true}
          onClose={() => setCreditNoteReceipt(null)}
          title={t('Credit Note #{num}', { num: creditNoteReceipt.creditNoteNumber })}
          size="lg"
        >
          <div className="space-y-4">
            <div className="max-h-[70vh] overflow-y-auto rounded-xl border border-border/80 bg-neutral-50 p-2 dark:bg-neutral-900/50">
              <PharmacyCreditNotePrint creditNote={creditNoteReceipt} />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border" data-print-hide>
              <Button variant="secondary" onClick={() => setCreditNoteReceipt(null)}>
                {t('Close')}
              </Button>
              <Button
                className="gap-1.5 bg-primary text-primary-foreground font-extrabold cursor-pointer"
                onClick={() => window.print()}
              >
                <FaPrint className="h-3 w-3" />
                {t('Print Credit Note (अनुसूची-७)')}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Dedicated Printable Receipt for Browser window.print() */}
      {creditNoteReceipt && (
        <div className="hidden print:block">
          <PharmacyCreditNotePrint creditNote={creditNoteReceipt} isPrintDocument={true} />
        </div>
      )}

      {/* Supplier Debit Note Print Modal */}
      {selectedDebitNoteForView && (
        <Modal
          open={true}
          onClose={() => setSelectedDebitNoteForView(null)}
          title={t('Wholesaler Debit Note #{num}', { num: selectedDebitNoteForView.debitNoteNumber })}
          size="2xl"
        >
          <div className="space-y-4">
            <div className="max-h-[70vh] overflow-y-auto rounded-xl border border-border/80 bg-neutral-50 p-2 dark:bg-neutral-900/50">
              <PharmacyDebitNotePrint debitNote={selectedDebitNoteForView} isPrintDocument={false} />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border" data-print-hide>
              <Button variant="secondary" onClick={() => setSelectedDebitNoteForView(null)}>
                {t('Close')}
              </Button>
              <Button
                className="gap-1.5 bg-primary text-primary-foreground font-extrabold cursor-pointer"
                onClick={() => window.print()}
              >
                <FaPrint className="h-3 w-3" />
                {t('Print Debit Note Voucher')}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Dedicated Printable Supplier Debit Note for Browser window.print() */}
      {selectedDebitNoteForView && (
        <div className="hidden print:block">
          <PharmacyDebitNotePrint debitNote={selectedDebitNoteForView} isPrintDocument={true} />
        </div>
      )}
    </div>
  );
}

export default PharmacyReturnsPage;
