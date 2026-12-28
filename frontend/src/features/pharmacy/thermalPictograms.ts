export type DoseAmount = '0' | '0.5' | '1' | '2' | '5ml' | '10ml' | 'apply';
export type VisualForm = 'tablet' | 'syrup' | 'drops' | 'topical';
export type MealTiming = 'after' | 'before' | 'external' | 'none';
export type LabelPrintStyle = 'thermal' | 'color';

export interface VisualDosageSchedule {
  morning: DoseAmount;
  noon: DoseAmount;
  night: DoseAmount;
  form: VisualForm;
  meal: MealTiming;
}

export interface VisualScheduleInput {
  drugName?: string;
  dosageForm?: string;
  instructionsEn?: string;
  instructionsNp?: string;
  visualSchedule?: VisualDosageSchedule;
}

function esc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function inferVisualSchedule(input: VisualScheduleInput): VisualDosageSchedule {
  if (input.visualSchedule) return input.visualSchedule;

  const drug = `${input.drugName ?? ''} ${input.dosageForm ?? ''}`.toLowerCase();
  const sig = `${input.instructionsEn ?? ''} ${input.instructionsNp ?? ''}`.toLowerCase();

  let form: VisualForm = 'tablet';
  if (
    /\b(gel|cream|ointment|oint|lotion|spf|sunscreen|serum|face\s?wash|shampoo|foam|topical|apply)\b/.test(drug) ||
    /\bapply\b/.test(sig)
  ) {
    form = 'topical';
  } else if (/\b(drop|drops|eye|ear|ophthalmic|otic)\b/.test(`${drug} ${sig}`)) {
    form = 'drops';
  } else if (/\b(syrup|syp|susp|suspension|ml|teaspoon|spoon|liquid|oral\s?sol)\b/.test(`${drug} ${sig}`)) {
    form = 'syrup';
  }

  let meal: MealTiming = form === 'topical' ? 'external' : 'after';
  if (form === 'topical') {
    meal = 'external';
  } else if (/\b(before\s*(food|meal|meals)|empty\s*stomach|ac)\b|खाली\s*पेट/.test(sig)) {
    meal = 'before';
  } else if (/\b(after\s*(food|meal|meals)|pc)\b|खानापछि/.test(sig)) {
    meal = 'after';
  } else if (form === 'drops') {
    meal = 'none';
  }

  const defaultActive: DoseAmount =
    form === 'topical' ? 'apply' : form === 'syrup' ? (/\b10\s*ml\b/.test(sig) ? '10ml' : '5ml') : '1';

  let morning: DoseAmount = '0';
  let noon: DoseAmount = '0';
  let night: DoseAmount = '0';

  const triplet = sig.match(/\b(0|0\.5|½|1|2)\s*[-–/]\s*(0|0\.5|½|1|2)\s*[-–/]\s*(0|0\.5|½|1|2)\b/);
  if (triplet) {
    const mapAmt = (raw: string): DoseAmount => {
      if (raw === '0') return '0';
      if (form === 'topical') return 'apply';
      if (form === 'syrup') return /\b10\s*ml\b/.test(sig) ? '10ml' : '5ml';
      if (raw === '½' || raw === '0.5') return '0.5';
      if (raw === '2') return '2';
      return '1';
    };
    morning = mapAmt(triplet[1]!);
    noon = mapAmt(triplet[2]!);
    night = mapAmt(triplet[3]!);
  } else if (/\b(tds|3\s*times|thrice|तीन\s*पटक|३\s*पटक)\b/.test(sig)) {
    morning = defaultActive;
    noon = defaultActive;
    night = defaultActive;
  } else if (/\b(bd|bid|twice|2\s*times)\b|बिहान[-–\s]*बेलुका/.test(sig)) {
    morning = defaultActive;
    noon = '0';
    night = defaultActive;
  } else if (/\b(hs|bedtime|night|pm)\b|राती|सुत्ने/.test(sig)) {
    morning = '0';
    noon = '0';
    night = defaultActive;
  } else if (/\b(od|once|morning|empty\s*stomach)\b|बिहान/.test(sig)) {
    morning = defaultActive;
    noon = '0';
    night = '0';
  } else if (form === 'topical') {
    morning = 'apply';
    noon = '0';
    night = 'apply';
  } else {
    morning = defaultActive;
    noon = '0';
    night = defaultActive;
  }

  return { morning, noon, night, form, meal };
}

