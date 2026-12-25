import type { DermPhoto, DermSession } from './types';

export interface FitzpatrickOption {
  value: string;
  shortLabel: string;
  label: string;
  swatch: string;
  ring: string;
  description: string;
  pihRisk: 'LOW' | 'MODERATE' | 'HIGH';
}

export const FITZPATRICK_SCALE: FitzpatrickOption[] = [
  {
    value: 'TYPE_I',
    shortLabel: 'I',
    label: 'Type I · Very Fair',
    swatch: '#fde8d7',
    ring: '#d6a98a',
    description: 'Always burns, never tans',
    pihRisk: 'LOW',
  },
  {
    value: 'TYPE_II',
    shortLabel: 'II',
    label: 'Type II · Fair',
    swatch: '#f6d2b5',
    ring: '#c9946f',
    description: 'Usually burns, tans minimally',
    pihRisk: 'LOW',
  },
  {
    value: 'TYPE_III',
    shortLabel: 'III',
    label: 'Type III · Medium',
    swatch: '#e4b38b',
    ring: '#b27c53',
    description: 'Sometimes mild burn, tans evenly',
    pihRisk: 'MODERATE',
  },
  {
    value: 'TYPE_IV',
    shortLabel: 'IV',
    label: 'Type IV · Olive / Brown',
    swatch: '#c88d61',
    ring: '#935d37',
    description: 'Common South Asian · rarely burns',
    pihRisk: 'HIGH',
  },
  {
    value: 'TYPE_V',
    shortLabel: 'V',
    label: 'Type V · Dark Brown',
    swatch: '#9a623c',
    ring: '#6d4124',
    description: 'High PIH risk · prefer 1064nm',
    pihRisk: 'HIGH',
  },
  {
    value: 'TYPE_VI',
    shortLabel: 'VI',
    label: 'Type VI · Deeply Pigmented',
    swatch: '#5e3922',
    ring: '#3f2414',
    description: 'Very high PIH risk · conservative fluence',
    pihRisk: 'HIGH',
  },
];

export const HAIR_SCALP_CHIPS = [
  'Normal scalp',
  'Norwood II',
  'Norwood III',
  'Norwood IV',
  'Norwood V–VI',
  'Ludwig I',
  'Ludwig II',
  'Telogen Effluvium',
  'Seborrheic Scalp',
  'Alopecia Areata',
];

export const LESION_LOCATION_CHIPS = [
  'Bilateral malar cheeks',
  'Forehead & glabella',
  'Chin & jawline',
  'Full face',
  'Frontal / crown scalp',
  'Upper back & chest',
  'Extensor elbows / knees',
  'Flexural folds',
  'Underarms / body',
];

export const LESION_MORPHOLOGY_CHIPS = [
  'Symmetric hyperpigmented macules',
  'Open & closed comedones',
  'Inflammatory papules & pustules',
  'Atrophic rolling / boxcar scars',
  'Annular scaly plaques with central clearing',
  'Erythematous pruritic eczematous patches',
  'Well-demarcated depigmented macules',
  'Follicular miniaturization (>20%)',
];

export interface AmPmRegimen {
  amCleanser: string;
  amSerum: string;
  amMoisturizer: string;
  amSunscreen: string;
  pmCleanser: string;
  pmTreatment: string;
  pmMoisturizer: string;
  extraNotes: string;
}

export const EMPTY_AM_PM: AmPmRegimen = {
  amCleanser: '',
  amSerum: '',
  amMoisturizer: '',
  amSunscreen: '',
  pmCleanser: '',
  pmTreatment: '',
  pmMoisturizer: '',
  extraNotes: '',
};

export function formatAmPmRegimen(r: AmPmRegimen): string {
  const amParts = [
    r.amCleanser.trim() && `1. Cleanser: ${r.amCleanser.trim()}`,
    r.amSerum.trim() && `2. Serum / Active: ${r.amSerum.trim()}`,
    r.amMoisturizer.trim() && `3. Moisturizer: ${r.amMoisturizer.trim()}`,
    r.amSunscreen.trim() && `4. Sunscreen: ${r.amSunscreen.trim()}`,
  ].filter(Boolean);

  const pmParts = [
    r.pmCleanser.trim() && `1. Cleanser: ${r.pmCleanser.trim()}`,
    r.pmTreatment.trim() && `2. Treatment / Active: ${r.pmTreatment.trim()}`,
    r.pmMoisturizer.trim() && `3. Barrier Cream: ${r.pmMoisturizer.trim()}`,
  ].filter(Boolean);

  const lines: string[] = [];
  if (amParts.length > 0) {
    lines.push(`AM (Morning): ${amParts.join(' → ')}`);
  }
  if (pmParts.length > 0) {
    lines.push(`PM (Night): ${pmParts.join(' → ')}`);
  }
  if (r.extraNotes.trim()) {
    lines.push(`Notes: ${r.extraNotes.trim()}`);
  }
  return lines.join('\n');
}

