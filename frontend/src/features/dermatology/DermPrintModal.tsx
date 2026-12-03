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
import { dermatologyApi } from './api';
import { SignaturePad } from './SignaturePad';
import type { DermSession, DermVisitDetail } from './types';

export interface DermReceiptProps {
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
  props: DermReceiptProps;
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
          Dermatology & Aesthetics Receipt
        </p>
      </div>

      <dl className="mt-3 space-y-1.5 border-b border-slate-200 pb-3 text-xs">
        <div className="flex justify-between gap-2">
          <dt className="text-slate-500">Receipt / Ref #:</dt>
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
            <dt className="text-slate-500">Clinician / Staff:</dt>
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
        Thank you for trusting {clinicName} · Dermatology & Laser Care
      </p>
    </div>
  );
}

export function DermReceiptModal(props: DermReceiptProps) {
  const { data: branding } = useQuery(() => settingsApi.getBranding().catch(() => null), []);
  const clinicName = branding?.name || 'Clinic & Dermatology Center';

  if (!props.open) return null;

  return (
    <>
      <Modal
        open={props.open}
        onClose={props.onClose}
        title={`Receipt · ${props.refNumber}`}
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

function SummaryPrintBody({
  clinicName,
  detail,
}: {
  clinicName: string;
  detail: DermVisitDetail;
}) {
  const { visit, sessions, prescriptions } = detail;
  return (
    <div className="mx-auto max-w-2xl space-y-4 rounded-xl border border-slate-300 bg-white p-6 text-slate-900 print:max-w-none print:border-0">
      <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3">
        <div>
          <h2 className="text-lg font-extrabold uppercase tracking-tight">{clinicName}</h2>
          <p className="text-xs font-semibold text-rose-700">Department of Dermatology, Aesthetics & Laser</p>
        </div>
        <div className="text-right text-xs">
          <div className="font-mono font-bold">{visit.visitNumber}</div>
          <div className="text-slate-600">{visit.visitDate}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
        <div>
          <span className="text-slate-500">Patient:</span>{' '}
          <strong className="text-slate-900">{visit.patientName}</strong>
        </div>
        <div>
          <span className="text-slate-500">MRN / Age:</span>{' '}
          <strong className="text-slate-900">
            {visit.patientMrn || 'WALK-IN'}{visit.patientAgeGender ? ` · ${visit.patientAgeGender}` : ''}
          </strong>
        </div>
        <div>
          <span className="text-slate-500">Consultant:</span>{' '}
          <strong className="text-slate-900">{visit.doctorName}</strong>
        </div>
        <div>
          <span className="text-slate-500">Skin Phototype:</span>{' '}
          <strong className="text-slate-900">
            {visit.fitzpatrickType ? `Fitzpatrick ${visit.fitzpatrickType.replace('_', ' ')}` : '—'}
            {visit.skinType ? ` · ${visit.skinType}` : ''}
          </strong>
        </div>
      </div>

      <div className="space-y-2.5 text-xs">
        {visit.chiefComplaint && (
          <div>
            <div className="font-bold uppercase tracking-wider text-slate-500">Chief Complaint</div>
            <p className="mt-0.5 text-slate-900">{visit.chiefComplaint}</p>
          </div>
        )}
        {(visit.lesionLocation || visit.lesionMorphology || visit.dermoscopyFindings) && (
          <div>
            <div className="font-bold uppercase tracking-wider text-slate-500">Clinical & Dermoscopy Findings</div>
            {visit.lesionLocation && <p className="mt-0.5">Location: {visit.lesionLocation}</p>}
            {visit.lesionMorphology && <p className="mt-0.5">Morphology: {visit.lesionMorphology}</p>}
            {visit.dermoscopyFindings && <p className="mt-0.5">Dermoscopy: {visit.dermoscopyFindings}</p>}
          </div>
        )}
        {visit.diagnosis && (
          <div>
            <div className="font-bold uppercase tracking-wider text-slate-500">Diagnosis</div>
            <p className="mt-0.5 font-semibold text-slate-900">{visit.diagnosis}</p>
          </div>
        )}
        {visit.treatmentPlan && (
          <div>
            <div className="font-bold uppercase tracking-wider text-slate-500">In-Clinic Treatment Plan</div>
            <p className="mt-0.5 whitespace-pre-line text-slate-900">{visit.treatmentPlan}</p>
          </div>
        )}
        {(visit.homeCareRegimen || visit.sunscreenAdvice) && (
          <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-3">
            <div className="font-bold uppercase tracking-wider text-rose-800">AM / PM Home-Care & Sun Protection Regimen</div>
            {visit.homeCareRegimen && <p className="mt-1 whitespace-pre-line text-slate-900">{visit.homeCareRegimen}</p>}
            {visit.sunscreenAdvice && (
              <p className="mt-1 font-semibold text-rose-900">Sunscreen: {visit.sunscreenAdvice}</p>
            )}
          </div>
        )}
        {sessions.length > 0 && (
          <div>
            <div className="font-bold uppercase tracking-wider text-slate-500">Procedures & Laser Sessions</div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-800">
              {sessions.map((s) => (
                <li key={s.id}>
                  {s.procedureName} ({s.status}) — {s.scheduledDate}
                  {s.fluenceJCm2 ? ` · Fluence ${s.fluenceJCm2} J/cm²` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}
        {prescriptions.length > 0 && (
          <div>
            <div className="font-bold uppercase tracking-wider text-slate-500">E-Prescriptions Issued</div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-800">
              {prescriptions.map((rx) => (
                <li key={rx.id}>
                  <span className="font-mono font-semibold">{rx.prescriptionNumber}</span>: {rx.summary}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="mt-6 flex items-end justify-between border-t border-slate-200 pt-4 text-xs">
        <div>
          <span className="text-slate-500">Next Follow-Up:</span>{' '}
          <strong className="text-slate-900">{visit.followUpDate || 'As advised'}</strong>
        </div>
        <div className="text-right">
          <div className="h-8 border-b border-slate-400 w-44 ml-auto" />
          <div className="mt-1 font-semibold text-slate-900">{visit.doctorName}</div>
          <div className="text-[10px] text-slate-500">Dermatology & Laser Specialist</div>
        </div>
      </div>
    </div>
  );
}

export function DermSummaryPrintModal({
  open,
  onClose,
  detail,
}: {
  open: boolean;
  onClose: () => void;
  detail: DermVisitDetail | null;
}) {
  const { data: branding } = useQuery(() => settingsApi.getBranding().catch(() => null), []);
  const clinicName = branding?.name || 'Clinic & Dermatology Center';

  if (!open || !detail) return null;

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={`Clinical Summary · ${detail.visit.visitNumber}`}
        size="xl"
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>Close</Button>
            <Button onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden />
              Print Consultation & Skincare Summary
            </Button>
          </div>
        }
      >
        <SummaryPrintBody clinicName={clinicName} detail={detail} />
      </Modal>
      <PrintPortal>
        <div className="p-4">
          <SummaryPrintBody clinicName={clinicName} detail={detail} />
        </div>
      </PrintPortal>
    </>
  );
}

function ConsentPrintBody({
  clinicName,
  session,
}: {
  clinicName: string;
  session: DermSession;
}) {
  return (
    <div className="mx-auto max-w-2xl space-y-4 rounded-xl border border-slate-300 bg-white p-6 text-slate-900 print:max-w-none print:border-0">
      <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3">
        <div>
          <h2 className="text-lg font-extrabold uppercase tracking-tight">{clinicName}</h2>
          <p className="text-xs font-semibold text-rose-700">Informed Consent — Laser & Aesthetic Procedure</p>
        </div>
        <div className="text-right text-xs">
          <div className="font-mono font-bold">{session.sessionNumber}</div>
          <div className="text-slate-600">{session.scheduledDate}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
        <div>
          <span className="text-slate-500">Patient Name:</span>{' '}
          <strong className="text-slate-900">{session.patientName}</strong>
        </div>
        <div>
          <span className="text-slate-500">MRN:</span>{' '}
          <strong className="text-slate-900">{session.patientMrn || '—'}</strong>
        </div>
        <div>
          <span className="text-slate-500">Procedure:</span>{' '}
          <strong className="text-slate-900">{session.procedureName}</strong>
        </div>
        <div>
          <span className="text-slate-500">Body Area / Session:</span>{' '}
          <strong className="text-slate-900">
            {session.bodyArea || 'As marked'} (#{session.sessionIndex}/{session.totalSessions})
          </strong>
        </div>
        <div>
          <span className="text-slate-500">Device / Wavelength:</span>{' '}
          <strong className="text-slate-900">
            {session.deviceUsed || 'Clinical System'}{session.wavelengthNm ? ` (${session.wavelengthNm})` : ''}
          </strong>
        </div>
        <div>
          <span className="text-slate-500">Clinician:</span>{' '}
          <strong className="text-slate-900">{session.performedBy || 'Attending Specialist'}</strong>
        </div>
      </div>

      <div className="space-y-2 text-xs leading-relaxed text-slate-800">
        <p className="font-bold uppercase tracking-wider text-slate-600">Pre-Treatment Clinical Disclosure & Acknowledgment</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>I understand the expected outcomes, multiple-session nature, and individual response variability of this dermatologic / laser procedure.</li>
          <li>Temporary erythema (redness), mild edema, warmth, or follicular sensitivity may occur for 24–72 hours.</li>
          <li>I confirm I have disclosed recent isotretinoin use, photosensitizing medications, pregnancy/lactation, active infection, or keloid history.</li>
          <li>I agree to follow post-care instructions including strict broad-spectrum SPF 50+ sun protection and avoiding harsh exfoliants for 5–7 days.</li>
          <li>Eye protection shields must remain in place throughout laser operation.</li>
        </ul>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-8 border-t border-slate-200 pt-6 text-xs">
        <div>
          <div className="flex h-16 items-end border-b border-slate-400 pb-1">
            {session.consentSignatureData && (
              <img
                src={session.consentSignatureData}
                alt="Patient digital signature"
                className="max-h-14 object-contain"
              />
            )}
          </div>
          <div className="mt-1 font-semibold text-slate-900">
            {session.consentSignedBy ? `Signed by: ${session.consentSignedBy}` : 'Patient / Guardian Signature'}
          </div>
          <div className="text-[10px] text-slate-500">
            {session.consentSignedAt
              ? `Digitally captured: ${new Date(session.consentSignedAt).toLocaleString()}`
              : `Date: ${session.scheduledDate}`}
          </div>
        </div>
        <div>
          <div className="h-16 border-b border-slate-400" />
          <div className="mt-1 font-semibold text-slate-900">Physician / Laser Specialist Signature</div>
          <div className="text-[10px] text-slate-500">{session.performedBy || 'Verified Clinician'}</div>
        </div>
      </div>
    </div>
  );
}

export function DermConsentPrintModal({
  session,
  onClose,
  onConsentSigned,
}: {
  session: DermSession | null;
  onClose: () => void;
  onConsentSigned?: (updated: DermSession) => void;
}) {
  const toast = useToast();
  const { data: branding } = useQuery(() => settingsApi.getBranding().catch(() => null), []);
  const clinicName = branding?.name || 'Clinic & Dermatology Center';

  const [activeSession, setActiveSession] = useState<DermSession | null>(session);
  const [signedBy, setSignedBy] = useState(session?.patientName ?? '');
  const [sigDataUrl, setSigDataUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setActiveSession(session);
    setSignedBy(session?.patientName ?? '');
    setSigDataUrl(null);
  }, [session]);

  if (!activeSession) return null;

  const handleSaveSignature = async () => {
    if (!sigDataUrl) return;
    setSaving(true);
    try {
      const updated = await dermatologyApi.sessions.signConsent(activeSession.id, {
        signatureDataUrl: sigDataUrl,
        signedBy: signedBy.trim() || activeSession.patientName,
      });
      setActiveSession(updated);
      toast.success('Digital informed consent captured');
      onConsentSigned?.(updated);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save signature');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Modal
        open={true}
        onClose={onClose}
        title={`Laser & Procedure Consent · ${activeSession.sessionNumber}`}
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
          <ConsentPrintBody clinicName={clinicName} session={activeSession} />

          {!activeSession.consentSignatureData && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4 dark:border-rose-900/50 dark:bg-rose-950/20">
              <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-rose-700 dark:text-rose-300">
                <PenTool className="h-3.5 w-3.5" aria-hidden />
                Digital Touch-Signature Capture (Paperless Tablet / Kiosk Mode)
              </div>
              <div className="mb-3 max-w-xs">
                <Input
                  label="Signatory Name"
                  value={signedBy}
                  onChange={(e) => setSignedBy(e.target.value)}
                  placeholder="Patient or Legal Guardian Name"
                />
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
        <div className="p-4">
          <ConsentPrintBody clinicName={clinicName} session={activeSession} />
        </div>
      </PrintPortal>
    </>
  );
}
