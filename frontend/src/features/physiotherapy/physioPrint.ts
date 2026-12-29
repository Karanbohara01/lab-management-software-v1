import QRCode from 'qrcode';
import type { PhysioModality, PhysioSession, PhysioTreatmentPlan, PhysioVisit } from './api';
import { CONTRAINDICATIONS, parseContraindications, parsePainMap } from './BodyPainMap';
import { buildVasTrendSvgForPrint, extractVasSeries } from './PhysioProgressChart';

export interface PhysioClinicalTemplate {
  key: string;
  label: string;
  bodyRegion: string;
  diagnosis: string;
  romNotes: string;
  mmtGrade: string;
  modalities: string;
  homeExerciseEnNe: string;
}

export const PHYSIO_TEMPLATES: PhysioClinicalTemplate[] = [
  {
    key: 'LUMBAR_SCIATICA',
    label: 'Lumbar Disc / Sciatica',
    bodyRegion: 'Lumbar Spine (L4–L5)',
    diagnosis: 'Lumbar Disc Prolapse with Radiculopathy (Sciatica)',
    romNotes: 'Lumbar flexion 45°, Extension 15°, SLR +ve at 40°',
    mmtGrade: '4/5 (Good)',
    modalities: 'ICT/ILT Traction (P2) + UST (P3) + IFT (P2) + Core Stabilization Exercise',
    homeExerciseEnNe:
      '1. McKenzie Prone Press-Ups: 10 reps × 2 daily (घोप्टो परेर ढाड तन्काउने व्यायाम — बिहान र बेलुका १०-१० पटक)\n2. Pelvic Tilts & Bridging: 10 reps × 2 daily (कम्मर उठाउने व्यायाम — १० पटक)\n3. Avoid forward bending & heavy lifting; use lumbar support belt while travelling (अगाडि नझुक्ने र गह्रौं सामान नउठाउने)',
  },
  {
    key: 'OA_KNEE',
    label: 'OA Knee (Arthritis)',
    bodyRegion: 'Bilateral Knee',
    diagnosis: 'Osteoarthritis Knee Grade II',
    romNotes: 'Knee flexion 105°, terminal extension lag 5°, mild crepitus',
    mmtGrade: '4/5 (Good)',
    modalities: 'UST (P2) + MHT (P2) + SWD + Quadriceps Strengthening',
    homeExerciseEnNe:
      '1. Isometric Quad Sets: Hold 10 sec × 15 reps, 3× daily (घुँडा मुनि तौलिया राखेर थिच्ने — १० सेकेन्ड रोक्ने, दिनमा ३ पटक)\n2. Straight Leg Raise (SLR): 10 reps × 2 daily (खुट्टा सिधा उठाउने व्यायाम — १०-१० पटक)\n3. Warm compress 15 min before bed; avoid squatting & cross-legged sitting (सुत्नुअघि १५ मिनेट तातो सेक्ने; पलेँटी नकस्ने)',
  },
  {
    key: 'FROZEN_SHOULDER',
    label: 'Frozen Shoulder',
    bodyRegion: 'Right Shoulder',
    diagnosis: 'Adhesive Capsulitis (Frozen Shoulder)',
    romNotes: 'Abduction 85°, Flexion 100°, External Rotation 20°',
    mmtGrade: '4/5 (Good)',
    modalities: 'MHT (P2) + UST (P2) + Joint Mobilization + Stretching Exercise',
    homeExerciseEnNe:
      '1. Codman Pendulum Exercise: 2 min × 3 daily (हात झुण्ड्याएर गोलो घुमाउने व्यायाम — दिनमा ३ पटक)\n2. Wall Finger Climbing: 10 reps × 2 daily (भित्तामा औँला चढाउने व्यायाम — १०-१० पटक)\n3. Towel Stretch behind back: Hold 15 sec × 5 reps (तौलियाले काँध तन्काउने व्यायाम)',
  },
  {
    key: 'CERVICAL_SPONDYLOSIS',
    label: 'Cervical Spondylosis',
    bodyRegion: 'Cervical Spine',
    diagnosis: 'Cervical Spondylosis with Upper Trapezius Spasm',
    romNotes: 'Cervical rotation 50° B/L, lateral flexion restricted',
    mmtGrade: '4/5 (Good)',
    modalities: 'ICT/CCT Traction (P1) + MHT (P2) + TENS (P2) + MFRT',
    homeExerciseEnNe:
      '1. Chin Tucks: Hold 5 sec × 10 reps, 3× daily (चिउँडो भित्र तान्ने व्यायाम — दिनमा ३ पटक)\n2. Isometric Neck Exercises (All 4 directions): Hold 5 sec × 5 reps (गर्दनको चारैतिर दबाब दिने व्यायाम)\n3. Use thin cervical pillow; keep phone/laptop at eye level (पातलो सिरानी प्रयोग गर्ने)',
  },
  {
    key: 'POST_STROKE_REHAB',
    label: 'Post-Stroke Neuro Rehab',
    bodyRegion: 'Left Upper & Lower Limb',
    diagnosis: 'Post-CVA Hemiparesis — Neuro Rehabilitation',
    romNotes: 'Shoulder abduction 65° assisted, ankle dorsiflexion trace',
    mmtGrade: '3/5 (Fair)',
    modalities: 'Neuro Rehabilitation + Tilt Table + MS (P3) + PM (P4)',
    homeExerciseEnNe:
      '1. Assisted Passive ROM of affected arm & leg: 10 reps × 2 daily (परिवारको सहायताले हातखुट्टा चलाउने व्यायाम)\n2. Sit-to-Stand Balance Training with support: 10 reps × 2 daily (सहारा लिएर उठ्ने-बस्ने अभ्यास)\n3. Positioning affected arm on pillow to prevent shoulder subluxation (हातलाई सिरानीमा राखेर आराम दिने)',
  },
  {
    key: 'BELLS_PALSY',
    label: "Bell's Palsy (Facial)",
    bodyRegion: 'Face / Facial Nerve (CN VII)',
    diagnosis: "Bell's Palsy (Lower Motor Neuron Facial Palsy)",
    romNotes: 'Incomplete eye closure, diminished nasolabial fold',
    mmtGrade: '2/5 (Poor)',
    modalities: 'MS Face (Facial Stimulation) + IRR + Facial Neuromuscular Retraining',
    homeExerciseEnNe:
      '1. Mirror Facial Exercises: Raise eyebrows, smile, puff cheeks, blow whistle — 10 reps × 3 daily (ऐना हेरेर अनुहारको व्यायाम — आँखीभौँ उठाउने, मुस्कुराउने, गाला फुलाउने)\n2. Eye protection with lubricating drops & night eye patch (आँखाको सुरक्षा र थोपा हाल्ने)',
  },
];

