import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Eraser, FileCheck2, Printer, ShieldCheck } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { PrintLetterhead } from '@/components/print/PrintLetterhead';
import { useToast } from '@/components/ui/toast';
import { useT } from '@/i18n';
import { cn } from '@/lib/cn';
import { dentalApi } from './api';
import type { DentalConsentTemplateType, DentalTreatment } from './types';

interface ConsentTemplateMeta {
  type: DentalConsentTemplateType;
  titleEn: string;
  titleNe: string;
  description: string;
  clauses: string[];
  postOpAck: string;
}

const TEMPLATES: ConsentTemplateMeta[] = [
  {
    type: 'SURGICAL_EXTRACTION',
    titleEn: 'Informed Consent for Oral Surgery / Impacted Tooth Extraction',
    titleNe: 'शल्यक्रियाद्वारा दाँत निकाल्ने मञ्जुरीनामा (Surgical Extraction Consent)',
    description: 'Surgical removal of erupted, fractured, or impacted wisdom teeth under local anesthesia.',
    clauses: [
      'I understand that surgical extraction may require reflection of gum tissue, bone removal, tooth sectioning, and placement of sutures.',
      'Common temporary post-operative effects include localized pain, facial swelling, bruising, jaw stiffness (trismus), and minor oozing for 24–48 hours.',
      'Specific surgical risks explained to me include dry socket (alveolar osteitis), infection, root tip retention if removal threatens vital structures, damage to adjacent restorations, sinus communication (upper molars), and temporary or rarely prolonged altered sensation (paresthesia) of the lower lip, chin, or tongue.',
      'Alternatives including non-extraction observation or referral to a tertiary surgical center have been discussed.',
    ],
    postOpAck: 'I agree to follow all written post-operative instructions (gauze pressure, cold pack, soft diet, no smoking/straws) and return for suture removal.',
  },
  {
    type: 'DENTAL_IMPLANT',
    titleEn: 'Informed Consent for Dental Implant Placement & Prosthetic Rehabilitation',
    titleNe: 'डेन्टल इम्प्लान्ट शल्यक्रिया मञ्जुरीनामा (Dental Implant Consent)',
    description: 'Placement of biocompatible titanium/zirconia endosseous dental implant fixture(s) and staged crown restoration.',
    clauses: [
      'I understand dental implant therapy is typically a multi-stage procedure requiring 3–6 months of biological bone healing (osseointegration) before final crown loading.',
      'Risks include non-integration/early implant failure (higher in smokers or uncontrolled diabetes), localized infection (peri-implantitis), bone graft or sinus lift requirements, gingival recession, and transient/rarely permanent nerve paresthesia near the inferior alveolar canal.',
      'Long-term implant survival requires strict oral hygiene, smoking cessation, and 6-monthly clinical & radiographic follow-ups.',
      'Alternatives such as fixed dental bridges, removable partial dentures, or no replacement have been explained.',
    ],
    postOpAck: 'I have disclosed all medical conditions (diabetes, hypertension, blood thinners, bisphosphonates) accurately.',
  },
  {
    type: 'ROOT_CANAL',
    titleEn: 'Informed Consent for Endodontic (Root Canal) Therapy',
    titleNe: 'रूट क्यानल उपचार मञ्जुरीनामा (Endodontic / RCT Consent)',
    description: 'Extirpation of infected dental pulp, biomechanical canal preparation, disinfection, and obturation.',
    clauses: [
      'I understand root canal therapy aims to save a severely decayed or infected tooth and may require 1–3 clinical visits plus digital RVG X-rays.',
      'Potential risks include inter-appointment flare-up/pain, hidden or calcified canals, instrument separation inside a curved canal, root perforation, or undetected vertical root fracture requiring extraction.',
      'I understand a root-canal-treated posterior tooth becomes brittle and strongly requires a protective Crown (Zirconia / PFM) after RCT to prevent tooth fracture.',
      'Alternatives including tooth extraction and subsequent implant or bridge replacement have been explained.',
    ],
    postOpAck: 'I understand failure to place the recommended crown promptly may result in tooth fracture or reinfection.',
  },
  {
    type: 'ORTHODONTICS',
    titleEn: 'Informed Consent for Orthodontic Braces / Clear Aligner Therapy',
    titleNe: 'अर्थोडन्टिक ब्रेसेस तथा क्लियर एलाइनर मञ्जुरीनामा (Orthodontic Consent)',
    description: 'Comprehensive orthodontic alignment using fixed brackets or sequential clear thermoformed aligners.',
    clauses: [
      'Treatment duration (typically 10–24 months) depends on biological tooth movement, appointment regularity, and strict wear of elastics or aligners (22 hours/day).',
      'Risks include enamel decalcification/white spots if oral hygiene is poor, temporary discomfort after adjustments, mild root resorption, gingival inflammation, and occasional bracket breakage.',
      'Teeth have a lifelong tendency to shift back (relapse); wearing prescribed retainers after active therapy is mandatory to maintain results.',
      'Interproximal enamel reduction (IPR), tooth extractions, or temporary anchorage devices (TADs) may be recommended if needed for space.',
    ],
    postOpAck: 'I commit to scheduled adjustment visits, meticulous brushing/flossing, and post-treatment retainer wear.',
  },
  {
    type: 'GENERAL_DENTAL',
    titleEn: 'Informed Consent for General Dental & Restorative Procedure',
    titleNe: 'सामान्य दन्त उपचार मञ्जुरीनामा (General Dental Consent)',
    description: 'Restorative fillings, crowns, bridges, periodontal scaling, and local anesthesia administration.',
    clauses: [
      'I authorize the attending dental surgeon to perform the planned clinical procedure(s) and necessary diagnostic radiographs.',
      'I understand local anesthesia carries rare risks of allergic reaction, transient numbness, hematoma, or palpitations.',
      'Deep cavities restored with fillings or crowns may occasionally develop post-operative sensitivity requiring subsequent root canal therapy.',
      'Treatment fees, phases, and alternative options have been clearly explained to my satisfaction.',
    ],
    postOpAck: 'I confirm my medical history and drug allergy disclosures are complete and accurate.',
  },
];

