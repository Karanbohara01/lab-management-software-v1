import { useEffect, useState } from 'react';
import { CheckCircle2, PenTool } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { SignaturePad } from '@/components/ui/SignaturePad';
import { useToast } from '@/components/ui/toast';
import {
  ProcedureReceiptModal,
  ProcedureVisitPrintModal,
  type PrintSection,
  type SessionColumn,
} from '@/components/print/ProcedureVisitPrintModal';
import { useT } from '@/i18n';
import { ApiError } from '@/types/api';
import { dentalApi } from './api';
import { getDentalConsentProfile, getDentalPostOpProfile } from './dentalPresets';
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

/** The desk receipt for a dental consultation or treatment payment. */
export function DentalReceiptModal(props: DentalReceiptProps) {
  const t = useT();
  return (
    <ProcedureReceiptModal
      {...props}
      modalTitle={`${t('Dental Receipt')} · ${props.refNumber}`}
      documentTitle={t('Dental & Oral Surgery Receipt')}
      providerLabel={t('Dental Surgeon')}
      footerLine={t('Dental & Oral Surgery Department')}
    />
  );
}

/** The clinical summary of a dental visit: odontogram findings, diagnosis, plan, treatments, prescriptions. */
export function DentalSummaryPrintModal({
  open,
  onClose,
  detail,
}: {
  open: boolean;
  onClose: () => void;
  detail: DentalVisitDetail;
}) {
  const t = useT();
  if (!open) return null;
  const { visit: v, treatments, prescriptions } = detail;
  const teeth = Object.values(parseOdontogram(v.odontogramJson)).sort((a, b) => a.fdi.localeCompare(b.fdi));

  const sections: PrintSection[] = [];
  if (teeth.length > 0) {
    sections.push({
      key: 'odontogram',
      title: t('FDI Odontogram Findings'),
      content: (
        <div className="grid gap-1 sm:grid-cols-2">
          {teeth.map((tooth) => (
            <div key={tooth.fdi} className="rounded border border-gray-200 px-2.5 py-1">
              <strong>#{tooth.fdi}</strong> — {t(TOOTH_STATUS_META[tooth.status].label)}
              {tooth.surfaces.length ? ` (${tooth.surfaces.join('')})` : ''}
              {tooth.notes ? `: ${tooth.notes}` : ''}
            </div>
          ))}
        </div>
      ),
    });
  }
  if (v.periodontalNotes) {
    sections.push({ key: 'perio', title: t('Periodontal & Gingival Notes'), content: <p>{v.periodontalNotes}</p> });
  }
  if (v.diagnosis) sections.push({ key: 'diagnosis', title: t('Diagnosis'), content: <p className="font-semibold">{v.diagnosis}</p> });
  if (v.treatmentPlan) {
    sections.push({ key: 'plan', title: t('Treatment Plan'), content: <p className="whitespace-pre-line">{v.treatmentPlan}</p> });
  }
  if (v.homeCareAdvice) {
    sections.push({
      key: 'homecare',
      title: t('Home Care & Oral Hygiene Advice'),
      tone: 'accent',
      content: <p className="whitespace-pre-line">{v.homeCareAdvice}</p>,
    });
  }

  const treatmentColumns: SessionColumn<DentalTreatment>[] = [
    { key: 'procedure', header: t('Procedure'), render: (s) => s.procedureName },
    { key: 'tooth', header: t('Tooth / Arch'), render: (s) => s.toothNumbers || s.arch || '—' },
    { key: 'status', header: t('Status'), render: (s) => s.status },
    { key: 'date', header: t('Date'), render: (s) => s.scheduledDate, align: 'right' },
  ];

  return (
    <ProcedureVisitPrintModal<DentalTreatment>
      open={open}
      onClose={onClose}
      modalTitle={`${t('Dental Summary')} · ${v.visitNumber}`}
      printLabel={t('Print Dental Summary')}
      documentTitle={t('Clinical Summary')}
      departmentLine={t('Dental & Oral Surgery — Clinical Summary')}
      refNumber={v.visitNumber}
      date={v.visitDate}
      headerFields={[
        { label: t('Patient'), value: v.patientName },
        { label: t('MRN'), value: v.patientMrn || t('WALK-IN') },
        { label: t('Dental Surgeon'), value: v.doctorName },
        { label: t('Oral Hygiene / Occlusion'), value: `${v.oralHygieneStatus || '—'} / ${v.occlusionType || '—'}` },
      ]}
      alert={
        v.medicalAlerts ? (
          <>
            <strong>{t('Medical Alerts')}:</strong> {v.medicalAlerts}
          </>
        ) : undefined
      }
      sections={sections}
      sessions={{ title: t('Treatments & Procedures'), columns: treatmentColumns, rows: treatments, rowKey: (s) => s.id }}
      prescriptions={{
        title: t('E-Prescriptions Issued'),
        items: prescriptions.map((rx) => ({ id: rx.id, number: rx.prescriptionNumber, summary: rx.summary })),
      }}
      signOff={{
        left: v.followUpDate ? { label: t('Follow-Up Date'), value: v.followUpDate } : undefined,
        signName: v.doctorName,
        signSubtitle: t('Dental Surgeon'),
      }}
    />
  );
}