export function parseAmPmRegimen(raw: string | null | undefined): AmPmRegimen {
  if (!raw?.trim()) return { ...EMPTY_AM_PM };
  const result: AmPmRegimen = { ...EMPTY_AM_PM };
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let matchedStructured = false;

  for (const line of lines) {
    if (line.startsWith('AM (Morning):')) {
      matchedStructured = true;
      const body = line.replace(/^AM \(Morning\):\s*/i, '');
      for (const seg of body.split('→').map((s) => s.trim())) {
        if (/^1\.\s*Cleanser:/i.test(seg)) result.amCleanser = seg.replace(/^1\.\s*Cleanser:\s*/i, '');
        else if (/^2\.\s*Serum\s*\/\s*Active:/i.test(seg)) result.amSerum = seg.replace(/^2\.\s*Serum\s*\/\s*Active:\s*/i, '');
        else if (/^3\.\s*Moisturizer:/i.test(seg)) result.amMoisturizer = seg.replace(/^3\.\s*Moisturizer:\s*/i, '');
        else if (/^4\.\s*Sunscreen:/i.test(seg)) result.amSunscreen = seg.replace(/^4\.\s*Sunscreen:\s*/i, '');
      }
    } else if (line.startsWith('PM (Night):')) {
      matchedStructured = true;
      const body = line.replace(/^PM \(Night\):\s*/i, '');
      for (const seg of body.split('→').map((s) => s.trim())) {
        if (/^1\.\s*Cleanser:/i.test(seg)) result.pmCleanser = seg.replace(/^1\.\s*Cleanser:\s*/i, '');
        else if (/^2\.\s*Treatment\s*\/\s*Active:/i.test(seg)) result.pmTreatment = seg.replace(/^2\.\s*Treatment\s*\/\s*Active:\s*/i, '');
        else if (/^3\.\s*Barrier Cream:/i.test(seg)) result.pmMoisturizer = seg.replace(/^3\.\s*Barrier Cream:\s*/i, '');
      }
    } else if (line.startsWith('Notes:')) {
      matchedStructured = true;
      result.extraNotes = line.replace(/^Notes:\s*/i, '');
    }
  }

  if (!matchedStructured) {
    result.extraNotes = raw.trim();
  }
  return result;
}

export interface DermClinicalTemplate {
  id: string;
  label: string;
  tag: string;
  skinType: string;
  hairScalpType?: string;
  lesionLocation: string;
  lesionMorphology: string;
  dermoscopyFindings: string;
  diagnosis: string;
  treatmentPlan: string;
  amPm: AmPmRegimen;
  sunscreenAdvice: string;
  followUpDays: number;
}

