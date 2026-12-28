import type { ReactNode } from 'react';
import { CheckCircle2, Clock, FileText, Printer, Receipt } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal, type ModalSize } from '@/components/ui/Modal';
import { PrintPortal } from '@/components/ui/PrintPortal';
import type { Branding } from '@/features/settings/api';
import { useT } from '@/i18n';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/money';
import { PrintLetterhead } from './PrintLetterhead';

/** One "Label: value" cell in the header grid or the sign-off foot. */
export interface PrintField {
  label: string;
  value: ReactNode;
}

/** A titled paragraph block in the body — chief complaint, findings, odontogram grid, home-care regimen. */
export interface PrintSection {
  key: string;
  title: string;
  content: ReactNode;
  /** `accent` draws the tinted call-out box used for take-home instructions. */
  tone?: 'default' | 'accent';
}

export interface SessionColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  align?: 'left' | 'right';
}

/** The procedure / treatment sessions table — each department picks its own columns. */
export interface SessionsTable<T> {
  title: string;
  columns: SessionColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
}

export interface PrescriptionLine {
  id: string | number;
  number: string;
  summary: ReactNode;
}

export interface PrescriptionBlock {
  title: string;
  items: PrescriptionLine[];
}

/** A clinical photo entry. Only metadata prints — the image bytes sit behind an authenticated URL. */
export interface PhotoLine {
  id: string | number;
  phase: string;
  bodyArea?: string | null;
  caption?: string | null;
  takenDate: string;
}

export interface PhotoBlock {
  title: string;
  items: PhotoLine[];
}

export interface ConsentSignature {
  dataUrl: string | null;
  signedBy: string | null;
  signedAt: string | null;
}

export interface ConsentBlock {
  heading: string;
  clauses: string[];
  signature: ConsentSignature;
  /** Printed under an unsigned patient line so the paper copy can be dated by hand. */
  fallbackDate: string;
  /** The clinician's line — "Dental Surgeon Signature". */
  counterSignLabel: string;
  counterSignName: string;
}

/** The summary's foot: an optional field on the left (next follow-up) and the clinician's line on the right. */
export interface SignOffBlock {
  left?: PrintField;
  signName: string;
  signSubtitle?: string;
}

export interface ProcedureVisitPrintModalProps<TSession> {
  open: boolean;
  onClose: () => void;
  /** The dialog's title bar — "Clinical Summary · DV-0012". */
  modalTitle: string;
  /** The print button's label. */
  printLabel: string;
  /** The title band on the paper — "CLINICAL SUMMARY", "INFORMED CONSENT". */
  documentTitle: string;
  /** A line under the letterhead naming the department. */
  departmentLine?: string;
  refNumber: string;
  date: string;
  headerFields: PrintField[];
  /** A warning band under the header — medical alerts, allergies. */
  alert?: ReactNode;
  sections?: PrintSection[];
  sessions?: SessionsTable<TSession>;
  prescriptions?: PrescriptionBlock;
  photos?: PhotoBlock;
  consent?: ConsentBlock;
  signOff?: SignOffBlock;
  /**
   * Screen-only content shown beneath the document inside the dialog and never printed — the
   * signature capture pad, for instance.
   */
  children?: ReactNode;
  /** Forwarded to {@link PrintLetterhead}; omit to print the signed-in clinic. */
  branding?: Branding | null;
  size?: ModalSize;
}

function SectionTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('text-[10px] font-bold uppercase tracking-wider text-gray-500', className)}>{children}</div>;
}

