import { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import { PrintLetterhead } from '@/components/print';
import type { Branding } from '@/features/settings/api';
import { formatMoney } from '@/lib/money';
import { netPaid } from './invoiceMoney';
import { amountInWordsNpr } from '@/lib/numberToWords';
import { brandingFromInvoice } from './InvoicePrintDocument';
import { PAYMENT_METHOD_LABEL, type InvoiceDetail } from './types';

export interface CompactReceiptPrintDocumentProps {
  invoice: InvoiceDetail;
  branding?: Branding | null;
  /** Online patient portal URL encoded in the QR code so patients can download reports directly. */
  portalUrl?: string | null;
  /** Pre-generated QR code data URI (avoids async race before window.print()). */
  qrDataUri?: string | null;
  /** Where the specimen was collected (e.g., In-Lab, Home Collection, B2B Center). */
  sampleCollectedAt?: string;
  /**
   * For B2B client-billed invoices, prints the patient-facing contract rate (unitPrice * qty)
   * without exposing the wholesale B2B discount or net client-ledger balance to the patient.
   */
  patientCopy?: boolean;
}

function formatReceiptDateTime(iso: string | null, bs: string | null): string {
  if (!iso) return bs ? `${bs} BS` : '—';
  const d = new Date(iso);
  const formatted = d.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  return bs ? `${formatted} (${bs} BS)` : formatted;
}

function paymentModeLabel(invoice: InvoiceDetail): string {
  const activePayments = invoice.payments.filter((p) => !p.reversed);
  if (activePayments.length === 0) {
    return invoice.balance > 0 ? 'Credit / Unpaid' : 'Cash';
  }
  const unique = [...new Set(activePayments.map((p) => PAYMENT_METHOD_LABEL[p.method] ?? p.method))];
  return unique.join(' + ');
}

function InvoiceBarcode({ value }: { value: string }) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !value) return;
    try {
      JsBarcode(svg, value, {
        format: 'CODE128',
        width: 1.35,
        height: 28,
        displayValue: true,
        fontSize: 9,
        margin: 0,
        background: 'transparent',
        lineColor: '#111827',
      });
    } catch {
      // Fall back to plain text if value has characters outside Code128
    }
  }, [value]);

  return <svg ref={svgRef} className="max-h-[42px] max-w-[180px]" aria-label={`Barcode ${value}`} />;
}

/**
 * Compact Half-A4 front-desk patient bill receipt tailored for diagnostic & pathology counters.
 * Designed as an optional companion to the full IRD Anusuchi-6 Tax Invoice: includes a 1D lookup
 * barcode, lab-specific collection metadata, bilingual (English + Nepali) QR code linking directly
 * to the patient's online report portal, amount-in-words receipt acknowledgment, and concise totals.
 */