export const DERM_CLINICAL_TEMPLATES: DermClinicalTemplate[] = [
  {
    id: 'melasma',
    label: 'Melasma & PIH',
    tag: 'Pigment',
    skinType: 'COMBINATION',
    lesionLocation: 'Bilateral malar cheeks, nasal bridge, forehead',
    lesionMorphology: 'Symmetric irregular brown-grey hyperpigmented patches',
    dermoscopyFindings: "Reticuloglobular brown pigment network with telangiectasia; accentuation on Wood's lamp (epidermal / mixed)",
    diagnosis: 'Mixed Epidermal-Dermal Melasma (Malar Pattern)',
    treatmentPlan: '4–6 sessions Q-Switched Nd:YAG 1064nm low-fluence laser toning at 3-week intervals + Glycolic / Azelaic brightening peel',
    amPm: {
      amCleanser: 'Gentle non-foaming pH-balanced cleanser',
      amSerum: 'Vitamin C 15% + Tranexamic Acid / Niacinamide 5%',
      amMoisturizer: 'Ceramide barrier gel-cream',
      amSunscreen: 'Tinted Broad-Spectrum SPF 50+ PA++++ (Iron Oxide)',
      pmCleanser: 'Gentle cleanser',
      pmTreatment: 'Azelaic Acid 20% or Kojic/Arbutin depigmenting cream (short-contact triple combo if needed)',
      pmMoisturizer: 'Ceramide + Panthenol repair moisturizer',
      extraNotes: 'Avoid steam, kitchen heat & harsh physical scrubs',
    },
    sunscreenAdvice: 'Tinted SPF 50+ PA++++ (2 finger-tip units) every 3 hours indoors & outdoors',
    followUpDays: 21,
  },
  {
    id: 'acne',
    label: 'Acne Vulgaris',
    tag: 'Acne',
    skinType: 'ACNE_PRONE',
    lesionLocation: 'Forehead, bilateral cheeks, chin & jawline',
    lesionMorphology: 'Open & closed comedones with erythematous papules and scattered pustules',
    dermoscopyFindings: 'Follicular keratin plugs, perifollicular erythema, early post-inflammatory erythema (PIE)',
    diagnosis: 'Acne Vulgaris (Grade II–III · Moderate Inflammatory)',
    treatmentPlan: 'Medical comedolytic + anti-inflammatory therapy; consider Salicylic 20% peel after 4 weeks if comedones persist',
    amPm: {
      amCleanser: 'Salicylic Acid 2% gentle foaming face wash',
      amSerum: 'Niacinamide 5% oil-control serum / Clindamycin gel on active spots',
      amMoisturizer: 'Oil-free non-comedogenic gel moisturizer',
      amSunscreen: 'Matte Gel Broad-Spectrum SPF 50+ (Non-comedogenic)',
      pmCleanser: 'Gentle non-stripping cleanser',
      pmTreatment: 'Adapalene 0.1% + Benzoyl Peroxide 2.5% pea-sized (start alternate nights × 2 wks)',
      pmMoisturizer: 'Light ceramide moisturizer (sandwich method if dry)',
      extraNotes: 'Do not pick or squeeze lesions; change pillowcase twice weekly',
    },
    sunscreenAdvice: 'Oil-free Matte SPF 50+ every morning (essential with retinoids)',
    followUpDays: 28,
  },
  {
    id: 'hairfall_aga',
    label: 'Hair Fall / AGA (PRP)',
    tag: 'Hair',
    skinType: 'NORMAL',
    hairScalpType: 'Norwood III / Ludwig II · Frontal & Crown Thinning',
    lesionLocation: 'Frontal hairline, mid-scalp & vertex / crown',
    lesionMorphology: 'Diffuse hair shaft thinning with widened central part / bitemporal recession',
    dermoscopyFindings: 'Trichoscopy: >20% hair shaft diameter diversity (anisotrichosis), yellow dots, single-hair follicular units',
    diagnosis: 'Androgenetic Alopecia (AGA) ± Telogen Effluvium',
    treatmentPlan: '4–6 sessions Autologous Hair PRP / GFC therapy at 4-week intervals + nutritional / lab deficiency correction',
    amPm: {
      amCleanser: 'Ketoconazole 2% shampoo (twice weekly) + mild sulfate-free shampoo other days',
      amSerum: 'Minoxidil 5% topical solution / foam 1 mL on dry scalp (gentle massage)',
      amMoisturizer: '',
      amSunscreen: 'Cap / UV protection for thinning crown outdoors',
      pmCleanser: '',
      pmTreatment: 'Minoxidil 5% (1 mL) / Peptide hair serum nightly at least 1 hr before sleep',
      pmMoisturizer: '',
      extraNotes: 'Expect mild initial shedding in weeks 2–6; order Hair-Loss Lab Panel (CBC, Ferritin, TSH, Vit D, B12)',
    },
    sunscreenAdvice: 'Avoid harsh heat styling & tight traction hairstyles; protect exposed scalp from midday sun',
    followUpDays: 28,
  },
  {
    id: 'acne_scars',
    label: 'Acne Scars (MNRF/CO2)',
    tag: 'Laser',
    skinType: 'COMBINATION',
    lesionLocation: 'Bilateral malar cheeks and temples',
    lesionMorphology: 'Atrophic rolling, boxcar, and scattered ice-pick post-acne scars',
    dermoscopyFindings: 'Tethered atrophic depressions without active pustules; mild residual PIE',
    diagnosis: 'Post-Acne Atrophic Scarring (Goodman & Baron Grade 3)',
    treatmentPlan: '4 sessions Microneedling RF (MNRF) or Fractional CO2 Laser ± Subcision at 4–6 week intervals',
    amPm: {
      amCleanser: 'Ultra-gentle hydrating cleanser',
      amSerum: 'Hyaluronic Acid + Centella soothing serum',
      amMoisturizer: 'Ceramide + Cicaplast barrier cream',
      amSunscreen: 'Broad-Spectrum Mineral/Hybrid SPF 50+ PA++++',
      pmCleanser: 'Gentle hydrating cleanser',
      pmTreatment: 'Hold retinoids/acids 5 days pre- and 7 days post-laser; resume Tretinoin 0.025% after full re-epithelialization',
      pmMoisturizer: 'Rich barrier repair ointment / ceramide cream',
      extraNotes: 'Strict sun avoidance for 7 days post-procedure to prevent PIH',
    },
    sunscreenAdvice: 'Strict Broad-Spectrum SPF 50+ PA++++ reapplied every 3 hours for 4 weeks post-laser',
    followUpDays: 30,
  },
  {
    id: 'tinea',
    label: 'Tinea / Fungal',
    tag: 'Infection',
    skinType: 'NORMAL',
    lesionLocation: 'Groin / trunk / neck folds',
    lesionMorphology: 'Annular erythematous scaly plaques with raised active border and central clearing',
    dermoscopyFindings: 'Peripheral white scales, follicular micropustules; check for steroid-modified tinea (tinea incognito)',
    diagnosis: 'Dermatophytosis (Tinea Corporis / Cruris)',
    treatmentPlan: 'Systemic + topical antifungal therapy for full 4–6 weeks; strictly stop any OTC topical steroid creams',
    amPm: {
      amCleanser: 'Gentle antifungal / neutral pH wash; pat completely dry',
      amSerum: '',
      amMoisturizer: 'Avoid heavy occlusive oils over affected folds',
      amSunscreen: 'Standard SPF 50+ on exposed areas',
      pmCleanser: 'Gentle wash, keep folds dry',
      pmTreatment: 'Luliconazole 1% / Ketoconazole 2% cream applied 2 cm beyond margin OD–BD for 4 weeks',
      pmMoisturizer: '',
      extraNotes: 'Wear loose cotton clothing; wash garments & towels separately in hot water; treat household contacts if symptomatic',
    },
    sunscreenAdvice: 'Keep skin folds cool, ventilated, and dry',
    followUpDays: 14,
  },
  {
    id: 'eczema',
    label: 'Eczema / Dermatitis',
    tag: 'Inflam',
    skinType: 'DRY',
    lesionLocation: 'Flexural creases / hands / cheeks',
    lesionMorphology: 'Erythematous pruritic dry plaques with fine scaling and excoriation marks',
    dermoscopyFindings: 'Dotted vessels in patchy distribution, yellow serocrusts, xerosis',
    diagnosis: 'Atopic / Contact Eczematous Dermatitis',
    treatmentPlan: 'Short course targeted topical anti-inflammatory + intensive ceramide barrier restoration + trigger avoidance',
    amPm: {
      amCleanser: 'Soap-free syndet moisturizing wash (lukewarm water only)',
      amSerum: '',
      amMoisturizer: 'Ceramide + Colloidal Oatmeal thick emollient within 3 mins of bath',
      amSunscreen: 'Fragrance-free Mineral SPF 50+',
      pmCleanser: 'Soap-free syndet wash',
      pmTreatment: 'Prescribed topical anti-inflammatory thin layer on active plaques only (taper as directed)',
      pmMoisturizer: 'Generous ceramide emollient / petrolatum seal',
      extraNotes: 'Avoid hot showers, fragranced soaps, wool fabrics & harsh detergents',
    },
    sunscreenAdvice: 'Fragrance-free mineral SPF 50+ on exposed skin',
    followUpDays: 14,
  },
  {
    id: 'psoriasis',
    label: 'Psoriasis',
    tag: 'Chronic',
    skinType: 'DRY',
    hairScalpType: 'Silvery-white scaly scalp plaques (if involved)',
    lesionLocation: 'Extensor elbows, knees, lumbosacral area & scalp',
    lesionMorphology: 'Well-demarcated erythematous plaques with silvery-white micaceous scales',
    dermoscopyFindings: 'Regularly distributed red dotted vessels on light-red background with diffuse white scales',
    diagnosis: 'Chronic Plaque Psoriasis (Psoriasis Vulgaris)',
    treatmentPlan: 'Topical keratolytic + Vitamin D3 analogue / steroid rotation; evaluate for NB-UVB or systemic therapy if BSA >10%',
    amPm: {
      amCleanser: 'Gentle soap-free hydrating cleanser / Coal tar or Salicylic shampoo for scalp',
      amSerum: '',
      amMoisturizer: 'Thick urea 10% / ceramide emollient generously twice daily',
      amSunscreen: 'SPF 50+ on unaffected sun-exposed skin',
      pmCleanser: 'Lukewarm bath (no scrubbing scales off)',
      pmTreatment: 'Calcipotriol + Betamethasone ointment on thick plaques HS (max 4 wks, then weekend maintenance)',
      pmMoisturizer: 'Heavy emollient seal',
      extraNotes: 'Avoid scratching (Koebner phenomenon), smoking & excessive alcohol; screen for joint stiffness',
    },
    sunscreenAdvice: 'Regular moisturizing is the cornerstone of flare prevention',
    followUpDays: 21,
  },
  {
    id: 'vitiligo',
    label: 'Vitiligo',
    tag: 'Pigment',
    skinType: 'SENSITIVE',
    lesionLocation: 'Periorbital / perioral / acral / localized patches',
    lesionMorphology: 'Well-demarcated chalk-white depigmented macules and patches',
    dermoscopyFindings: "Sharp chalky-white fluorescence under Wood's lamp; assess perifollicular repigmentation & trichrome border",
    diagnosis: 'Non-Segmental / Localized Vitiligo',
    treatmentPlan: 'Topical immunomodulator (Tacrolimus 0.1%) ± NB-UVB / Excimer 308nm phototherapy 2–3× weekly; check TSH & B12',
    amPm: {
      amCleanser: 'Gentle fragrance-free cleanser',
      amSerum: '',
      amMoisturizer: 'Gentle ceramide moisturizer',
      amSunscreen: 'Broad-Spectrum SPF 50+ PA++++ on depigmented patches to prevent sunburn & Koebnerization',
      pmCleanser: 'Gentle cleanser',
      pmTreatment: 'Tacrolimus 0.1% ointment thin layer on face/neck patches BD or prescribed topical protocol',
      pmMoisturizer: 'Soothing barrier moisturizer',
      extraNotes: 'Avoid friction/trauma over patches; baseline photo taken for serial repigmentation tracking',
    },
    sunscreenAdvice: 'Mandatory SPF 50+ on all depigmented patches to prevent sunburn',
    followUpDays: 28,
  },
];

