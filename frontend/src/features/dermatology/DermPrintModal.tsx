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
import { dermatologyApi } from './api';
import { getAftercareProfileForCategory, getConsentProfileForCategory, getNepaliAftercareLines } from './dermConsentClauses';
import { parseAmPmRegimen } from './dermPresets';
import { parseInjectionMap } from './InjectionMapEditor';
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

/** The desk receipt for a dermatology consultation or procedure session payment. */
export function DermReceiptModal(props: DermReceiptProps) {
  const t = useT();
  return (
    <ProcedureReceiptModal
      {...props}
      modalTitle={`${t('Receipt')} · ${props.refNumber}`}
      documentTitle={t('Dermatology & Aesthetics Receipt')}
      providerLabel={t('Clinician / Staff')}
      footerLine={t('Dermatology & Laser Care')}
    />
  );
}

/** The consultation and skincare summary the patient takes home after a dermatology visit. */
export function DermSummaryPrintModal({
  open,
  onClose,
  detail,
}: {
  open: boolean;
  onClose: () => void;
  detail: DermVisitDetail | null;
}) {
  const t = useT();
  if (!open || !detail) return null;
  const { visit, sessions, prescriptions, photos } = detail;

  const sections: PrintSection[] = [];
  if (visit.chiefComplaint) {
    sections.push({ key: 'complaint', title: t('Chief Complaint'), content: <p>{visit.chiefComplaint}</p> });
  }
  if (visit.lesionLocation || visit.lesionMorphology || visit.dermoscopyFindings) {
    sections.push({
      key: 'findings',
      title: t('Clinical & Dermoscopy Findings'),
      content: (
        <>
          {visit.lesionLocation && <p>{t('Location')}: {visit.lesionLocation}</p>}
          {visit.lesionMorphology && <p className="mt-0.5">{t('Morphology')}: {visit.lesionMorphology}</p>}
          {visit.dermoscopyFindings && <p className="mt-0.5">{t('Dermoscopy')}: {visit.dermoscopyFindings}</p>}
        </>
      ),
    });
  }
  if (visit.diagnosis) {
    sections.push({ key: 'diagnosis', title: t('Diagnosis'), content: <p className="font-semibold">{visit.diagnosis}</p> });
  }
  if (visit.treatmentPlan) {
    sections.push({
      key: 'plan',
      title: t('In-Clinic Treatment Plan'),
      content: <p className="whitespace-pre-line">{visit.treatmentPlan}</p>,
    });
  }
  if (visit.homeCareRegimen || visit.sunscreenAdvice) {
    const parsedRegimen = parseAmPmRegimen(visit.homeCareRegimen);
    const hasStructuredAmPm = Boolean(
      parsedRegimen.amCleanser ||
        parsedRegimen.amSerum ||
        parsedRegimen.amMoisturizer ||
        parsedRegimen.amSunscreen ||
        parsedRegimen.pmCleanser ||
        parsedRegimen.pmTreatment ||
        parsedRegimen.pmMoisturizer,
    );
    sections.push({
      key: 'homecare',
      title: t('AM / PM Home-Care & Sun Protection Regimen'),
      tone: 'accent',
      content: (
        <>
          {hasStructuredAmPm ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-amber-300/60 bg-amber-50/40 p-2.5 text-xs">
                <div className="mb-1 font-bold uppercase tracking-wide text-amber-900">
                  {t('AM · Morning Routine')}
                </div>
                <ol className="list-inside list-decimal space-y-0.5 text-slate-800">
                  {parsedRegimen.amCleanser && <li><span className="font-semibold">Cleanser:</span> {parsedRegimen.amCleanser}</li>}
                  {parsedRegimen.amSerum && <li><span className="font-semibold">Serum / Active:</span> {parsedRegimen.amSerum}</li>}
                  {parsedRegimen.amMoisturizer && <li><span className="font-semibold">Moisturizer:</span> {parsedRegimen.amMoisturizer}</li>}
                  {parsedRegimen.amSunscreen && <li><span className="font-semibold">Sunscreen:</span> {parsedRegimen.amSunscreen}</li>}
                </ol>
              </div>
              <div className="rounded-lg border border-indigo-300/60 bg-indigo-50/40 p-2.5 text-xs">
                <div className="mb-1 font-bold uppercase tracking-wide text-indigo-900">
                  {t('PM · Night Routine')}
                </div>
                <ol className="list-inside list-decimal space-y-0.5 text-slate-800">
                  {parsedRegimen.pmCleanser && <li><span className="font-semibold">Cleanser:</span> {parsedRegimen.pmCleanser}</li>}
                  {parsedRegimen.pmTreatment && <li><span className="font-semibold">Treatment:</span> {parsedRegimen.pmTreatment}</li>}
                  {parsedRegimen.pmMoisturizer && <li><span className="font-semibold">Barrier Cream:</span> {parsedRegimen.pmMoisturizer}</li>}
                </ol>
              </div>
            </div>
          ) : (
            visit.homeCareRegimen && <p className="whitespace-pre-line">{visit.homeCareRegimen}</p>
          )}
          {hasStructuredAmPm && parsedRegimen.extraNotes && (
            <p className="mt-1.5 text-xs text-slate-700">
              <span className="font-semibold">{t('Notes')}:</span> {parsedRegimen.extraNotes}
            </p>
          )}
          {visit.sunscreenAdvice && <p className="mt-1.5 font-semibold">{t('Sunscreen')}: {visit.sunscreenAdvice}</p>}
        </>
      ),
    });
  }

  const mappedInjectionSessions = sessions
    .map((s) => ({ session: s, points: parseInjectionMap(s.injectionMapJson) }))
    .filter((x) => x.points.length > 0);
  if (mappedInjectionSessions.length > 0) {
    sections.push({
      key: 'injections',
      title: t('Aesthetic Injection & Treatment Site Map'),
      content: (
        <div className="space-y-1.5 text-xs">
          {mappedInjectionSessions.map(({ session, points }) => (
            <div key={session.id}>
              <span className="font-semibold">{session.procedureName}:</span>{' '}
              {points
                .map((pt, i) => `#${i + 1} ${pt.zone} (${pt.units}${pt.product ? ` · ${pt.product}` : ''})`)
                .join(' · ')}
            </div>
          ))}
        </div>
      ),
    });
  }

  const sessionColumns: SessionColumn<DermSession>[] = [
    { key: 'procedure', header: t('Procedure'), render: (s) => s.procedureName },
    { key: 'status', header: t('Status'), render: (s) => s.status },
    { key: 'date', header: t('Date'), render: (s) => s.scheduledDate },
    { key: 'fluence', header: t('Fluence'), render: (s) => (s.fluenceJCm2 ? `${s.fluenceJCm2} J/cm²` : '—'), align: 'right' },
  ];

  return (
    <ProcedureVisitPrintModal<DermSession>
      open={open}
      onClose={onClose}
      modalTitle={`${t('Clinical Summary')} · ${visit.visitNumber}`}
      printLabel={t('Print Consultation & Skincare Summary')}
      documentTitle={t('Clinical Summary')}
      departmentLine={t('Department of Dermatology, Aesthetics & Laser')}
      refNumber={visit.visitNumber}
      date={visit.visitDate}
      headerFields={[
        { label: t('Patient'), value: visit.patientName },
        {
          label: t('MRN / Age'),
          value: `${visit.patientMrn || t('WALK-IN')}${visit.patientAgeGender ? ` · ${visit.patientAgeGender}` : ''}`,
        },
        { label: t('Consultant'), value: visit.doctorName },
        {
          label: t('Skin Phototype'),
          value: `${visit.fitzpatrickType ? `Fitzpatrick ${visit.fitzpatrickType.replace('_', ' ')}` : '—'}${
            visit.skinType ? ` · ${visit.skinType}` : ''
          }`,
        },
      ]}
      sections={sections}
      sessions={{ title: t('Procedures & Laser Sessions'), columns: sessionColumns, rows: sessions, rowKey: (s) => s.id }}
      prescriptions={{
        title: t('E-Prescriptions Issued'),
        items: prescriptions.map((rx) => ({ id: rx.id, number: rx.prescriptionNumber, summary: rx.summary })),
      }}
      photos={{
        title: t('Clinical Photo Log'),
        items: photos.map((p) => ({ id: p.id, phase: p.phase, bodyArea: p.bodyArea, caption: p.caption, takenDate: p.takenDate })),
      }}
      signOff={{
        left: { label: t('Next Follow-Up'), value: visit.followUpDate || t('As advised') },
        signName: visit.doctorName,
        signSubtitle: t('Dermatology & Laser Specialist'),
      }}
    />
  );
}

