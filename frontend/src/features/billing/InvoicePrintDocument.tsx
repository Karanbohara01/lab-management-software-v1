import { TaxDocumentFrame, type TaxDocumentMeta, type TaxDocumentTotal } from '@/components/print';
import type { Branding } from '@/features/settings/api';
import { useT, type Translate } from '@/i18n';
import { formatMoney } from '@/lib/money';
import { amountInWordsNpr } from '@/lib/numberToWords';
import type { InvoiceDetail } from './types';

function dt(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—';
}

/**
 * The clinic identity frozen on the invoice when it was issued, in the shape the shared print
 * letterhead reads. `null` when the payload carries no seller name — a document the server never
 * stamped — so the caller can fall back to the live branding (staff view) or print nothing at all
 * (the public portal, which has no signed-in clinic to fall back to).
 */
export function brandingFromInvoice(invoice: InvoiceDetail): Branding | null {
  if (!invoice.labName) return null;
  return {
    name: invoice.labName,
    logoDataUri: invoice.labLogoDataUri,
    addressLine: invoice.labAddress,
    city: null,
    phone: invoice.labPhone,
    email: invoice.labEmail,
    panNumber: invoice.labPan,
    accreditationNumber: null,
    reportFooter: null,
    printReportLetterhead: invoice.printLetterhead,
    printInvoiceLetterhead: invoice.printLetterhead,
  };
}

/**
 * Anusuchi-6 prescribes exactly four payment-method categories on the printed bill — actual
 * method labels here (CARD, BANK_TRANSFER, DIGITAL_WALLET) map onto "Other", and an invoice with
 * no payment yet recorded is honestly a "Creditor" (an unpaid receivable), not a blank dash.
 */
function anusuchi6PaymentMethod(invoice: InvoiceDetail, t: Translate): string {
  const lastPayment = invoice.payments[invoice.payments.length - 1];
  if (!lastPayment) return invoice.balance > 0 ? t('Creditor') : t('Cash');
  switch (lastPayment.method) {
    case 'CASH':
      return t('Cash');
    case 'CHEQUE':
      return t('Cheque');
    case 'CREDIT':
      return t('Creditor');
    default:
      return t('Other');
  }
}

/** Anusuchi-6's line-item table column is literally "Discount %" — always a rate, never a raw rupee amount. */
function discountPercent(invoice: InvoiceDetail): number {
  if (invoice.discountType === 'PERCENT') return invoice.discountValue;
  if (invoice.subtotal <= 0) return 0;
  return Math.round((invoice.discountAmount / invoice.subtotal) * 10000) / 100;
}

export interface InvoicePrintDocumentProps {
  invoice: InvoiceDetail;
  /**
   * The clinic to print in the letterhead. Omitted: the identity stamped on the invoice at issue
   * time when the payload carries one, else the signed-in clinic's live branding. Pass `null`
   * when there is no signed-in clinic to fall back to (the public portal).
   */
  branding?: Branding | null;
}

/**
 * Printed invoice, formatted to match the e-invoice procedure's Anusuchi-6 layout: a "Tax
 * Invoice" (VAT-registered lab, tax > 0), an "Abbreviated Tax Invoice" (VAT-registered, no tax
 * on this bill), or a plain "Invoice" (no PAN on file — not VAT-registered) — seller/buyer
 * details, payment method, line items, discount/taxable/VAT breakdown, amount in words, and an
 * authorized-signature line. A reprint (printCount > 1) is watermarked "COPY OF ORIGINAL" per
 * दफा ६(च) of the procedure. A cancelled bill stays printable per दफा ६(ज) — it is instead
 * watermarked "CANCELLED" and carries a cancellation-details block (who, when, why) so the
 * printed copy can never be mistaken for a live, payable invoice.
 *
 * <p>The page itself — letterhead, title band, reference and purchaser blocks, totals, amount in
 * words and signature line — is the shared {@link TaxDocumentFrame}, so where the clinic's name
 * and PAN come from is settled once for every tax document. The seller fields Anusuchi-6 names
 * are still printed explicitly in the reference block regardless of the letterhead toggle: the
 * letterhead is decorative branding, not a substitute for the prescribed Seller's Name/PAN/Address.
 */