export function resolveNepaliInstruction(input: VisualScheduleInput, schedule: VisualDosageSchedule): string {
  const raw = (input.instructionsNp || '').trim();
  const activeCount = [schedule.morning, schedule.noon, schedule.night].filter((v) => v !== '0').length;
  const isStaleDefault =
    raw === 'बिहान-बेलुका १-१ चक्की खानापछि' &&
    (schedule.form !== 'tablet' ||
      activeCount !== 2 ||
      schedule.morning === '0' ||
      schedule.night === '0' ||
      schedule.meal !== 'after');
  const isStaleOralText = schedule.form === 'topical' && /चक्की|खाना|पेट/.test(raw);
  if (!raw || isStaleDefault || isStaleOralText) {
    return scheduleToInstructions(schedule).np;
  }
  return raw;
}

export function scheduleToInstructions(s: VisualDosageSchedule): { en: string; np: string } {
  const slots = [s.morning !== '0', s.noon !== '0', s.night !== '0'];
  const count = slots.filter(Boolean).length;

  const mealEn =
    s.meal === 'before'
      ? 'Before Food'
      : s.meal === 'after'
        ? 'After Food'
        : s.meal === 'external'
          ? 'External Use Only'
          : '';
  const mealNp =
    s.meal === 'before'
      ? 'खाली पेटमा'
      : s.meal === 'after'
        ? 'खानापछि'
        : s.meal === 'external'
          ? 'बाहिरी प्रयोग'
          : '';

  if (s.form === 'topical') {
    const whenEn =
      count === 3
        ? 'Morning, Noon & Night'
        : s.morning !== '0' && s.night !== '0'
          ? 'Morning & Night'
          : s.morning !== '0'
            ? 'Every Morning'
            : s.night !== '0'
              ? 'At Night'
              : 'As Directed';
    const whenNp =
      count === 3
        ? 'बिहान, दिउँसो र बेलुका'
        : s.morning !== '0' && s.night !== '0'
          ? 'बिहान र बेलुका'
          : s.morning !== '0'
            ? 'बिहान मात्र'
            : s.night !== '0'
              ? 'राती मात्र'
              : 'चिकित्सकको सल्लाह अनुसार';
    return {
      en: `Apply thinly ${whenEn} (${mealEn || 'External Use'})`,
      np: `${whenNp} पातलो लगाएर प्रयोग गर्नुहोस्`,
    };
  }

  const numCode = (v: DoseAmount) => (v === '0.5' ? '½' : v === '0' ? '0' : v === '2' ? '2' : '1');
  const pattern = `${numCode(s.morning)}-${numCode(s.noon)}-${numCode(s.night)}`;

  if (s.form === 'syrup') {
    const ml = [s.morning, s.noon, s.night].find((v) => v === '10ml') ? '10 ml' : '5 ml';
    const mlNp = ml === '10 ml' ? '१० मि.लि. (२ चम्चा)' : '५ मि.लि. (१ चम्चा)';
    const freqNp = count === 3 ? 'दिनको ३ पटक' : count === 2 ? 'बिहान-बेलुका' : count === 1 ? 'दिनको १ पटक' : '';
    return {
      en: `${ml} (${pattern})${mealEn ? ` ${mealEn}` : ''}`,
      np: `${freqNp} ${mlNp}${mealNp ? ` ${mealNp}` : ''}`.trim(),
    };
  }

  if (s.form === 'drops') {
    const dCount = [s.morning, s.noon, s.night].find((v) => v === '2') ? '2 Drops' : '1 Drop';
    const dNp = dCount === '2 Drops' ? '२ थोपा' : '१ थोपा';
    const freqNp = count === 3 ? 'दिनको ३ पटक' : count === 2 ? 'बिहान-बेलुका' : count === 1 ? 'दिनको १ पटक' : '';
    return {
      en: `${dCount} (${pattern})`,
      np: `${freqNp} ${dNp}`.trim(),
    };
  }

  const npParts: string[] = [];
  if (s.morning !== '0') npParts.push('बिहान');
  if (s.noon !== '0') npParts.push('दिउँसो');
  if (s.night !== '0') npParts.push('बेलुका');
  const amtNp = [s.morning, s.noon, s.night].find((v) => v === '2')
    ? '२-२ चक्की'
    : [s.morning, s.noon, s.night].find((v) => v === '0.5')
      ? 'आधा चक्की'
      : count > 1
        ? '१-१ चक्की'
        : '१ चक्की';
  return {
    en: `${pattern}${mealEn ? ` ${mealEn}` : ''}`,
    np: `${npParts.join('-')} ${amtNp}${mealNp ? ` ${mealNp}` : ''}`.trim(),
  };
}

