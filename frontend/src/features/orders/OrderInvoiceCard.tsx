import { useState } from 'react';
import { CreditCard, Printer, Receipt, Zap } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Alert } from '@/components/ui/Alert';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { LoadingState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { LinkFrom } from '@/lib/navigation';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { invoicesApi } from '@/features/billing/api';
import { CompactReceiptPrintDocument } from '@/features/billing/CompactReceiptPrintDocument';
import {
  INVOICE_STATUS_TONE,
  PAYMENT_STATUS_TONE,
  type InvoiceStatus,
  type PaymentMethod,
  type PaymentStatus,
} from '@/features/billing/types';
import { useT } from '@/i18n';

const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  DRAFT: 'Draft',
  ISSUED: 'Issued',
  CANCELLED: 'Cancelled',
};
const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  UNPAID: 'Unpaid',
  PARTIAL: 'Partial',
  PAID: 'Paid',
  OVERPAID: 'Overpaid',
};

export function OrderInvoiceCard({
  orderId,
  refreshKey,
  onPaid,
}: {
  orderId: number;
  refreshKey?: number;
  onPaid?: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.INVOICE_WRITE);

  const [payOpen, setPayOpen] = useState(false);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('CASH');
  const [payAmount, setPayAmount] = useState('');
  const [payRef, setPayRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [printingReceipt, setPrintingReceipt] = useState(false);

  const invoice = useQuery(
    () =>
      invoicesApi
        .getByOrder(orderId)
        .catch((e) => (e instanceof ApiError && e.status === 404 ? null : Promise.reject(e))),
    [orderId, refreshKey],
  );

  const openQuickPay = async () => {
    setPayError(null);
    setPayMethod('CASH');
    setPayRef('');
    if (invoice.data) {
      setPayAmount(String(invoice.data.balance > 0 ? invoice.data.balance : invoice.data.totalAmount));
      setPayOpen(true);
      return;
    }
    // Create draft invoice first so user sees exact server-computed balance before paying
    setBusy(true);
    try {
      const created = await invoicesApi.create(orderId);
      await invoice.refetch();
      setPayAmount(String(created.totalAmount));
      setPayOpen(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to create invoice'));
    } finally {
      setBusy(false);
    }
  };

  const submitQuickPay = async () => {
    setBusy(true);
    setPayError(null);
    try {
      let current = invoice.data;
      if (!current) {
        current = await invoicesApi.create(orderId);
      }
      if (current.status === 'DRAFT') {
        current = await invoicesApi.issue(current.id);
      }
      const amt = Number(payAmount);
      if (Number.isFinite(amt) && amt > 0) {
        await invoicesApi.recordPayment(current.id, {
          amount: amt,
          method: payMethod,
          reference: payRef.trim() || undefined,
          note: 'Quick payment from Lab Order',
        });
        toast.success(
          t('Payment of {amount} recorded on {bill}', {
            amount: formatMoney(amt),
            bill: current.invoiceNumber ?? t('invoice'),
          }),
        );
      } else {
        toast.success(t('Invoice {bill} issued', { bill: current.invoiceNumber ?? '' }));
      }
      setPayOpen(false);
      await invoice.refetch();
      onPaid?.();
    } catch (err) {
      setPayError(err instanceof ApiError ? err.message : t('Payment could not be recorded'));
    } finally {
      setBusy(false);
    }
  };

  const printReceipt = async () => {
    if (!invoice.data) return;
    setPrintingReceipt(true);
    try {
      if (invoice.data.status === 'ISSUED') {
        await invoicesApi.markPrinted(invoice.data.id).catch(() => undefined);
      }
      setTimeout(() => {
        window.print();
        setTimeout(() => setPrintingReceipt(false), 500);
      }, 250);
    } catch {
      setPrintingReceipt(false);
    }
  };

  const inv = invoice.data;
  const needsSettlement = inv && inv.status !== 'CANCELLED' && (inv.status === 'DRAFT' || inv.balance > 0);

  return (
    <>
      <Card>
        <CardHeader title={t('Invoice & Billing')} />
        {invoice.loading && !inv ? (
          <LoadingState />
        ) : inv ? (
          <CardBody className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-sm font-semibold">{inv.invoiceNumber ?? t('Draft')}</span>
              <span className="flex gap-1.5">
                <Badge tone={INVOICE_STATUS_TONE[inv.status]}>{t(INVOICE_STATUS_LABEL[inv.status])}</Badge>
                {inv.status === 'ISSUED' && (
                  <Badge tone={PAYMENT_STATUS_TONE[inv.paymentStatus]}>
                    {t(PAYMENT_STATUS_LABEL[inv.paymentStatus])}
                  </Badge>
                )}
              </span>
            </div>
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-muted">
                {t('Total')} <span className="font-medium text-foreground">{formatMoney(inv.totalAmount)}</span>
              </span>
              <span className="text-muted">
                {t('Due')}{' '}
                <span className={`font-semibold ${inv.balance > 0 ? 'text-warning' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {formatMoney(inv.balance)}
                </span>
              </span>
            </div>
            {needsSettlement && canWrite && (
              <Button className="w-full" onClick={openQuickPay} loading={busy}>
                <Zap className="h-4 w-4" aria-hidden />
                {inv.status === 'DRAFT' ? t('Quick Issue & Pay') : t('Collect Due ({due})', { due: formatMoney(inv.balance) })}
              </Button>
            )}
            <div className="flex gap-2">
              {inv.status === 'ISSUED' && (
                <Button variant="secondary" className="flex-1" onClick={printReceipt}>
                  <Printer className="h-4 w-4" aria-hidden />
                  {t('Receipt')}
                </Button>
              )}
              <LinkFrom to={`/app/invoices/${inv.id}`} className="flex-1">
                <Button variant={inv.status === 'ISSUED' ? 'ghost' : 'secondary'} className="w-full">
                  <Receipt className="h-4 w-4" aria-hidden />
                  {t('Full Invoice')}
                </Button>
              </LinkFrom>
            </div>
          </CardBody>
        ) : (
          <CardBody>
            {canWrite ? (
              <Button onClick={openQuickPay} loading={busy} className="w-full">
                <Zap className="h-4 w-4" aria-hidden />
                {t('Quick Issue & Collect Payment')}
              </Button>
            ) : (
              <p className="text-sm text-muted">{t('No invoice raised yet.')}</p>
            )}
          </CardBody>
        )}
      </Card>

      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title={inv?.status === 'ISSUED' ? t('Collect Balance Payment') : t('Issue Invoice & Collect Payment')}
        description={
          inv
            ? t('{bill} · Total {total} · Due {due}', {
                bill: inv.invoiceNumber ?? t('Draft Invoice'),
                total: formatMoney(inv.totalAmount),
                due: formatMoney(inv.balance > 0 ? inv.balance : inv.totalAmount),
              })
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setPayOpen(false)} disabled={busy}>
              {t('Cancel')}
            </Button>
            <Button onClick={submitQuickPay} loading={busy}>
              <CreditCard className="h-4 w-4" aria-hidden />
              {Number(payAmount) > 0
                ? t('Confirm & Receive {amt}', { amt: formatMoney(Number(payAmount)) })
                : t('Issue Without Payment')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {payError && <Alert tone="danger">{payError}</Alert>}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-muted">{t('Payment method')}</span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'CASH', label: t('Cash') },
                  { id: 'DIGITAL_WALLET', label: t('eSewa / Fonepay') },
                  { id: 'BANK_TRANSFER', label: t('Bank / IPS') },
                  { id: 'CARD', label: t('Card / POS') },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPayMethod(m.id)}
                  className={`rounded-md border px-2.5 py-2 text-xs font-semibold transition-colors ${
                    payMethod === m.id
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-surface text-foreground hover:bg-surface-muted/50'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
          <Input
            label={t('Amount received (NPR)')}
            type="number"
            min={0}
            step="any"
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
            hint={t('Set to 0 to issue as Unpaid / Due.')}
          />
          {payMethod !== 'CASH' && (
            <Input
              label={t('Reference / Transaction ID (optional)')}
              placeholder={t('e.g. Fonepay #98211')}
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
            />
          )}
        </div>
      </Modal>

      {printingReceipt && inv && (
        <PrintPortal>
          <CompactReceiptPrintDocument invoice={inv} />
        </PrintPortal>
      )}
    </>
  );
}
