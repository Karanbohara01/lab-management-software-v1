import type { PhysioTreatmentPlan, PhysioVisit } from './api';
import { CONTRAINDICATIONS, parseContraindications, parsePainMap } from './BodyPainMap';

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

export function printPhysioPrescriptionAndCard(opts: {
  clinicName: string;
  clinicAddress: string;
  clinicPhone: string;
  clinicPan?: string;
  visit?: PhysioVisit | null;
  plan?: PhysioTreatmentPlan | null;
}) {
  const { clinicName, clinicAddress, clinicPhone, clinicPan, visit, plan } = opts;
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
</style>
</head>
<body>
  <header>
    <div>
      <h1>${esc(clinicName)}</h1>
      <div class="sub">${esc([clinicAddress, clinicPhone ? 'Tel: ' + clinicPhone : '', clinicPan ? 'PAN: ' + clinicPan : ''].filter(Boolean).join(' · '))}</div>
    </div>
    <div class="meta">
      <div class="badge">Physiotherapy Rx &amp; Attendance Card</div>
      <div>Date: ${esc(new Date().toLocaleDateString())}</div>
      <div>Ref: ${esc(visit?.visitNumber || plan?.planNumber || '—')}</div>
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
<strong>ROM / Goniometry:</strong> ${esc(visit?.romNotes || '—')}${painPoints.length ? `\n<strong>Pain Map Sites:</strong> ${esc(painPoints.map((p) => p.label).join(', '))}` : ''}</div>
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