export interface TopicalPreset {
  label: string;
  dosage: string;
  frequency: string;
  durationDays: number;
}

export const TOPICAL_DOSAGE_PRESETS: TopicalPreset[] = [
  { label: 'Thin layer HS', dosage: 'Apply thin layer at night (HS)', frequency: 'HS (Nightly)', durationDays: 28 },
  { label: 'Alt. nights', dosage: 'Pea-sized amount alternate nights', frequency: 'Alternate Nights', durationDays: 28 },
  { label: 'AM after wash', dosage: 'Apply morning after gentle cleanser', frequency: 'Once Morning (AM)', durationDays: 30 },
  { label: 'Scalp 1 mL BD', dosage: 'Apply 1 mL on dry scalp & massage', frequency: 'Twice Daily (BD)', durationDays: 30 },
  { label: '2 FTU Sunscreen', dosage: 'Apply 2 finger-tip units, repeat q3h', frequency: 'Every 3–4 Hours', durationDays: 30 },
  { label: '1 tab OD', dosage: '1 tablet after meal', frequency: 'Once Daily (OD)', durationDays: 14 },
  { label: '1 tab HS', dosage: '1 tablet at bedtime', frequency: 'HS (Bedtime)', durationDays: 14 },
];

export interface DermLabBundle {
  id: string;
  label: string;
  subtitle: string;
  indication: string;
  keywords: string[];
}

