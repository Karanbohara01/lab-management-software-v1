/**
 * Standard NABL / ISO 15189 clinical interpretation templates for pathology lab tests.
 * Uses "Category / Range | Clinical Significance" lines (rendered as a clean 2-column table on
 * reports) plus optional plain prose notes (rendered below the table).
 */
export interface InterpretationPreset {
  id: string;
  label: string;
  category: string;
  matchCodes: string[];
  matchKeywords: string[];
  content: string;
}

export const CLINICAL_INTERPRETATION_PRESETS: InterpretationPreset[] = [
  {
    id: 'CBC',
    label: 'Complete Blood Count (CBC)',
    category: 'Haematology',
    matchCodes: ['CBC', 'CBC-5', 'CBC5', 'FBC', 'HEMOGRAM'],
    matchKeywords: ['complete blood', 'cbc', 'hemogram', 'haemogram'],
    content: [
      'Low Haemoglobin (Anaemia) | Microcytic (MCV < 80 fL): Iron deficiency, Thalassemia trait, Anaemia of chronic disease. Normocytic (80–100 fL): Acute blood loss, Renal disease, Haemolysis. Macrocytic (> 100 fL): Vitamin B12 or Folate deficiency.',
      'Elevated WBC (Leukocytosis) | Neutrophilia suggests acute bacterial infection or stress; Lymphocytosis suggests viral infection or lymphoproliferative disorder; Eosinophilia suggests allergy or parasitic infection.',
      'Low Platelets (Thrombocytopenia) | Seen in viral fevers (e.g. Dengue), ITP, marrow suppression, hypersplenism, or drug reactions. Verify on peripheral smear to exclude EDTA pseudothrombocytopenia.',
      'Note: Interpret CBC indices together with clinical history and peripheral blood smear when abnormal.',
    ].join('\n'),
  },
  {
    id: 'HBA1C',
    label: 'HbA1c (ADA Criteria)',
    category: 'Diabetes',
    matchCodes: ['HBA1C', 'A1C'],
    matchKeywords: ['hba1c', 'glycated', 'glycosylated'],
    content: [
      'Normal (ADA Criteria) | HbA1c < 5.7% (reflects average blood glucose over the past 2–3 months).',
      'Prediabetes (Increased Risk) | HbA1c 5.7% – 6.4%.',
      'Diabetes Mellitus | HbA1c ≥ 6.5% (confirm on repeat testing unless classic hyperglycaemic symptoms are present).',
      'Glycaemic Control Target | Generally < 7.0% for most non-pregnant adults with diabetes (individualize per physician).',
      'Limitation: Conditions altering RBC lifespan (haemolytic anaemia, haemoglobinopathies, recent transfusion, advanced CKD) may affect accuracy.',
    ].join('\n'),
  },
  {
    id: 'LIPID',
    label: 'Lipid Profile (NCEP ATP III)',
    category: 'Biochemistry',
    matchCodes: ['LIPID', 'LIPID-P', 'CHOL'],
    matchKeywords: ['lipid', 'cholesterol', 'triglyceride'],
    content: [
      'Total Cholesterol (NCEP ATP III) | Desirable: < 200 mg/dL; Borderline High: 200–239 mg/dL; High: ≥ 240 mg/dL.',
      'LDL Cholesterol | Optimal: < 100 mg/dL (< 70 mg/dL for high-CV-risk/diabetic patients); Near Optimal: 100–129; Borderline: 130–159; High: ≥ 160 mg/dL.',
      'HDL Cholesterol | Low (CV risk factor): < 40 mg/dL (Men) / < 50 mg/dL (Women); Protective: ≥ 60 mg/dL.',
      'Triglycerides | Normal: < 150 mg/dL; Borderline: 150–199; High: 200–499; Very High: ≥ 500 mg/dL (pancreatitis risk).',
      'Note: A 9–12 hour overnight fast is recommended for accurate triglyceride and calculated LDL measurement.',
    ].join('\n'),
  },
  {
    id: 'LFT',
    label: 'Liver Function Test (LFT)',
    category: 'Biochemistry',
    matchCodes: ['LFT', 'LIVER', 'SGPT', 'SGOT'],
    matchKeywords: ['liver function', 'lft', 'hepatic', 'bilirubin'],
    content: [
      'Hepatocellular Pattern (High ALT/AST) | Suggests acute viral hepatitis, ischaemic hepatitis, or drug/toxin-induced liver injury. AST:ALT > 2:1 suggests alcoholic liver disease.',
      'Cholestatic Pattern (High ALP & GGT + Direct Bilirubin) | Suggests biliary tract obstruction, cholestasis, or infiltrative liver disease.',
      'Isolated Unconjugated Hyperbilirubinaemia | Consider haemolysis or Gilbert syndrome.',
      'Low Serum Albumin / Prolonged PT | Reflects impaired hepatic synthetic function in chronic liver disease.',
    ].join('\n'),
  },
  {
    id: 'RFT',
    label: 'Renal Function Test (RFT / KDIGO)',
    category: 'Biochemistry',
    matchCodes: ['RFT', 'KFT', 'RENAL', 'CREAT', 'CREATININE', 'UREA'],
    matchKeywords: ['renal function', 'kidney function', 'rft', 'kft', 'creatinine'],
    content: [
      'Elevated Creatinine & Urea | Indicates impaired glomerular filtration (Acute Kidney Injury or Chronic Kidney Disease). Calculate eGFR (CKD-EPI) for CKD staging.',
      'High Urea:Creatinine Ratio (> 20:1) | Suggests pre-renal azotaemia (dehydration, heart failure, GI bleed) or high protein catabolism.',
      'KDIGO eGFR Staging | G1 ≥ 90; G2 60–89; G3a 45–59; G3b 30–44; G4 15–29; G5 < 15 mL/min/1.73m².',
      'Note: Correlate with urine albumin-creatinine ratio, serum electrolytes, and renal ultrasound.',
    ].join('\n'),
  },
  {
    id: 'THYROID',
    label: 'Thyroid Profile (TFT / TSH / ATA)',
    category: 'Endocrinology',
    matchCodes: ['THYROID', 'TFT', 'TSH', 'FT3', 'FT4'],
    matchKeywords: ['thyroid', 'tsh', 't3', 't4'],
    content: [
      'Euthyroid | TSH, Free T4, and Free T3 within reference intervals.',
      'Primary Hypothyroidism | Elevated TSH with Low Free T4 (Subclinical: Elevated TSH with Normal Free T4).',
      'Primary Hyperthyroidism | Suppressed TSH (< 0.1 mIU/L) with Elevated Free T4 and/or Free T3 (Subclinical: Low TSH with Normal FT4/FT3).',
      'Central / Non-Thyroidal Illness | Discordant TSH and FT4 patterns require correlation with pituitary history, medications (amiodarone, biotin, steroids), and clinical status.',
    ].join('\n'),
  },
  {
    id: 'BSUGAR',
    label: 'Blood Sugar (Fasting / PP / ADA)',
    category: 'Diabetes',
    matchCodes: ['BSUGAR', 'FBS', 'PPBS', 'FBG', 'PPBG', 'RBS', 'GLU'],
    matchKeywords: ['blood sugar', 'glucose', 'fasting', 'postprandial'],
    content: [
      'Normal Glucose (ADA) | Fasting: 70–99 mg/dL; 2-hr Postprandial (PP): < 140 mg/dL.',
      'Impaired Glucose / Prediabetes | Fasting: 100–125 mg/dL; 2-hr PP: 140–199 mg/dL.',
      'Diabetes Mellitus | Fasting ≥ 126 mg/dL (8-hr fast) OR 2-hr PP ≥ 200 mg/dL.',
      'Hypoglycaemia Alert | Glucose < 70 mg/dL (< 54 mg/dL clinically significant); evaluate promptly.',
    ].join('\n'),
  },
  {
    id: 'OGTT',
    label: 'Oral Glucose Tolerance Test (OGTT / IADPSG)',
    category: 'Diabetes',
    matchCodes: ['OGTT', 'GTT'],
    matchKeywords: ['ogtt', 'glucose tolerance'],
    content: [
      'Normal (75g OGTT, Non-Pregnant) | Fasting < 100 mg/dL and 2-hr < 140 mg/dL.',
      'Impaired Glucose Tolerance (IGT) | 2-hr plasma glucose 140–199 mg/dL.',
      'Diabetes Mellitus | Fasting ≥ 126 mg/dL OR 2-hr ≥ 200 mg/dL.',
      'Gestational Diabetes (IADPSG / WHO) | Diagnosed if ANY value meets/exceeds: Fasting ≥ 92, 1-hr ≥ 180, or 2-hr ≥ 153 mg/dL.',
    ].join('\n'),
  },
  {
    id: 'VITD',
    label: 'Vitamin D (25-OH) (Endocrine Society)',
    category: 'Endocrinology',
    matchCodes: ['VITD', 'VIT-D', '25OHD'],
    matchKeywords: ['vitamin d', '25-oh', '25(oh)'],
    content: [
      'Deficiency | < 20 ng/mL (< 50 nmol/L) — associated with secondary hyperparathyroidism, osteomalacia, and increased fracture risk.',
      'Insufficiency | 20–29 ng/mL (50–74 nmol/L).',
      'Sufficiency (Optimal) | 30–100 ng/mL (75–250 nmol/L).',
      'Potential Toxicity | > 100 ng/mL (> 250 nmol/L) — evaluate serum calcium and stop excess supplementation.',
    ].join('\n'),
  },
  {
    id: 'VITB12',
    label: 'Vitamin B12',
    category: 'Endocrinology',
    matchCodes: ['VITB12', 'B12', 'VIT-B12'],
    matchKeywords: ['vitamin b12', 'b12', 'cobalamin'],
    content: [
      'Deficiency | < 200 pg/mL — strongly associated with megaloblastic anaemia, peripheral neuropathy, and subacute combined degeneration.',
      'Borderline / Indeterminate | 200–300 pg/mL — functional deficiency cannot be excluded; consider methylmalonic acid / homocysteine.',
      'Normal | > 300 pg/mL.',
    ].join('\n'),
  },
  {
    id: 'IRONST',
    label: 'Iron Studies & Ferritin',
    category: 'Biochemistry',
    matchCodes: ['IRONST', 'IRON', 'FERRITIN', 'TIBC'],
    matchKeywords: ['iron', 'ferritin', 'tibc'],
    content: [
      'Iron Deficiency Anaemia | Low Ferritin (< 30 ng/mL), Low Serum Iron, High TIBC, Low Transferrin Saturation (< 20%).',
      'Anaemia of Chronic Inflammation | Normal/High Ferritin, Low Serum Iron, Low/Normal TIBC.',
      'Iron Overload / Haemochromatosis | Elevated Transferrin Saturation (> 45%) and markedly elevated Ferritin.',
      'Note: Ferritin is an acute-phase reactant and may appear falsely normal during infection or inflammation; correlate with CRP.',
    ].join('\n'),
  },
  {
    id: 'ELECT',
    label: 'Serum Electrolytes (Na, K, Cl, HCO3)',
    category: 'Biochemistry',
    matchCodes: ['ELECT', 'ELEC', 'NA-K'],
    matchKeywords: ['electrolyte', 'sodium', 'potassium'],
    content: [
      'Sodium (Na+) | Normal: 135–145 mEq/L. Hyponatraemia (< 135) occurs in SIADH, diuretic use, heart/liver/renal failure; Hypernatraemia (> 145) reflects free-water deficit.',
      'Potassium (K+) | Normal: 3.5–5.1 mEq/L. Critical < 2.8 or > 6.0 mEq/L carries immediate arrhythmia risk; exclude pseudohyperkalaemia from sample haemolysis.',
      'Chloride & Bicarbonate | Evaluate together for anion gap and acid-base status.',
    ].join('\n'),
  },
  {
    id: 'CARDIAC',
    label: 'Cardiac Markers (Troponin I / CK-MB)',
    category: 'Cardiac',
    matchCodes: ['CARDIAC', 'TROP', 'TROPI', 'CKMB'],
    matchKeywords: ['troponin', 'cardiac', 'ck-mb'],
    content: [
      'Myocardial Injury (Troponin I) | Elevation above the 99th percentile URL with a rising/falling serial pattern confirms acute myocardial injury (ACS/MI). Repeat at 1–3 hours if early presentation.',
      'Non-ACS Troponin Elevations | Heart failure, myocarditis, pulmonary embolism, sepsis, tachyarrhythmia, or CKD.',
      'CK-MB | Rises 4–6 hrs post-MI and normalizes within 48–72 hrs; useful for detecting re-infarction.',
    ].join('\n'),
  },
  {
    id: 'CRP',
    label: 'C-Reactive Protein (CRP)',
    category: 'Serology',
    matchCodes: ['CRP', 'HSCRP'],
    matchKeywords: ['c-reactive', 'crp'],
    content: [
      'Normal | < 5.0 mg/L — active acute systemic inflammation unlikely.',
      'Mild Elevation (5–40 mg/L) | Viral infections, mild inflammation, metabolic syndrome, or pregnancy.',
      'Marked Elevation (> 40–100 mg/L) | Strongly suggests acute bacterial infection, severe tissue injury, rheumatologic flare, or sepsis.',
      'Note: Serial CRP trends help monitor response to antimicrobial or anti-inflammatory therapy.',
    ].join('\n'),
  },
  {
    id: 'PCT',
    label: 'Procalcitonin (PCT / Sepsis Guide)',
    category: 'Biochemistry',
    matchCodes: ['PCT', 'PROCAL'],
    matchKeywords: ['procalcitonin', 'pct'],
    content: [
      'PCT < 0.10 ng/mL | Bacterial infection very unlikely; antibiotics generally not indicated.',
      'PCT 0.10–0.50 ng/mL | Localized bacterial infection possible; correlate clinically.',
      'PCT 0.50–2.00 ng/mL | Systemic bacterial infection / sepsis likely.',
      'PCT > 2.00 ng/mL (Especially > 10 ng/mL) | High risk of severe sepsis or septic shock; serial trends guide antibiotic de-escalation.',
    ].join('\n'),
  },
  {
    id: 'PTINR',
    label: 'Prothrombin Time (PT / INR)',
    category: 'Coagulation',
    matchCodes: ['PTINR', 'PT', 'INR', 'PT-INR'],
    matchKeywords: ['prothrombin', 'inr'],
    content: [
      'Normal INR (Not on Anticoagulants) | 0.8–1.2; prolonged PT/INR indicates Factor VII/Vitamin K deficiency, liver dysfunction, or DIC.',
      'Therapeutic Warfarin Target (Standard) | INR 2.0–3.0 for atrial fibrillation, DVT, or pulmonary embolism.',
      'Therapeutic Target (Mechanical Heart Valve) | INR 2.5–3.5 depending on valve type and position.',
      'Critical Alert (INR > 5.0) | High risk of spontaneous haemorrhage; immediate clinical review required.',
    ].join('\n'),
  },
  {
    id: 'DDIMER',
    label: 'D-Dimer (VTE Exclusion)',
    category: 'Coagulation',
    matchCodes: ['DDIMER', 'D-DIMER'],
    matchKeywords: ['d-dimer', 'ddimer'],
    content: [
      'D-Dimer < 0.50 µg/mL FEU | High negative predictive value (> 95%) for excluding DVT and Pulmonary Embolism in low-to-moderate pretest probability patients.',
      'Elevated D-Dimer (≥ 0.50 µg/mL FEU) | Non-specific; seen in VTE/PE, DIC, sepsis, surgery/trauma, malignancy, liver disease, and pregnancy. Confirm VTE with imaging.',
    ].join('\n'),
  },
  {
    id: 'DENGUE',
    label: 'Dengue Profile (NS1, IgM, IgG)',
    category: 'Infectious Disease',
    matchCodes: ['DENGUE', 'DENG', 'NS1'],
    matchKeywords: ['dengue', 'ns1'],
    content: [
      'NS1 Antigen Positive (Days 1–5) | Indicates acute early Dengue virus infection.',
      'IgM Positive (Day 4–5 onward) | Indicates recent/acute primary or secondary Dengue infection.',
      'IgG Only Positive (NS1 & IgM Negative) | Suggests past Dengue exposure; high-titre IgG with NS1/IgM suggests secondary infection.',
      'Note: Monitor serial CBC (Platelets & Haematocrit) closely for warning signs.',
    ].join('\n'),
  },
  {
    id: 'WIDAL',
    label: 'Widal / Typhoid Serology',
    category: 'Infectious Disease',
    matchCodes: ['WIDAL', 'TYPHIDOT'],
    matchKeywords: ['widal', 'typhoid', 'typhidot', 'salmonella'],
    content: [
      'Significant Titre | Single O or H titre ≥ 1:160 (in endemic regions like Nepal) is suggestive of active/recent S. Typhi infection; a 4-fold rise in paired sera (7–14 days apart) is diagnostic.',
      'Limitations | Prior vaccination, past enteric fever, or non-typhoidal fevers can cause false positives. Blood culture (Week 1) or Typhidot IgM is preferred for early diagnosis.',
    ].join('\n'),
  },
  {
    id: 'URE',
    label: 'Urine Routine & Microscopy (R/E)',
    category: 'Clinical Pathology',
    matchCodes: ['URE', 'URINE-RE', 'URINE', 'URINERE'],
    matchKeywords: ['urine routine', 'urinalysis', 'urine r/e'],
    content: [
      'Pus Cells (> 5/HPF) & Nitrite / Leukocyte Esterase | Strongly suggestive of Urinary Tract Infection (UTI); correlate with Urine Culture & Sensitivity.',
      'Proteinuria | Trace/1+ may be transient (fever, exercise); persistent ≥ 1+ warrants Urine ACR and Renal Function evaluation.',
      'Haematuria (RBCs > 3/HPF) | Evaluate for calculi, UTI, glomerular disease (dysmorphic RBCs / casts), or urological pathology.',
      'Glycosuria / Ketonuria | Correlate with blood glucose (diabetes mellitus or ketoacidosis).',
    ].join('\n'),
  },
  {
    id: 'URC',
    label: 'Urine Culture & Sensitivity',
    category: 'Microbiology',
    matchCodes: ['URC', 'URINE-CS', 'UCS'],
    matchKeywords: ['urine culture'],
    content: [
      'Significant Bacteriuria (≥ 10⁵ CFU/mL) | Pure growth of a uropathogen indicates active UTI; select antimicrobial therapy per S/I/R antibiogram.',
      'Mixed Growth (≥ 3 Organisms) | Suggests peri-urethral contamination; recollect clean-catch midstream sample if symptomatic.',
      'No Growth | UTI unlikely unless patient received prior antimicrobials.',
    ].join('\n'),
  },
  {
    id: 'PSA',
    label: 'Prostate Specific Antigen (PSA)',
    category: 'Tumor Markers',
    matchCodes: ['PSA', 'TPSA', 'FPSA'],
    matchKeywords: ['prostate', 'psa'],
    content: [
      'PSA < 4.0 ng/mL | Generally within normal range (age-specific cut-offs apply; does not completely rule out prostate cancer).',
      'PSA 4.0–10.0 ng/mL (Grey Zone) | Seen in BPH, prostatitis, and prostate carcinoma; Free/Total PSA ratio and DRE are advised.',
      'PSA > 10.0 ng/mL | High probability of prostate carcinoma; urology referral recommended.',
      'Note: Recent UTI, catheterization, ejaculation (48 hrs), or instrumentation may transiently elevate PSA.',
    ].join('\n'),
  },
  {
    id: 'ANA',
    label: 'ANA / ENA Autoimmune Profile',
    category: 'Autoimmune',
    matchCodes: ['ANA', 'ANA-LINE', 'ENA', 'DSDNA'],
    matchKeywords: ['ana', 'antinuclear', 'ena', 'dsdna'],
    content: [
      'dsDNA / Nucleosomes / Histones | Highly specific for Systemic Lupus Erythematosus (SLE) and lupus nephritis.',
      'SS-A (Ro-60) / Ro-52 / SS-B (La) | Sjögren syndrome, SLE, subacute cutaneous lupus, neonatal lupus.',
      'Scl-70 / CENP-B | Systemic Sclerosis (diffuse SSc with Scl-70; limited/CREST with CENP-B).',
      'Sm / nRNP | SLE (anti-Sm highly specific) and Mixed Connective Tissue Disease (high-titre nRNP).',
      'Jo-1 | Idiopathic inflammatory myopathies (polymyositis / dermatomyositis / antisynthetase syndrome).',
      'Note: Interpret autoantibody reactivity strictly alongside clinical presentation and ANA IIF titre/pattern.',
    ].join('\n'),
  },
];

