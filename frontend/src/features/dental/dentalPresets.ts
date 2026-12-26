import type { DentalCatalogRequest, DentalTreatment, DentalVisit, ToothChartEntry } from './types';

export const DENTAL_MEDICAL_ALERT_CHIPS = [
  'Diabetes Mellitus',
  'Hypertension',
  'Blood Thinners (Warfarin / Aspirin / Clopidogrel)',
  'Penicillin / Amoxicillin Allergy',
  'NSAID / Aspirin Allergy',
  'Pregnancy / Lactation',
  'Bisphosphonates (MRONJ Risk)',
  'Cardiac Valve / IE Prophylaxis',
  'Bronchial Asthma',
];

export interface DentalClinicalTemplate {
  id: string;
  label: string;
  tag: string;
  oralHygieneStatus: string;
  occlusionType: string;
  periodontalNotes: string;
  diagnosis: string;
  treatmentPlan: string;
  homeCareAdvice: string;
  followUpDays: number;
}

export const DENTAL_CLINICAL_TEMPLATES: DentalClinicalTemplate[] = [
  {
    id: 'pulpitis_rct',
    label: 'Irreversible Pulpitis (RCT)',
    tag: 'Endo',
    oralHygieneStatus: 'FAIR',
    occlusionType: 'CLASS_I',
    periodontalNotes: 'Tender on vertical percussion; lingering pain to cold/hot stimulus; no pathological mobility.',
    diagnosis: 'Symptomatic Irreversible Pulpitis with Apical Periodontitis',
    treatmentPlan: '1. Access opening, BMP & biomechanical preparation\n2. Obturation + post-endo composite build-up\n3. Full-coverage Zirconia / PFM Crown after 1 week',
    homeCareAdvice: 'Avoid biting hard foods on the treated tooth until the final crown is cemented; take prescribed analgesics/antibiotics as directed.',
    followUpDays: 5,
  },
  {
    id: 'deep_caries',
    label: 'Deep Caries / Composite',
    tag: 'Restorative',
    oralHygieneStatus: 'FAIR',
    occlusionType: 'CLASS_I',
    periodontalNotes: 'Localized plaque accumulation; gingiva mildly erythematous around carious margin.',
    diagnosis: 'Deep Dentinal Caries (Vital Tooth)',
    treatmentPlan: '1. Caries excavation under rubber dam / isolation\n2. Indirect pulp capping (Dycal / Biodentine) + GIC liner\n3. Light-cure Nanohybrid Composite restoration & occlusal adjustment',
    homeCareAdvice: 'Mild cold sensitivity may last 3–5 days; avoid hard nuts/ice on restored tooth for 24h; brush twice daily with fluoride toothpaste.',
    followUpDays: 14,
  },
  {
    id: 'gingivitis_scaling',
    label: 'Gingivitis / Scaling',
    tag: 'Perio',
    oralHygieneStatus: 'POOR',
    occlusionType: 'CLASS_I',
    periodontalNotes: 'Generalized supragingival & subgingival calculus with bleeding on probing (BOP+); pocket depths 2–4 mm.',
    diagnosis: 'Plaque-Induced Generalized Chronic Gingivitis',
    treatmentPlan: '1. Full-mouth ultrasonic scaling & root debridement\n2. Prophylaxis polishing\n3. Warm saline + Chlorhexidine 0.2% mouthwash × 7 days',
    homeCareAdvice: 'Modified Bass brushing with soft brush twice daily, interdental flossing nightly, and Chlorhexidine rinse 30 mins after brushing.',
    followUpDays: 180,
  },
  {
    id: 'impacted_3rd_molar',
    label: 'Impacted Wisdom Tooth',
    tag: 'Surgery',
    oralHygieneStatus: 'FAIR',
    occlusionType: 'CLASS_I',
    periodontalNotes: 'Partially erupted lower 3rd molar with inflamed operculum; mild trismus; OPG advised for IAN proximity.',
    diagnosis: 'Mesioangular / Vertically Impacted Mandibular 3rd Molar with Recurrent Pericoronitis',
    treatmentPlan: '1. Pre-op OPG / RVG review & informed consent\n2. Surgical disimpaction under IANB (2% Lignocaine + Adr)\n3. Primary closure with 3-0 silk sutures; suture removal on Day 7',
    homeCareAdvice: 'Bite sterile gauze firmly for 45 mins; cold soft diet × 24h; NO spitting, straws, or smoking for 48h; start warm saline rinses after 24h.',
    followUpDays: 7,
  },
  {
    id: 'dental_implant',
    label: 'Dental Implant Plan',
    tag: 'Implant',
    oralHygieneStatus: 'GOOD',
    occlusionType: 'CLASS_I',
    periodontalNotes: 'Edentulous ridge well healed; adequate attached keratinized gingiva; CBCT bone height/width evaluation required.',
    diagnosis: 'Partial Edentulism — Candidate for Endosseous Titanium Implant',
    treatmentPlan: '1. CBCT assessment + baseline CBC/RBS/HbA1c clearance\n2. Stage 1: Titanium fixture placement under LA\n3. Stage 2 (3–4 mo): Healing abutment & screw-retained Zirconia crown',
    homeCareAdvice: 'Maintain meticulous oral hygiene, strictly stop smoking during osseointegration, and attend 7-day suture check.',
    followUpDays: 14,
  },
  {
    id: 'ortho_braces',
    label: 'Ortho Braces / Aligners',
    tag: 'Ortho',
    oralHygieneStatus: 'GOOD',
    occlusionType: 'CLASS_II',
    periodontalNotes: 'Anterior crowding / increased overjet; periodontal support healthy for orthodontic tooth movement.',
    diagnosis: 'Angle Class II / Anterior Crowding Malocclusion',
    treatmentPlan: '1. Diagnostic records (OPG, Lateral Ceph, study models, clinical photos)\n2. Fixed MBT / Self-ligating braces or Clear Aligner package (12–18 monthly visits)\n3. Fixed lingual + Essix retention phase post-debonding',
    homeCareAdvice: 'Use orthodontic toothbrush + interdental brushes after every meal; avoid sticky/hard foods (chikki, popcorn, hard apples).',
    followUpDays: 28,
  },
  {
    id: 'pediatric_pulpotomy',
    label: 'Pediatric Pulpotomy / SSC',
    tag: 'Pediatric',
    oralHygieneStatus: 'FAIR',
    occlusionType: 'CLASS_I',
    periodontalNotes: 'Primary molar deep carious exposure; no furcation radiolucency or pathological mobility.',
    diagnosis: 'Deep Caries with Pulpal Involvement in Primary Molar',
    treatmentPlan: '1. Pulpotomy under topical + local anesthesia (behavior guidance)\n2. MTA / Biodentine dressing + GIC core\n3. Preformed Stainless Steel Crown (SSC) cementation & topical fluoride',
    homeCareAdvice: 'Supervise brushing with pea-sized fluoride toothpaste twice daily; limit sugary snacks/juices between meals; 6-monthly dental checkup.',
    followUpDays: 14,
  },
  {
    id: 'acute_abscess',
    label: 'Acute Periapical Abscess',
    tag: 'Emergency',
    oralHygieneStatus: 'POOR',
    occlusionType: 'CLASS_I',
    periodontalNotes: 'Localized fluctuant vestibular swelling, severe percussion tenderness, mild extraoral facial edema.',
    diagnosis: 'Acute Apical Abscess Secondary to Pulpal Necrosis',
    treatmentPlan: '1. Emergency drainage (open pulp chamber / I&D under LA)\n2. Systemic broad-spectrum antibiotic + analgesic course × 5 days\n3. Definitive RCT vs extraction review once acute infection subsides',
    homeCareAdvice: 'Complete full 5-day antibiotic course, warm saline rinses every 4 hours, sleep with head elevated; return immediately if fever or swallowing difficulty worsens.',
    followUpDays: 3,
  },
];

