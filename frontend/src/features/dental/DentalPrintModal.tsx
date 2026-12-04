import { useEffect, useState } from 'react';
import { CheckCircle2, PenTool, Printer } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { useToast } from '@/components/ui/toast';
import { useQuery } from '@/hooks/useQuery';
import { settingsApi } from '@/features/settings/api';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { SignaturePad } from '@/features/dermatology/SignaturePad';
import { dentalApi } from './api';
import { parseOdontogram, TOOTH_STATUS_META } from './OdontogramChart';
import type { DentalTreatment, DentalVisitDetail } from './types';

export interface DentalReceiptProps {
  open: boolean;
  onClose: () => void;
  refNumber: string;
  date: string;
  patientName: string;
  patientMrn?: string | null;
  providerName?: string | null;
  itemTitle: string;
  itemSubtitle?: string | null;
  feeAmount: number;
  discountAmount?: number;
  paidAmount: number;
  paymentStatus: string;
  paymentMethod?: string | null;
}

function ReceiptBody({
  clinicName,
  clinicAddress,
  clinicPhone,
  props,
}: {
  clinicName: string;
  clinicAddress?: string | null;
  clinicPhone?: string | null;
  props: DentalReceiptProps;
}) {
  const discount = props.discountAmount ?? 0;
  const net = Math.max(0, props.feeAmount - discount);
  const due = Math.max(0, net - props.paidAmount);

  return (
    <div className="mx-auto max-w-[400px] rounded-xl border border-slate-300 bg-white p-5 text-slate-900 shadow-sm print:max-w-none print:border-0 print:shadow-none">
      <div className="border-b-2 border-slate-900 pb-3 text-center">
        <p className="text-sm font-extrabold uppercase tracking-wide">{clinicName}</p>
        {clinicAddress && <p className="text-[11px] text-slate-600">{clinicAddress}</p>}
        {clinicPhone && <p className="text-[11px] text-slate-600">Tel: {clinicPhone}</p>}
        <p className="mt-1.5 inline-block rounded bg-slate-900 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-white">
          Dental & Oral Surgery Receipt
        </p>
      </div>

      <dl className="mt-3 space-y-1.5 border-b border-slate-200 pb-3 text-xs">
        <div className="flex justify-between gap-2">
          <dt className="text-slate-500">Ref #:</dt>
          <dd className="font-mono font-bold text-slate-900">{props.refNumber}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-slate-500">Date:</dt>
          <dd className="font-medium text-slate-800">{props.date}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-slate-500">Patient:</dt>
          <dd className="text-right font-bold text-slate-900">{props.patientName}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-slate-500">MRN:</dt>
          <dd className="font-medium text-slate-800">{props.patientMrn || 'WALK-IN'}</dd>
        </div>
        {props.providerName && (
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">Dental Surgeon:</dt>
            <dd className="text-right font-semibold text-slate-900">{props.providerName}</dd>
          </div>
        )}
      </dl>

      <div className="mt-3 border-b border-slate-200 pb-3">
        <div className="text-xs font-bold text-slate-900">{props.itemTitle}</div>
        {props.itemSubtitle && <div className="text-[11px] text-slate-600">{props.itemSubtitle}</div>}
      </div>

      <div className="mt-3 space-y-1 text-xs">
        <div className="flex justify-between">
          <span className="text-slate-500">Gross Fee</span>
          <span className="font-medium tabular-nums">{formatMoney(props.feeAmount)}</span>
        </div>
        {discount > 0 && (
          <div className="flex justify-between text-slate-600">
            <span>Discount</span>
            <span className="tabular-nums">- {formatMoney(discount)}</span>
          </div>
        )}
        <div className="flex justify-between font-bold text-slate-900">
          <span>Net Payable</span>
          <span className="tabular-nums">{formatMoney(net)}</span>
        </div>
        <div className="flex justify-between font-semibold text-emerald-700">
          <span>Paid ({props.paymentMethod || props.paymentStatus})</span>
          <span className="tabular-nums">{formatMoney(props.paidAmount)}</span>
        </div>
        {due > 0 && (
          <div className="flex justify-between font-bold text-rose-700">
            <span>Balance Due</span>
            <span className="tabular-nums">{formatMoney(due)}</span>
          </div>
        )}
      </div>

      <p className="mt-4 border-t border-slate-200 pt-2 text-center text-[10px] text-slate-500">
        {clinicName} · Dental & Oral Surgery Department
      </p>
    </div>
  );
}