/** Category-specific informed-consent form for dental/oral-surgery/ortho/implant procedures with digital touch signature. */
export function DentalConsentPrintModal({
  treatment,
  onClose,
  onConsentSigned,
}: {
  treatment: DentalTreatment | null;
  onClose: () => void;
  onConsentSigned?: (updated: DentalTreatment) => void;
}) {
  const t = useT();
  const toast = useToast();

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

  const profile = getDentalConsentProfile(active.category);

  const handleSaveSignature = async () => {
    if (!sigDataUrl) return;
    setSaving(true);
    try {
      const updated = await dentalApi.treatments.signConsent(active.id, {
        signatureDataUrl: sigDataUrl,
        signedBy: signedBy.trim() || active.patientName,
      });
      setActive(updated);
      toast.success(t('Dental informed consent captured'));
      onConsentSigned?.(updated);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to save signature'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProcedureVisitPrintModal<DentalTreatment>
      open
      onClose={onClose}
      modalTitle={`${t('Dental Consent')} · ${active.sessionNumber}`}
      printLabel={t('Print Consent Form')}
      documentTitle={t('Informed Consent')}
      departmentLine={t(profile.departmentLine)}
      refNumber={active.sessionNumber}
      date={active.scheduledDate}
      headerFields={[
        { label: t('Patient'), value: active.patientName },
        { label: t('MRN'), value: active.patientMrn || '—' },
        { label: t('Procedure'), value: active.procedureName },
        {
          label: t('Tooth / Arch / Visit'),
          value: `${active.toothNumbers ? `FDI #${active.toothNumbers}` : active.arch || t('Full Arch')} (#${active.sessionIndex}/${active.totalSessions})`,
        },
      ]}
      consent={{
        heading: t(profile.heading),
        clauses: profile.clauses.map((c) => t(c)),
        signature: {
          dataUrl: active.consentSignatureData,
          signedBy: active.consentSignedBy,
          signedAt: active.consentSignedAt,
        },
        fallbackDate: active.scheduledDate,
        counterSignLabel: t('Dental Surgeon Signature'),
        counterSignName: active.performedBy || t('Verified Clinician'),
      }}
    >
      {!active.consentSignatureData && (
        <div className="flex h-full flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <PenTool className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-foreground">{t('Digital Consent Signature')}</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t('Capture paperless patient or guardian consent via tablet, stylus, or mouse.')}
                </p>
              </div>
            </div>

            <Input
              label={t('Signatory Name')}
              value={signedBy}
              onChange={(e) => setSignedBy(e.target.value)}
              placeholder={t('Patient or Legal Guardian Name')}
            />

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-foreground">
                {t('Signature')}
              </label>
              <SignaturePad onChange={setSigDataUrl} height={160} />
            </div>
          </div>

          <div className="space-y-2.5 border-t border-border/70 pt-4">
            <Button
              className="w-full"
              onClick={handleSaveSignature}
              loading={saving}
              disabled={!sigDataUrl}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden />
              {t('Save Digital Signature')}
            </Button>
            <p className="text-center text-[11px] text-muted-foreground">
              {t('Signature is recorded with timestamp and embedded directly on the printable A4 form.')}
            </p>
          </div>
        </div>
      )}
    </ProcedureVisitPrintModal>
  );
}