function defaultTemplateForCategory(category?: string, procedureName?: string): DentalConsentTemplateType {
  const hay = `${category ?? ''} ${procedureName ?? ''}`.toUpperCase();
  if (hay.includes('IMPLANT')) return 'DENTAL_IMPLANT';
  if (hay.includes('SURGERY') || hay.includes('EXTRACT') || hay.includes('IMPACTED')) return 'SURGICAL_EXTRACTION';
  if (hay.includes('ENDO') || hay.includes('ROOT CANAL') || hay.includes('RCT')) return 'ROOT_CANAL';
  if (hay.includes('ORTHO') || hay.includes('BRACE') || hay.includes('ALIGNER')) return 'ORTHODONTICS';
  return 'GENERAL_DENTAL';
}

export function DentalConsentPrintModal({
  treatment,
  doctorNmc,
  onClose,
  onSigned,
}: {
  treatment: DentalTreatment | null;
  doctorNmc?: string | null;
  onClose: () => void;
  onSigned?: (updated: DentalTreatment) => void;
}) {
  const t = useT();
  const toast = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);

  const [templateType, setTemplateType] = useState<DentalConsentTemplateType>('GENERAL_DENTAL');
  const [signedBy, setSignedBy] = useState('');
  const [witnessName, setWitnessName] = useState('');
  const [hasInk, setHasInk] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [localSignature, setLocalSignature] = useState<string | null>(null);
  const [localSignedAt, setLocalSignedAt] = useState<string | null>(null);

  useEffect(() => {
    if (!treatment) return;
    const saved = treatment.consentTemplateType as DentalConsentTemplateType | undefined;
    setTemplateType(saved && TEMPLATES.some((x) => x.type === saved)
      ? saved
      : defaultTemplateForCategory(treatment.category, treatment.procedureName));
    setSignedBy(treatment.consentSignedBy || treatment.patientName || '');
    setWitnessName('');
    setLocalSignature(treatment.consentSignatureData || null);
    setLocalSignedAt(treatment.consentSignedAt || null);
    setHasInk(false);
  }, [treatment]);

  if (!treatment) return null;

  const tpl = TEMPLATES.find((x) => x.type === templateType) ?? TEMPLATES[4]!;

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / rect.height) * e.currentTarget.height,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = getPos(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasInk(true);
  };

  const onPointerUp = () => {
    drawingRef.current = false;
  };

  const clearPad = () => {
    const c = canvasRef.current;
    if (!c) return;
    c.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    setHasInk(false);
  };

  const handleSignSave = async () => {
    const c = canvasRef.current;
    if (!c || !hasInk) {
      toast.error(t('Please draw the patient or guardian signature first'));
      return;
    }
    const dataUrl = c.toDataURL('image/png');
    setSaving(true);
    try {
      const updated = await dentalApi.treatments.signConsent(treatment.id, {
        signatureDataUrl: dataUrl,
        signedBy: signedBy.trim() || treatment.patientName,
        consentTemplateType: templateType,
      });
      setLocalSignature(updated.consentSignatureData || dataUrl);
      setLocalSignedAt(updated.consentSignedAt || new Date().toISOString());
      toast.success(t('Medico-legal dental consent signed & archived'));
      onSigned?.(updated);
    } catch {
      toast.error(t('Failed to save consent signature'));
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = () => {
    setPrinting(true);
    setTimeout(() => {
      window.print();
      setTimeout(() => setPrinting(false), 300);
    }, 100);
  };

  const effectiveSig = localSignature || treatment.consentSignatureData;
  const effectiveDate = (localSignedAt || treatment.consentSignedAt || new Date().toISOString()).slice(0, 10);

  return (
    <>
      <Modal
        open={Boolean(treatment)}
        onClose={onClose}
        title={t('Medico-Legal Dental Informed Consent Form')}
        description={`${treatment.sessionNumber} · ${treatment.patientName}`}
        icon={<FileCheck2 className="h-4 w-4" aria-hidden />}
        badge={
          effectiveSig ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3 w-3" aria-hidden />
              {t('Signed')} · {effectiveDate}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">
              <ShieldCheck className="h-3 w-3" aria-hidden />
              {t('Awaiting Signature')}
            </span>
          )
        }
        size="2xl"
        flush
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <span className="hidden text-xs text-muted-foreground sm:inline">
              {treatment.procedureName}
            </span>
            <div className="ml-auto flex items-center gap-2">
              <Button type="button" variant="secondary" onClick={onClose}>
                {t('Close')}
              </Button>
              <Button type="button" variant="primary" onClick={handlePrint}>
                <Printer className="h-4 w-4" aria-hidden />
                {t('Print A4 Consent PDF')}
              </Button>
            </div>
          </div>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Template Picker + Paper Preview */}
          <div className="space-y-4 bg-surface-muted/50 p-4 sm:p-6 dark:bg-black/25 lg:col-span-7 lg:max-h-[68vh] lg:overflow-y-auto">
            <div className="flex flex-wrap items-center gap-1.5">
              {TEMPLATES.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => setTemplateType(item.type)}
                  className={cn(
                    'rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                    templateType === item.type
                      ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                      : 'border-border/80 bg-surface text-muted-foreground hover:border-border hover:text-foreground',
                  )}
                >
                  {item.type.replace(/_/g, ' ')}
                </button>
              ))}
            </div>

            <div className="space-y-4 rounded-xl border border-slate-200/90 bg-white p-5 sm:p-6 text-slate-900 shadow-sm ring-1 ring-black/[0.04]">
              <div className="border-b border-slate-200 pb-3">
                <h3 className="text-sm font-bold text-slate-900">{tpl.titleEn}</h3>
                <p className="mt-0.5 text-[11px] font-medium text-slate-500">{tpl.titleNe}</p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px]">
                <div>
                  <span className="block text-slate-500">{t('Patient')}</span>
                  <strong className="text-slate-900">{treatment.patientName}</strong>
                  {treatment.patientMrn && <span className="ml-1 font-mono text-slate-500">({treatment.patientMrn})</span>}
                </div>
                <div>
                  <span className="block text-slate-500">{t('Procedure')}</span>
                  <strong className="text-slate-900">{treatment.procedureName}</strong>
                </div>
                <div>
                  <span className="block text-slate-500">{t('Tooth / Site')}</span>
                  <strong className="font-mono text-slate-900">{treatment.toothNumbers || treatment.arch || 'Full Arch'}</strong>
                </div>
                <div>
                  <span className="block text-slate-500">{t('Dental Surgeon')}</span>
                  <strong className="text-slate-900">{treatment.performedBy || 'Attending Dentist'}</strong>
                </div>
              </div>

              <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-slate-800">
                {tpl.clauses.map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ol>

              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-800">
                {tpl.postOpAck}
              </p>
            </div>
          </div>

          {/* Right: Signatory Details + Digital Signature Panel */}
          <div className="flex flex-col justify-between space-y-5 border-t border-border/70 bg-surface p-5 sm:p-6 lg:col-span-5 lg:border-l lg:border-t-0">
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-foreground">{t('Consent Verification & Signature')}</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t('Record signatory details and capture digital consent for the medico-legal record.')}
                </p>
              </div>

              <div className="space-y-3">
                <Input
                  label={t('Signatory Name (Patient / Legal Guardian)')}
                  value={signedBy}
                  onChange={(e) => setSignedBy(e.target.value)}
                />
                <Input
                  label={t('Witness / Chair-Side Assistant (Optional)')}
                  placeholder={t('e.g. Dental Assistant Name')}
                  value={witnessName}
                  onChange={(e) => setWitnessName(e.target.value)}
                />
              </div>

              {effectiveSig ? (
                <div className="space-y-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                      {t('Verified Digital Signature')}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setLocalSignature(null);
                        setHasInk(false);
                      }}
                    >
                      {t('Re-sign')}
                    </Button>
                  </div>
                  <div className="flex items-center justify-center rounded-lg border border-slate-200 bg-white p-3">
                    <img
                      src={effectiveSig}
                      alt="Patient signature"
                      className="h-16 w-full object-contain"
                    />
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    <p className="font-medium text-foreground">{t('Signed by')}: {signedBy || treatment.consentSignedBy}</p>
                    <p>{t('Session')}: {treatment.sessionNumber} · {effectiveDate}</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-foreground">{t('Patient / Guardian Signature')}</span>
                    <button
                      type="button"
                      onClick={clearPad}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <Eraser className="h-3 w-3" />
                      {t('Clear')}
                    </button>
                  </div>
                  <div className="relative overflow-hidden rounded-xl border border-dashed border-slate-300 bg-white shadow-inner dark:border-slate-600">
                    <canvas
                      ref={canvasRef}
                      width={640}
                      height={160}
                      onPointerDown={onPointerDown}
                      onPointerMove={onPointerMove}
                      onPointerUp={onPointerUp}
                      onPointerLeave={onPointerUp}
                      className="relative z-10 block h-36 w-full touch-none cursor-crosshair"
                    />
                    <div className="pointer-events-none absolute inset-x-5 bottom-6 flex items-end border-b border-slate-200 pb-1">
                      <span className="select-none font-serif text-sm leading-none text-slate-300">×</span>
                    </div>
                    {!hasInk && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-xs text-slate-400">
                        {t('Sign here with mouse, finger, or stylus')}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {!effectiveSig && (
              <div className="space-y-2.5 border-t border-border/70 pt-4">
                <Button
                  type="button"
                  variant="primary"
                  className="w-full"
                  onClick={handleSignSave}
                  disabled={saving || !hasInk}
                >
                  <FileCheck2 className="h-4 w-4" aria-hidden />
                  {saving ? t('Saving...') : t('Save Digital Consent')}
                </Button>
                <p className="text-center text-[11px] text-muted-foreground">
                  {t('Signature is recorded with timestamp and embedded directly on the printable A4 form.')}
                </p>
              </div>
            )}
          </div>
        </div>
      </Modal>

      {printing && (
        <PrintPortal>
          <div className="bg-white p-8 text-slate-900 space-y-5 text-xs">
            <PrintLetterhead
              documentTitle="INFORMED DENTAL CONSENT"
            />
            <div className="text-center border-y border-slate-300 py-2">
              <h2 className="text-sm font-bold uppercase tracking-wide">{tpl.titleEn}</h2>
              <p className="text-[11px] text-slate-600 mt-0.5">{tpl.titleNe}</p>
            </div>

            <div className="grid grid-cols-2 gap-2 border border-slate-300 rounded p-3 text-[11px]">
              <div><span className="text-slate-500">Patient Name:</span> <strong>{treatment.patientName}</strong></div>
              <div><span className="text-slate-500">MRN / Ref:</span> <strong className="font-mono">{treatment.patientMrn || 'Walk-In'} · {treatment.sessionNumber}</strong></div>
              <div><span className="text-slate-500">Procedure:</span> <strong>{treatment.procedureName}</strong></div>
              <div><span className="text-slate-500">Tooth / Arch:</span> <strong className="font-mono">{treatment.toothNumbers || treatment.arch || 'Full Arch'}</strong></div>
              <div><span className="text-slate-500">Dental Surgeon:</span> <strong>{treatment.performedBy || 'Attending Dental Surgeon'}{doctorNmc ? ` (${doctorNmc})` : ''}</strong></div>
              <div><span className="text-slate-500">Date:</span> <strong className="font-mono">{effectiveDate}</strong></div>
            </div>

            <ol className="list-decimal space-y-2 pl-5 leading-relaxed text-[11px]">
              {tpl.clauses.map((c, idx) => (
                <li key={idx}>{c}</li>
              ))}
            </ol>

            <p className="border border-slate-300 bg-slate-50 rounded p-2.5 text-[11px] font-medium">
              {tpl.postOpAck}
            </p>

            <div className="grid grid-cols-3 gap-6 pt-8 text-[11px]">
              <div className="space-y-1">
                <div className="h-14 flex items-end justify-center border-b border-slate-400 pb-1">
                  {effectiveSig && (
                    <img src={effectiveSig} alt="Signature" className="max-h-12 object-contain" />
                  )}
                </div>
                <p className="font-semibold text-center">{signedBy || treatment.patientName}</p>
                <p className="text-center text-slate-500">Patient / Legal Guardian Signature</p>
              </div>
              <div className="space-y-1">
                <div className="h-14 border-b border-slate-400" />
                <p className="font-semibold text-center">{witnessName || 'Witness / Assistant'}</p>
                <p className="text-center text-slate-500">Witness Signature</p>
              </div>
              <div className="space-y-1">
                <div className="h-14 border-b border-slate-400" />
                <p className="font-semibold text-center">{treatment.performedBy || 'Dental Surgeon'}</p>
                <p className="text-center text-slate-500">Attending Dentist{doctorNmc ? ` · ${doctorNmc}` : ''}</p>
              </div>
            </div>
          </div>
        </PrintPortal>
      )}
    </>
  );
}