/** Builds a compact public URL for the patient's mobile Nepali Audio + Visual Medication Guide. */
export function buildMedGuideUrl(params: {
  drugName: string;
  genericName?: string;
  patientName?: string;
  clinicName?: string;
  batchNumber?: string;
  expiryDate?: string;
  schedule: VisualDosageSchedule;
  advisoryNote?: string;
}): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://limssoftwarenepal.com';
  const q = new URLSearchParams();
  q.set('d', params.drugName.slice(0, 60));
  if (params.genericName) q.set('g', params.genericName.slice(0, 50));
  if (params.patientName) q.set('p', params.patientName.slice(0, 40));
  if (params.clinicName) q.set('h', params.clinicName.slice(0, 60));
  if (params.batchNumber) q.set('b', params.batchNumber.slice(0, 20));
  if (params.expiryDate) q.set('x', params.expiryDate.slice(0, 15));
  q.set('m', params.schedule.morning);
  q.set('n', params.schedule.noon);
  q.set('e', params.schedule.night);
  q.set('f', params.schedule.form);
  q.set('t', params.schedule.meal);
  if (params.advisoryNote) q.set('w', params.advisoryNote.slice(0, 60));
  return `${origin}/med-guide?${q.toString()}`;
}

export function getHowToSteps(schedule: VisualDosageSchedule): [string, string] {
  if (schedule.form === 'topical') {
    return ['सफा हातले पातलो लगाउनुहोस्।', 'डाक्टरले भनेको ठाउँमा मात्र लगाउनुहोस्।'];
  }
  if (schedule.form === 'syrup') {
    return ['प्रयोग गर्नुअघि बोतल राम्ररी हल्लाउनुहोस्।', 'नाप्ने चम्चा/कपले ठिक मात्रा पिउनुहोस्।'];
  }
  if (schedule.form === 'drops') {
    return ['टाउको पछाडि ढल्काएर थोपा हाल्नुहोस्।', 'थोपा हालेपछि १ मिनेट आँखा बन्द राख्नुहोस्।'];
  }
  return [
    '१ गिलास सफा पानीसँग निल्नुहोस्।',
    schedule.meal === 'before' ? 'खाना खानु ३० मिनेट अगाडि खानुहोस्।' : 'खाना खाएको १५ मिनेटपछि खानुहोस्।',
  ];
}

export function getSlotBadgeText(amount: DoseAmount, form: VisualForm): { active: boolean; text: string } {
  if (amount === '0') {
    return { active: false, text: form === 'topical' ? 'नलगाउने' : 'नखाने' };
  }
  if (form === 'topical' || amount === 'apply') return { active: true, text: 'लगाउने' };
  if (form === 'syrup' || amount === '5ml' || amount === '10ml') {
    return { active: true, text: amount === '10ml' ? '१० ml' : '५ ml' };
  }
  if (form === 'drops') return { active: true, text: amount === '2' ? '२ थोपा' : '१ थोपा' };
  if (amount === '0.5') return { active: true, text: '½ चक्की' };
  if (amount === '2') return { active: true, text: '२ चक्की' };
  return { active: true, text: '१ चक्की' };
}

export function getWarningBannerText(schedule: VisualDosageSchedule, advisoryNote?: string): string {
  if (schedule.form === 'topical' || schedule.meal === 'external') {
    return 'बाहिरी प्रयोग मात्र • DO NOT SWALLOW';
  }
  if (schedule.meal === 'before') return 'खाली पेटमा खाने • BEFORE FOOD';
  if (schedule.meal === 'after') return 'खाना खाएपछि • AFTER FOOD';
  if (advisoryNote) return advisoryNote;
  return 'चिकित्सकको सल्लाह अनुसार • AS DIRECTED';
}

/* ─────────────────── TIME-OF-DAY ICONS (COLOR & B&W) ─────────────────── */