/** Category-specific printable Post-Op Dental Instruction Sheet on clinic letterhead. */
export function DentalPostOpPrintModal({
  treatment,
  onClose,
}: {
  treatment: DentalTreatment | null;
  onClose: () => void;
}) {
  const t = useT();
  if (!treatment) return null;

  const profile = getDentalPostOpProfile(treatment.category);
  const sections: PrintSection[] = [];

  if (treatment.postOpInstructions) {
    sections.push({
      key: 'clinician-postop',
      title: t('Doctor Specific Post-Op Instructions'),
      tone: 'accent',
      content: <p className="whitespace-pre-line font-medium">{treatment.postOpInstructions}</p>,
    });
  }

  sections.push({
    key: 'dos-donts',
    title: t(profile.title),
    content: (
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-emerald-300/60 bg-emerald-50/40 p-2.5 text-xs">
          <div className="mb-1 font-bold uppercase tracking-wide text-emerald-900">{t('Do · Recommended Recovery')}</div>
          <ul className="list-inside list-disc space-y-1 text-slate-800">
            {profile.dos.map((item, i) => (
              <li key={i}>{t(item)}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-lg border border-rose-300/60 bg-rose-50/40 p-2.5 text-xs">
          <div className="mb-1 font-bold uppercase tracking-wide text-rose-900">{t('Avoid · Important Precautions')}</div>
          <ul className="list-inside list-disc space-y-1 text-slate-800">
            {profile.donts.map((item, i) => (
              <li key={i}>{t(item)}</li>
            ))}
          </ul>
        </div>
      </div>
    ),
  });

  sections.push({
    key: 'red-flags',
    title: t('When to Contact the Clinic Immediately'),
    content: <p className="font-semibold text-rose-800">{t(profile.redFlags)}</p>,
  });

  return (
    <ProcedureVisitPrintModal<DentalTreatment>
      open
      onClose={onClose}
      modalTitle={`${t('Post-Op Care Sheet')} · ${treatment.sessionNumber}`}
      printLabel={t('Print Post-Op Instructions')}
      documentTitle={t('Post-Op Care Sheet')}
      departmentLine={t('Department of Dental & Oral Surgery')}
      refNumber={treatment.sessionNumber}
      date={treatment.scheduledDate}
      headerFields={[
        { label: t('Patient'), value: treatment.patientName },
        { label: t('MRN'), value: treatment.patientMrn || '—' },
        { label: t('Procedure'), value: treatment.procedureName },
        {
          label: t('Tooth / Arch'),
          value: treatment.toothNumbers ? `FDI #${treatment.toothNumbers}` : treatment.arch || t('Full Arch'),
        },
        { label: t('Anesthesia'), value: treatment.anesthesiaUsed || '—' },
        { label: t('Dental Surgeon'), value: treatment.performedBy || t('Attending Dentist') },
      ]}
      sections={sections}
      signOff={{
        left: {
          label: t('Treatment Progress'),
          value:
            treatment.totalSessions > 1
              ? t('Visit {i} of {total}', { i: treatment.sessionIndex, total: treatment.totalSessions })
              : t('Single-visit procedure'),
        },
        signName: treatment.performedBy || t('Dental & Oral Surgery Team'),
        signSubtitle: t('Post-Operative Care Guide'),
      }}
    />
  );
}