export interface DentalRxPreset {
  label: string;
  dosage: string;
  frequency: string;
  durationDays: number;
  qty: number;
}

export const DENTAL_RX_DOSAGE_PRESETS: DentalRxPreset[] = [
  { label: '1 tab TDS × 5d', dosage: '1 tablet three times daily after meals', frequency: 'TDS', durationDays: 5, qty: 15 },
  { label: '1 tab BD × 5d', dosage: '1 tablet twice daily after meals', frequency: 'BD', durationDays: 5, qty: 10 },
  { label: 'SOS Pain', dosage: '1 tablet after food only when in pain (max 3/day)', frequency: 'SOS', durationDays: 5, qty: 10 },
  { label: 'CHX Rinse BD', dosage: 'Rinse 10 mL undiluted for 30 sec twice daily (30m after brushing)', frequency: 'BD', durationDays: 7, qty: 1 },
  { label: '1 cap OD (PPI)', dosage: '1 capsule 30 mins before breakfast', frequency: 'OD (AC)', durationDays: 5, qty: 5 },
  { label: 'Topical Gel TDS', dosage: 'Apply thin film on affected gum/ulcer 3 times daily', frequency: 'TDS', durationDays: 7, qty: 1 },
];

export interface DentalLabBundle {
  id: string;
  label: string;
  subtitle: string;
  indication: string;
  keywords: string[];
}