export function DentalReceiptModal(props: DentalReceiptProps) {
  const { data: branding } = useQuery(() => settingsApi.getBranding().catch(() => null), []);
  const clinicName = branding?.name || 'Dental & Oral Surgery Clinic';

  if (!props.open) return null;

  return (
    <>
      <Modal
        open={props.open}
        onClose={props.onClose}
        title={`Dental Receipt · ${props.refNumber}`}
        size="md"
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="secondary" onClick={props.onClose}>Close</Button>
            <Button onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden />
              Print Receipt
            </Button>
          </div>
        }
      >
        <ReceiptBody clinicName={clinicName} props={props} />
      </Modal>
      <PrintPortal>
        <div className="p-4">
          <ReceiptBody clinicName={clinicName} props={props} />
        </div>
      </PrintPortal>
    </>
  );
}

export function DentalSummaryPrintModal({
  open,
  onClose,
  detail,
}: {
  open: boolean;
  onClose: () => void;
  detail: DentalVisitDetail;
}) {
  const { data: branding } = useQuery(() => settingsApi.getBranding().catch(() => null), []);
  const clinicName = branding?.name || 'Dental & Oral Surgery Center';
  const v = detail.visit;
  const teeth = Object.values(parseOdontogram(v.odontogramJson)).sort((a, b) => a.fdi.localeCompare(b.fdi));

  if (!open) return null;

  const Body = (
    <div className="mx-auto max-w-2xl space-y-4 rounded-xl border border-slate-300 bg-white p-6 text-slate-900 print:max-w-none print:border-0">
      <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3">
        <div>
          <h2 className="text-lg font-extrabold uppercase tracking-tight">{clinicName}</h2>
          <p className="text-xs font-semibold text-sky-700">Dental & Oral Surgery — Clinical Summary</p>
        </div>
        <div className="text-right text-xs">
          <div className="font-mono font-bold">{v.visitNumber}</div>
          <div className="text-slate-600">{v.visitDate}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
        <div><span className="text-slate-500">Patient:</span> <strong>{v.patientName}</strong></div>
        <div><span className="text-slate-500">MRN:</span> <strong>{v.patientMrn || 'WALK-IN'}</strong></div>
        <div><span className="text-slate-500">Dental Surgeon:</span> <strong>{v.doctorName}</strong></div>
        <div><span className="text-slate-500">Oral Hygiene / Occlusion:</span> <strong>{v.oralHygieneStatus || '—'} / {v.occlusionType || '—'}</strong></div>
      </div>

      {v.medicalAlerts && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-900">
          <strong>Medical Alerts:</strong> {v.medicalAlerts}
        </div>
      )}

      {teeth.length > 0 && (
        <div className="space-y-1 text-xs">
          <div className="font-bold uppercase tracking-wider text-slate-600">FDI Odontogram Findings</div>
          <div className="grid gap-1 sm:grid-cols-2">
            {teeth.map((t) => (
              <div key={t.fdi} className="rounded border border-slate-200 px-2.5 py-1">
                <strong>#{t.fdi}</strong> — {TOOTH_STATUS_META[t.status].label}
                {t.surfaces.length ? ` (${t.surfaces.join('')})` : ''}
                {t.notes ? `: ${t.notes}` : ''}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2 text-xs">
        {v.diagnosis && <div><span className="font-bold">Diagnosis:</span> {v.diagnosis}</div>}
        {v.treatmentPlan && <div><span className="font-bold">Treatment Plan:</span> {v.treatmentPlan}</div>}
        {v.homeCareAdvice && <div><span className="font-bold">Home Care Advice:</span> {v.homeCareAdvice}</div>}
        {v.followUpDate && <div><span className="font-bold">Follow-Up Date:</span> {v.followUpDate}</div>}
      </div>
    </div>
  );

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={`Dental Summary · ${v.visitNumber}`}
        size="xl"
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>Close</Button>
            <Button onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden />
              Print Dental Summary
            </Button>
          </div>
        }
      >
        {Body}
      </Modal>
      <PrintPortal>
        <div className="p-4">{Body}</div>
      </PrintPortal>
    </>
  );
}

export function DentalConsentPrintModal({
  treatment,
  onClose,
  onConsentSigned,
}: {
  treatment: DentalTreatment | null;
  onClose: () => void;
  onConsentSigned?: (updated: DentalTreatment) => void;
}) {
  const toast = useToast();
  const { data: branding } = useQuery(() => settingsApi.getBranding().catch(() => null), []);
  const clinicName = branding?.name || 'Dental & Oral Surgery Center';

  const [active, setActive] = useState<DentalTreatment | null>(treatment);
  const [signedBy, setSignedBy] = useState(treatment?.patientName ?? '');
  const [sigDataUrl, setSigDataUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setActive(treatment);
    setSignedBy(treatment?.patientName ?? '');
    setSigDataUrl(null);
  }, [treatment]);

  if (!active) return null;

  const handleSaveSignature = async () => {
    if (!sigDataUrl) return;
    setSaving(true);
    try {
      const updated = await dentalApi.treatments.signConsent(active.id, {
        signatureDataUrl: sigDataUrl,
        signedBy: signedBy.trim() || active.patientName,
      });
      setActive(updated);
      toast.success('Dental informed consent captured');
      onConsentSigned?.(updated);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save signature');
    } finally {
      setSaving(false);
    }
  };

  const ConsentBody = (
    <div className="mx-auto max-w-2xl space-y-4 rounded-xl border border-slate-300 bg-white p-6 text-slate-900 print:max-w-none print:border-0">
      <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3">
        <div>
          <h2 className="text-lg font-extrabold uppercase tracking-tight">{clinicName}</h2>
          <p className="text-xs font-semibold text-sky-700">Informed Consent — Dental, Oral Surgery & Implantology</p>
        </div>
        <div className="text-right text-xs">
          <div className="font-mono font-bold">{active.sessionNumber}</div>
          <div className="text-slate-600">{active.scheduledDate}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
        <div><span className="text-slate-500">Patient:</span> <strong>{active.patientName}</strong></div>
        <div><span className="text-slate-500">MRN:</span> <strong>{active.patientMrn || '—'}</strong></div>
        <div><span className="text-slate-500">Procedure:</span> <strong>{active.procedureName}</strong></div>
        <div><span className="text-slate-500">Tooth / Arch:</span> <strong>{active.toothNumbers || active.arch || 'Full Arch'}</strong></div>
      </div>

      <div className="space-y-1.5 text-xs leading-relaxed text-slate-800">
        <p className="font-bold uppercase tracking-wider text-slate-600">Clinical Disclosure & Consent</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>I understand the planned dental/oral surgical procedure, alternative options, and multi-visit requirements where applicable.</li>
          <li>Temporary post-operative swelling, mild bleeding, sensitivity, or jaw stiffness may occur; rare risks include nerve paresthesia, sinus communication, or implant non-integration.</li>
          <li>I confirm I have disclosed blood thinners, bisphosphonates, diabetes, hypertension, drug allergies, or pregnancy.</li>
        </ul>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-8 border-t border-slate-200 pt-6 text-xs">
        <div>
          <div className="flex h-16 items-end border-b border-slate-400 pb-1">
            {active.consentSignatureData && (
              <img src={active.consentSignatureData} alt="Patient signature" className="max-h-14 object-contain" />
            )}
          </div>
          <div className="mt-1 font-semibold text-slate-900">
            {active.consentSignedBy ? `Signed by: ${active.consentSignedBy}` : 'Patient / Guardian Signature'}
          </div>
          <div className="text-[10px] text-slate-500">
            {active.consentSignedAt ? `Digitally captured: ${new Date(active.consentSignedAt).toLocaleString()}` : `Date: ${active.scheduledDate}`}
          </div>
        </div>
        <div>
          <div className="h-16 border-b border-slate-400" />
          <div className="mt-1 font-semibold text-slate-900">Dental Surgeon Signature</div>
          <div className="text-[10px] text-slate-500">{active.performedBy || 'Verified Clinician'}</div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <Modal
        open={true}
        onClose={onClose}
        title={`Dental Consent · ${active.sessionNumber}`}
        size="xl"
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>Close</Button>
            <Button onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden />
              Print Consent Form
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {ConsentBody}
          {!active.consentSignatureData && (
            <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-4 dark:border-sky-900/50 dark:bg-sky-950/20">
              <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-sky-700 dark:text-sky-300">
                <PenTool className="h-3.5 w-3.5" aria-hidden />
                Digital Touch-Signature Capture
              </div>
              <div className="mb-3 max-w-xs">
                <Input label="Signatory Name" value={signedBy} onChange={(e) => setSignedBy(e.target.value)} />
              </div>
              <SignaturePad onChange={setSigDataUrl} />
              <div className="mt-2 flex justify-end">
                <Button size="sm" onClick={handleSaveSignature} loading={saving} disabled={!sigDataUrl}>
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                  Save Digital Signature
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>
      <PrintPortal>
        <div className="p-4">{ConsentBody}</div>
      </PrintPortal>
    </>
  );
}