function timeIconSvg(slot: 'morn' | 'noon' | 'night', isColor: boolean): string {
  if (slot === 'morn') {
    if (isColor) {
      return `<svg viewBox="0 0 28 20" width="20" height="15"><path d="M14 2v3M5.5 6l2 2M22.5 6l-2 2" stroke="#f59e0b" stroke-width="2" stroke-linecap="round"/><path d="M7 16a7 7 0 0 1 14 0" fill="#fbbf24" stroke="#d97706" stroke-width="1.2"/><path d="M2 16 Q9 12 14 16 Q19 12 26 16 Z" fill="#16a34a"/></svg>`;
    }
    return `<svg viewBox="0 0 24 20" width="15" height="12" fill="none" stroke="#000" stroke-width="2.1" stroke-linecap="round"><path d="M12 2v3M5 5.5l2 2M19 5.5l-2 2M2 15h20"/><path d="M7 15a5 5 0 0 1 10 0"/></svg>`;
  }
  if (slot === 'noon') {
    if (isColor) {
      return `<svg viewBox="0 0 24 24" width="17" height="17"><circle cx="12" cy="12" r="5" fill="#facc15" stroke="#d97706" stroke-width="1.4"/><path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" stroke="#f59e0b" stroke-width="2" stroke-linecap="round"/></svg>`;
    }
    return `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#000" stroke-width="2.1" stroke-linecap="round"><circle cx="12" cy="12" r="4" fill="#000"/><path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>`;
  }
  if (isColor) {
    return `<svg viewBox="0 0 24 24" width="17" height="17"><path d="M19.5 14.5A7.5 7.5 0 1 1 9.5 4.5a6 6 0 0 0 10 10z" fill="#1e3a8a"/><circle cx="16" cy="7" r="1.2" fill="#1e3a8a"/><circle cx="19" cy="10" r="0.9" fill="#1e3a8a"/></svg>`;
  }
  return `<svg viewBox="0 0 24 24" width="14" height="14" fill="#000"><path d="M19.5 14.5A7.5 7.5 0 1 1 9.5 4.5a6 6 0 0 0 10 10z"/></svg>`;
}

function renderUmsDoseVisual(amount: DoseAmount, form: VisualForm, isColor: boolean): string {
  const ink = isColor ? '#0b4a82' : '#000';
  const accent = isColor ? '#15803d' : '#000';
  if (amount === '0') {
    return `<span style="font-size:4.2mm;font-weight:700;color:#cbd5e1;line-height:1;">—</span>`;
  }
  if (form === 'topical' || amount === 'apply') {
    return `<span style="display:inline-flex;align-items:center;gap:1.2mm;font-size:3mm;font-weight:900;color:${accent};line-height:1;white-space:nowrap;">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="${accent}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4l6 6-8.5 8.5-6-6L14 4z" fill="${accent}"/><path d="M5.5 12.5L3 20l7.5-2.5"/></svg>
      APPLY
    </span>`;
  }
  if (form === 'syrup' || amount === '5ml' || amount === '10ml') {
    const ml = amount === '10ml' ? '10 ml' : '5 ml';
    return `<span style="display:inline-flex;align-items:center;gap:1.2mm;font-size:3.2mm;font-weight:900;color:${accent};line-height:1;white-space:nowrap;">
      <svg viewBox="0 0 28 16" width="20" height="12" fill="none" stroke="${accent}" stroke-width="2.2" stroke-linecap="round"><ellipse cx="8" cy="8" rx="6.5" ry="4.5" fill="${accent}"/><path d="M14.5 8H26"/></svg>
      ${ml}
    </span>`;
  }
  if (form === 'drops') {
    const count = amount === '2' ? 2 : 1;
    const drop = `<svg viewBox="0 0 16 16" width="14" height="14" fill="${accent}"><path d="M8 1.5C8 1.5 3 7.2 3 10.5a5 5 0 0 0 10 0C13 7.2 8 1.5 8 1.5z"/></svg>`;
    return `<span style="display:inline-flex;align-items:center;gap:1mm;font-size:3.1mm;font-weight:900;color:${accent};line-height:1;white-space:nowrap;">${count === 2 ? drop + drop : drop} ${count}</span>`;
  }
  if (amount === '0.5') {
    return `<span style="display:inline-flex;align-items:center;gap:1.2mm;font-size:3.1mm;font-weight:900;color:${ink};line-height:1;white-space:nowrap;">
      <svg viewBox="0 0 20 20" width="16" height="16"><circle cx="10" cy="10" r="8" fill="#fff" stroke="${ink}" stroke-width="2.2"/><path d="M10 2a8 8 0 0 0 0 16z" fill="${ink}"/></svg>
      ½
    </span>`;
  }
  const pill = `<svg viewBox="0 0 24 14" width="18" height="11"><rect x="1" y="1" width="22" height="12" rx="6" fill="${accent}"/><line x1="12" y1="1.5" x2="12" y2="12.5" stroke="#fff" stroke-width="1.8"/></svg>`;
  if (amount === '2') {
    return `<span style="display:inline-flex;align-items:center;gap:1mm;font-size:3.2mm;font-weight:900;color:${accent};line-height:1;white-space:nowrap;">${pill}${pill} 2</span>`;
  }
  return `<span style="display:inline-flex;align-items:center;gap:1.2mm;font-size:3.2mm;font-weight:900;color:${accent};line-height:1;white-space:nowrap;">${pill} 1</span>`;
}

