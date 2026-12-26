import { useBranding } from '@/hooks/useBranding';
import type { Branding } from '@/features/settings/api';
import { cn } from '@/lib/cn';

/**
 * The signed-in clinic's branding, for printed documents. The same store the sidebar reads, so a
 * printout never asks the server again and a save on the Laboratory Settings page reaches the
 * next print at once. Public and portal pages have no signed-in user: they pass the branding from
 * their own API payload to {@link PrintLetterhead} via the `branding` prop instead.
 */
export function usePrintBranding(): { status: 'loading' | 'ready' | 'failed'; branding: Branding | null } {
  return useBranding();
}

/** Keeps a line its height when there is nothing to print in it. */
const NBSP = ' ';

export type PrintLetterheadVariant = 'full' | 'compact' | 'label';

export interface PrintLetterheadProps {
  /**
   * The clinic to print. Omitted: read from {@link usePrintBranding}. `null`: nothing is known
   * about the clinic (a failed load, or a public page whose payload carried none).
   */
  branding?: Branding | null;
  /** `full` is an A4 masthead; `compact` a smaller block for slips; `label` one line for thermal labels. */
  variant?: PrintLetterheadVariant;
  /** The document's own title band ("TAX INVOICE"), shown to the right of the clinic block. */
  documentTitle?: string;
  /** A line beneath the title: the invoice number, "Copy of Original", a report number. */
  documentSubtitle?: string;
  /**
   * The clinic prints on pre-printed letterhead stationery: the clinic block is left blank at the
   * same height so the printed paper's own masthead shows through, and only the title block prints.
   */
  preprinted?: boolean;
  className?: string;
}

/** The letterhead's lines of text, assembled once so every variant agrees on what is shown. */
function contactLines(branding: Branding): { address: string; contact: string } {
  const address = [branding.addressLine, branding.city].filter(Boolean).join(', ');
  const contact = [
    branding.phone ? `Tel: ${branding.phone}` : null,
    branding.email,
    branding.panNumber ? `PAN: ${branding.panNumber}` : null,
  ]
    .filter(Boolean)
    .join('  ·  ');
  return { address, contact };
}

/**
 * The clinic masthead every printed document starts with — logo, name, address, phone/email, PAN
 * and accreditation number — read from the signed-in clinic's settings, never typed into a
 * component. The fixed `--brand-*` ramp is used rather than the theme's `primary` token because
 * paper has no dark mode (see InvoicePrintDocument for the same reasoning).
 *
 * <p>While the branding is still loading the block keeps its height with a non-breaking space so
 * the page beneath does not jump; once a load has failed only what is known is printed and never
 * a stand-in such as "Hospital".
 */
export function PrintLetterhead({
  branding: brandingProp,
  variant = 'full',
  documentTitle,
  documentSubtitle,
  preprinted = false,
  className,
}: PrintLetterheadProps) {
  const fromStore = usePrintBranding();
  const branding = brandingProp !== undefined ? brandingProp : fromStore.branding;
  const loading = brandingProp === undefined && fromStore.status === 'loading';

  if (variant === 'label') {
    return (
      <p className={cn('truncate text-[11px] font-bold uppercase tracking-wide text-black', className)}>
        {preprinted ? NBSP : branding?.name || NBSP}
      </p>
    );
  }

  const compact = variant === 'compact';
  const lines = branding ? contactLines(branding) : null;

  return (
    <header
      className={cn(
        'flex border-b-2 border-[hsl(var(--brand-700))] text-black',
        compact
          ? 'flex-col gap-2.5 pb-2.5'
          : cn(
              'flex-col gap-2.5 pb-3 sm:flex-row sm:items-start sm:gap-4 print:flex-row print:items-start print:gap-4',
              documentTitle ? 'sm:justify-between print:justify-between' : 'sm:justify-start print:justify-start',
            ),
        className,
      )}
    >
      {/* The clinic block. Kept in the flow (not conditionally unmounted) in every state so the
          title band and everything below sit at the same place on the page whether the clinic
          prints its own letterhead, is still loading, or has nothing on file. */}
      <div
        className={cn(
          'flex min-w-0 items-center gap-3',
          compact ? 'w-full min-h-[2.5rem]' : 'flex-1 min-h-[3rem]',
        )}
        aria-hidden={preprinted || undefined}
      >
        {!preprinted && branding?.logoDataUri && (
          <img src={branding.logoDataUri} alt="" className={cn('shrink-0 object-contain', compact ? 'h-10 w-10' : 'h-12 w-12')} />
        )}
        {preprinted ? (
          <span className="invisible">{NBSP}</span>
        ) : loading ? (
          <div className="min-w-0">
            <p className={cn('font-bold leading-tight tracking-wide', compact ? 'text-sm' : 'text-base')}>{NBSP}</p>
            <p className="text-xs">{NBSP}</p>
          </div>
        ) : branding ? (
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                'font-bold uppercase leading-tight tracking-wide text-[hsl(var(--brand-900))] break-words',
                compact ? 'text-[13px]' : 'text-base',
              )}
            >
              {branding.name}
            </p>
            {lines?.address && <p className="mt-0.5 text-[11px] leading-snug text-gray-600 break-words sm:text-xs">{lines.address}</p>}
            {lines?.contact && <p className="text-[11px] leading-snug text-gray-600 break-words sm:text-xs">{lines.contact}</p>}
            {!compact && branding.accreditationNumber && (
              <p className="text-[11px] leading-snug text-gray-600 break-words sm:text-xs">
                Accreditation No: {branding.accreditationNumber}
              </p>
            )}
          </div>
        ) : (
          /* Nothing known about the clinic: an honest blank, never a placeholder name. */
          <span className="invisible">{NBSP}</span>
        )}
      </div>

      {documentTitle && (
        <div
          className={cn(
            compact
              ? 'w-full text-center'
              : 'w-full text-left sm:w-auto sm:max-w-[50%] sm:shrink-0 sm:text-right print:w-auto print:max-w-[50%] print:shrink-0 print:text-right',
          )}
        >
          <p
            className={cn(
              'rounded bg-[hsl(var(--brand-700))] px-2.5 py-1 font-bold uppercase tracking-wide text-white break-words',
              compact
                ? 'block w-full text-[11px] tracking-wider'
                : 'inline-block max-w-full text-xs sm:text-sm sm:whitespace-nowrap print:text-sm print:whitespace-nowrap',
            )}
          >
            {documentTitle}
          </p>
          {documentSubtitle && (
            <p className="mt-1 break-words text-[11px] leading-snug text-gray-600">{documentSubtitle}</p>
          )}
        </div>
      )}
    </header>
  );
}