export function InvoicePrintDocument({ invoice, branding: brandingProp }: InvoicePrintDocumentProps) {
  const t = useT();
  const isVatRegistered = !!invoice.labPan;
  const isCancelled = invoice.status === 'CANCELLED';
  const title = !isVatRegistered ? t('Invoice') : invoice.taxAmount > 0 ? t('Tax Invoice') : t('Abbreviated Tax Invoice');
  const isReprint = invoice.printCount > 1;
  const paymentMethod = anusuchi6PaymentMethod(invoice, t);

  // A signed/issued document prints the clinic as it was at issue time when the payload has it;
  // `undefined` lets the frame read the signed-in clinic's live branding instead.
  const branding = brandingProp !== undefined ? brandingProp : (brandingFromInvoice(invoice) ?? undefined);

  const meta: TaxDocumentMeta[] = [
    { label: t('Bill Number'), value: invoice.invoiceNumber ?? '—' },
    {
      label: invoice.sourceModule === 'DERMATOLOGY' || invoice.sourceModule === 'DENTAL' ? t('Ref No.') : t('Order No.'),
      value: invoice.orderNumber ?? '—',
    },
    {
      label: t('Transactions Date'),
      value: `${dt(invoice.transactionDate)}${invoice.transactionDateBs ? ` (${invoice.transactionDateBs} BS)` : ''}`,
    },
    {
      label: t('Invoice Issue Date'),
      value: `${dt(invoice.issuedAt)}${invoice.issuedAtBs ? ` (${invoice.issuedAtBs} BS)` : ''}`,
    },
    { label: t("Seller's Name"), value: invoice.labName ?? '—' },
    { label: t("Seller's PAN"), value: invoice.labPan ?? '—' },
    { label: t("Seller's Address"), value: invoice.labAddress ?? '—' },
    { label: t('Patient MRN'), value: invoice.patientMrn },
    { label: t('Method of payment'), value: paymentMethod },
  ];

  const lineDiscountTotal =
    Math.round(invoice.items.reduce((sum, it) => sum + it.lineDiscount, 0) * 100) / 100;
  const grossTotal =
    Math.round(invoice.items.reduce((sum, it) => sum + it.unitPrice * it.quantity, 0) * 100) / 100;
  const combinedDiscount = Math.round((lineDiscountTotal + invoice.discountAmount) * 100) / 100;
  const effectiveDiscountPct =
    lineDiscountTotal > 0 && grossTotal > 0
      ? Math.round((combinedDiscount / grossTotal) * 10000) / 100
      : discountPercent(invoice);

  const totals: TaxDocumentTotal[] = [];
  if (lineDiscountTotal > 0) {
    totals.push({
      label: invoice.billToClientId != null ? t('Contract / Gross Amount') : t('Gross Amount'),
      value: formatMoney(grossTotal),
    });
    totals.push({
      label: t('Discount ({pct}%)', { pct: effectiveDiscountPct }),
      value: `− ${formatMoney(combinedDiscount)}`,
    });
  } else if (invoice.discountAmount > 0) {
    // Anusuchi-6's column header is literally "Discount %" — a rate, not a raw rupee figure — so
    // this shows the percentage; the actual rupee amount is still implied by Subtotal minus
    // Taxable Amount for anyone reconciling the two.
    totals.push({ label: t('Discount %'), value: `${discountPercent(invoice)}%` });
  }
  totals.push({ label: t('Taxable Amount'), value: formatMoney(invoice.taxableAmount) });
  if (isVatRegistered && invoice.taxAmount > 0) {
    totals.push({ label: t('VAT ({rate}%)', { rate: invoice.taxRate }), value: formatMoney(invoice.taxAmount) });
  }
  totals.push({ label: t('Total'), value: formatMoney(invoice.totalAmount), emphasis: true });
  const isB2bDiscountedBill = invoice.billToClientId != null && (invoice.b2bDiscountAmount ?? 0) > 0;
  if (!isCancelled) {
    if (isB2bDiscountedBill) {
      totals.push({
        label: t('Billed To'),
        value: invoice.billToClientName ?? t('Partner Clinic'),
      });
    } else {
      totals.push({ label: t('Amount Paid'), value: formatMoney(invoice.amountPaid) });
      if (invoice.amountRefunded > 0) {
        totals.push({ label: t('Refunded'), value: `− ${formatMoney(invoice.amountRefunded)}` });
      }
      totals.push({
        label: t('Balance Due'),
        value: (
          <span className={invoice.balance > 0 ? 'font-bold text-amber-800' : 'font-bold text-gray-700'}>
            {formatMoney(invoice.balance)}
          </span>
        ),
      });
    }
  }

  return (
    <TaxDocumentFrame
      title={title}
      subtitle={
        isCancelled
          ? t('CANCELLED')
          : isReprint
            ? t('Copy of Original ({count})', { count: invoice.printCount })
            : undefined
      }
      watermark={isCancelled ? t('Cancelled') : isReprint ? t('Copy of Original') : undefined}
      branding={branding}
      preprinted={!invoice.printLetterhead}
      meta={meta}
      buyer={{
        name: invoice.patientName,
        pan: invoice.buyerPan,
        address: invoice.patientAddress,
        phone: invoice.patientPhone,
      }}
      totals={totals}
      amountInWords={amountInWordsNpr(invoice.totalAmount)}
      signatures={[t('Authorized Signature')]}
    >
      {isCancelled && (
        <div className="mb-3 border border-red-600 p-2 text-sm">
          <p className="font-bold text-red-600">{t('This bill has been cancelled and is no longer valid.')}</p>
          <p>
            <span className="font-semibold">{t('Cancelled on')}: </span>
            {dt(invoice.cancelledAt)}
            {invoice.cancelledBy && (
              <>
                {' · '}
                <span className="font-semibold">{t('By')}: </span>
                {invoice.cancelledBy}
              </>
            )}
          </p>
          {invoice.cancelReason && (
            <p>
              <span className="font-semibold">{t('Reason')}: </span>
              {invoice.cancelReason}
            </p>
          )}
        </div>
      )}

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-[hsl(var(--brand-700))] text-white">
            <th className="rounded-l py-1.5 pl-2 text-left">{t('S.No.')}</th>
            {/* Anusuchi-5's table always carries an H.S. Code column — filled in only when the
                line item is an imported good per its customs declaration. A lab test is a
                service, never an imported good, so the column stays blank, but the column
                itself is still part of the prescribed layout and must be present. */}
            <th className="py-1.5 text-left">{t('H.S. Code')}</th>
            <th className="py-1.5 text-left">{t('Details')}</th>
            <th className="py-1.5 text-center">{t('Qty')}</th>
            <th className="py-1.5 text-right">{t('Per Unit Amount')}</th>
            {lineDiscountTotal > 0 && <th className="py-1.5 text-right">{t('Disc.')}</th>}
            <th className="rounded-r py-1.5 pr-2 text-right">{t('Total Amount')}</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item, i) => (
            <tr key={item.id} className="border-b border-gray-200 even:bg-gray-50/70">
              <td className="py-1.5 pl-2">{i + 1}</td>
              <td className="py-1.5">—</td>
              <td className="py-1.5">
                {item.testName} <span className="text-xs text-gray-500">({item.testCode})</span>
              </td>
              <td className="py-1.5 text-center">{item.quantity}</td>
              <td className="py-1.5 text-right">{formatMoney(item.unitPrice)}</td>
              {lineDiscountTotal > 0 && (
                <td className="py-1.5 text-right">
                  {item.lineDiscount > 0 ? `− ${formatMoney(item.lineDiscount)}` : '—'}
                </td>
              )}
              <td className="py-1.5 pr-2 text-right">{formatMoney(item.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TaxDocumentFrame>
  );
}