function ProcedureVisitDocument<TSession>({
  documentTitle,
  departmentLine,
  refNumber,
  date,
  headerFields,
  alert,
  sections,
  sessions,
  prescriptions,
  photos,
  consent,
  signOff,
  branding,
}: Omit<ProcedureVisitPrintModalProps<TSession>, 'open' | 'onClose' | 'modalTitle' | 'printLabel' | 'children' | 'size'>) {
  const t = useT();
  return (
    <div className="mx-auto max-w-2xl space-y-4 rounded-xl border border-slate-200/90 bg-white p-6 sm:p-7 text-black shadow-sm ring-1 ring-black/[0.04] print:max-w-none print:rounded-none print:border-0 print:shadow-none print:ring-0">
      <PrintLetterhead branding={branding} documentTitle={documentTitle} documentSubtitle={`${refNumber} · ${date}`} />
      {departmentLine && (
        <p className="-mt-2 text-xs font-semibold text-[hsl(var(--brand-700))]">{departmentLine}</p>
      )}

      {headerFields.length > 0 && (
        <dl className="grid grid-cols-2 gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs">
          {headerFields.map((f) => (
            <div key={f.label} className="min-w-0">
              <dt className="inline text-gray-500">{f.label}: </dt>
              <dd className="inline font-bold text-black">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {alert && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-900">{alert}</div>
      )}

      {sections && sections.length > 0 && (
        <div className="space-y-2.5 text-xs">
          {sections.map((s) =>
            s.tone === 'accent' ? (
              <div key={s.key} className="rounded-lg border border-[hsl(var(--brand-300))] bg-[hsl(var(--brand-50))] p-3">
                <SectionTitle className="text-[hsl(var(--brand-900))]">{s.title}</SectionTitle>
                <div className="mt-1 text-black">{s.content}</div>
              </div>
            ) : (
              <div key={s.key}>
                <SectionTitle>{s.title}</SectionTitle>
                <div className="mt-0.5 text-black">{s.content}</div>
              </div>
            ),
          )}
        </div>
      )}

      {sessions && sessions.rows.length > 0 && (
        <div className="text-xs">
          <SectionTitle>{sessions.title}</SectionTitle>
          <table className="mt-1 w-full border-collapse">
            <thead>
              <tr className="border-b border-gray-300 text-left text-[10px] uppercase tracking-wide text-gray-500">
                {sessions.columns.map((c) => (
                  <th key={c.key} className={cn('py-1 pr-2 font-semibold', c.align === 'right' && 'text-right')}>
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sessions.rows.map((row) => (
                <tr key={sessions.rowKey(row)} className="border-b border-gray-100 align-top">
                  {sessions.columns.map((c) => (
                    <td key={c.key} className={cn('py-1 pr-2', c.align === 'right' && 'text-right tabular-nums')}>
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {prescriptions && prescriptions.items.length > 0 && (
        <div className="text-xs">
          <SectionTitle>{prescriptions.title}</SectionTitle>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-gray-800">
            {prescriptions.items.map((rx) => (
              <li key={rx.id}>
                <span className="font-mono font-semibold">{rx.number}</span>: {rx.summary}
              </li>
            ))}
          </ul>
        </div>
      )}

      {photos && photos.items.length > 0 && (
        <div className="text-xs">
          <SectionTitle>{photos.title}</SectionTitle>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-gray-800">
            {photos.items.map((p) => (
              <li key={p.id}>
                <span className="font-semibold">{p.phase}</span>
                {p.bodyArea ? ` · ${p.bodyArea}` : ''}
                {p.caption ? ` — ${p.caption}` : ''} <span className="text-gray-500">({p.takenDate})</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {consent && (
        <>
          <div className="space-y-2 text-xs leading-relaxed text-gray-800">
            <p className="font-bold uppercase tracking-wider text-gray-600">{consent.heading}</p>
            <ul className="list-disc space-y-1 pl-5">
              {consent.clauses.map((clause) => (
                <li key={clause}>{clause}</li>
              ))}
            </ul>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-8 border-t border-gray-200 pt-6 text-xs">
            <div>
              <div className="flex h-16 items-end border-b border-gray-400 pb-1">
                {consent.signature.dataUrl && (
                  <img src={consent.signature.dataUrl} alt={t('Patient digital signature')} className="max-h-14 object-contain" />
                )}
              </div>
              <div className="mt-1 font-semibold text-black">
                {consent.signature.signedBy
                  ? t('Signed by: {name}', { name: consent.signature.signedBy })
                  : t('Patient / Guardian Signature')}
              </div>
              <div className="text-[10px] text-gray-500">
                {consent.signature.signedAt
                  ? t('Digitally captured: {when}', { when: new Date(consent.signature.signedAt).toLocaleString() })
                  : t('Date: {date}', { date: consent.fallbackDate })}
              </div>
            </div>
            <div>
              <div className="h-16 border-b border-gray-400" />
              <div className="mt-1 font-semibold text-black">{consent.counterSignLabel}</div>
              <div className="text-[10px] text-gray-500">{consent.counterSignName}</div>
            </div>
          </div>
        </>
      )}

      {signOff && (
        <div className="mt-6 flex items-end justify-between border-t border-gray-200 pt-4 text-xs">
          <div>
            {signOff.left && (
              <>
                <span className="text-gray-500">{signOff.left.label}:</span>{' '}
                <strong className="text-black">{signOff.left.value}</strong>
              </>
            )}
          </div>
          <div className="text-right">
            <div className="ml-auto h-8 w-44 border-b border-gray-400" />
            <div className="mt-1 font-semibold text-black">{signOff.signName}</div>
            {signOff.signSubtitle && <div className="text-[10px] text-gray-500">{signOff.signSubtitle}</div>}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * The dialog a procedure-based department (dermatology, dental) prints its visit paperwork from:
 * a clinical summary, a session log, linked prescriptions, an informed-consent form with the
 * captured signature. The paper starts with {@link PrintLetterhead} — the signed-in clinic's own
 * name, address and PAN — so no department ever types a clinic name into a print component.
 *
 * <p>Everything department-specific arrives as typed props: which header fields to show, which
 * columns the sessions table has, the consent clauses, the photo log. The document is rendered
 * twice — once inside the dialog for preview and once in a {@link PrintPortal} so `window.print()`
 * sees it free of the dialog's scroll containers.
 */
export function ProcedureVisitPrintModal<TSession>(props: ProcedureVisitPrintModalProps<TSession>) {
  const t = useT();
  const { open, onClose, modalTitle, printLabel, children, size, ...document } = props;
  if (!open) return null;

  const hasSidePanel = Boolean(children);
  const resolvedSize: ModalSize = size ?? (hasSidePanel ? '2xl' : 'xl');

  const consentBadge = document.consent ? (
    document.consent.signature.dataUrl ? (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="h-3 w-3" aria-hidden />
        {t('Signed')}
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">
        <Clock className="h-3 w-3" aria-hidden />
        {t('Awaiting Signature')}
      </span>
    )
  ) : undefined;

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={modalTitle}
        description={document.departmentLine}
        icon={<FileText className="h-4 w-4" aria-hidden />}
        badge={consentBadge}
        size={resolvedSize}
        flush
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <span className="hidden text-xs text-muted-foreground sm:inline">
              {document.refNumber} · {document.date}
            </span>
            <div className="ml-auto flex items-center gap-2">
              <Button variant="secondary" onClick={onClose}>
                {t('Close')}
              </Button>
              <Button onClick={() => window.print()}>
                <Printer className="h-4 w-4" aria-hidden />
                {printLabel}
              </Button>
            </div>
          </div>
        }
      >
        {hasSidePanel ? (
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="bg-surface-muted/50 p-4 sm:p-6 dark:bg-black/25 lg:col-span-7 lg:max-h-[68vh] lg:overflow-y-auto">
              <ProcedureVisitDocument {...document} />
            </div>
            <div className="border-t border-border/70 bg-surface p-5 sm:p-6 lg:col-span-5 lg:border-l lg:border-t-0">
              {children}
            </div>
          </div>
        ) : (
          <div className="bg-surface-muted/50 p-4 sm:p-6 dark:bg-black/25">
            <ProcedureVisitDocument {...document} />
          </div>
        )}
      </Modal>
      <PrintPortal>
        <div className="p-4">
          <ProcedureVisitDocument {...document} />
        </div>
      </PrintPortal>
    </>
  );
}

export interface ProcedureReceiptModalProps {
  open: boolean;
  onClose: () => void;
  modalTitle: string;
  /** The title band — "Dental & Oral Surgery Receipt". */
  documentTitle: string;
  refNumber: string;
  date: string;
  patientName: string;
  patientMrn?: string | null;
  /** The label for the clinician line — "Dental Surgeon", "Clinician / Staff". */
  providerLabel: string;
  providerName?: string | null;
  itemTitle: string;
  itemSubtitle?: string | null;
  feeAmount: number;
  discountAmount?: number;
  paidAmount: number;
  paymentStatus: string;
  paymentMethod?: string | null;
  /** A closing line — the department's name, a thank-you. */
  footerLine?: string;
  branding?: Branding | null;
}

function ProcedureReceiptDocument(props: ProcedureReceiptModalProps) {
  const t = useT();
  const discount = props.discountAmount ?? 0;
  const net = Math.max(0, props.feeAmount - discount);
  const due = Math.max(0, net - props.paidAmount);

  return (
    <div className="mx-auto max-w-[400px] overflow-hidden rounded-xl border border-gray-300 bg-white p-4 sm:p-5 text-black shadow-sm print:max-w-none print:border-0 print:shadow-none">
      <PrintLetterhead branding={props.branding} variant="compact" documentTitle={props.documentTitle} />

      <dl className="mt-3 space-y-1.5 border-b border-gray-200 pb-3 text-xs">
        <div className="flex justify-between gap-2">
          <dt className="text-gray-500">{t('Ref #')}:</dt>
          <dd className="font-mono font-bold text-black">{props.refNumber}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-gray-500">{t('Date')}:</dt>
          <dd className="font-medium text-gray-800">{props.date}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-gray-500">{t('Patient')}:</dt>
          <dd className="text-right font-bold text-black">{props.patientName}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-gray-500">{t('MRN')}:</dt>
          <dd className="font-medium text-gray-800">{props.patientMrn || t('WALK-IN')}</dd>
        </div>
        {props.providerName && (
          <div className="flex justify-between gap-2">
            <dt className="text-gray-500">{props.providerLabel}:</dt>
            <dd className="text-right font-semibold text-black">{props.providerName}</dd>
          </div>
        )}
      </dl>

      <div className="mt-3 border-b border-gray-200 pb-3">
        <div className="text-xs font-bold text-black">{props.itemTitle}</div>
        {props.itemSubtitle && <div className="text-[11px] text-gray-600">{props.itemSubtitle}</div>}
      </div>

      <div className="mt-3 space-y-1 text-xs">
        <div className="flex justify-between">
          <span className="text-gray-500">{t('Gross Fee')}</span>
          <span className="font-medium tabular-nums">{formatMoney(props.feeAmount)}</span>
        </div>
        {discount > 0 && (
          <div className="flex justify-between text-gray-600">
            <span>{t('Discount')}</span>
            <span className="tabular-nums">- {formatMoney(discount)}</span>
          </div>
        )}
        <div className="flex justify-between font-bold text-black">
          <span>{t('Net Payable')}</span>
          <span className="tabular-nums">{formatMoney(net)}</span>
        </div>
        <div className="flex justify-between font-semibold text-emerald-700">
          <span>{t('Paid ({method})', { method: props.paymentMethod || props.paymentStatus })}</span>
          <span className="tabular-nums">{formatMoney(props.paidAmount)}</span>
        </div>
        {due > 0 && (
          <div className="flex justify-between font-bold text-rose-700">
            <span>{t('Balance Due')}</span>
            <span className="tabular-nums">{formatMoney(due)}</span>
          </div>
        )}
      </div>

      {props.footerLine && (
        <p className="mt-4 border-t border-gray-200 pt-2 text-center text-[10px] text-gray-500">{props.footerLine}</p>
      )}
    </div>
  );
}

/**
 * The slip a procedure department hands over after a payment at its own desk — fee, discount,
 * amount paid and balance for one visit or session. Not a tax invoice: those come from the shared
 * billing ledger and print through {@link TaxDocumentFrame}. The clinic block is the letterhead's.
 */
export function ProcedureReceiptModal(props: ProcedureReceiptModalProps) {
  const t = useT();
  if (!props.open) return null;

  return (
    <>
      <Modal
        open={props.open}
        onClose={props.onClose}
        title={props.modalTitle}
        icon={<Receipt className="h-4 w-4" aria-hidden />}
        size="md"
        flush
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="secondary" onClick={props.onClose}>
              {t('Close')}
            </Button>
            <Button onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden />
              {t('Print Receipt')}
            </Button>
          </div>
        }
      >
        <div className="bg-surface-muted/50 p-5 sm:p-6 dark:bg-black/25">
          <ProcedureReceiptDocument {...props} />
        </div>
      </Modal>
      <PrintPortal>
        <div className="p-4">
          <ProcedureReceiptDocument {...props} />
        </div>
      </PrintPortal>
    </>
  );
}
