import { formatMoney } from '@/lib/money';
import { useT } from '@/i18n';
import type { OrderPricing } from './types';

function Row({
  label,
  value,
  strong,
  isDiscount,
}: {
  label: string;
  value: string;
  strong?: boolean;
  isDiscount?: boolean;
}) {
  return (
    <div
      className={`flex justify-between py-1 text-sm ${
        strong
          ? 'font-semibold text-foreground text-base pt-2'
          : isDiscount
          ? 'text-success font-medium'
          : 'text-muted'
      }`}
    >
      <span>{label}</span>
      <span className={`tabular-nums font-mono ${strong ? 'text-primary font-bold text-lg' : isDiscount ? 'text-success' : 'text-foreground'}`}>
        {value}
      </span>
    </div>
  );
}

export function PricingSummary({ pricing }: { pricing: OrderPricing }) {
  const t = useT();
  const discountLabel =
    pricing.discountType === 'PERCENT'
      ? t('Discount ({percent}%)', { percent: pricing.discountValue })
      : t('Discount');

  const b2bDiscount = pricing.b2bDiscountAmount ?? 0;
  const netLedger =
    pricing.netLedgerAmount ?? Math.max(0, Math.round((pricing.totalAmount - b2bDiscount) * 100) / 100);

  return (
    <div className="rounded-md border border-border bg-surface-muted/50 p-4 space-y-0.5">
      <Row label={t('Subtotal')} value={formatMoney(pricing.subtotal)} />
      {pricing.discountAmount > 0 && (
        <Row
          label={discountLabel}
          value={`− ${formatMoney(pricing.discountAmount)}`}
          isDiscount
        />
      )}
      {pricing.taxRate > 0 && (
        <>
          <Row label={t('Taxable amount')} value={formatMoney(pricing.taxableAmount)} />
          <Row label={t('Tax ({rate}%)', { rate: pricing.taxRate })} value={formatMoney(pricing.taxAmount)} />
        </>
      )}
      <div className="my-1.5 border-t border-border" />
      <Row label={t('Total payable')} value={formatMoney(pricing.totalAmount)} strong />
      {pricing.discountAmount > 0 && (
        <p className="text-right text-xs text-success font-medium pt-1">
          {t('Saved {amount}', { amount: formatMoney(pricing.discountAmount) })}
        </p>
      )}
      {b2bDiscount > 0 && (
        <div className="mt-2.5 rounded-md border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs space-y-1 dark:border-emerald-800/50 dark:bg-emerald-950/30">
          <div className="flex justify-between text-emerald-800 dark:text-emerald-300">
            <span>{t('B2B client discount')}</span>
            <span className="font-mono font-medium">− {formatMoney(b2bDiscount)}</span>
          </div>
          <div className="flex justify-between font-semibold text-emerald-900 dark:text-emerald-200 border-t border-emerald-200/70 pt-1 dark:border-emerald-800/50">
            <span>{t('Client ledger charge')}</span>
            <span className="font-mono">{formatMoney(netLedger)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