export const DEFAULT_MACHINE_PARAMS: Record<string, string> = {
  UST: '1 MHz · 1.5 W/cm² · Continuous · 8 min',
  IFT: '4 kHz · 80–100 Hz Sweep · 15 min',
  TENS: '80 Hz · 150 µs · Conventional · 20 min',
  'ICT-ILT-CCT': 'Intermittent Traction · 12 kg · 15 min',
  MHT: 'Hydrocollator Moist Pack · 15–20 min',
  SWD: 'Pulsed / Continuous · Comfortable warmth · 15 min',
  LASER: '810 nm · 4 J/cm² · 5 min',
  MS: 'Faradic / Galvanic · 30 contractions',
  'MS-FACE': 'Facial Motor Points · Gentle IG · 10 min',
};

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function printHtmlViaIframe(html: string) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 300);
  };
  iframe.contentWindow.onafterprint = cleanup;
  window.setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    window.setTimeout(cleanup, 60_000);
  }, 120);
}

export async function printPhysioPrescriptionAndCard(opts: {
  clinicName: string;
  clinicAddress: string;
  clinicPhone: string;
  clinicPan?: string;
  visit?: PhysioVisit | null;
  plan?: PhysioTreatmentPlan | null;
  portalUrl?: string | null;
}) {
  const { clinicName, clinicAddress, clinicPhone, clinicPan, visit, plan, portalUrl } = opts;
  let qrDataUrl: string | null = null;
  if (portalUrl) {
    try {
      qrDataUrl = await QRCode.toDataURL(portalUrl, { width: 120, margin: 1 });
    } catch {
      qrDataUrl = null;
    }
  }
  const patientName = visit?.patientName || plan?.patientName || 'Patient';
  const patientMrn = visit?.patientMrn || plan?.patientMrn || '—';
  const patientPhone = visit?.patientPhone || plan?.patientPhone || '—';
  const doctorName = visit?.doctorName || plan?.therapistName || 'Physiotherapist';
  const diagnosis = visit?.diagnosis || plan?.diagnosis || '—';
  const bodyRegion = visit?.bodyRegion || plan?.bodyRegion || '—';
  const painPoints = parsePainMap(visit?.bodyPainMapJson);
  const contras = parseContraindications(visit?.contraindicationsJson);
  const contraLabels = CONTRAINDICATIONS.filter((c) => contras.includes(c.key)).map((c) => c.label);
  const plannedCount = Math.min(20, Math.max(10, plan?.plannedSessions ?? 10));
  const completedCount = plan?.completedSessions ?? 0;

  const boxes = Array.from({ length: plannedCount }, (_, idx) => {
    const num = idx + 1;
    const done = num <= completedCount;
    return `<div class="stamp ${done ? 'done' : ''}">
      <div class="snum">Day ${num}</div>
      <div class="smark">${done ? '✓ DONE' : 'Date / Sign'}</div>
    </div>`;
  }).join('');

  const html = `<!DOCTYPE html>
<html>
<head>
<title>Physiotherapy Prescription &amp; Attendance Card — ${esc(patientName)}</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; font-size: 11px; line-height: 1.5; margin: 0; }
  header { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
  h1 { margin: 0; font-size: 17px; }
  .sub { font-size: 10px; color: #475569; margin-top: 2px; }
  .meta { text-align: right; font-size: 10px; color: #475569; }
  .meta .badge { font-size: 11px; font-weight: 700; color: #0284c7; text-transform: uppercase; }
  .pgrid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; margin-bottom: 12px; }
  .lbl { display: block; font-size: 9px; text-transform: uppercase; color: #64748b; }
  .val { font-weight: 600; font-size: 11px; }
  .alert { border: 1.5px solid #dc2626; background: #fef2f2; color: #991b1b; padding: 6px 10px; border-radius: 6px; margin-bottom: 12px; font-size: 10.5px; }
  h3 { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; background: #f1f5f9; border-left: 3px solid #0284c7; padding: 4px 8px; margin: 10px 0 6px; }
  .box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; white-space: pre-wrap; margin-bottom: 10px; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .stamps { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin-top: 6px; }
  .stamp { border: 1px dashed #94a3b8; border-radius: 6px; padding: 6px; text-align: center; min-height: 46px; }
  .stamp.done { border: 1.5px solid #16a34a; background: #f0fdf4; color: #166534; }
  .snum { font-size: 9.5px; font-weight: 700; }
  .smark { font-size: 9px; margin-top: 6px; color: #64748b; }
  .stamp.done .smark { color: #15803d; font-weight: 700; }
  footer { margin-top: 18px; padding-top: 8px; border-top: 1px dashed #94a3b8; display: flex; justify-content: space-between; font-size: 10px; color: #475569; }
  .qrWrap { display: flex; align-items: center; gap: 10px; border: 1px solid #cbd5e1; background: #f8fafc; border-radius: 6px; padding: 6px 8px; }
  .qrWrap img { width: 64px; height: 64px; display: block; border-radius: 4px; background: #fff; padding: 2px; border: 1px solid #e2e8f0; }
  .qrText { font-size: 9.5px; color: #334155; max-width: 190px; }
  .qrText strong { display: block; color: #0284c7; font-size: 10px; margin-bottom: 2px; }
</style>
</head>
<body>
  <header>
    <div>
      <h1>${esc(clinicName)}</h1>
      <div class="sub">${esc([clinicAddress, clinicPhone ? 'Tel: ' + clinicPhone : '', clinicPan ? 'PAN: ' + clinicPan : ''].filter(Boolean).join(' · '))}</div>
    </div>
    <div style="display:flex;align-items:center;gap:10px;">
      <div class="meta">
        <div class="badge">Physiotherapy Rx &amp; Attendance Card</div>
        <div>Date: ${esc(new Date().toLocaleDateString())}</div>
        <div>Ref: ${esc(visit?.visitNumber || plan?.planNumber || '—')}</div>
      </div>
      ${
        qrDataUrl
          ? `<div class="qrWrap">
               <img src="${qrDataUrl}" alt="Patient Exercise Portal QR"/>
               <div class="qrText">
                 <strong>Scan for Home Exercises</strong>
                 Open on your phone for EN/नेपाली exercises &amp; live remaining sessions.
               </div>
             </div>`
          : ''
      }
    </div>
  </header>

  <div class="pgrid">
    <div><span class="lbl">Patient Name</span><span class="val">${esc(patientName)}</span></div>
    <div><span class="lbl">MRN / Phone</span><span class="val">${esc(patientMrn)} · ${esc(patientPhone)}</span></div>
    <div><span class="lbl">Physiotherapist</span><span class="val">${esc(doctorName)}</span></div>
    <div><span class="lbl">Affected Region</span><span class="val">${esc(bodyRegion)}</span></div>
  </div>

  ${contraLabels.length ? `<div class="alert"><strong>SAFETY PRECAUTION / CONTRAINDICATIONS:</strong> ${esc(contraLabels.join(', '))} — Inform therapist before every electrotherapy session.</div>` : ''}

  <div class="grid2">
    <div>
      <h3>Clinical Assessment</h3>
      <div class="box"><strong>Diagnosis:</strong> ${esc(diagnosis)}
<strong>VAS Pain Score:</strong> ${visit?.vasPainScore != null ? `${visit.vasPainScore} / 10` : (plan?.baselineVasPain != null ? `${plan.baselineVasPain} / 10` : '—')}   |   <strong>MMT:</strong> ${esc(visit?.mmtGrade || '—')}
<strong>ROM / Goniometry:</strong> ${esc(visit?.romNotes || '—')}${visit?.outcomeScale && visit?.outcomeScore != null ? `\n<strong>Outcome Index:</strong> ${esc(visit.outcomeScale)} ${esc(visit.outcomeScore)}%${visit.outcomeInterpretation ? ` (${esc(visit.outcomeInterpretation)})` : ''}` : ''}${painPoints.length ? `\n<strong>Pain Map Sites:</strong> ${esc(painPoints.map((p) => p.label).join(', '))}` : ''}${visit?.consentSigned ? `\n<strong>Patient Consent:</strong> ✓ Signed by ${esc(visit.consentSignerName || patientName)} (${esc(visit.consentProcedure || 'Physiotherapy')})` : ''}</div>
    </div>
    <div>
      <h3>Recommended Therapy Protocol</h3>
      <div class="box">${esc(plan?.recommendedModalities || visit?.clinicalNotes || 'As scheduled by physiotherapist per P1–P6 rate chart.')}
${plan ? `\n<strong>Plan:</strong> ${plan.plannedSessions} sessions (${esc(plan.frequency)})${plan.billingMode === 'PREPAID_PACKAGE' ? ` · PREPAID PACKAGE (${esc(plan.packagePaymentStatus)})` : ''}` : ''}</div>
    </div>
  </div>

  <h3>Home Exercise Prescription (घरमा गर्ने व्यायाम / Home Exercises)</h3>
  <div class="box">${esc(visit?.homeExercisePlan || 'Perform gentle range-of-motion exercises twice daily as demonstrated. Apply warm/cold pack as advised and avoid pain-provoking postures.')}</div>

  <h3>Physiotherapy Session Attendance Card (${completedCount} / ${plannedCount} Completed)</h3>
  <div class="stamps">${boxes}</div>

  <footer>
    <div>Please bring this card on every physiotherapy visit.</div>
    <div>Physiotherapist Signature: ___________________________</div>
  </footer>
</body>
</html>`;

  printHtmlViaIframe(html);
}

