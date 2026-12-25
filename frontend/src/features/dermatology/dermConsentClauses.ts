import type { DermCatalogRequest, DermVisit } from './types';

export interface ConsentProfile {
  heading: string;
  departmentLine: string;
  clauses: string[];
}

/**
 * Returns clinically tailored informed-consent disclosures based on procedure category
 * (Laser, Hair PRP/GFC, Botox/Fillers, Chemical Peels, Surgical/Biopsy, or Facial).
 */
export function getConsentProfileForCategory(category: string | null | undefined): ConsentProfile {
  const cat = (category || 'LASER').toUpperCase();

  if (cat === 'HAIR_PRP') {
    return {
      heading: 'Autologous Hair PRP / GFC Clinical Disclosure & Acknowledgment',
      departmentLine: 'Informed Consent — Hair Restoration (PRP / GFC Therapy)',
      clauses: [
        'I understand this therapy uses my own processed blood plasma/growth factors to stimulate hair follicles; multiple monthly sessions (typically 4–6) are required and individual regrowth varies.',
        'Expected temporary effects include mild scalp tenderness, pinpoint bleeding, tightness, or swelling for 24–48 hours.',
        'I confirm I have disclosed blood-thinning medications, platelet/clotting disorders, active scalp infection, autoimmune disease, or recent fever.',
        'I agree not to wash my scalp, apply hair oil/Minoxidil, or take NSAID painkillers (ibuprofen/aspirin) for 24–72 hours post-procedure unless prescribed.',
      ],
    };
  }

  if (cat === 'INJECTABLE') {
    return {
      heading: 'Aesthetic Injectable (Botulinum Toxin / Dermal Filler) Disclosure',
      departmentLine: 'Informed Consent — Aesthetic Injectables (Botox / Fillers)',
      clauses: [
        'I understand the temporary nature of neuromodulators (3–6 months) and hyaluronic dermal fillers (6–18 months), and that exact symmetry cannot be guaranteed.',
        'Common temporary reactions include localized bruising, swelling, redness, or mild tenderness for 2–7 days; rare complications (asymmetry, ptosis, vascular occlusion) have been explained.',
        'I confirm I am not pregnant or breastfeeding and have no neuromuscular disorder, known allergy to lidocaine/hyaluronidase, or active skin infection at injection sites.',
        'I agree to stay upright for 4 hours, avoid rubbing/massaging treated zones, and skip strenuous exercise, sauna, or alcohol for 24 hours.',
      ],
    };
  }

  if (cat === 'PEEL') {
    return {
      heading: 'Medical Chemical Peel Clinical Disclosure & Acknowledgment',
      departmentLine: 'Informed Consent — Dermatologic Chemical Peel',
      clauses: [
        'I understand medical chemical peels exfoliate superficial to medium skin layers over several days to improve melasma, acne, or texture; multiple sessions are usually needed.',
        'Temporary stinging, mild redness, tightness, dryness, or visible flaking/peeling may occur for 3–7 days; I will NOT pick or pull peeling skin.',
        'I confirm I have stopped topical retinoids/exfoliants 3–5 days prior and disclosed recent isotretinoin use (<6 months), aspirin allergy (salicylic peels), cold sores, or pregnancy.',
        'I agree to apply gentle barrier moisturizer and strict broad-spectrum SPF 50+ sunscreen every 3 hours for at least 2 weeks post-peel.',
      ],
    };
  }

  if (cat === 'SURGICAL') {
    return {
      heading: 'Dermatosurgery / Biopsy / RF Cautery Clinical Disclosure',
      departmentLine: 'Informed Consent — Minor Dermatosurgery & Skin Biopsy',
      clauses: [
        'I consent to the planned minor dermatologic procedure (excision, punch biopsy, or RF cautery) under local anesthesia and understand specimens may be sent for histopathology.',
        'Expected healing includes temporary scabbing, redness, minor bleeding, or a small linear/circular scar; rare risks include infection, pigment change, or keloid formation.',
        'I confirm I have disclosed blood thinners (aspirin, warfarin, clopidogrel), diabetes, pacemaker/implanted devices (for RF cautery), keloid tendency, or lidocaine allergy.',
        'I agree to keep the dressing clean/dry as instructed, apply prescribed topical antibiotic ointment, and attend suture/wound review.',
      ],
    };
  }

  if (cat === 'FACIAL') {
    return {
      heading: 'Medical Facial / HydraDermabrasion Disclosure & Acknowledgment',
      departmentLine: 'Informed Consent — Medical Facial & Skin Rejuvenation',
      clauses: [
        'I understand this medical facial uses controlled exfoliation, gentle extraction, and active serums to improve skin hydration, clarity, and glow.',
        'Mild transient flushing or sensitivity may occur for a few hours; active cystic acne or compromised skin barriers may be avoided during treatment.',
        'I have disclosed known skincare/fragrance allergies, recent laser/peel procedures (<14 days), isotretinoin use, or pregnancy.',
        'I agree to avoid harsh scrubs, steam, and active retinoids for 24–48 hours and apply SPF 50+ sunscreen daily.',
      ],
    };
  }

  return {
    heading: 'Pre-Treatment Laser Clinical Disclosure & Acknowledgment',
    departmentLine: 'Informed Consent — Laser & Energy-Based Procedure',
    clauses: [
      'I understand the expected outcomes, multi-session protocol, and individual response variability of this dermatologic laser / energy-based procedure.',
      'Temporary erythema (redness), mild perifollicular edema, warmth, or transient darkening may occur for 24–72 hours; rare risks include blistering or post-inflammatory hyperpigmentation (PIH).',
      'I confirm I have disclosed recent isotretinoin use (<6 months), photosensitizing medications, pregnancy/lactation, active infection/herpes, sunburn, or keloid history.',
      'I agree to follow post-laser care including strict broad-spectrum SPF 50+ sun protection, avoiding steam/sauna for 48h, and pausing harsh actives for 5–7 days.',
      'Protective laser safety eye shields must remain securely in place throughout laser operation.',
    ],
  };
}