export const DERM_LAB_BUNDLES: DermLabBundle[] = [
  {
    id: 'isotretinoin',
    label: 'Pre-Isotretinoin',
    subtitle: 'CBC · LFT · Lipid Profile',
    indication: 'Baseline pre-isotretinoin workup (CBC, LFT, Fasting Lipid Profile)',
    keywords: ['cbc', 'complete blood', 'lft', 'liver function', 'lipid'],
  },
  {
    id: 'hairloss',
    label: 'Hair-Loss Panel',
    subtitle: 'CBC · Ferritin · TSH · Vit D · B12',
    indication: 'Alopecia / hair-loss nutritional & endocrine workup',
    keywords: ['cbc', 'ferritin', 'tsh', 'thyroid', 'vitamin d', 'vit d', 'b12', 'iron'],
  },
  {
    id: 'pcos_acne',
    label: 'Acne / PCOS Hormones',
    subtitle: 'Testosterone · LH · FSH · Prolactin · TSH',
    indication: 'Hyperandrogenic / adult female acne endocrine evaluation',
    keywords: ['testosterone', 'lh', 'fsh', 'prolactin', 'tsh', 'hba1c', 'dhea'],
  },
  {
    id: 'fungal_allergy',
    label: 'Allergy / Fungal',
    subtitle: 'Total IgE · KOH · HbA1c',
    indication: 'Chronic urticaria / atopic dermatitis / recurrent dermatophytosis workup',
    keywords: ['ige', 'koh', 'fungal', 'hba1c', 'fbs', 'biopsy'],
  },
];