export function sharePhysioWhatsApp(opts: {
  clinicName: string;
  patientName: string;
  phone?: string | null;
  diagnosis?: string | null;
  modalities?: string | null;
  homeExercise?: string | null;
}) {
  const digits = (opts.phone || '').replace(/\D/g, '');
  const phoneParam = digits.length === 10 ? `977${digits}` : digits;
  const lines = [
    `*${opts.clinicName} — Physiotherapy Care Plan*`,
    `Patient: ${opts.patientName}`,
    opts.diagnosis ? `Diagnosis: ${opts.diagnosis}` : '',
    opts.modalities ? `Therapy Protocol: ${opts.modalities}` : '',
    opts.homeExercise ? `\n*Home Exercises (घरमा गर्ने व्यायाम):*\n${opts.homeExercise}` : '',
    `\nGet well soon! Please bring your attendance card on your next visit.`,
  ].filter(Boolean);
  const url = `https://wa.me/${phoneParam}?text=${encodeURIComponent(lines.join('\n'))}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function shareMissedSessionWhatsApp(opts: {
  clinicName: string;
  patientName: string;
  phone?: string | null;
  diagnosis: string;
  completedSessions: number;
  plannedSessions: number;
  daysOverdue: number;
}) {
  const digits = (opts.phone || '').replace(/\D/g, '');
  const phoneParam = digits.length === 10 ? `977${digits}` : digits;
  const remaining = Math.max(0, opts.plannedSessions - opts.completedSessions);
  const msg = [
    `Namaste ${opts.patientName} ji`,
    `Gentle follow-up reminder from *${opts.clinicName}*.`,
    ``,
    `You have completed *${opts.completedSessions} of ${opts.plannedSessions}* physiotherapy sessions for *${opts.diagnosis}* (${remaining} remaining), and it has been *${opts.daysOverdue} days* since your last visit.`,
    `Regular sessions help achieve faster, lasting pain relief.`,
    ``,
    `नमस्ते ${opts.patientName} ज्यू — *${opts.clinicName}* बाट सम्झना। तपाईंको *${opts.plannedSessions}* मध्ये *${opts.completedSessions}* सेसन पूरा भइसकेको छ। नियमित थेरापीले छिटो आराम मिल्ने भएकोले कृपया आज/भोलि समय मिलाएर क्लिनिकमा आउनुहोला।`,
  ].join('\n');
  const url = `https://wa.me/${phoneParam}?text=${encodeURIComponent(msg)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function printPhysioDischargeSummary(opts: {
  clinicName: string;
  clinicAddress: string;
  clinicPhone: string;
  clinicPan?: string;
  plan: PhysioTreatmentPlan;
  visit?: PhysioVisit | null;
  sessions: PhysioSession[];
}) {
  const { clinicName, clinicAddress, clinicPhone, clinicPan, plan, visit, sessions } = opts;
  const planSessions = [...sessions]
    .filter((s) => s.status !== 'CANCELLED')
    .sort((a, b) => (a.sessionIndex ?? 999) - (b.sessionIndex ?? 999) || a.sessionDate.localeCompare(b.sessionDate));

  const vasSeries = extractVasSeries(planSessions, plan.baselineVasPain, plan.startDate);
  const svgChart = buildVasTrendSvgForPrint(vasSeries);
  const firstVas = vasSeries[0]?.preVas ?? plan.baselineVasPain;
  const lastVas = vasSeries[vasSeries.length - 1]?.postVas ?? plan.latestVasPain ?? firstVas;
  const dropPct =
    firstVas != null && lastVas != null && firstVas > 0
      ? Math.round(((firstVas - lastVas) / firstVas) * 100)
      : null;

  const sessionRows = planSessions
    .map(
      (s, idx) => `<tr>
        <td>#${s.sessionIndex ?? idx + 1}</td>
        <td>${esc(s.sessionDate)}</td>
        <td>${esc(s.items.map((i) => `${i.modalityCode} (${i.tierCode})${i.machineParams ? ` — ${i.machineParams}` : ''}`).join('; '))}</td>
        <td>${s.preVasPain ?? '—'} → <strong>${s.postVasPain ?? '—'}</strong></td>
        <td>${esc(s.romProgress || s.sessionNotes || '—')}</td>
      </tr>`,
    )
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
<title>Physiotherapy Rehab Progress &amp; Discharge Summary — ${esc(plan.patientName)}</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; font-size: 10.5px; line-height: 1.48; margin: 0; }
  header { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 10px; }
  h1 { margin: 0; font-size: 16.5px; }
  .sub { font-size: 9.5px; color: #475569; margin-top: 2px; }
  .badge { font-size: 11px; font-weight: 700; color: #059669; text-transform: uppercase; text-align: right; }
  .grid4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; margin-bottom: 10px; }
  .kpiRow { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 10px; }
  .kpi { border: 1px solid #cbd5e1; border-radius: 6px; padding: 7px 9px; background: #fff; }
  .kpi .k { font-size: 8.5px; text-transform: uppercase; color: #64748b; }
  .kpi .v { font-size: 13px; font-weight: 700; color: #0f172a; margin-top: 2px; }
  .kpi.good .v { color: #059669; }
  .lbl { display: block; font-size: 8.5px; text-transform: uppercase; color: #64748b; }
  .val { font-weight: 600; font-size: 10.5px; }
  h3 { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.05em; background: #f1f5f9; border-left: 3px solid #059669; padding: 4px 8px; margin: 10px 0 6px; }
  .box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; white-space: pre-wrap; margin-bottom: 8px; }
  .chartBox { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; margin-bottom: 10px; background: #fff; }
  table { width: 100%; border-collapse: collapse; font-size: 9.5px; margin-bottom: 10px; }
  th, td { border: 1px solid #cbd5e1; padding: 5px 6px; text-align: left; vertical-align: top; }
  th { background: #f1f5f9; font-size: 9px; text-transform: uppercase; }
  .sigRow { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 14px; padding-top: 8px; border-top: 1px dashed #94a3b8; font-size: 9.5px; color: #475569; }
  .sigImg { max-height: 44px; border: 1px solid #e2e8f0; border-radius: 4px; padding: 2px; background: #fff; display: block; margin-bottom: 2px; }
</style>
</head>
<body>
  <header>
    <div>
      <h1>${esc(clinicName)}</h1>
      <div class="sub">${esc([clinicAddress, clinicPhone ? 'Tel: ' + clinicPhone : '', clinicPan ? 'PAN: ' + clinicPan : ''].filter(Boolean).join(' · '))}</div>
    </div>
    <div style="text-align:right">
      <div class="badge">Rehabilitation Progress &amp; Discharge Summary</div>
      <div class="sub">Plan: ${esc(plan.planNumber)} · Printed: ${esc(new Date().toLocaleDateString())}</div>
    </div>
  </header>

  <div class="grid4">
    <div><span class="lbl">Patient</span><span class="val">${esc(plan.patientName)}</span></div>
    <div><span class="lbl">MRN / Phone</span><span class="val">${esc(plan.patientMrn || '—')} · ${esc(plan.patientPhone || '—')}</span></div>
    <div><span class="lbl">Treating Physiotherapist</span><span class="val">${esc(plan.therapistName)}</span></div>
    <div><span class="lbl">Treatment Period</span><span class="val">${esc(plan.startDate)} → ${esc(plan.endDate || plan.lastSessionDate || 'Ongoing')}</span></div>
  </div>

  <div class="kpiRow">
    <div class="kpi"><div class="k">Sessions Completed</div><div class="v">${plan.completedSessions} / ${plan.plannedSessions}</div></div>
    <div class="kpi good"><div class="k">VAS Pain Progress</div><div class="v">${firstVas ?? '—'} → ${lastVas ?? '—'} / 10${dropPct != null && dropPct > 0 ? ` (↓${dropPct}%)` : ''}</div></div>
    <div class="kpi"><div class="k">Functional Outcome Score</div><div class="v">${visit?.outcomeScale && visit?.outcomeScore != null ? `${esc(visit.outcomeScale)} ${esc(visit.outcomeScore)}%` : 'Not Scored'}</div></div>
    <div class="kpi"><div class="k">Rehab Status</div><div class="v">${esc(plan.status)}</div></div>
  </div>

  <div class="box"><strong>Diagnosis:</strong> ${esc(plan.diagnosis)}${plan.bodyRegion ? ` (${esc(plan.bodyRegion)})` : ''}
<strong>Recommended Protocol:</strong> ${esc(plan.recommendedModalities || '—')}${visit?.outcomeInterpretation ? `\n<strong>Outcome Interpretation:</strong> ${esc(visit.outcomeInterpretation)}` : ''}${visit?.romNotes ? `\n<strong>Baseline ROM / MMT:</strong> ${esc(visit.romNotes)}${visit.mmtGrade ? ` · MMT ${esc(visit.mmtGrade)}` : ''}` : ''}</div>

  ${svgChart ? `<h3>Visual VAS Pain Recovery Curve (Pre-Session Amber Dashed vs Post-Session Emerald)</h3><div class="chartBox">${svgChart}</div>` : ''}

  ${planSessions.length ? `<h3>Session-by-Session Therapy &amp; ROM Progression Log</h3>
  <table>
    <thead><tr><th>Day</th><th>Date</th><th>Modalities &amp; Machine Parameters</th><th>VAS</th><th>ROM / Progress Notes</th></tr></thead>
    <tbody>${sessionRows}</tbody>
  </table>` : ''}

  <h3>Discharge Advice &amp; Home Maintenance Exercises (घरमा जारी राख्ने व्यायाम)</h3>
  <div class="box">${esc(visit?.homeExercisePlan || 'Continue daily mobility and strengthening exercises as demonstrated. Return for review if symptoms recur.')}</div>

  <div class="sigRow">
    <div>
      ${visit?.consentSigned && visit?.consentSignatureData ? `<img src="${visit.consentSignatureData}" class="sigImg" alt="Consent Signature"/><div>Patient Consent Verified: ${esc(visit.consentSignerName || plan.patientName)}</div>` : '<div>Patient / Attendant Acknowledgement: _____________________</div>'}
    </div>
    <div style="text-align:right">
      <div style="margin-bottom:20px;"></div>
      <div><strong>${esc(plan.therapistName)}</strong> · Authorized Physiotherapist Signature</div>
    </div>
  </div>
</body>
</html>`;

  printHtmlViaIframe(html);
}

/**
 * 1-Click Printable Nepal Physiotherapy Citizen Charter (नागरिक वडा-पत्र) Wall Poster.
 * Renders an official A4 Landscape poster dynamically populated from the clinic's live P1–P6 catalog.
 */
export function printCitizenCharterPoster(opts: {
  clinicName: string;
  clinicAddress: string;
  clinicPhone: string;
  clinicPan?: string;
  clinicReg?: string;
  catalog: PhysioModality[];
}) {
  const { clinicName, clinicAddress, clinicPhone, clinicPan, clinicReg, catalog } = opts;
  const active = catalog.filter((m) => m.active !== false);
  const tieredOrLeft = active.filter((m) => m.hasTiers || m.priceP2 != null || ['WAX', 'MS-FACE', 'PHYSIO', 'EXERCISE', 'STRETCHING', 'MOBILIZATION', 'MANUAL'].includes(m.code));
  const rightSingles = active.filter((m) => !tieredOrLeft.some((x) => x.id === m.id));

  const fmtRate = (v: number | null | undefined) => (v != null && v > 0 ? String(Math.round(v)) : '');

  const rowCount = Math.max(tieredOrLeft.length, rightSingles.length, 4);
  const policyRows = [
    ['१.', 'सोधपुछ, नाम दर्ता, बिलिङ', 'OPD Charge 600'],
    ['२.', 'बहिरङ सेवा, जाँच परामर्श', 'नेपाल सरकारले तोके बमोजिम'],
    ['३.', 'उपचार तथा थेरापी सेवा', 'रेट लिस्ट अनुसार'],
    ['४.', 'जेष्ठ नागरिकलाई उपचारमा १५% छुटको व्यवस्था छ र साथै असहाय र असक्तलाई निशुल्क उपचार गरिन्छ ।', '१५% छुट / निशुल्क'],
  ];

  const tableRows = Array.from({ length: rowCount }, (_, i) => {
    const pol = policyRows[i];
    const leftM = tieredOrLeft[i];
    const rightM = rightSingles[i];
    return `<tr>
      <td class="c">${pol ? esc(pol[0]) : ''}</td>
      <td class="pol">${pol ? esc(pol[1]) : ''}</td>
      <td class="c">${pol ? esc(pol[2]) : ''}</td>
      <td class="mname">${leftM ? esc(leftM.code.replace(/-/g, '/')) : ''}</td>
      <td class="num">${leftM ? fmtRate(leftM.priceP1) : ''}</td>
      <td class="num">${leftM ? fmtRate(leftM.priceP2) : ''}</td>
      <td class="num">${leftM ? fmtRate(leftM.priceP3) : ''}</td>
      <td class="num">${leftM ? fmtRate(leftM.priceP4) : ''}</td>
      <td class="num">${leftM ? fmtRate(leftM.priceP5) : ''}</td>
      <td class="num">${leftM ? fmtRate(leftM.priceP6) : ''}</td>
      <td class="mname">${rightM ? esc(rightM.code.replace(/-/g, ' ')) : ''}</td>
      <td class="num">${rightM ? fmtRate(rightM.priceP1) : ''}</td>
    </tr>`;
  }).join('');

  const html = `<!DOCTYPE html>
<html>
<head>
<title>नागरिक वडा-पत्र (Citizen Charter) — ${esc(clinicName)}</title>
<style>
  @page { size: A4 landscape; margin: 8mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', Roboto, 'Noto Sans Devanagari', sans-serif; color: #0f172a; margin: 0; font-size: 10px; }
  .frame { border: 2px solid #1e3a8a; border-radius: 8px; padding: 10px 14px; }
  .topmeta { display: flex; justify-content: space-between; font-size: 10.5px; font-weight: 700; color: #1e293b; margin-bottom: 4px; }
  .titleWrap { text-align: center; margin-bottom: 8px; }
  .titleWrap h1 { margin: 0; font-size: 24px; font-weight: 800; color: #1e3a8a; letter-spacing: 0.02em; }
  .titleWrap .addr { font-size: 13px; font-weight: 700; color: #1e293b; margin-top: 2px; }
  .banner { display: inline-block; margin-top: 6px; background: #dc2626; color: #ffffff; font-size: 16px; font-weight: 800; padding: 4px 28px; border-radius: 6px; letter-spacing: 0.04em; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  th, td { border: 1px solid #0f172a; padding: 3.5px 5px; vertical-align: middle; }
  th { background: #f1f5f9; font-size: 10px; font-weight: 800; text-align: center; color: #0f172a; }
  td.c { text-align: center; font-weight: 600; }
  td.pol { font-size: 9.5px; max-width: 175px; }
  td.mname { font-weight: 700; font-size: 9.5px; white-space: nowrap; }
  td.num { text-align: center; font-family: ui-monospace, Menlo, monospace; font-weight: 700; font-size: 10.5px; min-width: 34px; }
  .note { margin-top: 10px; text-align: center; color: #dc2626; font-size: 13px; font-weight: 800; }
</style>
</head>
<body>
  <div class="frame">
    <div class="topmeta">
      <div>
        ${clinicPan ? `<div>पान नं. (PAN): ${esc(clinicPan)}</div>` : ''}
        ${clinicReg ? `<div>दर्ता नं. (Reg): ${esc(clinicReg)}</div>` : ''}
      </div>
      <div style="text-align:right">
        ${clinicPhone ? `<div>फोन नं.: ${esc(clinicPhone)}</div>` : ''}
      </div>
    </div>

    <div class="titleWrap">
      <h1>${esc(clinicName)}</h1>
      ${clinicAddress ? `<div class="addr">${esc(clinicAddress)}</div>` : ''}
      <div class="banner">नागरिक वडा-पत्र (Citizen Charter)</div>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width:28px;">क्र.सं.</th>
          <th>सेवा (Services)</th>
          <th>सेवा शुल्क</th>
          <th>TREATMENT NAME</th>
          <th>P1</th>
          <th>P2</th>
          <th>P3</th>
          <th>P4</th>
          <th>P5</th>
          <th>P6</th>
          <th>SPECIAL / SINGLE</th>
          <th>NPR</th>
        </tr>
      </thead>
      <tbody>${tableRows}</tbody>
    </table>

    <div class="note">नोट: कार्यालय समय बिहान ७ बजे देखि बेलुकी ७ बजे सम्म, शनिबार पनि हाम्रो सेवा खुल्ला हुन्छ ।</div>
  </div>
</body>
</html>`;

  printHtmlViaIframe(html);
}
