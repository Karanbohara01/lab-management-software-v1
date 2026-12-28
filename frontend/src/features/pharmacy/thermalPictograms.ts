export type DoseAmount = '0' | '0.5' | '1' | '2' | '5ml' | '10ml' | 'apply';
export type VisualForm = 'tablet' | 'syrup' | 'drops' | 'topical';
export type MealTiming = 'after' | 'before' | 'external' | 'none';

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

/**
 * Infers a patient-friendly visual dosage schedule (Morning / Noon / Night + Dosage Form + Meal Timing)
 * from explicit overrides or free-text prescription instructions and drug name.
 */
export function inferVisualSchedule(input: VisualScheduleInput): VisualDosageSchedule {
  if (input.visualSchedule) return input.visualSchedule;

  const drug = `${input.drugName ?? ''} ${input.dosageForm ?? ''}`.toLowerCase();
  const sig = `${input.instructionsEn ?? ''} ${input.instructionsNp ?? ''}`.toLowerCase();

  // 1. Detect dosage form
  let form: VisualForm = 'tablet';
  if (/\b(gel|cream|ointment|oint|lotion|spf|sunscreen|serum|face\s?wash|shampoo|foam|topical|apply)\b/.test(drug) || /\bapply\b/.test(sig)) {
    form = 'topical';
  } else if (/\b(drop|drops|eye|ear|ophthalmic|otic)\b/.test(`${drug} ${sig}`)) {
    form = 'drops';
  } else if (/\b(syrup|syp|susp|suspension|ml|teaspoon|spoon|liquid|oral\s?sol)\b/.test(`${drug} ${sig}`)) {
    form = 'syrup';
  }

  // 2. Detect meal timing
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

  // 3. Detect Morning / Noon / Night counts
  const defaultActive: DoseAmount =
    form === 'topical' ? 'apply' : form === 'syrup' ? (/\b10\s*ml\b/.test(sig) ? '10ml' : '5ml') : '1';

  let morning: DoseAmount = '0';
  let noon: DoseAmount = '0';
  let night: DoseAmount = '0';

  // Match explicit 1-0-1 / 1-1-1 / 0-0-1 / 2-0-2 / 0.5-0-0.5 patterns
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

/** Builds clean English + Nepali instructions from a visual schedule when the pharmacist clicks visual toggles. */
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

/* ─────────────────── PURE B&W THERMAL SVG PICTOGRAMS ─────────────────── */

const SVG_SUNRISE = `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="#000" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v3"/><path d="M5.6 6.6l2.1 2.1"/><path d="M18.4 6.6l-2.1 2.1"/><path d="M3 16h18"/><path d="M7 16a5 5 0 0 1 10 0"/></svg>`;

const SVG_SUN = `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="#000" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="4" fill="#000"/><path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>`;

const SVG_MOON = `<svg viewBox="0 0 24 24" width="11" height="11" fill="#000" stroke="#000" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>`;

const SVG_PLATE_AFTER = `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="#000" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7" fill="#000"/><circle cx="12" cy="12" r="3.5" fill="#fff"/><path d="M3 6v12M21 6v12"/></svg>`;

const SVG_PLATE_BEFORE = `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="#000" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7" stroke-dasharray="3 2"/><path d="M3 6v12M21 6v12"/></svg>`;

const SVG_EXTERNAL = `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="#000" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 14c1.5-2 3.5-3 5-3s3.5 1 5 3"/><path d="M12 4v5"/><path d="M9.5 6.5L12 9l2.5-2.5"/><path d="M4 18h16"/></svg>`;

function renderDoseVisualHtml(amount: DoseAmount, form: VisualForm): string {
  if (amount === '0') {
    return `<span style="font-size: 3.2mm; font-weight: 900; color: #999; line-height: 1;">—</span>`;
  }
  if (form === 'topical' || amount === 'apply') {
    return `<span style="display:inline-flex;align-items:center;gap:0.8mm;font-size:2.1mm;font-weight:900;color:#000;">
      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="#000" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4l6 6-9 9-6-6 9-9z"/><path d="M5 13l-2 6 6-2"/></svg>
      APPLY
    </span>`;
  }
  if (form === 'syrup' || amount === '5ml' || amount === '10ml') {
    const mlLabel = amount === '10ml' ? '10ml' : '5ml';
    return `<span style="display:inline-flex;align-items:center;gap:0.8mm;font-size:2.3mm;font-weight:900;color:#000;">
      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="#000" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 12c0-2.5 2.5-4.5 5-4.5s5 2 5 4.5-2.5 4.5-5 4.5S6 14.5 6 12z" fill="#000"/><path d="M16 12h6"/></svg>
      ${mlLabel}
    </span>`;
  }
  if (form === 'drops') {
    const count = amount === '2' ? 2 : 1;
    const drop = `<svg viewBox="0 0 16 16" width="10" height="10" fill="#000"><path d="M8 1.5C8 1.5 3 7.2 3 10.5a5 5 0 0 0 10 0C13 7.2 8 1.5 8 1.5z"/></svg>`;
    return `<span style="display:inline-flex;align-items:center;gap:0.5mm;">${count === 2 ? drop + drop : drop}</span>`;
  }
  // Tablet / Capsule silhouettes
  if (amount === '0.5') {
    return `<span style="display:inline-flex;align-items:center;gap:0.7mm;font-size:2.2mm;font-weight:900;color:#000;">
      <svg viewBox="0 0 18 18" width="11" height="11"><circle cx="9" cy="9" r="7.5" fill="#fff" stroke="#000" stroke-width="2"/><path d="M9 1.5a7.5 7.5 0 0 0 0 15z" fill="#000"/></svg>
      ½
    </span>`;
  }
  const pill = `<svg viewBox="0 0 22 14" width="13" height="9"><rect x="1" y="1" width="20" height="12" rx="6" fill="#000"/><line x1="11" y1="1.5" x2="11" y2="12.5" stroke="#fff" stroke-width="1.6"/></svg>`;
  if (amount === '2') {
    return `<span style="display:inline-flex;align-items:center;gap:0.6mm;">${pill}${pill}</span>`;
  }
  return `<span style="display:inline-flex;align-items:center;gap:0.6mm;">${pill}</span>`;
}

/**
 * Generates crisp pure-B&W HTML for the 3-slot visual dosage pictogram grid + meal timing badge.
 * Used directly inside the thermal roll print document (EML-400L / Zebra 4").
 */
export function renderVisualDosagePrintHtml(schedule: VisualDosageSchedule): string {
  const slots: Array<{ icon: string; labelEn: string; labelNp: string; amt: DoseAmount }> = [
    { icon: SVG_SUNRISE, labelEn: 'MORN', labelNp: 'बिहान', amt: schedule.morning },
    { icon: SVG_SUN, labelEn: 'NOON', labelNp: 'दिउँसो', amt: schedule.noon },
    { icon: SVG_MOON, labelEn: 'NIGHT', labelNp: 'बेलुका', amt: schedule.night },
  ];

  const mealHtml =
    schedule.meal === 'before'
      ? `<div style="display:inline-flex;align-items:center;gap:1mm;background:#fff;border:0.35mm solid #000;border-radius:0.5mm;padding:0.3mm 1.2mm;font-size:1.9mm;font-weight:900;color:#000;">${SVG_PLATE_BEFORE}<span>BEFORE FOOD · खाली पेट</span></div>`
      : schedule.meal === 'after'
        ? `<div style="display:inline-flex;align-items:center;gap:1mm;background:#000;border-radius:0.5mm;padding:0.3mm 1.2mm;font-size:1.9mm;font-weight:900;color:#fff;"><span>AFTER FOOD · खानापछि</span></div>`
        : schedule.meal === 'external'
          ? `<div style="display:inline-flex;align-items:center;gap:1mm;background:#000;border-radius:0.5mm;padding:0.3mm 1.2mm;font-size:1.9mm;font-weight:900;color:#fff;"><span>EXTERNAL USE · बाहिरी प्रयोग</span></div>`
          : '';

  const slotCells = slots
    .map((s) => {
      const active = s.amt !== '0';
      return `
        <div style="flex:1;border:${active ? '0.4mm solid #000' : '0.25mm dashed #aaa'};border-radius:0.7mm;padding:0.6mm 0.8mm;text-align:center;background:${active ? '#fff' : '#f7f7f7'};opacity:${active ? '1' : '0.55'};">
          <div style="display:flex;align-items:center;justify-content:center;gap:0.7mm;font-size:1.8mm;font-weight:900;color:#000;line-height:1.1;">
            ${s.icon}
            <span>${s.labelNp}</span>
          </div>
          <div style="margin-top:0.6mm;min-height:3.4mm;display:flex;align-items:center;justify-content:center;">
            ${renderDoseVisualHtml(s.amt, schedule.form)}
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <div style="margin-top:0.8mm;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6mm;">
        <span style="font-size:1.7mm;font-weight:900;text-transform:uppercase;color:#333;">HOW TO USE (प्रयोग विधि)</span>
        ${mealHtml}
      </div>
      <div style="display:flex;gap:1.2mm;align-items:stretch;">
        ${slotCells}
      </div>
    </div>
  `;
}

export { SVG_PLATE_AFTER, SVG_PLATE_BEFORE, SVG_EXTERNAL };