export const DENTAL_LAB_BUNDLES: DentalLabBundle[] = [
  {
    id: 'pre_extraction',
    label: 'Pre-Surgical / Extraction',
    subtitle: 'CBC · BT/CT · PT/INR · RBS',
    indication: 'Pre-operative dental surgery / extraction coagulation & glycemic screening',
    keywords: ['cbc', 'complete blood', 'pt', 'inr', 'bt', 'ct', 'bleeding', 'clotting', 'rbs', 'random blood'],
  },
  {
    id: 'diabetic_clearance',
    label: 'Diabetic Clearance',
    subtitle: 'HbA1c · FBS · PPBS',
    indication: 'Pre-implant / periodontal surgical glycemic control evaluation',
    keywords: ['hba1c', 'fbs', 'fasting blood', 'ppbs', 'rbs'],
  },
  {
    id: 'viral_screen',
    label: 'Viral Pre-Op Screen',
    subtitle: 'HBsAg · Anti-HCV · HIV',
    indication: 'Pre-operative oral surgery / implant viral serology screening',
    keywords: ['hbsag', 'hepatitis b', 'hcv', 'hiv'],
  },
  {
    id: 'oral_biopsy',
    label: 'Oral Biopsy / Culture',
    subtitle: 'Histopathology · Pus C/S',
    indication: 'Oral mucosal lesion histopathology / odontogenic abscess culture & sensitivity',
    keywords: ['biopsy', 'histopathology', 'pus', 'culture'],
  },
];

export const ANESTHESIA_PRESETS = [
  '2% Lignocaine + Adr 1:80,000 (IANB)',
  '2% Lignocaine + Adr 1:80,000 (Infiltration)',
  '4% Articaine + Adr 1:100,000 (Infiltration)',
  '2% Plain Lignocaine (No Adr — Cardiac/HTN Safe)',
  'Topical 20% Benzocaine Gel Only',
  'No Anesthesia Required',
];

export interface OdontogramSummary {
  decayed: number;
  missing: number;
  filled: number;
  rct: number;
  crowns: number;
  implants: number;
  extractions: number;
  ortho: number;
  dmft: number;
  totalCharted: number;
}

/**
 * Computes DMFT (Decayed, Missing, Filled Teeth) and restorative/surgical counts
 * from the active FDI odontogram map.
 */
export function summarizeOdontogram(map: Record<string, ToothChartEntry>): OdontogramSummary {
  let decayed = 0;
  let missing = 0;
  let filled = 0;
  let rct = 0;
  let crowns = 0;
  let implants = 0;
  let extractions = 0;
  let ortho = 0;

  const entries = Object.values(map);
  for (const e of entries) {
    switch (e.status) {
      case 'CARIES':
        decayed++;
        break;
      case 'MISSING':
        missing++;
        break;
      case 'FILLED':
        filled++;
        break;
      case 'RCT':
        rct++;
        break;
      case 'CROWN':
        crowns++;
        break;
      case 'IMPLANT':
        implants++;
        break;
      case 'EXTRACTION_NEEDED':
        extractions++;
        break;
      case 'ORTHO_BRACKET':
        ortho++;
        break;
      default:
        break;
    }
  }

  return {
    decayed,
    missing,
    filled,
    rct,
    crowns,
    implants,
    extractions,
    ortho,
    dmft: decayed + missing + filled,
    totalCharted: entries.length,
  };
}

