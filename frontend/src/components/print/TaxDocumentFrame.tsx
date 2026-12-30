import type { ReactNode } from 'react';
import type { Branding } from '@/features/settings/api';
import { cn } from '@/lib/cn';
import { PrintLetterhead } from './PrintLetterhead';

export interface TaxDocumentMeta {
  label: string;
  value: ReactNode;
}

export interface TaxDocumentBuyer {
  name: string;
  pan?: string | null;
  address?: string | null;
  phone?: string | null;
}

export interface TaxDocumentTotal {
  label: string;
  value: ReactNode;
  /** The grand total: drawn with the heavy rule and the brand tint the existing invoices use. */
  emphasis?: boolean;
}

export interface TaxDocumentFrameProps {
  /** The title band — "TAX INVOICE", "ABBREVIATED TAX INVOICE", "FINAL IPD BILL". */
  title: string;
  /** Under the title: "Copy of Original (2)", "CANCELLED", the bill number. */
  subtitle?: string;
  /** Reference lines: bill number, BS and AD dates, payment method, copy label ("Customer copy"). */
  meta: TaxDocumentMeta[];
  /** The purchaser block Anusuchi-5/6 requires. Omitted for documents with no named buyer. */
  buyer?: TaxDocumentBuyer;
  /** The line table — the one part every module lays out differently. */
  children: ReactNode;
  /** Discount, taxable amount, VAT, total, paid, balance — in print order. */
  totals: TaxDocumentTotal[];
  amountInWords?: string;
  footerNote?: ReactNode;
  /** One signature line per name, laid out side by side across the foot of the page. */
  signatures?: string[];
  /** Forwarded to {@link PrintLetterhead}; omit to print the signed-in clinic. */
  branding?: Branding | null;
  preprinted?: boolean;
  /** A big diagonal word across the page — "CANCELLED", "COPY OF ORIGINAL". */
  watermark?: string;
  className?: string;
}

/**
 * The page a Nepal tax document is printed on: the clinic letterhead, the title band, the
 * reference and purchaser blocks the IRD's Anusuchi-5/6 formats prescribe, the module's own line
 * table, then totals, amount in words, a footer note and signature lines. Billing, IPD and
 * pharmacy each put their own table in `children` and their own breakdown in `totals`; what the
 * three must agree on — where the clinic's name and PAN come from, and that no document prints a
 * placeholder clinic — is settled here once.
 *
 * <p>Colours are the fixed `--brand-*` ramp and plain greys, never theme tokens: paper has no
 * dark mode.
 */
export function TaxDocumentFrame({
  title,
  subtitle,
  meta,
  buyer,
  children,
  totals,
  amountInWords,
  footerNote,
  signatures,
  branding,
  preprinted,
  watermark,
  className,
}: TaxDocumentFrameProps) {
  return (
    <div
      style={{ colorScheme: 'light', backgroundColor: '#ffffff', color: '#000000' }}
      className={cn('relative bg-white text-black', className)}
    >
      <div className="h-2 bg-[hsl(var(--brand-600))]" aria-hidden />
      <div className="p-6">
        {watermark && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden" aria-hidden>
            <span className="rotate-[-30deg] select-none text-6xl font-bold uppercase tracking-widest text-black/10">
              {watermark}
            </span>
          </div>
        )}

        <PrintLetterhead
          branding={branding}
          preprinted={preprinted}
          documentTitle={title}
          documentSubtitle={subtitle}
          className="mb-3"
        />

        {(meta.length > 0 || buyer) && (
          <div className="mb-3 space-y-2 bg-gray-50 p-2.5 text-sm">
            {meta.length > 0 && (
              <dl className={cn('grid grid-cols-2 gap-x-6 gap-y-0.5', buyer && 'border-b border-gray-200 pb-2')}>
                {meta.map((m) => (
                  <div key={m.label} className="min-w-0 truncate">
                    <dt className="inline font-semibold text-gray-700">{m.label}: </dt>
                    <dd className="inline">{m.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {buyer && (
              <div>
                <p className="mb-0.5 text-[10px] font-bold uppercase tracking-wide text-[hsl(var(--brand-700))]">Purchaser</p>
                <div className="grid grid-cols-2 gap-x-6 gap-y-0.5">
                  <div>
                    <span className="font-semibold text-gray-700">Purchaser&apos;s Name: </span>
                    {buyer.name}
                  </div>
                  <div className="truncate">
                    <span className="font-semibold text-gray-700">Purchaser&apos;s PAN: </span>
                    {buyer.pan || '—'}
                  </div>
                  <div>
                    <span className="font-semibold text-gray-700">Address: </span>
                    {buyer.address || '—'}
                  </div>
                  <div>
                    <span className="font-semibold text-gray-700">Phone: </span>
                    {buyer.phone || '—'}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="mb-3">{children}</div>

        {totals.length > 0 && (
          <table className="mb-3 w-full border-collapse text-sm">
            <tbody>
              {totals.map((row) => (
                <tr
                  key={row.label}
                  className={cn(row.emphasis && 'border-t-2 border-[hsl(var(--brand-700))] bg-[hsl(var(--brand-50))]')}
                >
                  <td
                    className={cn(
                      'py-1 text-right font-medium text-gray-700',
                      row.emphasis && 'py-1.5 text-base font-bold text-[hsl(var(--brand-900))]',
                    )}
                  >
                    {row.label}
                  </td>
                  <td
                    className={cn(
                      'w-40 py-1 pr-2 text-right',
                      row.emphasis && 'py-1.5 text-base font-bold text-[hsl(var(--brand-900))]',
                    )}
                  >
                    {row.value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {amountInWords && (
          <p className="mb-6 rounded border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm italic text-gray-700">
            In words: {amountInWords}
          </p>
        )}

        {footerNote && <div className="mb-4 text-xs text-gray-700">{footerNote}</div>}

        {signatures && signatures.length > 0 && (
          <div className="mt-8 flex justify-end gap-6">
            {signatures.map((name) => (
              <div key={name} className="w-56 border-t border-black pt-1 text-center text-sm">
                {name}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