/** The informed-consent form for a laser or aesthetic session, with on-screen signature capture. */
export function DermConsentPrintModal({
  session,
  onClose,
  onConsentSigned,
}: {
  session: DermSession | null;
  onClose: () => void;
  onConsentSigned?: (updated: DermSession) => void;
}) {
  const t = useT();
  const toast = useToast();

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

  const consentProfile = getConsentProfileForCategory(activeSession.category);

  const handleSaveSignature = async () => {
    if (!sigDataUrl) return;
    setSaving(true);
    try {
      const updated = await dermatologyApi.sessions.signConsent(activeSession.id, {
        signatureDataUrl: sigDataUrl,
        signedBy: signedBy.trim() || activeSession.patientName,
      });
      setActiveSession(updated);
      toast.success(t('Digital informed consent captured'));
      onConsentSigned?.(updated);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to save signature'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProcedureVisitPrintModal<DermSession>
      open
      onClose={onClose}
      modalTitle={`${t('Procedure Consent')} · ${activeSession.sessionNumber}`}
      printLabel={t('Print Consent Form')}
      documentTitle={t('Informed Consent')}
      departmentLine={t(consentProfile.departmentLine)}
      refNumber={activeSession.sessionNumber}
      date={activeSession.scheduledDate}
      headerFields={[
        { label: t('Patient Name'), value: activeSession.patientName },
        { label: t('MRN'), value: activeSession.patientMrn || '—' },
        { label: t('Procedure'), value: activeSession.procedureName },
        {
          label: t('Body Area / Session'),
          value: `${activeSession.bodyArea || t('As marked')} (#${activeSession.sessionIndex}/${activeSession.totalSessions})`,
        },
        {
          label: t('Device / Wavelength'),
          value: `${activeSession.deviceUsed || t('Clinical System')}${activeSession.wavelengthNm ? ` (${activeSession.wavelengthNm})` : ''}`,
        },
        { label: t('Clinician'), value: activeSession.performedBy || t('Attending Specialist') },
      ]}
      consent={{
        heading: t(consentProfile.heading),
        clauses: consentProfile.clauses.map((c) => t(c)),
        signature: {
          dataUrl: activeSession.consentSignatureData,
          signedBy: activeSession.consentSignedBy,
          signedAt: activeSession.consentSignedAt,
        },
        fallbackDate: activeSession.scheduledDate,
        counterSignLabel: t('Physician / Laser Specialist Signature'),
        counterSignName: activeSession.performedBy || t('Verified Clinician'),
      }}
    >
      {!activeSession.consentSignatureData && (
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

/** Printable Post-Procedure Aftercare Instruction Sheet on clinic letterhead. */
export function DermAftercarePrintModal({
  session,
  onClose,
}: {
  session: DermSession | null;
  onClose: () => void;
}) {
  const t = useT();
  if (!session) return null;

  const profile = getAftercareProfileForCategory(session.category);
  const nepaliLines = getNepaliAftercareLines(session.category);
  const sections: PrintSection[] = [];

  if (session.postCareNotes) {
    sections.push({
      key: 'clinician-notes',
      title: t('Clinician Specific Post-Care Instructions'),
      tone: 'accent',
      content: <p className="whitespace-pre-line font-medium">{session.postCareNotes}</p>,
    });
  }

  sections.push({
    key: 'dos-donts',
    title: t(profile.title),
    content: (
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-emerald-300/60 bg-emerald-50/40 p-2.5 text-xs">
          <div className="mb-1 font-bold uppercase tracking-wide text-emerald-900">{t('Do · Recommended Care')}</div>
          <ul className="list-inside list-disc space-y-1 text-slate-800">
            {profile.dos.map((item, i) => (
              <li key={i}>{t(item)}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-lg border border-rose-300/60 bg-rose-50/40 p-2.5 text-xs">
          <div className="mb-1 font-bold uppercase tracking-wide text-rose-900">{t('Avoid · Precautions')}</div>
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
    key: 'nepali-care',
    title: 'नेपाली स्याहार निर्देशन (Nepali Post-Procedure Care)',
    content: (
      <ul className="list-inside list-disc space-y-1 text-xs text-slate-800">
        {nepaliLines.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    ),
  });

  sections.push({
    key: 'red-flags',
    title: t('When to Contact the Clinic'),
    content: <p className="font-semibold text-rose-800">{t(profile.redFlags)}</p>,
  });

  return (
    <ProcedureVisitPrintModal<DermSession>
      open
      onClose={onClose}
      modalTitle={`${t('Aftercare Sheet')} · ${session.sessionNumber}`}
      printLabel={t('Print Post-Procedure Aftercare Sheet')}
      documentTitle={t('Post-Procedure Aftercare')}
      departmentLine={t('Department of Dermatology, Aesthetics & Laser')}
      refNumber={session.sessionNumber}
      date={session.scheduledDate}
      headerFields={[
        { label: t('Patient'), value: session.patientName },
        { label: t('MRN'), value: session.patientMrn || '—' },
        { label: t('Procedure'), value: session.procedureName },
        {
          label: t('Area / Session'),
          value: `${session.bodyArea || t('As treated')} (#${session.sessionIndex}/${session.totalSessions})`,
        },
        {
          label: t('Device'),
          value: `${session.deviceUsed || t('Clinical System')}${session.wavelengthNm ? ` · ${session.wavelengthNm}` : ''}`,
        },
        { label: t('Clinician'), value: session.performedBy || t('Attending Specialist') },
      ]}
      sections={sections}
      signOff={{
        left: {
          label: t('Package Progress'),
          value:
            session.totalSessions > 1
              ? t('Session {i} of {total} completed/scheduled', { i: session.sessionIndex, total: session.totalSessions })
              : t('Single session procedure'),
        },
        signName: session.performedBy || t('Dermatology & Laser Team'),
        signSubtitle: t('Post-Care Guidance'),
      }}
    />
  );
}