export function CompactReceiptPrintDocument({
  invoice,
  branding: brandingProp,
  portalUrl,
  qrDataUri: qrDataUriProp,
  sampleCollectedAt = 'In-Lab',
  patientCopy = false,
}: CompactReceiptPrintDocumentProps) {
  const [generatedQr, setGeneratedQr] = useState<string | null>(null);
  const branding = brandingProp !== undefined ? brandingProp : (brandingFromInvoice(invoice) ?? undefined);

  const effectiveUrl =
    portalUrl ||
    (typeof window !== 'undefined' ? `${window.location.origin}/verify` : 'https://limssoftwarenepal.com/verify');

  useEffect(() => {
    if (qrDataUriProp) return;
    let cancelled = false;
    QRCode.toDataURL(effectiveUrl, { margin: 1, width: 112, errorCorrectionLevel: 'M' })
      .then((uri) => {
        if (!cancelled) setGeneratedQr(uri);
      })
      .catch(() => {
        if (!cancelled) setGeneratedQr(null);
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveUrl, qrDataUriProp]);

  const qrSrc = qrDataUriProp ?? generatedQr;
  const barcodeValue = invoice.orderNumber || invoice.invoiceNumber || invoice.patientMrn;
  // Clamped only for display — a receipt never shows a negative figure.
  const paidNow = Math.max(0, netPaid(invoice));
  const refunded = invoice.amountRefunded;
  const ageSex = [
    invoice.patientAgeYears != null ? `${invoice.patientAgeYears} Yrs` : null,
    invoice.patientGender || null,
  ]
    .filter(Boolean)
    .join(' / ');

  const isCancelled = invoice.status === 'CANCELLED';
  const isReprint = invoice.printCount > 1;
  const isB2bPatientCopy = patientCopy && invoice.billToClientId != null;

  const lineDiscountTotal =
    Math.round(invoice.items.reduce((sum, it) => sum + it.lineDiscount, 0) * 100) / 100;
  const lineAmount = (it: InvoiceDetail['items'][number]) =>
    isB2bPatientCopy || lineDiscountTotal > 0
      ? Math.round(it.unitPrice * it.quantity * 100) / 100
      : it.lineTotal;

  // Separate any explicit sample collection / home visit fee line item for clear presentation
  const collectionItems = invoice.items.filter((it) =>
    /sample\s*collection|home\s*(collection|visit)|phlebotomy/i.test(it.testName),
  );
  const testItems = invoice.items.filter((it) => !collectionItems.includes(it));
  const collectionTotal = collectionItems.reduce((sum, it) => sum + lineAmount(it), 0);

  const contractSubtotal =
    invoice.items.length > 0
      ? Math.round(invoice.items.reduce((sum, it) => sum + it.unitPrice * it.quantity, 0) * 100) / 100
      : invoice.subtotal;
  const contractTax =
    invoice.taxRate > 0 ? Math.round(contractSubtotal * invoice.taxRate) / 100 : 0;
  const contractGrandTotal = Math.round((contractSubtotal + contractTax) * 100) / 100;
  const displayBillAmount = lineDiscountTotal > 0 ? contractSubtotal : invoice.subtotal;
  const displayTotalDiscount = Math.round((lineDiscountTotal + invoice.discountAmount) * 100) / 100;
  const b2bLedgerDiscount = invoice.billToClientId != null ? (invoice.b2bDiscountAmount ?? 0) : 0;
  const b2bLedgerNet =
    invoice.netLedgerAmount ?? Math.max(0, Math.round((invoice.totalAmount - b2bLedgerDiscount) * 100) / 100);

  return (
    <div className="relative mx-auto max-w-[190mm] border border-gray-300 bg-white text-[11.5px] leading-snug text-black print:border-gray-400">
      {/* A receipt has one correct orientation, so it names it rather than inheriting one. The
          global print rule in index.css sets a margin but never a size, so Chrome fell back to
          whatever Layout the operator last picked in the print dialog — choose Landscape once
          for a register or a wide report and every receipt after it came out landscape, with
          the body stranded across a 297mm sheet. Naming the size pins the margin too, so the
          body above is sized to exactly the 190mm that then prints.
          Component-scoped, as PatientStatementPrint and SampleLabelPage already do. */}
      <style>{'@media print { @page { size: A4 portrait; margin: 10mm; } }'}</style>

      {/* Subtle brand accent bar */}
      <div className="h-1.5 bg-[hsl(var(--brand-600))]" aria-hidden />

      {/* Watermark for reprint or cancelled receipts */}
      {(isCancelled || isReprint) && (
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden opacity-10"
          aria-hidden
        >
          <span className="-rotate-12 text-4xl font-black uppercase tracking-widest text-gray-900">
            {isCancelled ? 'CANCELLED' : 'COPY OF ORIGINAL'}
          </span>
        </div>
      )}

      <div className="relative p-4 space-y-2.5">
        <PrintLetterhead
          branding={branding}
          variant="compact"
          documentTitle="PATIENT BILL RECEIPT"
          documentSubtitle={invoice.invoiceNumber ?? 'DRAFT'}
        />

        {/* Patient & Receipt Metadata Grid + 1D Barcode */}
        <section className="grid grid-cols-[1.2fr_1fr] gap-x-4 rounded border border-gray-300 bg-gray-50/70 px-3 py-2 text-[11px]">
          <div className="space-y-0.5">
            <MetaRow label="Bill / Receipt No." value={invoice.invoiceNumber ?? '—'} mono bold />
            <MetaRow label="Patient Name" value={`${invoice.patientName} (${invoice.patientMrn})`} bold />
            <MetaRow label="Age / Sex" value={ageSex || '—'} />
            <MetaRow label="Mobile No." value={invoice.patientPhone || '—'} />
            <MetaRow label="Referred By" value={invoice.referringDoctorName || 'Self'} />
          </div>
          <div className="flex flex-col justify-between items-end space-y-1">
            {barcodeValue && (
              <div className="self-end pb-0.5">
                <InvoiceBarcode value={barcodeValue} />
              </div>
            )}
            <div className="w-full space-y-0.5 text-left">
              <MetaRow
                label="Receipt Date"
                value={formatReceiptDateTime(invoice.issuedAt ?? invoice.transactionDate, invoice.issuedAtBs ?? invoice.transactionDateBs)}
              />
              <MetaRow label="Sample Collected" value={sampleCollectedAt} />
              <MetaRow
                label="Payment Mode"
                value={
                  isB2bPatientCopy
                    ? `Billed via ${invoice.billToClientName ?? 'Client'}`
                    : paymentModeLabel(invoice)
                }
                bold
              />
            </div>
          </div>
        </section>

        {/* Investigations & Services Table */}
        <section>
          <table className="w-full border-collapse border border-gray-300 text-[11px]">
            <thead>
              <tr className="bg-[hsl(var(--brand-50))] text-left text-[10.5px] font-bold uppercase text-[hsl(var(--brand-900))]">
                <th className="w-10 border-b border-gray-300 px-2 py-1 text-center">S.N.</th>
                <th className="border-b border-gray-300 px-2 py-1">Investigation / Service Description</th>
                <th className="w-12 border-b border-gray-300 px-2 py-1 text-center">Qty</th>
                <th className="w-24 border-b border-gray-300 px-2 py-1 text-right">Amount (NPR)</th>
              </tr>
            </thead>
            <tbody>
              {(testItems.length > 0 ? testItems : invoice.items).map((item, idx) => (
                <tr key={item.id} className="border-b border-gray-200 last:border-b-0">
                  <td className="px-2 py-1 text-center text-gray-600">{idx + 1}</td>
                  <td className="px-2 py-1 font-medium">
                    {item.testName}
                    {item.testCode && <span className="ml-1.5 font-mono text-[10px] text-gray-500">[{item.testCode}]</span>}
                  </td>
                  <td className="px-2 py-1 text-center">{item.quantity}</td>
                  <td className="px-2 py-1 text-right font-mono">
                    <div>{formatMoney(lineAmount(item))}</div>
                    {!isB2bPatientCopy && item.lineDiscount > 0 && (
                      <div className="text-[9.5px] text-gray-600">Disc: −{formatMoney(item.lineDiscount)}</div>
                    )}
                  </td>
                </tr>
              ))}
              {testItems.length > 0 && collectionItems.length > 0 && (
                <tr className="border-t border-gray-300 bg-gray-50/70 font-semibold">
                  <td colSpan={3} className="px-2 py-1 text-right text-[10.5px]">
                    Sample Collection Charge
                  </td>
                  <td className="px-2 py-1 text-right font-mono">{formatMoney(collectionTotal)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </section>

        {/* Bottom Split: QR + Amount in Words | Totals + Signatory */}
        <section className="grid grid-cols-[1.45fr_1fr] gap-3 items-stretch pt-0.5">
          {/* Left: Bilingual Online Report QR + Acknowledgment */}
          <div className="flex flex-col justify-between rounded border border-gray-300 p-2.5 space-y-2">
            <div className="flex items-start gap-2.5">
              {qrSrc && (
                <div className="shrink-0 rounded border border-gray-200 bg-white p-1">
                  <img src={qrSrc} alt="Online Report QR Code" className="h-[74px] w-[74px]" />
                </div>
              )}
              <div className="space-y-1 text-[10.5px]">
                {/* The acknowledgement has to match what actually happened. It used to fall back
                    to the invoice total whenever net paid was zero, so a fully refunded bill —
                    and a bill never paid at all — reprinted as a signed "Received with thanks"
                    for the full amount, directly above an Authorised Signatory line. */}
                {isB2bPatientCopy ? (
                  <p className="text-gray-800 leading-snug">
                    Billed through <strong className="text-black">{invoice.billToClientName ?? 'Partner Clinic'}</strong>{' '}
                    against Bill No. <strong className="font-mono">{invoice.invoiceNumber ?? '—'}</strong> for{' '}
                    <strong className="text-black">{invoice.patientName}</strong>. Bill amount:{' '}
                    <strong className="text-black">{amountInWordsNpr(contractGrandTotal)}</strong>. We wish you good health.
                  </p>
                ) : paidNow > 0 ? (
                  <p className="text-gray-800 leading-snug">
                    Received with thanks from <strong className="text-black">{invoice.patientName}</strong> a sum of{' '}
                    <strong className="text-black">{amountInWordsNpr(paidNow)}</strong>{' '}
                    against Bill No. <strong className="font-mono">{invoice.invoiceNumber ?? '—'}</strong>. We wish you
                    good health.
                  </p>
                ) : refunded > 0 ? (
                  <p className="text-gray-800 leading-snug">
                    Refunded in full to <strong className="text-black">{invoice.patientName}</strong>:{' '}
                    <strong className="text-black">{amountInWordsNpr(refunded)}</strong> returned against Bill No.{' '}
                    <strong className="font-mono">{invoice.invoiceNumber ?? '—'}</strong>. This bill is settled and no
                    payment is held.
                  </p>
                ) : (
                  <p className="text-gray-800 leading-snug">
                    No payment has been received against Bill No.{' '}
                    <strong className="font-mono">{invoice.invoiceNumber ?? '—'}</strong> for{' '}
                    <strong className="text-black">{invoice.patientName}</strong>. Amount due:{' '}
                    <strong className="text-black">{amountInWordsNpr(invoice.totalAmount)}</strong>.
                  </p>
                )}
                {invoice.notes && (
                  <p className="text-[10px] italic text-gray-600">Note: {invoice.notes}</p>
                )}
              </div>
            </div>

            <div className="border-t border-dashed border-gray-300 pt-1.5 text-[9.5px] leading-snug text-gray-700">
              <p className="font-medium">
                • Scan the QR code with your smartphone to view &amp; download your lab report online.
              </p>
              <p className="mt-0.5 text-gray-600">
                • अनलाइन रिपोर्ट हेर्न तथा डाउनलोड गर्नका लागि आफ्नो स्मार्ट फोनबाट QR Code स्क्यान गर्नुहोस्।
              </p>
            </div>
          </div>

          {/* Right: Financial Summary & Authorized Signatory */}
          <div className="flex flex-col justify-between rounded border border-gray-300 p-2.5">
            {isB2bPatientCopy ? (
              <div className="space-y-0.5 text-[11px]">
                <TotalRow label="Bill Amount" value={formatMoney(contractSubtotal)} />
                {contractTax > 0 && (
                  <TotalRow label={`VAT (${invoice.taxRate}%)`} value={formatMoney(contractTax)} />
                )}
                <div className="my-1 border-t border-gray-300 pt-1">
                  <TotalRow label="Total Amount" value={formatMoney(contractGrandTotal)} bold />
                </div>
                <div className="pt-1 text-[10px] text-gray-600">
                  Client Account: <strong className="text-gray-900">{invoice.billToClientName ?? 'Partner'}</strong>
                </div>
              </div>
            ) : (
              <div className="space-y-0.5 text-[11px]">
                <TotalRow label="Bill Amount" value={formatMoney(displayBillAmount)} />
                <TotalRow label="Discount" value={formatMoney(displayTotalDiscount)} />
                {invoice.taxAmount > 0 && (
                  <TotalRow label={`VAT (${invoice.taxRate}%)`} value={formatMoney(invoice.taxAmount)} />
                )}
                <div className="my-1 border-t border-gray-300 pt-1">
                  <TotalRow label="Total Amount" value={formatMoney(invoice.totalAmount)} bold />
                </div>
                {b2bLedgerDiscount > 0 && (
                  <>
                    <TotalRow label="B2B Discount" value={`−${formatMoney(b2bLedgerDiscount)}`} />
                    <TotalRow label="Client Ledger Net" value={formatMoney(b2bLedgerNet)} bold />
                  </>
                )}
                <TotalRow label="Paid Amount" value={formatMoney(paidNow)} />
                {refunded > 0 && <TotalRow label="Refunded" value={formatMoney(refunded)} accent />}
                <TotalRow
                  label="Due Amount"
                  value={formatMoney(invoice.balance)}
                  bold={invoice.balance > 0}
                  accent={invoice.balance > 0}
                />
              </div>
            )}

            <div className="pt-5 text-right text-[10px]">
              <div className="ml-auto w-36 border-t border-gray-500 pt-1 text-center">
                <div className="font-semibold text-gray-800">Authorized Signatory</div>
                {invoice.issuedBy && <div className="text-[9px] text-gray-500">{invoice.issuedBy}</div>}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function MetaRow({
  label,
  value,
  mono,
  bold,
}: {
  label: string;
  value: string;
  mono?: boolean;
  bold?: boolean;
}) {
  return (
    <div className="flex gap-1.5">
      <span className="w-28 shrink-0 font-semibold text-gray-700">{label}:</span>
      <span className={`${mono ? 'font-mono' : ''} ${bold ? 'font-bold text-black' : 'text-gray-900'} truncate`}>
        {value}
      </span>
    </div>
  );
}

function TotalRow({
  label,
  value,
  bold,
  accent,
}: {
  label: string;
  value: string;
  bold?: boolean;
  accent?: boolean;
}) {
  return (
    <div className={`flex justify-between ${bold ? 'font-bold' : ''} ${accent ? 'text-red-700' : 'text-gray-900'}`}>
      <span>{label}</span>
      <span className="font-mono">{value}</span>
    </div>
  );
}