/**
 * Curated Nepal Skin, Hair & Laser Hospital protocol library that clinics can
 * selectively import into their Procedure Catalog in 1 click (skipping existing codes).
 */
export const NEPAL_DERM_PROTOCOL_LIBRARY: DermCatalogRequest[] = [
  {
    code: 'GFC-HAIR',
    name: 'GFC (Growth Factor Concentrate) Hair Therapy',
    category: 'HAIR_PRP',
    defaultSessions: 4,
    durationMinutes: 45,
    unitPrice: 9500,
    packagePrice: 34000,
    deviceName: 'Acellular GFC Tube + Centrifuge',
    wavelengthNm: 'Autologous GFC',
    contraindications: 'Severe thrombocytopenia, anticoagulant therapy, active scalp infection',
  },
  {
    code: 'CARB-PEEL',
    name: 'Carbon Laser Peel (Hollywood Peel)',
    category: 'LASER',
    defaultSessions: 4,
    durationMinutes: 30,
    unitPrice: 4500,
    packagePrice: 15500,
    deviceName: 'Q-Switched Nd:YAG',
    wavelengthNm: '1064 nm',
    contraindications: 'Recent isotretinoin (<6m), active herpes simplex, open wounds',
  },
  {
    code: 'LHR-UNDERARM',
    name: 'Diode Laser Hair Removal (Underarms)',
    category: 'LASER',
    defaultSessions: 6,
    durationMinutes: 15,
    unitPrice: 2500,
    packagePrice: 12000,
    deviceName: 'Triple-Wavelength Diode Laser',
    wavelengthNm: '755/808/1064 nm',
    contraindications: 'Recent waxing/plucking (<2w), active dermatitis, photosensitizing drugs',
  },
  {
    code: 'LHR-BODY',
    name: 'Diode Laser Hair Removal (Full Body)',
    category: 'LASER',
    defaultSessions: 6,
    durationMinutes: 90,
    unitPrice: 18000,
    packagePrice: 89000,
    deviceName: 'Triple-Wavelength Diode Laser',
    wavelengthNm: '755/808/1064 nm',
    contraindications: 'Pregnancy, active sunburn, isotretinoin within 6 months',
  },
  {
    code: 'QSW-TATTOO',
    name: 'Q-Switch Laser Tattoo / Birthmark Removal',
    category: 'LASER',
    defaultSessions: 6,
    durationMinutes: 25,
    unitPrice: 4000,
    packagePrice: 20000,
    deviceName: 'Q-Switched Nd:YAG',
    wavelengthNm: '1064 / 532 nm',
    contraindications: 'Keloid tendency, recent sunburn, Fitzpatrick V–VI caution on 532nm',
  },
  {
    code: 'BOTOX-AREA',
    name: 'Botulinum Toxin Anti-Wrinkle (Per Area)',
    category: 'INJECTABLE',
    defaultSessions: 1,
    durationMinutes: 25,
    unitPrice: 12000,
    packagePrice: null,
    deviceName: '30G Insulin Micro-Syringe',
    wavelengthNm: 'Botulinum Toxin A',
    contraindications: 'Pregnancy/lactation, myasthenia gravis, active infection at site',
  },
  {
    code: 'FILLER-1ML',
    name: 'Hyaluronic Acid Dermal Filler (1 mL)',
    category: 'INJECTABLE',
    defaultSessions: 1,
    durationMinutes: 40,
    unitPrice: 28000,
    packagePrice: null,
    deviceName: 'Blunt Micro-Cannula 25G',
    wavelengthNm: 'Cross-linked HA 1 mL',
    contraindications: 'Pregnancy/lactation, lidocaine allergy, active dental/skin infection',
  },
  {
    code: 'RF-CAUTERY',
    name: 'RF Cautery (Mole / Wart / Skin Tag Removal)',
    category: 'SURGICAL',
    defaultSessions: 1,
    durationMinutes: 20,
    unitPrice: 2000,
    packagePrice: null,
    deviceName: 'Radiofrequency Electrocautery',
    wavelengthNm: 'RF 4.0 MHz',
    contraindications: 'Cardiac pacemaker, bleeding disorder, keloid tendency',
  },
  {
    code: 'PEEL-SA-ACNE',
    name: 'Salicylic 20% + Azelaic Acne Control Peel',
    category: 'PEEL',
    defaultSessions: 4,
    durationMinutes: 20,
    unitPrice: 2200,
    packagePrice: 7500,
    deviceName: 'Medical BHA Peel Solution',
    wavelengthNm: 'SA 20%',
    contraindications: 'Aspirin/salicylate allergy, pregnancy, retinoid use <5 days',
  },
  {
    code: 'DERMAPEN-PRP',
    name: 'Vampire Facial (Microneedling + Facial PRP)',
    category: 'FACIAL',
    defaultSessions: 3,
    durationMinutes: 50,
    unitPrice: 7500,
    packagePrice: 19500,
    deviceName: 'DermaPen 4 + PRP Centrifuge',
    wavelengthNm: '0.5–1.5 mm depth',
    contraindications: 'Active cystic acne, anticoagulant therapy, keloid tendency',
  },
  {
    code: 'EXO-HAIR',
    name: 'Exosome Hair Regrowth Therapy',
    category: 'HAIR_PRP',
    defaultSessions: 3,
    durationMinutes: 40,
    unitPrice: 16000,
    packagePrice: 43000,
    deviceName: 'Meso-Injector / DermaPen',
    wavelengthNm: 'Purified Exosomes',
    contraindications: 'Active scalp infection, autoimmune flare, malignancy',
  },
  {
    code: 'EYE-PRP',
    name: 'Under-Eye Dark Circle PRP / Mesotherapy',
    category: 'INJECTABLE',
    defaultSessions: 3,
    durationMinutes: 30,
    unitPrice: 5500,
    packagePrice: 14500,
    deviceName: '30G Meso-Needle / Cannula',
    wavelengthNm: 'Autologous PRP',
    contraindications: 'Anticoagulants, thrombocytopenia, active periorbital infection',
  },
];

export function buildWhatsAppFollowUpReminder(visit: DermVisit): string {
  const lines = [
    `Hello ${visit.patientName},`,
    `This is a gentle reminder for your upcoming Dermatology follow-up${visit.followUpDate ? ` scheduled for *${visit.followUpDate}*` : ''} with Dr. ${visit.doctorName.replace(/^Dr\.?\s*/i, '')}.`,
  ];
  if (visit.diagnosis) {
    lines.push(`*Previous Visit:* ${visit.diagnosis} (${visit.visitDate})`);
  }
  lines.push('Please continue your AM/PM skincare & SPF 50+ sun protection as advised. Reply to confirm your appointment slot!');
  return lines.join('\n');
}