/** Finds the closest built-in standard interpretation preset for a given test code / name. */
export function matchInterpretationPreset(code?: string, name?: string): InterpretationPreset | null {
  const normCode = (code ?? '').trim().toUpperCase();
  const normName = (name ?? '').trim().toLowerCase();
  if (normCode) {
    const exact = CLINICAL_INTERPRETATION_PRESETS.find((p) =>
      p.matchCodes.some((c) => c.toUpperCase() === normCode),
    );
    if (exact) return exact;
  }
  if (normName) {
    const byName = CLINICAL_INTERPRETATION_PRESETS.find((p) =>
      p.matchKeywords.some((kw) => normName.includes(kw)),
    );
    if (byName) return byName;
  }
  return null;
}

export interface ParsedInterpretation {
  rows: Array<{ left: string; right: string }>;
  notes: string;
}

export function parseStructuredInterpretation(raw: string | null | undefined): ParsedInterpretation {
  if (!raw || !raw.trim()) return { rows: [], notes: '' };
  const rows: Array<{ left: string; right: string }> = [];
  const proseLines: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.includes('|')) {
      const [left, ...rest] = trimmed.split('|');
      const right = rest.join('|').trim();
      if (left?.trim() || right) {
        rows.push({ left: (left ?? '').trim(), right });
        continue;
      }
    }
    proseLines.push(trimmed);
  }
  return { rows, notes: proseLines.join('\n') };
}

export function serializeStructuredInterpretation(data: ParsedInterpretation): string {
  const rowLines = data.rows
    .filter((r) => r.left.trim() || r.right.trim())
    .map((r) => `${r.left.trim()} | ${r.right.trim()}`);
  const noteLines = data.notes
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return [...rowLines, ...noteLines].join('\n');
}
