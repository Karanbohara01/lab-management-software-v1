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

export interface AftercareProfile {
  title: string;
  dos: string[];
  donts: string[];
  redFlags: string;
}

/**
 * Returns tailored patient takeaway aftercare instructions per dermatology procedure category.
 */
export function getAftercareProfileForCategory(category: string | null | undefined): AftercareProfile {
  const cat = (category || 'LASER').toUpperCase();

  if (cat === 'HAIR_PRP') {
    return {
      title: 'Post-Hair PRP / GFC Aftercare Instructions',
      dos: [
        'Keep the scalp clean and dry for the first 24 hours; wash gently with mild shampoo the next day.',
        'Use a cool compress if mild scalp tightness or tenderness occurs; paracetamol is safe if needed.',
        'Resume topical Minoxidil or prescribed hair serums 24–48 hours after the session.',
        'Stay well hydrated and maintain adequate protein/iron intake between monthly sessions.',
      ],
      donts: [
        'Do NOT wash hair, oil scalp, or wear tight helmets/caps for 24 hours.',
        'Avoid NSAID painkillers (ibuprofen, aspirin, diclofenac) for 72 hours — they blunt platelet growth factors.',
        'Avoid swimming, sauna, heavy gym sweating, hair dye, or chemical styling for 48–72 hours.',
      ],
      redFlags: 'Contact the clinic promptly for spreading scalp redness, pus, fever, or worsening pain after 48 hours.',
    };
  }

  if (cat === 'INJECTABLE') {
    return {
      title: 'Post-Injectable (Botox / Dermal Filler) Aftercare',
      dos: [
        'Remain upright (avoid lying flat) for at least 4 hours after neuromodulator injections.',
        'Apply a clean wrapped ice pack gently for 10 minutes if mild swelling or bruising appears.',
        'Sleep slightly elevated on the first night; expect final results to settle over 7–14 days.',
      ],
      donts: [
        'Do NOT rub, massage, or apply firm pressure to treated areas for 24–48 hours.',
        'Avoid strenuous workouts, sauna/steam, hot showers, facials, and alcohol for 24 hours.',
        'Avoid blood-thinning supplements (fish oil, high-dose vitamin E) for 24h unless medically prescribed.',
      ],
      redFlags: 'Seek immediate clinic evaluation for blanching (white/dusky skin patch), severe pain, vision changes, or progressive asymmetry.',
    };
  }

  if (cat === 'PEEL') {
    return {
      title: 'Post-Chemical Peel Skincare & Recovery Guide',
      dos: [
        'Wash gently with lukewarm water and a soap-free cleanser; pat dry without rubbing.',
        'Apply generous ceramide / barrier repair moisturizer 2–3 times daily while skin feels tight.',
        'Apply broad-spectrum SPF 50+ PA++++ every 3 hours during daylight for at least 2 weeks.',
      ],
      donts: [
        'Do NOT pick, peel, scrub, or pull flaking skin — picking causes post-inflammatory dark spots (PIH).',
        'Pause retinoids (adapalene/tretinoin), AHAs/BHAs, vitamin C, and scrubs for 5–7 days.',
        'Avoid direct midday sun, steam rooms, waxing, or threading over treated zones for 7 days.',
      ],
      redFlags: 'Contact the clinic if you develop blistering, severe burning, honey-colored crusts, or fever blisters.',
    };
  }

  if (cat === 'SURGICAL') {
    return {
      title: 'Post-Dermatosurgery / Biopsy / RF Cautery Wound Care',
      dos: [
        'Keep the bandage clean and dry for the first 24 hours unless advised otherwise.',
        'Apply prescribed topical antibiotic / petrolatum ointment thinly twice daily to support moist healing.',
        'Attend your scheduled suture removal or wound review appointment on time.',
      ],
      donts: [
        'Do NOT pick off scabs or submerge the wound in pools/bathtubs until fully healed.',
        'Avoid heavy lifting or stretching over the suture site for 5–7 days.',
        'Protect healing pink skin with SPF 50+ once closed to minimize scarring and darkening.',
      ],
      redFlags: 'Call the clinic immediately for persistent bleeding soaking the dressing, spreading warmth/redness, pus, or fever.',
    };
  }

  if (cat === 'FACIAL') {
    return {
      title: 'Post-Medical Facial Glow Care Guide',
      dos: [
        'Keep skin hydrated with a gentle ceramide moisturizer and drink plenty of water.',
        'Apply broad-spectrum SPF 50+ sunscreen the next morning and daily thereafter.',
        'Use a clean pillowcase tonight to protect freshly exfoliated pores.',
      ],
      donts: [
        'Avoid heavy makeup, gym sauna, steam, and swimming for 24 hours.',
        'Pause strong retinoids, scrubs, or at-home acid peels for 48 hours.',
      ],
      redFlags: 'Let the clinic know if unexpected hives, persistent redness >24h, or irritation occurs.',
    };
  }

  return {
    title: 'Post-Laser & Energy-Based Procedure Aftercare Sheet',
    dos: [
      'Apply soothing aloe/ceramide barrier moisturizer generously 2–3× daily for the next 5 days.',
      'Use broad-spectrum SPF 50+ PA++++ sunscreen every 3 hours indoors & outdoors (strict sun protection prevents PIH).',
      'Use a cool damp compress if mild warmth or expected perifollicular redness occurs in the first 24 hours.',
    ],
    donts: [
      'Do NOT expose treated skin to direct sunlight, hot showers, sauna, steam, or strenuous sweating for 48–72 hours.',
      'Pause retinoids, glycolic/salicylic acids, kojic scrubs, and bleaching creams for 5–7 days.',
      'For Laser Hair Removal: do NOT wax, pluck, or thread between sessions (shaving only if needed).',
    ],
    redFlags: 'Contact the clinic immediately for blistering, oozing, unexpected dark/white patches, or worsening swelling.',
  };
}

