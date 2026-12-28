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

/* ─────────────────── REUSABLE FORM ILLUSTRATIONS (COLOR MODE) ─────────────────── */

function renderProductIllustrationSvg(form: VisualForm, drugName: string): string {
  const shortName = esc(drugName.split(' ').slice(0, 2).join(' ').slice(0, 14));
  if (form === 'topical') {
    return `<svg viewBox="0 0 88 52" style="width:16mm;height:9.5mm;display:block;" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="tb" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#dbeafe"/></linearGradient></defs>
      <rect x="6" y="13" width="10" height="26" rx="2" fill="#cbd5e1" stroke="#64748b" stroke-width="1.2"/>
      <path d="M16 11 L78 8 C81 8 83 10 83 13 L83 39 C83 42 81 44 78 44 L16 41 Z" fill="url(#tb)" stroke="#0b4a82" stroke-width="1.5"/>
      <path d="M22 33 Q48 25 76 31" fill="none" stroke="#0284c7" stroke-width="3" stroke-linecap="round"/>
      <text x="49" y="23" text-anchor="middle" font-size="7.5" font-weight="800" fill="#0b4a82" font-family="system-ui,sans-serif">${shortName}</text>
    </svg>`;
  }
  if (form === 'syrup') {
    return `<svg viewBox="0 0 60 64" style="width:12mm;height:12.5mm;display:block;" xmlns="http://www.w3.org/2000/svg">
      <rect x="20" y="4" width="20" height="8" rx="2" fill="#0b4a82"/>
      <path d="M17 16 L43 16 L47 26 L47 56 C47 59 44 61 41 61 L19 61 C16 61 13 59 13 56 L13 26 Z" fill="#fef3c7" stroke="#b45309" stroke-width="1.6"/>
      <rect x="16" y="28" width="28" height="22" rx="2" fill="#ffffff" stroke="#0b4a82" stroke-width="1"/>
      <text x="30" y="41" text-anchor="middle" font-size="6.5" font-weight="800" fill="#0b4a82" font-family="system-ui,sans-serif">SYRUP</text>
    </svg>`;
  }
  if (form === 'drops') {
    return `<svg viewBox="0 0 60 64" style="width:12mm;height:12.5mm;display:block;" xmlns="http://www.w3.org/2000/svg">
      <path d="M26 5 L34 5 L36 17 L24 17 Z" fill="#0284c7"/>
      <rect x="18" y="17" width="24" height="41" rx="6" fill="#e0f2fe" stroke="#0b4a82" stroke-width="1.6"/>
      <path d="M30 27 C30 27 23 36 23 41 A7 7 0 0 0 37 41 C37 36 30 27 30 27 Z" fill="#0284c7"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 80 54" style="width:15mm;height:10mm;display:block;" xmlns="http://www.w3.org/2000/svg">
    <rect x="4" y="5" width="72" height="44" rx="6" fill="#eff6ff" stroke="#0b4a82" stroke-width="1.6"/>
    <rect x="12" y="13" width="22" height="11" rx="5.5" fill="#0284c7"/><line x1="23" y1="13" x2="23" y2="24" stroke="#fff" stroke-width="1.6"/>
    <rect x="44" y="13" width="22" height="11" rx="5.5" fill="#0284c7"/><line x1="55" y1="13" x2="55" y2="24" stroke="#fff" stroke-width="1.6"/>
    <rect x="12" y="30" width="22" height="11" rx="5.5" fill="#16a34a"/><line x1="23" y1="30" x2="23" y2="41" stroke="#fff" stroke-width="1.6"/>
    <rect x="44" y="30" width="22" height="11" rx="5.5" fill="#16a34a"/><line x1="55" y1="30" x2="55" y2="41" stroke="#fff" stroke-width="1.6"/>
  </svg>`;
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

/**
 * Single source-of-truth HTML renderer for BOTH live preview and printing of 100x50mm / 75x50mm labels.
 * Supports:
 * - `style: 'thermal'` → Pure crisp B&W for EML-400L thermal rolls (no color dithering, works even with Background Graphics OFF)
 * - `style: 'color'`   → Vibrant Clinical Navy / Green / Red patient-friendly card for color printers & digital sharing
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
  const warningText = getWarningBannerText(schedule, opts.advisoryNote);
  const [step1, step2] = getHowToSteps(schedule);
  const whenHeading = schedule.form === 'topical' ? 'कहिले लगाउने? (When)' : 'कहिले खाने? (When)';
  const howHeading = schedule.form === 'topical' ? 'कसरी लगाउने? (How)' : 'कसरी प्रयोग गर्ने? (How)';

  const slots: Array<{ key: 'morn' | 'noon' | 'night'; np: string; amt: DoseAmount }> = [
    { key: 'morn', np: 'बिहान', amt: schedule.morning },
    { key: 'noon', np: 'दिउँसो', amt: schedule.noon },
    { key: 'night', np: 'बेलुका', amt: schedule.night },
  ];

  const qrImg = opts.qrDataUri
    ? `<img src="${opts.qrDataUri}" style="width:12mm;height:12mm;object-fit:contain;display:block;" alt="QR" />`
    : `<div style="width:12mm;height:12mm;border:0.3mm dashed #999;"></div>`;

  if (isColor) {
    const slotHtml = slots
      .map((s) => {
        const badge = getSlotBadgeText(s.amt, schedule.form);
        return `
          <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:0.5mm 0.4mm;border-right:0.25mm solid #cbd5e1;">
            <div style="height:4.2mm;display:flex;align-items:center;justify-content:center;">${timeIconSvg(s.key, true)}</div>
            <div style="font-size:1.9mm;font-weight:800;color:#0f172a;line-height:1.1;">${s.np}</div>
            <div style="margin-top:0.4mm;width:100%;border-radius:99px;background:${badge.active ? '#16a34a' : '#dc2626'};color:#fff;font-size:1.65mm;font-weight:900;padding:0.35mm 0.5mm;text-align:center;white-space:nowrap;">
              ${badge.active ? '✓' : '✕'} ${badge.text}
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div style="width:100%;height:100%;box-sizing:border-box;border:0.5mm solid #0b4a82;border-radius:2mm;overflow:hidden;display:flex;flex-direction:column;background:#ffffff;font-family:system-ui,-apple-system,sans-serif;color:#0f172a;">
        <!-- Clinical Navy Header -->
        <div style="background:linear-gradient(90deg,#0b4a82,#0369a1);color:#fff;padding:1.1mm 2.6mm;display:flex;justify-content:space-between;align-items:center;">
          <div style="min-width:0;">
            <div style="font-size:2.7mm;font-weight:900;text-transform:uppercase;letter-spacing:-0.1px;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(opts.clinicName)}</div>
            <div style="font-size:1.65mm;color:#dbeafe;line-height:1.1;margin-top:0.2mm;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(opts.unitLine)}</div>
          </div>
          <div style="text-align:right;font-family:monospace;font-size:1.75mm;line-height:1.2;border-left:0.3mm solid rgba(255,255,255,0.4);padding-left:2mm;margin-left:2mm;flex-shrink:0;">
            <div>Date: ${esc(opts.today)}</div>
            <div style="font-weight:800;">MRN: ${esc(opts.patientMrn || 'WALKIN')}</div>
          </div>
        </div>

        <!-- Drug Name + Red/Blue Warning Pill -->
        <div style="background:#e0f2fe;border-bottom:0.3mm solid #7dd3fc;padding:0.9mm 2.6mm;display:flex;align-items:center;justify-content:space-between;gap:1.5mm;">
          <div style="min-width:0;display:flex;align-items:baseline;gap:1.4mm;">
            <span style="font-size:3.2mm;font-weight:900;color:#0c4a6e;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(opts.drugName)}</span>
            <span style="font-size:1.8mm;font-weight:700;color:#0369a1;white-space:nowrap;">Qty: ${esc(String(opts.dispensedQty))}</span>
          </div>
          <span style="background:${schedule.form === 'topical' ? '#dc2626' : '#0b4a82'};color:#fff;border-radius:99px;padding:0.35mm 2mm;font-size:1.75mm;font-weight:900;white-space:nowrap;flex-shrink:0;">
            ${esc(warningText)}
          </span>
        </div>

        <!-- Middle 4-Zone Visual Body -->
        <div style="flex:1;display:flex;align-items:stretch;gap:1.6mm;padding:1.2mm 2.2mm;min-height:0;">
          <!-- Left: Form Illustration + Patient -->
          <div style="width:17mm;flex-shrink:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0.8mm;">
            ${renderProductIllustrationSvg(schedule.form, opts.drugName)}
            <div style="font-size:1.65mm;font-weight:800;color:#0f172a;text-align:center;line-height:1.15;max-width:17mm;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(opts.patientName)}</div>
          </div>

          <!-- Center-Left: When to Use (3-slot ✓ / ✕) -->
          <div style="flex:1.35;min-width:0;display:flex;flex-direction:column;">
            <div style="background:#0b4a82;color:#fff;border-radius:99px;padding:0.35mm 1.5mm;font-size:1.7mm;font-weight:800;text-align:center;margin-bottom:0.8mm;white-space:nowrap;">
              ${whenHeading}
            </div>
            <div style="flex:1;display:flex;border:0.25mm solid #cbd5e1;border-radius:1mm;overflow:hidden;background:#f8fafc;">
              ${slotHtml}
            </div>
          </div>

          <!-- Center-Right: 2-Step How to Use -->
          <div style="flex:1.1;min-width:0;display:flex;flex-direction:column;">
            <div style="background:#0b4a82;color:#fff;border-radius:99px;padding:0.35mm 1.5mm;font-size:1.7mm;font-weight:800;text-align:center;margin-bottom:0.8mm;white-space:nowrap;">
              ${howHeading}
            </div>
            <div style="flex:1;display:flex;flex-direction:column;justify-content:center;gap:1mm;padding:0.5mm 0.8mm;border:0.25mm solid #cbd5e1;border-radius:1mm;background:#f8fafc;font-size:1.75mm;font-weight:700;color:#0f172a;line-height:1.25;">
              <div style="display:flex;align-items:flex-start;gap:0.8mm;">
                <span style="width:3mm;height:3mm;border-radius:99px;background:#0b4a82;color:#fff;font-size:1.6mm;font-weight:900;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">1</span>
                <span>${esc(step1)}</span>
              </div>
              <div style="display:flex;align-items:flex-start;gap:0.8mm;">
                <span style="width:3mm;height:3mm;border-radius:99px;background:#0b4a82;color:#fff;font-size:1.6mm;font-weight:900;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">2</span>
                <span>${esc(step2)}</span>
              </div>
            </div>
          </div>

          <!-- Right: QR Audio Guide -->
          <div style="width:14mm;flex-shrink:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;">
            <div style="border:0.35mm solid #0b4a82;border-radius:0.8mm;padding:0.5mm;background:#fff;">
              ${qrImg}
            </div>
            <div style="width:100%;background:#0b4a82;color:#fff;border-radius:0.8mm;padding:0.45mm 0.4mm;text-align:center;font-size:1.45mm;font-weight:800;line-height:1.15;">
              ▶ Audio Guide<br/>(नेपाली)
            </div>
          </div>
        </div>

        <!-- Bottom Info Strip -->
        <div style="border-top:0.3mm solid #bae6fd;background:#f0f9ff;padding:0.65mm 2.6mm;display:flex;justify-content:space-between;align-items:center;font-size:1.75mm;">
          <div style="font-family:monospace;font-weight:800;color:#0c4a6e;display:flex;gap:2.5mm;flex-shrink:0;">
            <span>Batch: ${esc(opts.batchNumber || 'NA')}</span>
            <span>Exp: ${esc(opts.expiryDate || 'NA')}</span>
          </div>
          <span style="font-weight:700;color:#0b4a82;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-left:2mm;">
            ${esc(opts.advisoryNote || (schedule.form === 'topical' ? 'यो औषधि बाहिरी प्रयोगको लागि हो।' : 'बालबालिकाको पहुँचबाट टाढा राख्नुहोस्।'))}
          </span>
        </div>
      </div>
    `;
  }

  /* ───────────── THERMAL B&W MODE (EML-400L 4" MONOCHROME ROLL) ───────────── */
  const bwSlotHtml = slots
    .map((s) => {
      const badge = getSlotBadgeText(s.amt, schedule.form);
      return `
        <div style="flex:1;min-width:0;border:${badge.active ? '0.45mm solid #000' : '0.25mm dashed #999'};border-radius:0.8mm;padding:0.6mm 0.5mm;display:flex;flex-direction:column;align-items:center;justify-content:space-between;background:#fff;opacity:${badge.active ? '1' : '0.55'};">
          <div style="display:flex;align-items:center;justify-content:center;gap:0.6mm;font-size:1.85mm;font-weight:900;color:#000;line-height:1;">
            ${timeIconSvg(s.key, false)}
            <span>${s.np}</span>
          </div>
          <div style="margin-top:0.6mm;width:100%;border:${badge.active ? '0.4mm solid #000' : '0.25mm solid #999'};border-radius:0.5mm;padding:0.3mm 0.4mm;text-align:center;font-size:1.75mm;font-weight:900;color:${badge.active ? '#000' : '#666'};white-space:nowrap;">
            ${badge.active ? '✓' : '✕'} ${badge.text}
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <div style="width:100%;height:100%;box-sizing:border-box;padding:1.8mm 2.8mm;display:flex;flex-direction:column;justify-content:space-between;background:#fff;color:#000;font-family:system-ui,-apple-system,sans-serif;overflow:hidden;">
      <!-- Crisp B&W Hospital Header -->
      <div style="border-bottom:0.5mm solid #000;padding-bottom:0.7mm;display:flex;justify-content:space-between;align-items:flex-start;">
        <div style="min-width:0;">
          <div style="font-size:2.8mm;font-weight:900;text-transform:uppercase;letter-spacing:-0.2px;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(opts.clinicName)}</div>
          <div style="font-size:1.75mm;font-weight:600;color:#333;line-height:1.1;margin-top:0.2mm;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(opts.unitLine)}</div>
        </div>
        <div style="text-align:right;font-family:monospace;font-size:1.85mm;line-height:1.2;flex-shrink:0;margin-left:2mm;">
          <div>${esc(opts.today)}</div>
          <div style="font-weight:900;">MRN: ${esc(opts.patientMrn || 'WALKIN')}</div>
        </div>
      </div>

      <!-- Drug Name + Warning Tag -->
      <div style="display:flex;align-items:center;justify-content:space-between;gap:1.5mm;border-bottom:0.25mm solid #777;padding:0.6mm 0;">
        <div style="min-width:0;display:flex;align-items:baseline;gap:1.5mm;">
          <span style="font-size:3.3mm;font-weight:900;color:#000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(opts.drugName)}</span>
          <span style="font-size:1.9mm;font-weight:800;color:#222;white-space:nowrap;">(${esc(opts.patientName)} · Qty:${esc(String(opts.dispensedQty))})</span>
        </div>
        <span style="border:0.4mm solid #000;border-radius:0.5mm;padding:0.2mm 1.2mm;font-size:1.75mm;font-weight:900;color:#000;white-space:nowrap;flex-shrink:0;">
          ${esc(warningText)}
        </span>
      </div>

      <!-- Middle: 3-Slot ✓/✕ Schedule + 2-Step Nepali Guide + Audio QR -->
      <div style="flex:1;display:flex;align-items:stretch;gap:1.6mm;padding:1mm 0;min-height:0;">
        <!-- Left: When to Use -->
        <div style="flex:1.4;min-width:0;display:flex;flex-direction:column;">
          <div style="font-size:1.7mm;font-weight:900;text-transform:uppercase;color:#000;margin-bottom:0.5mm;">${whenHeading}</div>
          <div style="flex:1;display:flex;gap:1mm;align-items:stretch;">
            ${bwSlotHtml}
          </div>
        </div>

        <!-- Center: 2-Step How to Use -->
        <div style="flex:1.05;min-width:0;display:flex;flex-direction:column;">
          <div style="font-size:1.7mm;font-weight:900;text-transform:uppercase;color:#000;margin-bottom:0.5mm;">${howHeading}</div>
          <div style="flex:1;border:0.35mm solid #000;border-radius:0.8mm;padding:0.7mm 1mm;display:flex;flex-direction:column;justify-content:center;gap:0.8mm;font-size:1.75mm;font-weight:700;line-height:1.2;color:#000;">
            <div><strong>①</strong> ${esc(step1)}</div>
            <div><strong>②</strong> ${esc(step2)}</div>
          </div>
        </div>

        <!-- Right: Compact QR for Nepali Audio Guide -->
        <div style="width:14mm;flex-shrink:0;display:flex;flex-direction:column;align-items:center;justify-content:center;border:0.35mm solid #000;border-radius:0.8mm;padding:0.5mm;">
          ${qrImg}
          <div style="font-size:1.45mm;font-weight:900;text-align:center;line-height:1.1;margin-top:0.3mm;">▶ AUDIO (नेपाली)</div>
        </div>
      </div>

      <!-- Footer -->
      <div style="border-top:0.35mm solid #000;padding-top:0.6mm;display:flex;justify-content:space-between;align-items:center;font-size:1.85mm;">
        <div style="font-family:monospace;font-weight:800;display:flex;gap:2.5mm;flex-shrink:0;">
          <span>B:${esc(opts.batchNumber || 'NA')}</span>
          <span>EXP:${esc(opts.expiryDate || 'NA')}</span>
        </div>
        <span style="font-weight:700;color:#000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-left:2mm;">
          ${esc(opts.advisoryNote || resolveNepaliInstruction({ drugName: opts.drugName }, schedule))}
        </span>
      </div>
    </div>
  `;
}