export interface LaserParameterPreset {
  id: string;
  label: string;
  category: string;
  deviceUsed: string;
  wavelengthNm: string;
  fluenceJCm2: string;
  pulseWidthMs: string;
  spotSizeMm: string;
  passesCount: string;
  coolingMethod: string;
  postCareNotes: string;
}

export const LASER_PARAMETER_PRESETS: LaserParameterPreset[] = [
  {
    id: 'diode_lhr_34',
    label: 'Diode 808nm LHR (Fitz III–IV)',
    category: 'LASER',
    deviceUsed: 'Triple-Wavelength Diode Laser',
    wavelengthNm: '808 nm',
    fluenceJCm2: '12',
    pulseWidthMs: '30',
    spotSizeMm: '12x12',
    passesCount: '2',
    coolingMethod: 'Sapphire chill tip (-4°C) + cryo gel',
    postCareNotes: 'Apply soothing aloe/ceramide gel; avoid hot showers, gym sauna, waxing/threading, and direct sun for 48–72h. SPF 50+ daily.',
  },
  {
    id: 'diode_lhr_56',
    label: 'Diode/Nd:YAG LHR (Fitz V–VI Safe)',
    category: 'LASER',
    deviceUsed: 'Diode 808/1064nm Dual System',
    wavelengthNm: '1064 nm',
    fluenceJCm2: '9',
    pulseWidthMs: '40',
    spotSizeMm: '12x12',
    passesCount: '2',
    coolingMethod: 'Sapphire chill tip + thick cryo gel',
    postCareNotes: 'Gentle moisturizer + broad-spectrum SPF 50+. Report any blistering or darkening immediately. Avoid active retinoids for 5 days.',
  },
  {
    id: 'qswitch_melasma',
    label: 'Q-Switch 1064nm Toning (Melasma)',
    category: 'LASER',
    deviceUsed: 'Q-Switched Nd:YAG',
    wavelengthNm: '1064 nm',
    fluenceJCm2: '1.8',
    pulseWidthMs: '0.00001',
    spotSizeMm: '8',
    passesCount: '3',
    coolingMethod: 'Zimmer cold air cooling',
    postCareNotes: 'Mild erythema resolves in 2–4 hrs. Apply ceramide moisturizer + tinted SPF 50+ PA++++. Pause acids/retinoids for 5 days.',
  },
  {
    id: 'carbon_peel',
    label: 'Carbon Laser Peel',
    category: 'LASER',
    deviceUsed: 'Q-Switched Nd:YAG (Carbon Mode)',
    wavelengthNm: '1064 nm',
    fluenceJCm2: '2.2',
    pulseWidthMs: '0.00001',
    spotSizeMm: '8',
    passesCount: '2',
    coolingMethod: 'Air cooling + soothing sheet mask',
    postCareNotes: 'No downtime; hydrate well, avoid scrubs/retinoids for 3–5 days, and apply SPF 50+ every morning.',
  },
  {
    id: 'co2_scars',
    label: 'Fractional CO2 (Acne Scars)',
    category: 'LASER',
    deviceUsed: 'Fractional CO2 10600nm',
    wavelengthNm: '10600 nm',
    fluenceJCm2: '16',
    pulseWidthMs: '1.2',
    spotSizeMm: '10x10',
    passesCount: '1',
    coolingMethod: 'Topical EMLA 45m + cold air + ice compress',
    postCareNotes: 'Expect bronzing/micro-crusts for 5–7 days; DO NOT pick. Use gentle wash + barrier ointment + strict indoor sun protection & SPF 50+.',
  },
  {
    id: 'mnrf',
    label: 'MNRF (Scars / Tightening)',
    category: 'LASER',
    deviceUsed: 'Fractional Microneedling RF',
    wavelengthNm: 'RF 1.5–2.5 mm',
    fluenceJCm2: '12',
    pulseWidthMs: '150',
    spotSizeMm: '25-pin insulated',
    passesCount: '2',
    coolingMethod: 'Topical anesthetic 45m + cryo globe',
    postCareNotes: 'Redness settles in 24–48h. Clean pillowcase tonight, no makeup for 24h, gentle moisturizer + SPF 50+.',
  },
  {
    id: 'hair_prp',
    label: 'Hair PRP / GFC',
    category: 'HAIR_PRP',
    deviceUsed: 'Double-Spin PRP / GFC Centrifuge',
    wavelengthNm: 'N/A (Autologous)',
    fluenceJCm2: '',
    pulseWidthMs: '',
    spotSizeMm: '30G / 4mm mesoneedle',
    passesCount: '1',
    coolingMethod: 'Topical numbing spray + cold pack',
    postCareNotes: 'Do not wash scalp or apply Minoxidil/oil for 24 hours. Avoid NSAIDs (ibuprofen/aspirin) for 3 days; paracetamol OK if tender.',
  },
  {
    id: 'hydrafacial',
    label: 'HydraFacial / Medifacial',
    category: 'FACIAL',
    deviceUsed: 'HydraDermabrasion + LED',
    wavelengthNm: 'LED 633/415 nm',
    fluenceJCm2: '',
    pulseWidthMs: '',
    spotSizeMm: 'Hydro-tip',
    passesCount: '3',
    coolingMethod: 'Cryo globe + hydrating mask',
    postCareNotes: 'Avoid heavy makeup, steam, or harsh exfoliants for 24h. Continue gentle moisturizer and SPF 50+.',
  },
];

