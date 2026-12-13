import type { InvoiceDetail } from './types';

type Settled = Pick<InvoiceDetail, 'amountPaid' | 'amountRefunded'>;

/**
 * What the lab is still holding on an invoice.
 *
 * `amountPaid` only ever grows: a refund does not reduce it, it raises `amountRefunded` to offset
 * it. So any screen asking "has this bill been settled?" has to subtract, and a screen that reads
 * `amountPaid` alone will believe money is still held long after every rupee went back.
 *
 * That is not hypothetical. The Cancel button gated on the raw figure and so vanished for good
 * after the first payment, even on a fully refunded bill — which mattered because cancelling is
 * what reverses revenue and output VAT and opens the IRD credit note, while a refund on its own
 * reverses only the payment. The server's `Invoice.netPaid()` has always done this subtraction
 * and carries a comment explaining why; this is the same rule, stated once for the client.
 *
 * Can go negative if more was refunded than taken, so compare with `<= 0`, not `=== 0`.
 */
export function netPaid(inv: Settled): number {
  return inv.amountPaid - inv.amountRefunded;
}