/**
 * Bilingual Nepali (नेपाली) post-procedure patient care guidance tailored by modality.
 */
export function getNepaliAftercareLines(category: string | null | undefined): string[] {
  const cat = (category || 'LASER').toUpperCase();
  if (cat === 'HAIR_PRP') {
    return [
      '२४ घण्टासम्म कपाल नधुनुहोस्, तेल नलगाउनुहोस् र कसिलो हेलमेट वा टोपी नलगाउनुहोस्।',
      '७२ घण्टासम्म ब्रुफेन (Ibuprofen) वा एस्पिरिन जस्ता दुखाइ कम गर्ने औषधि नखानुहोस्।',
      '४८–७२ घण्टासम्म जिम, स्विमिङ, सौना र हेयर डाई प्रयोग नगर्नुहोस्।',
      'अत्यधिक रातोपन, पिप वा ज्वरो आएमा तुरुन्त क्लिनिकमा सम्पर्क गर्नुहोस्।',
    ];
  }
  if (cat === 'INJECTABLE') {
    return [
      'इन्जेक्सन लगाएपछि कम्तिमा ४ घण्टासम्म सीधा बस्नुहोस् (नसुत्नुहोस्)।',
      '२४–४८ घण्टासम्म उपचार गरिएको भागमा मसाज वा थिच्ने काम नगर्नुहोस्।',
      '२४ घण्टासम्म भारी कसरत, तातो पानीको बाफ (सौना), फेसियल र मदिरा सेवन नगर्नुहोस्।',
      'असामान्य सेतो/नीलो दाग, कडा दुखाइ वा दृष्टि समस्या भए तुरुन्त डाक्टरलाई देखाउनुहोस्।',
    ];
  }
  if (cat === 'PEEL') {
    return [
      'मनतातो पानी र हल्का क्लिन्जरले मात्र मुख धुनुहोस्; मोइस्चराइजर दिनमा २–३ पटक लगाउनुहोस्।',
      'कम्तिमा २ हप्तासम्म हरेक ३ घण्टामा SPF 50+ सनस्क्रिन अनिवार्य लगाउनुहोस्।',
      'उक्किएको छाला (फ्लेक्स) हातले कहिल्यै नतान्नुहोस् — यसले कालो दाग (PIH) पार्न सक्छ।',
      '५–७ दिनसम्म रेटिनोल, स्क्रब वा भिटामिन C सिरम बन्द राख्नुहोस्।',
    ];
  }
  if (cat === 'SURGICAL') {
    return [
      'सुरुको २४ घण्टा घाउको पट्टी सफा र सुख्खा राख्नुहोस्।',
      'चिकित्सकले दिएको एन्टिबायोटिक मल्हम दिनमा २ पटक पातलो गरी लगाउनुहोस्।',
      'घाउको पाप्रा नउक्काउनुहोस् र तोकिएको मितिमा टाँका खोल्न/जाँच गर्न आउनुहोस्।',
      'लगातार रगत बग्ने, पिप आउने वा ज्वरो आएमा तुरुन्त क्लिनिकमा सम्पर्क गर्नुहोस्।',
    ];
  }
  if (cat === 'FACIAL') {
    return [
      'छालालाई हाइड्रेटेड राख्न मोइस्चराइजर लगाउनुहोस् र पर्याप्त पानी पिउनुहोस्।',
      'दैनिक SPF 50+ सनस्क्रिन प्रयोग गर्नुहोस् र २४ घण्टासम्म भारी मेकअप वा स्क्रब नगर्नुहोस्।',
      '४८ घण्टासम्म रेटिनोल वा कडा एसिडयुक्त क्रिम प्रयोग नगर्नुहोस्।',
    ];
  }
  return [
    'अर्को ५ दिनसम्म दिनको २–३ पटक मोइस्चराइजर / एलोभेरा जेल लगाउनुहोस्।',
    'कम्तिमा २ हप्तासम्म हरेक ३ घण्टामा SPF 50+ PA++++ सनस्क्रिन अनिवार्य लगाउनुहोस्।',
    '४८–७२ घण्टासम्म सिधा घाम, तातो पानीले नुहाउने, स्टिम/सौना र जिमबाट जोगिनुहोस्।',
    'लेजर हेयर रिमुभलको बीचमा वाक्सिङ वा थ्रेडिङ नगर्नुहोस्; आवश्यक परे सेभिङ मात्र गर्नुहोस्।',
  ];
}