export interface LaserSafetyAlert {
  level: 'caution' | 'warning';
  message: string;
}

/**
 * Evaluates laser safety for Fitzpatrick IV-VI (South Asian / darker phototypes)
 * to warn clinicians before applying aggressive wavelengths or high fluence.
 */
export function checkLaserFluenceSafety(
  wavelengthNm: string,
  fluenceJCm2: string,
  deviceUsed: string,
): LaserSafetyAlert | null {
  const wl = (wavelengthNm || '').toLowerCase();
  const dev = (deviceUsed || '').toLowerCase();
  const fluence = Number.parseFloat(fluenceJCm2);

  if (wl.includes('532') || wl.includes('755') || dev.includes('alexandrite')) {
    return {
      level: 'warning',
      message:
        'Shorter wavelength (532nm / 755nm) carries elevated PIH / burn risk in Fitzpatrick IV–VI skin. Confirm phototype & test spot before proceeding.',
    };
  }

  if (!Number.isFinite(fluence) || fluence <= 0) return null;

  const isQSwitch = dev.includes('q-switch') || dev.includes('qswitch') || dev.includes('toning') || wl.includes('1064');
  if (isQSwitch && (dev.includes('q-switch') || dev.includes('qswitch') || dev.includes('toning')) && fluence > 3.5) {
    return {
      level: 'warning',
      message: `High Q-Switch fluence (${fluence} J/cm²). For Fitzpatrick IV–VI melasma toning, typical safe range is 1.2–2.5 J/cm² to avoid rebound PIH / mottled hypopigmentation.`,
    };
  }

  if ((wl.includes('808') || dev.includes('diode')) && fluence > 18) {
    return {
      level: 'caution',
      message: `Elevated Diode fluence (${fluence} J/cm²). Ensure active sapphire cooling, adequate pulse width (≥30 ms), and documented patch test for Fitzpatrick IV–VI.`,
    };
  }

  if ((wl.includes('10600') || dev.includes('co2')) && fluence > 25) {
    return {
      level: 'warning',
      message: `High Fractional CO2 energy (${fluence} J/cm²). Verify Fitzpatrick phototype, priming regimen, and strict post-laser PIH prophylaxis.`,
    };
  }

  return null;
}

/**
 * Computes package discount percentage & absolute NPR savings when packagePrice < unitPrice * defaultSessions.
 */
export function computePackageSavings(
  unitPrice: number,
  defaultSessions: number,
  packagePrice: number | null | undefined,
): { savedAmount: number; savedPercent: number } | null {
  if (!packagePrice || defaultSessions <= 1 || unitPrice <= 0) return null;
  const fullTotal = unitPrice * defaultSessions;
  const savedAmount = fullTotal - packagePrice;
  if (savedAmount <= 0) return null;
  const savedPercent = Math.round((savedAmount / fullTotal) * 100);
  if (savedPercent <= 0) return null;
  return { savedAmount, savedPercent };
}

