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

/**
 * Returns a clean, non-contradictory Nepali summary line matching the actual schedule and form.
 */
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

/* ─────────────────── CRISP B&W THERMAL SVG PICTOGRAMS ─────────────────── */

const SVG_SUNRISE = `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="#000" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v3"/><path d="M5.6 6.6l2.1 2.1"/><path d="M18.4 6.6l-2.1 2.1"/><path d="M3 16h18"/><path d="M7 16a5 5 0 0 1 10 0"/></svg>`;
const SVG_SUN = `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="#000" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="4" fill="#000"/><path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>`;
const SVG_MOON = `<svg viewBox="0 0 24 24" width="11" height="11" fill="#000" stroke="#000" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>`;

function renderDoseVisualHtml(amount: DoseAmount, form: VisualForm): string {
  if (amount === '0') {
    return `<span style="font-size:3.2mm;font-weight:900;color:#999;line-height:1;">—</span>`;
  }
  if (form === 'topical' || amount === 'apply') {
    return `<span style="display:inline-flex;align-items:center;gap:1mm;font-size:2.3mm;font-weight:900;color:#000;white-space:nowrap;">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#000" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4l6 6-8.5 8.5-6-6L14 4z" fill="#000"/><path d="M5.5 12.5L3 20l7.5-2.5"/></svg>
      APPLY
    </span>`;
  }
  if (form === 'syrup' || amount === '5ml' || amount === '10ml') {
    const mlLabel = amount === '10ml' ? '10 ml' : '5 ml';
    return `<span style="display:inline-flex;align-items:center;gap:1mm;font-size:2.4mm;font-weight:900;color:#000;white-space:nowrap;">
      <svg viewBox="0 0 28 16" width="18" height="11" fill="none" stroke="#000" stroke-width="2.2" stroke-linecap="round"><ellipse cx="8" cy="8" rx="6.5" ry="4.5" fill="#000"/><path d="M14.5 8H26"/></svg>
      ${mlLabel}
    </span>`;
  }
  if (form === 'drops') {
    const count = amount === '2' ? 2 : 1;
    const drop = `<svg viewBox="0 0 16 16" width="12" height="12" fill="#000"><path d="M8 1.5C8 1.5 3 7.2 3 10.5a5 5 0 0 0 10 0C13 7.2 8 1.5 8 1.5z"/></svg>`;
    return `<span style="display:inline-flex;align-items:center;gap:0.8mm;font-size:2.2mm;font-weight:900;color:#000;white-space:nowrap;">${count === 2 ? drop + drop : drop} ${count}</span>`;
  }
  if (amount === '0.5') {
    return `<span style="display:inline-flex;align-items:center;gap:1mm;font-size:2.4mm;font-weight:900;color:#000;white-space:nowrap;">
      <svg viewBox="0 0 20 20" width="14" height="14"><circle cx="10" cy="10" r="8" fill="#fff" stroke="#000" stroke-width="2.2"/><path d="M10 2a8 8 0 0 0 0 16z" fill="#000"/></svg>
      ½ TAB
    </span>`;
  }
  const pill = `<svg viewBox="0 0 24 14" width="16" height="10"><rect x="1" y="1" width="22" height="12" rx="6" fill="#000"/><line x1="12" y1="1.5" x2="12" y2="12.5" stroke="#fff" stroke-width="1.8"/></svg>`;
  if (amount === '2') {
    return `<span style="display:inline-flex;align-items:center;gap:0.8mm;white-space:nowrap;">${pill}${pill}</span>`;
  }
  return `<span style="display:inline-flex;align-items:center;gap:1mm;font-size:2.2mm;font-weight:900;color:#000;white-space:nowrap;">${pill} 1</span>`;
}

/**
 * Generates clean, mathematically-bounded, 100%-B&W thermal print HTML (works identically
 * even when Chrome's "Background graphics" option is turned OFF).
 */
export function renderVisualDosagePrintHtml(schedule: VisualDosageSchedule): string {
  const slots: Array<{ icon: string; labelNp: string; labelEn: string; amt: DoseAmount }> = [
    { icon: SVG_SUNRISE, labelNp: 'बिहान', labelEn: 'MORN', amt: schedule.morning },
    { icon: SVG_SUN, labelNp: 'दिउँसो', labelEn: 'NOON', amt: schedule.noon },
    { icon: SVG_MOON, labelNp: 'बेलुका', labelEn: 'NIGHT', amt: schedule.night },
  ];

  const timingLabel =
    schedule.meal === 'before'
      ? 'BEFORE FOOD · खाली पेट'
      : schedule.meal === 'after'
        ? 'AFTER FOOD · खानापछि'
        : schedule.meal === 'external'
          ? 'EXTERNAL USE · बाहिरी प्रयोग'
          : '';

  const slotCells = slots
    .map((s) => {
      const active = s.amt !== '0';
      return `
        <div style="flex:1;min-width:0;border:${active ? '0.45mm solid #000' : '0.25mm dashed #aaa'};border-radius:0.8mm;padding:0.8mm 1mm;text-align:center;background:#fff;opacity:${active ? '1' : '0.45'};">
          <div style="display:flex;align-items:center;justify-content:center;gap:0.8mm;border-bottom:${active ? '0.25mm solid #ccc' : 'none'};padding-bottom:0.4mm;font-size:2mm;font-weight:900;color:#000;line-height:1.1;white-space:nowrap;">
            ${s.icon}
            <span>${s.labelNp}</span>
          </div>
          <div style="height:5.4mm;display:flex;align-items:center;justify-content:center;margin-top:0.5mm;">
            ${renderDoseVisualHtml(s.amt, schedule.form)}
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <div style="width:100%;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.8mm;">
        <span style="font-size:1.8mm;font-weight:900;text-transform:uppercase;letter-spacing:0.3px;color:#222;">HOW TO USE · प्रयोग विधि</span>
        ${
          timingLabel
            ? `<span style="border:0.35mm solid #000;border-radius:0.5mm;padding:0.25mm 1.3mm;font-size:1.9mm;font-weight:900;color:#000;background:#fff;white-space:nowrap;">${timingLabel}</span>`
            : ''
        }
      </div>
      <div style="display:flex;gap:1.6mm;align-items:stretch;width:100%;">
        ${slotCells}
      </div>
    </div>
  `;
}