/**
 * Evidence-based USP <17> + Target ClearRx + PillPack 4"×2" (100×50mm) Medication Label.
 *
 * Hierarchy (top to bottom):
 * - Tier 1 (Top 30%): Patient-first HUGE Drug Name + Qty + Patient Name + Critical Route/Meal Timing
 * - Tier 2 (Middle 45%): Clean 3-column Universal Medication Schedule (Morning · Noon · Night) with generous whitespace + plain Nepali line
 * - Tier 3 (Bottom 25%): Quiet administrative metadata (Hospital, Phone, Doctor, Batch, Exp) + compact 11mm Audio-Guide QR
 */
export function renderWideLabelHtml(opts: {
  drugName: string;
  genericName?: string;
  patientName: string;
  patientMrn: string;
  doctorName?: string;
  dispensedQty: string | number;
  batchNumber: string;
  expiryDate: string;
  today: string;
  clinicName: string;
  unitLine: string;
  advisoryNote?: string;
  schedule: VisualDosageSchedule;
  qrDataUri: string | null;
  style: LabelPrintStyle;
}): string {
  const { schedule, style } = opts;
  const isColor = style === 'color';
  const isTopical = schedule.form === 'topical' || schedule.meal === 'external';
  const cleanNepali = resolveNepaliInstruction({ drugName: opts.drugName }, schedule);

  const timingPillText = isTopical
    ? 'EXTERNAL USE · बाहिरी प्रयोग'
    : schedule.meal === 'before'
      ? 'BEFORE FOOD · खाली पेट'
      : schedule.meal === 'after'
        ? 'AFTER FOOD · खानापछि'
        : '';

  const slots: Array<{ key: 'morn' | 'noon' | 'night'; np: string; en: string; amt: DoseAmount }> = [
    { key: 'morn', np: 'बिहान', en: 'Morning', amt: schedule.morning },
    { key: 'noon', np: 'दिउँसो', en: 'Noon', amt: schedule.noon },
    { key: 'night', np: 'बेलुका', en: 'Night', amt: schedule.night },
  ];

  const qrImg = opts.qrDataUri
    ? `<img src="${opts.qrDataUri}" style="width:10.5mm;height:10.5mm;object-fit:contain;display:block;" alt="QR" />`
    : `<div style="width:10.5mm;height:10.5mm;border:0.3mm dashed #999;"></div>`;

  const umsCols = slots
    .map((s) => {
      const active = s.amt !== '0';
      const borderColor = isColor ? (active ? '#15803d' : '#e2e8f0') : active ? '#000' : '#d1d5db';
      const bg = isColor ? (active ? '#f0fdf4' : '#f8fafc') : '#fff';
      return `
        <div style="flex:1;min-width:0;border:${active ? '0.45mm solid ' + borderColor : '0.25mm solid ' + borderColor};border-radius:1.2mm;padding:1mm 1.2mm;background:${bg};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0.8mm;opacity:${active ? '1' : '0.45'};">
          <div style="display:flex;align-items:center;justify-content:center;gap:1mm;font-size:2.1mm;font-weight:800;color:${isColor ? '#0f172a' : '#000'};line-height:1;white-space:nowrap;">
            ${timeIconSvg(s.key, isColor)}
            <span>${s.np}</span>
            <span style="font-size:1.75mm;font-weight:600;color:${isColor ? '#64748b' : '#444'};">${s.en}</span>
          </div>
          <div style="min-height:4.4mm;display:flex;align-items:center;justify-content:center;">
            ${renderUmsDoseVisual(s.amt, schedule.form, isColor)}
          </div>
        </div>
      `;
    })
    .join('');

  const pillBg = isColor ? (isTopical ? '#dc2626' : '#0b4a82') : '#fff';
  const pillColor = isColor ? '#fff' : '#000';
  const pillBorder = isColor ? 'none' : '0.4mm solid #000';

  return `
    <div style="width:100%;height:100%;box-sizing:border-box;padding:2.6mm 3.4mm;display:flex;flex-direction:column;justify-content:space-between;background:#fff;color:${isColor ? '#0f172a' : '#000'};font-family:Arial,Helvetica,system-ui,sans-serif;overflow:hidden;${isColor ? 'border-top:1.4mm solid #0b4a82;' : ''}">

      <!-- TIER 1: CORE SAFETY ZONE (Drug Name Largest + Patient + Critical Timing) -->
      <div>
        <div style="display:flex;align-items:baseline;justify-content:space-between;gap:2mm;">
          <div style="font-size:4.3mm;font-weight:900;letter-spacing:-0.2px;line-height:1.1;color:${isColor ? '#0b4a82' : '#000'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            ${esc(opts.drugName)}
          </div>
          <span style="font-size:2.2mm;font-weight:800;color:${isColor ? '#0b4a82' : '#000'};border:0.35mm solid ${isColor ? '#0b4a82' : '#000'};border-radius:0.6mm;padding:0.25mm 1.5mm;white-space:nowrap;flex-shrink:0;">
            Qty: ${esc(String(opts.dispensedQty))}
          </span>
        </div>

        <div style="margin-top:0.8mm;display:flex;align-items:center;justify-content:space-between;gap:2mm;">
          <div style="font-size:2.4mm;line-height:1.15;color:${isColor ? '#334155' : '#222'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            <span style="font-weight:600;">FOR:</span>
            <strong style="color:${isColor ? '#0f172a' : '#000'};font-weight:900;"> ${esc(opts.patientName)}</strong>
            ${opts.genericName ? `<span style="font-size:2mm;color:#64748b;font-style:italic;"> · ${esc(opts.genericName)}</span>` : ''}
          </div>
          ${
            timingPillText
              ? `<span style="background:${pillBg};color:${pillColor};border:${pillBorder};border-radius:99px;padding:0.3mm 1.8mm;font-size:1.95mm;font-weight:900;white-space:nowrap;flex-shrink:0;">${timingPillText}</span>`
              : ''
          }
        </div>
      </div>

      <!-- TIER 2: UNIVERSAL MEDICATION SCHEDULE (Spacious 3-Column Visual Grid) -->
      <div style="margin:1.2mm 0;">
        <div style="display:flex;gap:1.8mm;align-items:stretch;width:100%;">
          ${umsCols}
        </div>
        <div style="margin-top:0.9mm;font-size:2.2mm;font-weight:700;color:${isColor ? '#0f172a' : '#000'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
          ${esc(cleanNepali)}${opts.advisoryNote ? ` · ${esc(opts.advisoryNote)}` : ''}
        </div>
      </div>

      <!-- TIER 3: QUIET ADMINISTRATIVE FOOTER + COMPACT AUDIO QR -->
      <div style="border-top:0.3mm solid ${isColor ? '#cbd5e1' : '#888'};padding-top:1mm;display:flex;align-items:center;justify-content:space-between;gap:2mm;">
        <div style="min-width:0;flex:1;line-height:1.35;">
          <div style="font-size:2mm;font-weight:800;color:${isColor ? '#0b4a82' : '#000'};text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            ${esc(opts.clinicName)}
          </div>
          <div style="font-size:1.8mm;color:${isColor ? '#475569' : '#333'};font-family:monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            ${opts.doctorName ? `Dr. ${esc(opts.doctorName)} · ` : ''}MRN:${esc(opts.patientMrn || 'WALKIN')} · B:${esc(opts.batchNumber || 'NA')} · EXP:${esc(opts.expiryDate || 'NA')} · ${esc(opts.today)}
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:1mm;flex-shrink:0;">
          <div style="text-align:right;font-size:1.55mm;font-weight:700;color:${isColor ? '#0b4a82' : '#333'};line-height:1.15;">
            Scan for<br/>Audio Guide
          </div>
          <div style="border:0.3mm solid ${isColor ? '#0b4a82' : '#000'};border-radius:0.6mm;padding:0.4mm;background:#fff;">
            ${qrImg}
          </div>
        </div>
      </div>
    </div>
  `;
}