/**
 * Converts charted odontogram findings into a clean, numbered clinical treatment plan draft.
 */
export function draftTreatmentPlanFromOdontogram(map: Record<string, ToothChartEntry>): string {
  const entries = Object.values(map).sort((a, b) => a.fdi.localeCompare(b.fdi));
  const lines: string[] = [];

  const group = (status: ToothChartEntry['status']) =>
    entries
      .filter((e) => e.status === status)
      .map((e) => `#${e.fdi}${e.surfaces.length ? `(${e.surfaces.join('')})` : ''}`);

  const caries = group('CARIES');
  const rct = group('RCT');
  const extractions = group('EXTRACTION_NEEDED');
  const crowns = group('CROWN');
  const implants = group('IMPLANT');
  const ortho = group('ORTHO_BRACKET');

  if (extractions.length > 0) lines.push(`Extraction advised: ${extractions.join(', ')}`);
  if (rct.length > 0) lines.push(`Root Canal Therapy (RCT) + Post-Endo Crown: ${rct.join(', ')}`);
  if (caries.length > 0) lines.push(`Composite Restoration / Caries excavation: ${caries.join(', ')}`);
  if (crowns.length > 0) lines.push(`Crown / Prosthetic review or placement: ${crowns.join(', ')}`);
  if (implants.length > 0) lines.push(`Implant site planning / prosthetic phase: ${implants.join(', ')}`);
  if (ortho.length > 0) lines.push(`Orthodontic bracket alignment / adjustment: ${ortho.join(', ')}`);

  return lines.map((line, idx) => `${idx + 1}. ${line}`).join('\n');
}

export function computeDentalPackageSavings(
  unitPrice: number,
  defaultSessions: number,
  packagePrice: number | null | undefined,
): { savedAmount: number; savedPercent: number } | null {
  if (!packagePrice || defaultSessions <= 1 || unitPrice <= 0) return null;
  const full = unitPrice * defaultSessions;
  const savedAmount = full - packagePrice;
  if (savedAmount <= 0) return null;
  const savedPercent = Math.round((savedAmount / full) * 100);
  if (savedPercent <= 0) return null;
  return { savedAmount, savedPercent };
}

export interface ActiveDentalPackageSummary {
  packageCode: string;
  patientId: number | null;
  patientName: string;
  patientMrn: string | null;
  procedureName: string;
  category: string;
  toothOrArch: string | null;
  totalSessions: number;
  bookedSessions: number;
  completedSessions: number;
  latestSession: DentalTreatment;
  totalNetFee: number;
  totalPaid: number;
  totalDue: number;
  canBookNext: boolean;
}