export interface PatientCompareGroup {
  patientId: number;
  patientName: string;
  patientMrn: string | null;
  photos: DermPhoto[];
  defaultBefore: DermPhoto;
  defaultAfter: DermPhoto;
}

/**
 * Groups clinical photos strictly by patientId so BEFORE and AFTER photos from
 * two different patients are NEVER paired together in the comparison slider.
 */
export function buildSamePatientCompareGroups(photos: DermPhoto[]): PatientCompareGroup[] {
  const byPatient = new Map<number, DermPhoto[]>();
  for (const photo of photos) {
    const arr = byPatient.get(photo.patientId) ?? [];
    arr.push(photo);
    byPatient.set(photo.patientId, arr);
  }

  const groups: PatientCompareGroup[] = [];
  for (const [patientId, list] of byPatient.entries()) {
    if (list.length < 2) continue;
    // Sort oldest -> newest by takenDate then id
    const chronological = [...list].sort((a, b) => {
      const dateCmp = (a.takenDate || '').localeCompare(b.takenDate || '');
      return dateCmp !== 0 ? dateCmp : a.id - b.id;
    });

    const beforeCandidates = chronological.filter((p) => p.phase === 'BEFORE');
    const afterCandidates = chronological.filter((p) => p.phase === 'AFTER' || p.phase === 'FOLLOW_UP');

    const defaultBefore = beforeCandidates[0] ?? chronological[0];
    if (!defaultBefore) continue;
    const defaultAfter =
      [...afterCandidates].reverse().find((p) => p.id !== defaultBefore.id) ??
      [...chronological].reverse().find((p) => p.id !== defaultBefore.id);

    if (!defaultAfter) continue;

    groups.push({
      patientId,
      patientName: defaultBefore.patientName,
      patientMrn: defaultBefore.patientMrn,
      photos: chronological,
      defaultBefore,
      defaultAfter,
    });
  }

  return groups;
}

export interface ActivePackageSummary {
  packageCode: string;
  patientId: number | null;
  patientName: string;
  patientMrn: string | null;
  procedureName: string;
  bodyArea: string | null;
  totalSessions: number;
  bookedSessions: number;
  completedSessions: number;
  latestSession: DermSession;
  totalNetFee: number;
  totalPaid: number;
  totalDue: number;
  canBookNext: boolean;
}

/**
 * Groups multi-session laser/PRP/peel package sessions by packageCode so clinics can
 * track remaining sessions, dues, and book the next session in 1 click.
 */
export function groupActivePackages(sessions: DermSession[]): ActivePackageSummary[] {
  const map = new Map<string, DermSession[]>();
  for (const s of sessions) {
    if (!s.packageCode || s.status === 'CANCELLED') continue;
    const arr = map.get(s.packageCode) ?? [];
    arr.push(s);
    map.set(s.packageCode, arr);
  }

  const summaries: ActivePackageSummary[] = [];
  for (const [packageCode, list] of map.entries()) {
    const sorted = [...list].sort((a, b) => a.sessionIndex - b.sessionIndex || a.id - b.id);
    const latest = sorted[sorted.length - 1];
    if (!latest) continue;

    const totalSessions = Math.max(...sorted.map((s) => s.totalSessions || 1));
    const completedSessions = sorted.filter((s) => s.status === 'COMPLETED').length;
    const totalNetFee = sorted.reduce((acc, s) => acc + Math.max(0, s.feeAmount - s.discountAmount), 0);
    const totalPaid = sorted.reduce((acc, s) => acc + (s.paidAmount || 0), 0);
    const totalDue = Math.max(0, totalNetFee - totalPaid);

    summaries.push({
      packageCode,
      patientId: latest.patientId,
      patientName: latest.patientName,
      patientMrn: latest.patientMrn,
      procedureName: latest.procedureName,
      bodyArea: latest.bodyArea,
      totalSessions,
      bookedSessions: sorted.length,
      completedSessions,
      latestSession: latest,
      totalNetFee,
      totalPaid,
      totalDue,
      canBookNext: latest.sessionIndex < totalSessions,
    });
  }

  // Show incomplete packages with remaining sessions first
  return summaries.sort((a, b) => {
    const aDone = a.completedSessions >= a.totalSessions ? 1 : 0;
    const bDone = b.completedSessions >= b.totalSessions ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    return b.latestSession.scheduledDate.localeCompare(a.latestSession.scheduledDate);
  });
}