export function groupActiveDentalPackages(treatments: DentalTreatment[]): ActiveDentalPackageSummary[] {
  const map = new Map<string, DentalTreatment[]>();
  for (const t of treatments) {
    if (!t.packageCode || t.status === 'CANCELLED') continue;
    const arr = map.get(t.packageCode) ?? [];
    arr.push(t);
    map.set(t.packageCode, arr);
  }

  const out: ActiveDentalPackageSummary[] = [];
  for (const [packageCode, list] of map.entries()) {
    const sorted = [...list].sort((a, b) => a.sessionIndex - b.sessionIndex || a.id - b.id);
    const latest = sorted[sorted.length - 1];
    if (!latest) continue;
    const totalSessions = Math.max(...sorted.map((s) => s.totalSessions || 1));
    const completedSessions = sorted.filter((s) => s.status === 'COMPLETED').length;
    const totalNetFee = sorted.reduce((acc, s) => acc + Math.max(0, s.feeAmount - s.discountAmount), 0);
    const totalPaid = sorted.reduce((acc, s) => acc + (s.paidAmount || 0), 0);
    const totalDue = Math.max(0, totalNetFee - totalPaid);

    out.push({
      packageCode,
      patientId: latest.patientId,
      patientName: latest.patientName,
      patientMrn: latest.patientMrn,
      procedureName: latest.procedureName,
      category: latest.category,
      toothOrArch: latest.toothNumbers ? `FDI #${latest.toothNumbers}` : latest.arch,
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

  return out.sort((a, b) => {
    const aDone = a.completedSessions >= a.totalSessions ? 1 : 0;
    const bDone = b.completedSessions >= b.totalSessions ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    return b.latestSession.scheduledDate.localeCompare(a.latestSession.scheduledDate);
  });
}

export interface DentalConsentProfile {
  heading: string;
  departmentLine: string;
  clauses: string[];
}

export function getDentalConsentProfile(category: string | null | undefined): DentalConsentProfile {
  const cat = (category || 'ORAL_SURGERY').toUpperCase();

  if (cat === 'ENDODONTICS') {
    return {
      heading: 'Endodontic (Root Canal Therapy) Disclosure & Consent',
      departmentLine: 'Informed Consent — Endodontics / Root Canal Therapy (RCT)',
      clauses: [
        'I understand Root Canal Therapy aims to save an infected/inflamed tooth by cleaning, shaping, and sealing root canals; complex anatomy may require multiple sittings.',
        'Possible risks include post-treatment bite tenderness, file separation, missed accessory canals, perforation, or tooth fracture if a permanent crown is delayed.',
        'I understand a permanent restoration/crown is strongly recommended promptly after RCT to prevent vertical root fracture.',
        'I have disclosed all medical conditions, allergies, pregnancy, and current medications.',
      ],
    };
  }

  if (cat === 'IMPLANTOLOGY') {
    return {
      heading: 'Dental Implantology Surgical Disclosure & Consent',
      departmentLine: 'Informed Consent — Endosseous Dental Implant Surgery',
      clauses: [
        'I understand dental implant placement involves surgical insertion of a titanium/zirconia fixture into the jawbone followed by a 3–6 month osseointegration period before final crown delivery.',
        'Potential risks include swelling, bruising, infection, sinus membrane perforation (upper arch), temporary/rare permanent nerve paresthesia (lower arch), or failure of osseointegration.',
        'I confirm I have disclosed diabetes, smoking/tobacco habits, bisphosphonate/osteoporosis drugs, anticoagulants, radiation therapy, or heart conditions.',
        'I agree to avoid smoking, follow strict surgical hygiene, and attend all osseointegration review visits.',
      ],
    };
  }

  if (cat === 'ORTHODONTICS') {
    return {
      heading: 'Orthodontic Treatment (Braces / Clear Aligners) Consent',
      departmentLine: 'Informed Consent — Orthodontics & Dentofacial Orthopedics',
      clauses: [
        'I understand orthodontic correction typically spans 12–24 months of regular monthly adjustments; treatment duration depends on biological response and patient compliance.',
        'Known risks include transient soreness, decalcification (white spots) if oral hygiene is neglected, mild root resorption, gingival inflammation, and bracket breakage.',
        'I understand lifelong/long-term retainer wear after braces/aligners is essential to prevent orthodontic relapse.',
      ],
    };
  }

  if (cat === 'ORAL_SURGERY') {
    return {
      heading: 'Oral Surgery / Tooth Extraction Informed Consent',
      departmentLine: 'Informed Consent — Extraction & Minor Oral Surgery',
      clauses: [
        'I consent to surgical/simple tooth extraction under local anesthesia and understand alternatives (RCT, restoration) have been discussed where feasible.',
        'Expected post-operative effects include swelling, mild oozing, bruising, and jaw stiffness (trismus) for 3–5 days; rare risks include dry socket (alveolar osteitis), adjacent tooth injury, sinus opening, or transient/rare persistent lip/tongue numbness.',
        'I confirm I have disclosed blood thinners (warfarin/aspirin/clopidogrel), diabetes, hypertension, bisphosphonates, local anesthetic allergies, or pregnancy.',
        'I agree to strictly follow post-extraction instructions (bite gauze 45m, no spitting/straws/smoking for 48h).',
      ],
    };
  }

  return {
    heading: 'Dental & Restorative Clinical Disclosure & Consent',
    departmentLine: 'Informed Consent — Dental, Prosthodontic & Periodontal Care',
    clauses: [
      'I understand the planned dental procedure, expected clinical outcomes, estimated fees, and alternative options.',
      'Temporary tooth sensitivity, gum soreness, or bite adjustment needs may occur following restorative, crown, or periodontal procedures.',
      'I confirm I have accurately disclosed allergies, cardiac/diabetic conditions, blood thinners, and pregnancy.',
    ],
  };
}

export interface DentalPostOpProfile {
  title: string;
  dos: string[];
  donts: string[];
  redFlags: string;
}

export function getDentalPostOpProfile(category: string | null | undefined): DentalPostOpProfile {
  const cat = (category || 'ORAL_SURGERY').toUpperCase();

  if (cat === 'ORAL_SURGERY' || cat === 'IMPLANTOLOGY') {
    return {
      title: 'Post-Extraction / Oral Surgery & Implant Recovery Guide',
      dos: [
        'Bite firmly on the sterile gauze pack for 45–60 minutes to form a stable blood clot.',
        'Apply an external ice pack over the cheek (15 min on / 15 min off) during the first 6–8 hours to minimize swelling.',
        'Eat cool, soft foods (curd, dal-bhat mash, smoothies with a spoon) for 24–48 hours; take prescribed medications on schedule.',
        'After 24 hours, rinse gently with warm salt water (½ tsp salt in warm water) 3–4× daily after meals.',
      ],
      donts: [
        'Do NOT spit forcefully, rinse vigorously, or drink through a straw for 24–48 hours (dislodges clot → painful dry socket).',
        'Do NOT smoke, vape, chew tobacco, or drink alcohol for at least 72 hours (7+ days for implants).',
        'Avoid hot, spicy, crunchy foods, and do not poke the socket or sutures with fingers/toothpicks.',
      ],
      redFlags: 'Contact the clinic immediately for heavy bright-red bleeding not stopping after 45m gauze pressure, fever >38°C, worsening throbbing pain on Day 3–4, or difficulty swallowing/breathing.',
    };
  }

  if (cat === 'ENDODONTICS') {
    return {
      title: 'Post-Root Canal Therapy (RCT) Care Guide',
      dos: [
        'Wait until numbness wears off completely (2–3 hours) before eating so you do not accidentally bite your cheek or lip.',
        'Take prescribed anti-inflammatory/analgesic medication as advised; mild biting tenderness for 2–4 days is normal.',
        'Return promptly for your permanent filling/crown — temporary fillings protect the canal only for a short time.',
      ],
      donts: [
        'Do NOT chew hard, sticky, or crunchy foods on the treated tooth until the permanent crown is placed.',
        'Do not skip scheduled multi-sitting obturation appointments or leave the tooth uncrowned.',
      ],
      redFlags: 'Call the clinic if you notice visible gum/cheek swelling, severe pain unrelieved by medication, fever, or if the temporary filling falls out.',
    };
  }

  if (cat === 'ORTHODONTICS') {
    return {
      title: 'Orthodontic Braces & Clear Aligner Home-Care Guide',
      dos: [
        'Brush carefully around brackets and gumlines after every meal using an orthodontic brush + interdental proxy brush.',
        'Use orthodontic wax over any bracket/wire rubbing your cheek; soft diet helps during the first 3–4 days after wire activation.',
        'For Clear Aligners: wear 20–22 hours daily and remove only for eating and brushing.',
      ],
      donts: [
        'Avoid hard/crunchy/sticky foods (nuts, popcorn, chikki, hard biting into apples/corn — cut fruit into small pieces).',
        'Do not miss monthly adjustment visits; missed appointments prolong treatment time.',
      ],
      redFlags: 'Contact the clinic if a bracket detaches, a wire pokes your cheek persistently, or an aligner cracks/is lost.',
    };
  }

  return {
    title: 'Post-Dental Procedure Home-Care Instructions',
    dos: [
      'Avoid eating until local anesthesia numbness completely resolves (if administered).',
      'Brush twice daily with a soft-bristled brush and fluoridated toothpaste; use prescribed mouthwash as directed.',
      'Report for your scheduled follow-up or crown/prosthetic fitting appointment on time.',
    ],
    donts: [
      'Avoid very hot, icy-cold, or hard crunchy foods on newly restored/scaled teeth for the first 24 hours.',
      'Avoid staining beverages (black tea, coffee, turmeric) for 24h after composite polishing or bleaching.',
    ],
    redFlags: 'Contact the clinic if your bite feels high/uneven after numbness fades, sensitivity worsens after 5 days, or swelling develops.',
  };
}

/**
 * Curated Nepal Dental, Orthodontics & Implantology Tariff Library.
 */
export const NEPAL_DENTAL_PROTOCOL_LIBRARY: DentalCatalogRequest[] = [
  {
    code: 'RCT-MOLAR',
    name: 'Root Canal Therapy (Posterior Molar — Rotary)',
    category: 'ENDODONTICS',
    defaultSessions: 2,
    durationMinutes: 45,
    unitPrice: 4500,
    packagePrice: 8000,
    toothRequired: true,
    contraindications: 'Vertical root fracture, non-restorable crown structure',
  },
  {
    code: 'RCT-ANT',
    name: 'Root Canal Therapy (Anterior / Premolar)',
    category: 'ENDODONTICS',
    defaultSessions: 1,
    durationMinutes: 45,
    unitPrice: 5500,
    packagePrice: null,
    toothRequired: true,
    contraindications: 'Severe uncontrolled periodontal bone loss',
  },
  {
    code: 'CRN-ZIRC',
    name: 'Monolithic Zirconia Crown (CAD/CAM)',
    category: 'PROSTHODONTICS',
    defaultSessions: 2,
    durationMinutes: 40,
    unitPrice: 7000,
    packagePrice: 12500,
    toothRequired: true,
    contraindications: 'Unresolved periapical pathology or severe mobility',
  },
  {
    code: 'CRN-PFM',
    name: 'Porcelain-Fused-to-Metal (PFM) Crown',
    category: 'PROSTHODONTICS',
    defaultSessions: 2,
    durationMinutes: 35,
    unitPrice: 3800,
    packagePrice: 6800,
    toothRequired: true,
    contraindications: 'Known nickel/base-metal hypersensitivity',
  },
  {
    code: 'EXT-IMP',
    name: 'Surgical 3rd Molar Disimpaction (Wisdom Tooth)',
    category: 'ORAL_SURGERY',
    defaultSessions: 1,
    durationMinutes: 45,
    unitPrice: 6500,
    packagePrice: null,
    toothRequired: true,
    contraindications: 'Uncontrolled diabetes/BP, active anticoagulants without INR, bisphosphonates',
  },
  {
    code: 'EXT-SIMPLE',
    name: 'Simple Tooth Extraction (Under LA)',
    category: 'ORAL_SURGERY',
    defaultSessions: 1,
    durationMinutes: 20,
    unitPrice: 1500,
    packagePrice: null,
    toothRequired: true,
    contraindications: 'Uncontrolled hypertension (>160/100), bleeding disorder',
  },
  {
    code: 'COMP-FILL',
    name: 'Light-Cure Nanohybrid Composite Restoration',
    category: 'RESTORATIVE',
    defaultSessions: 1,
    durationMinutes: 30,
    unitPrice: 2000,
    packagePrice: null,
    toothRequired: true,
    contraindications: 'Pulpal exposure requiring endodontic therapy',
  },
  {
    code: 'SCAL-POL',
    name: 'Ultrasonic Full-Mouth Scaling & Polishing',
    category: 'PERIODONTICS',
    defaultSessions: 1,
    durationMinutes: 30,
    unitPrice: 2000,
    packagePrice: null,
    toothRequired: false,
    contraindications: 'Unshielded cardiac pacemaker (use hand scalers)',
  },
  {
    code: 'ORTHO-MBT',
    name: 'Fixed Metal Braces (MBT Full-Arch Package)',
    category: 'ORTHODONTICS',
    defaultSessions: 15,
    durationMinutes: 30,
    unitPrice: 4000,
    packagePrice: 48000,
    toothRequired: false,
    contraindications: 'Active untreated periodontitis or rampant caries',
  },
  {
    code: 'ORTHO-ALIGN',
    name: 'Clear Aligners Complete Smile Package',
    category: 'ORTHODONTICS',
    defaultSessions: 12,
    durationMinutes: 25,
    unitPrice: 12000,
    packagePrice: 120000,
    toothRequired: false,
    contraindications: 'Severe skeletal discrepancy requiring orthognathic surgery',
  },
  {
    code: 'IMP-TITAN',
    name: 'Titanium Dental Implant + Zirconia Crown (Complete)',
    category: 'IMPLANTOLOGY',
    defaultSessions: 3,
    durationMinutes: 60,
    unitPrice: 25000,
    packagePrice: 65000,
    toothRequired: true,
    contraindications: 'Uncontrolled HbA1c >8%, IV bisphosphonates, heavy smoking, jaw radiation',
  },
  {
    code: 'PED-PULP',
    name: 'Pediatric Pulpotomy + Stainless Steel Crown',
    category: 'PEDIATRIC',
    defaultSessions: 1,
    durationMinutes: 35,
    unitPrice: 3500,
    packagePrice: null,
    toothRequired: true,
    contraindications: 'Internal/external root resorption >1/3, furcation abscess',
  },
];

function normalizePhone(phone: string | null | undefined): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 && (digits.startsWith('98') || digits.startsWith('97') || digits.startsWith('96'))) {
    return `977${digits}`;
  }
  if (digits.startsWith('0') && digits.length === 11) {
    return `977${digits.slice(1)}`;
  }
  return digits;
}

export function buildDentalWhatsAppUrl(phone: string | null | undefined, message: string): string {
  const norm = normalizePhone(phone);
  const encoded = encodeURIComponent(message);
  return norm ? `https://wa.me/${norm}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildDentalWhatsAppCareMessage(visit: DentalVisit): string {
  const lines = [
    `Hello ${visit.patientName},`,
    `Here is your Dental Consultation & Care Summary (${visit.visitNumber}, ${visit.visitDate}):`,
  ];
  if (visit.diagnosis) lines.push('', `*Diagnosis:* ${visit.diagnosis}`);
  if (visit.treatmentPlan) lines.push('', '*Treatment Plan:*', visit.treatmentPlan);
  if (visit.homeCareAdvice) lines.push('', `*Home Care Advice:* ${visit.homeCareAdvice}`);
  if (visit.followUpDate) lines.push('', `*Next Follow-Up:* ${visit.followUpDate}`);
  lines.push('', `— Dr. ${visit.doctorName.replace(/^Dr\.?\s*/i, '')}`);
  return lines.join('\n');
}

export function buildDentalWhatsAppPostOpMessage(treatment: DentalTreatment): string {
  const lines = [
    `Hello ${treatment.patientName},`,
    `Post-procedure care instructions for *${treatment.procedureName}*${treatment.toothNumbers ? ` (Tooth #${treatment.toothNumbers})` : ''} — Visit ${treatment.sessionIndex}/${treatment.totalSessions}:`,
  ];
  if (treatment.postOpInstructions) {
    lines.push('', treatment.postOpInstructions);
  }
  const profile = getDentalPostOpProfile(treatment.category);
  lines.push('', '*Key Precautions:*', ...profile.donts.slice(0, 2).map((d) => `• ${d}`));
  lines.push('', 'Contact the clinic immediately for persistent bleeding, fever, or worsening swelling.');
  return lines.join('\n');
}

export function buildDentalWhatsAppRecallMessage(visit: DentalVisit): string {
  const lines = [
    `Hello ${visit.patientName},`,
    `Friendly reminder for your Dental follow-up${visit.followUpDate ? ` scheduled on *${visit.followUpDate}*` : ''} with Dr. ${visit.doctorName.replace(/^Dr\.?\s*/i, '')}.`,
  ];
  if (visit.diagnosis) lines.push(`*Previous Visit:* ${visit.diagnosis} (${visit.visitDate})`);
  lines.push('Reply to confirm your chair slot!');
  return lines.join('\n');
}
