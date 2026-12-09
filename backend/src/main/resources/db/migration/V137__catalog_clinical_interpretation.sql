-- V137: Authoritative Clinical Interpretations on Master Lab Catalogue + Backfill Blank Clinic Tests
-- Adds clinical_interpretation to master_lab_test, seeds medically standard reference interpretations
-- (ADA, NCEP ATP III, KDIGO, ATA, WHO, Endocrine Society, ISO 15189) across core diagnostic tests,
-- and safely backfills clinic lab_test rows whose clinical_interpretation is currently empty.

ALTER TABLE master_lab_test
    ADD COLUMN clinical_interpretation TEXT NULL AFTER turnaround_hours;

-- ---- Haematology & Coagulation ---------------------------------------------

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Low Haemoglobin (Anaemia) | Microcytic (MCV < 80 fL): Iron deficiency, Thalassemia trait, Anaemia of chronic disease. Normocytic (80-100 fL): Acute blood loss, Renal disease, Haemolysis. Macrocytic (> 100 fL): Vitamin B12 or Folate deficiency.',
    'Elevated WBC (Leukocytosis) | Neutrophilia suggests acute bacterial infection, inflammation, or stress; Lymphocytosis suggests viral infection or lymphoproliferative disorder; Eosinophilia suggests allergy or parasitic infection.',
    'Low Platelets (Thrombocytopenia) | Seen in viral fevers (e.g., Dengue), ITP, bone marrow suppression, hypersplenism, or drug reactions. Verify on peripheral smear to exclude EDTA pseudothrombocytopenia.',
    'Note: Interpret CBC indices together with clinical history and peripheral blood smear when abnormal.'
) WHERE code = 'CBC';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Elevated ESR | Non-specific marker of systemic inflammation, infection, autoimmune/connective tissue disease, malignancy, anaemia, or pregnancy.',
    'Markedly Elevated (> 100 mm/hr) | Strongly associated with tuberculosis, multiple myeloma, giant cell arteritis, polymyalgia rheumatica, or severe chronic infection.',
    'Normal ESR | Does not completely exclude organic disease; correlate with CRP and clinical findings.'
) WHERE code = 'ESR';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Elevated Reticulocytes (> 2.5%) | Indicates active bone marrow erythropoietic response (haemolytic anaemia, acute blood loss, or response to iron/B12/folate therapy).',
    'Low / Inappropriately Normal in Anaemia | Suggests impaired marrow production (nutritional deficiency, aplastic anaemia, renal failure, or marrow infiltration).'
) WHERE code = 'RETIC';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Normal INR (Not on Anticoagulants) | 0.8 - 1.2; prolonged PT/INR indicates extrinsic pathway factor deficiency (Factor VII), Vitamin K deficiency, liver synthetic dysfunction, or DIC.',
    'Therapeutic Warfarin Target (Standard) | INR 2.0 - 3.0 for atrial fibrillation, DVT, or pulmonary embolism.',
    'Therapeutic Target (Mechanical Heart Valve) | INR 2.5 - 3.5 depending on valve type and position.',
    'Critical Alert (INR > 5.0) | High risk of spontaneous haemorrhage; immediate clinical review required.'
) WHERE code = 'PTINR';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Prolonged APTT | Suggests intrinsic/common pathway defect (Factors VIII, IX, XI, XII), unfractionated heparin therapy, lupus anticoagulant, or von Willebrand disease.',
    'Mixing Study | Correction with 1:1 normal pooled plasma indicates factor deficiency; failure to correct suggests an inhibitor (e.g., lupus anticoagulant or Factor VIII inhibitor).'
) WHERE code = 'APTT';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'D-Dimer < 0.50 ug/mL FEU | High negative predictive value (> 95%) for excluding DVT and Pulmonary Embolism in low-to-moderate pretest probability patients.',
    'Elevated D-Dimer (>= 0.50 ug/mL FEU) | Non-specific; seen in VTE/PE, DIC, sepsis, recent surgery/trauma, malignancy, liver disease, and normal pregnancy. Confirm VTE with imaging.'
) WHERE code = 'DDIMER';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Normal Adult Pattern | HbA > 95%, HbA2 2.0 - 3.5%, HbF < 1.0%.',
    'Beta-Thalassemia Trait | Elevated HbA2 (> 3.5%) with microcytic hypochromic RBC indices (low MCV/MCH).',
    'Sickle Cell Trait / Disease | Presence of HbS band (Trait: HbA > HbS; Disease: HbS > 80% with elevated HbF).',
    'Note: Iron deficiency can falsely lower HbA2; correlate with CBC and iron studies.'
) WHERE code = 'HBELEC';

-- ---- Biochemistry: Liver, Renal, Lipid & Diabetes --------------------------

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Hepatocellular Pattern (Markedly High ALT/AST) | Suggests acute viral hepatitis, ischaemic hepatitis, or drug/toxin-induced liver injury. AST:ALT > 2:1 suggests alcoholic liver disease.',
    'Cholestatic Pattern (High ALP & GGT + Direct Bilirubin) | Suggests biliary tract obstruction, cholestasis, or infiltrative liver disease.',
    'Isolated Unconjugated Hyperbilirubinaemia | Consider haemolysis or Gilbert syndrome.',
    'Low Serum Albumin / Prolonged PT | Reflects impaired hepatic synthetic function in chronic liver disease.'
) WHERE code = 'LFT';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Elevated Creatinine & Urea | Indicates impaired glomerular filtration (Acute Kidney Injury or Chronic Kidney Disease). Calculate eGFR (CKD-EPI) for CKD staging.',
    'High Urea:Creatinine Ratio (> 20:1) | Suggests pre-renal azotaemia (dehydration, heart failure, GI bleed) or high protein catabolism.',
    'KDIGO eGFR Staging | G1 >= 90; G2 60-89; G3a 45-59; G3b 30-44; G4 15-29; G5 < 15 mL/min/1.73m2.',
    'Note: Correlate with urine albumin-creatinine ratio, serum electrolytes, and renal ultrasound.'
) WHERE code = 'RFT';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Total Cholesterol (NCEP ATP III) | Desirable: < 200 mg/dL; Borderline High: 200 - 239 mg/dL; High: >= 240 mg/dL.',
    'LDL Cholesterol | Optimal: < 100 mg/dL (< 70 mg/dL for high-CV-risk/diabetic patients); Near Optimal: 100 - 129; Borderline: 130 - 159; High: >= 160 mg/dL.',
    'HDL Cholesterol | Low (CV risk factor): < 40 mg/dL (Men) / < 50 mg/dL (Women); Protective: >= 60 mg/dL.',
    'Triglycerides | Normal: < 150 mg/dL; Borderline: 150 - 199; High: 200 - 499; Very High (>= 500 mg/dL, pancreatitis risk).',
    'Note: Fasting (9-12 hrs) is recommended for accurate triglyceride and calculated LDL measurement.'
) WHERE code = 'LIPID';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Normal (ADA Criteria) | HbA1c < 5.7% (reflects average blood glucose over the past 2-3 months).',
    'Prediabetes (Increased Risk) | HbA1c 5.7% - 6.4%.',
    'Diabetes Mellitus | HbA1c >= 6.5% (confirm on repeat testing unless classic hyperglycaemic symptoms are present).',
    'Glycaemic Control Target | Generally < 7.0% for most non-pregnant adults with diabetes (individualize per physician).',
    'Limitation: Conditions altering RBC lifespan (haemolytic anaemia, haemoglobinopathies, recent transfusion, advanced CKD) may affect accuracy.'
) WHERE code = 'HBA1C';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Normal Fasting Glucose (ADA) | 70 - 99 mg/dL; 2-hr Postprandial (PP): < 140 mg/dL.',
    'Impaired Fasting Glucose / Prediabetes | Fasting: 100 - 125 mg/dL; 2-hr PP: 140 - 199 mg/dL.',
    'Diabetes Mellitus | Fasting >= 126 mg/dL (8-hr fast) OR 2-hr PP >= 200 mg/dL.',
    'Hypoglycaemia Alert | Glucose < 70 mg/dL (< 54 mg/dL clinically significant); evaluate promptly.'
) WHERE code = 'BSUGAR';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Normal Random Glucose | < 140 mg/dL (typically < 200 mg/dL regardless of last meal).',
    'Suspected Diabetes | Random plasma glucose >= 200 mg/dL in a patient with classic hyperglycaemic symptoms (polyuria, polydipsia, unexplained weight loss).',
    'Note: Confirm asymptomatic elevations with Fasting Plasma Glucose, OGTT, or HbA1c.'
) WHERE code = 'RBS';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Normal (75g OGTT, Non-Pregnant) | Fasting < 100 mg/dL and 2-hr < 140 mg/dL.',
    'Impaired Glucose Tolerance (IGT) | 2-hr plasma glucose 140 - 199 mg/dL.',
    'Diabetes Mellitus | Fasting >= 126 mg/dL OR 2-hr >= 200 mg/dL.',
    'Gestational Diabetes (IADPSG / WHO) | Diagnosed if ANY value meets/exceeds: Fasting >= 92, 1-hr >= 180, or 2-hr >= 153 mg/dL.'
) WHERE code = 'OGTT';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Sodium (Na+) | Normal: 135 - 145 mEq/L. Hyponatraemia (< 135) occurs in SIADH, diuretic use, heart/liver/renal failure; Hypernatraemia (> 145) reflects free-water deficit.',
    'Potassium (K+) | Normal: 3.5 - 5.1 mEq/L. Critical < 2.8 or > 6.0 mEq/L carries immediate cardiac arrhythmia risk; exclude pseudohyperkalaemia from sample haemolysis.',
    'Chloride & Bicarbonate | Evaluate together for anion gap and acid-base status.'
) WHERE code = 'ELECT';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Calcium (Total) | Interpret alongside Serum Albumin (Corrected Ca = Measured Ca + 0.8 x [4.0 - Albumin]). High: Hyperparathyroidism, malignancy; Low: Vitamin D deficiency, CKD, hypoparathyroidism.',
    'Phosphorus & Magnesium | Hypomagnesaemia can cause refractory hypokalaemia and hypocalcaemia; hyperphosphataemia is common in advanced CKD.'
) WHERE code = 'CAPMG';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Acute Pancreatitis | Serum Lipase and/or Amylase >= 3x Upper Limit of Normal with compatible epigastric pain. Lipase is more specific and remains elevated longer than Amylase.',
    'Other Elevations | Macroamylasaemia, salivary gland disease (Amylase only), bowel ischaemia, biliary obstruction, or reduced renal clearance.'
) WHERE code = 'AMYLIP';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Hyperuricaemia (> 7.0 mg/dL Men / > 6.0 mg/dL Women) | Increases risk of gouty arthritis and uric acid nephrolithiasis; also seen in CKD, metabolic syndrome, diuretic use, and high cell turnover.',
    'Note: Serum uric acid may be transiently normal during an acute gout flare; repeat 2-4 weeks after resolution.'
) WHERE code = 'URICAC';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Iron Deficiency Anaemia | Low Ferritin (< 30 ng/mL), Low Serum Iron, High TIBC, Low Transferrin Saturation (< 20%).',
    'Anaemia of Chronic Inflammation | Normal/High Ferritin, Low Serum Iron, Low/Normal TIBC.',
    'Iron Overload / Haemochromatosis | Elevated Transferrin Saturation (> 45%) and markedly elevated Ferritin.',
    'Note: Ferritin is an acute-phase reactant and may appear falsely normal/elevated during infection or inflammation; correlate with CRP.'
) WHERE code = 'IRONST';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Myocardial Injury (Troponin I) | Elevation above the 99th percentile URL with a rising and/or falling serial pattern confirms acute myocardial injury (ACS / MI). Repeat at 1-3 hours if early presentation.',
    'Non-ACS Troponin Elevations | Heart failure, myocarditis, pulmonary embolism, sepsis, tachyarrhythmia, or CKD.',
    'CK-MB | Rises 4-6 hrs post-MI and normalizes within 48-72 hrs; useful for detecting re-infarction.'
) WHERE code = 'CARDIAC';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'PCT < 0.10 ng/mL | Bacterial infection very unlikely; antibiotics generally not indicated.',
    'PCT 0.10 - 0.50 ng/mL | Localized bacterial infection possible; correlate clinically.',
    'PCT 0.50 - 2.00 ng/mL | Systemic bacterial infection / sepsis likely.',
    'PCT > 2.00 ng/mL (Especially > 10 ng/mL) | High risk of severe sepsis or septic shock; serial trends help guide antibiotic de-escalation.'
) WHERE code = 'PCT';

-- ---- Endocrinology & Vitamins ----------------------------------------------

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Euthyroid | TSH, Free T4, and Free T3 within reference intervals.',
    'Primary Hypothyroidism | Elevated TSH with Low Free T4 (Subclinical: Elevated TSH with Normal Free T4).',
    'Primary Hyperthyroidism | Suppressed TSH (< 0.1 mIU/L) with Elevated Free T4 and/or Free T3 (Subclinical: Low TSH with Normal FT4/FT3).',
    'Central / Non-Thyroidal Illness | Discordant TSH and FT4 patterns require correlation with pituitary history, medications (amiodarone, biotin, steroids), and clinical status.'
) WHERE code = 'THYROID';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Deficiency | < 20 ng/mL (< 50 nmol/L) — associated with secondary hyperparathyroidism, osteomalacia, and increased fracture risk.',
    'Insufficiency | 20 - 29 ng/mL (50 - 74 nmol/L).',
    'Sufficiency (Optimal) | 30 - 100 ng/mL (75 - 250 nmol/L).',
    'Potential Toxicity | > 100 ng/mL (> 250 nmol/L) — evaluate serum calcium and stop excess supplementation.'
) WHERE code = 'VITD';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Deficiency | < 200 pg/mL — strongly associated with megaloblastic anaemia, peripheral neuropathy, and subacute combined degeneration.',
    'Borderline / Indeterminate | 200 - 300 pg/mL — functional deficiency cannot be excluded; consider methylmalonic acid / homocysteine and clinical symptoms.',
    'Normal | > 300 pg/mL.'
) WHERE code = 'VITB12';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Elevated Anti-TPO / Anti-Tg Antibodies | Strongly indicates autoimmune thyroiditis (Hashimoto thyroiditis or Graves disease) and predicts higher progression from subclinical to overt hypothyroidism.',
    'Note: Low-level positivity may occur in healthy older adults; interpret with TSH and Free T4.'
) WHERE code = 'ATPO';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Non-Pregnant | Serum Beta-hCG < 5 mIU/mL.',
    'Early Intrauterine Pregnancy | Typically doubles every 48-72 hours during early first trimester; correlate with transvaginal ultrasound once above discriminatory zone (~1500-2000 mIU/mL).',
    'Abnormal / Plateauing Trend | Evaluate for ectopic pregnancy, non-viable gestation, or gestational trophoblastic disease.'
) WHERE code = 'BHCG';

-- ---- Serology, Infectious Diseases, Autoimmune & Tumor Markers -------------

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Normal | < 5.0 mg/L (or < 6.0 mg/L depending on assay) — active acute systemic inflammation unlikely.',
    'Mild Elevation (5 - 40 mg/L) | Viral infections, mild inflammation, metabolic syndrome, or pregnancy.',
    'Marked Elevation (> 40 - 100 mg/L) | Strongly suggests acute bacterial infection, severe tissue injury, active rheumatologic flare, or sepsis.',
    'Note: Serial CRP trends are useful to monitor response to antimicrobial or anti-inflammatory therapy.'
) WHERE code = 'CRP';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Positive RA Factor | Present in ~70-80% of Rheumatoid Arthritis patients, but also seen in Sjogren syndrome, chronic hepatitis C, endocarditis, and healthy elderly individuals.',
    'Note: Combine with Anti-CCP antibody (higher specificity) and clinical joint examination for Rheumatoid Arthritis diagnosis.'
) WHERE code = 'RAF';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Elevated ASO Titre (> 200 IU/mL) | Indicates recent Group A Streptococcal (S. pyogenes) infection (peaks 3-5 weeks post-infection).',
    'Clinical Use | Supports diagnosis of post-streptococcal complications (Acute Rheumatic Fever, Post-Streptococcal Glomerulonephritis). A rising titre over 2 weeks is more diagnostic than a single value.'
) WHERE code = 'ASO';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Significant Titre | Single O or H titre >= 1:160 (in endemic regions like Nepal) is suggestive of active/recent Salmonella Typhi infection; a 4-fold rise in paired sera (7-14 days apart) is diagnostic.',
    'Limitations | Prior vaccination, past enteric fever, or non-typhoidal febrile illnesses can cause false-positive titres. Blood culture (Week 1) or Typhidot IgM is preferred for early diagnosis.'
) WHERE code = 'WIDAL';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'NS1 Antigen Positive (Days 1-5) | Indicates acute early Dengue virus infection.',
    'IgM Positive (Day 4-5 onward) | Indicates recent/acute primary or secondary Dengue infection.',
    'IgG Only Positive (NS1 & IgM Negative) | Suggests past Dengue exposure; high-titre IgG with NS1/IgM suggests secondary infection.',
    'Note: Monitor serial CBC (Platelets & Haematocrit) closely for warning signs.'
) WHERE code = 'DENGUE';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Pf Positive | Plasmodium falciparum antigen detected — treat promptly per national antimalarial guidelines due to risk of severe malaria.',
    'Pan / Pv Positive | Plasmodium vivax / non-falciparum malaria detected.',
    'Negative | Does not completely exclude low-parasitaemia malaria; correlate with peripheral thick/thin blood smear if clinical suspicion remains high.'
) WHERE code = 'MALARIA';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Reactive HBsAg | Indicates active Hepatitis B Virus infection (acute or chronic if persistent > 6 months). Perform HBeAg, Anti-HBc IgM, HBV DNA viral load, and LFT for staging.',
    'Non-Reactive | No detectable HBsAg; does not rule out early window-period or occult HBV infection.'
) WHERE code = 'HBSAG';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Reactive Anti-HCV | Indicates current or past Hepatitis C exposure. Confirm active infection with quantitative HCV RNA PCR.',
    'Non-Reactive | No detectable HCV antibodies; retest if recent exposure (< 8-12 weeks window period).'
) WHERE code = 'HCV';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Reactive Screening Result | Preliminary reactive; MUST be confirmed by national multi-assay HIV confirmatory algorithm before final diagnosis.',
    'Non-Reactive | No HIV-1/2 antibodies detected; if recent high-risk exposure occurred within the window period (4-12 weeks), repeat testing is advised.'
) WHERE code = 'HIV';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Reactive VDRL / RPR | Non-treponemal screening test; confirm with a specific treponemal assay (TPHA / TPPA) to exclude biological false positives (pregnancy, autoimmune disease, acute infections).',
    'Quantitative Titre | Useful to monitor treatment response (a 4-fold titre decline indicates adequate therapy).'
) WHERE code = 'VDRL';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'PSA < 4.0 ng/mL | Generally considered within normal range (age-specific cut-offs apply; does not completely rule out prostate cancer).',
    'PSA 4.0 - 10.0 ng/mL (Grey Zone) | Seen in both Benign Prostatic Hyperplasia (BPH), prostatitis, and prostate carcinoma; Free/Total PSA ratio and urological exam (DRE) are advised.',
    'PSA > 10.0 ng/mL | High probability of prostate carcinoma; urology referral recommended.',
    'Note: Recent UTI, catheterization, ejaculation (48 hrs), or prostatic instrumentation can transiently elevate PSA.'
) WHERE code = 'PSA';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Positive ANA | Sensitive screening marker for Systemic Lupus Erythematosus (SLE), Sjogren syndrome, Systemic Sclerosis, and Mixed Connective Tissue Disease. Interpret titre and fluorescence pattern alongside Anti-dsDNA / ENA profile.',
    'Low-Titre Positive (1:40 - 1:80) | May occur in healthy individuals, infections, or medication exposure; correlate clinically.'
) WHERE code = 'ANA';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Positive Anti-dsDNA | Highly specific (> 95%) for Systemic Lupus Erythematosus (SLE); rising titres often correlate with active disease flare and lupus nephritis.'
) WHERE code = 'DSDNA';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Positive Anti-CCP | High specificity (~95%) for Rheumatoid Arthritis; often detectable early in disease and associated with erosive joint progression.'
) WHERE code = 'CCP';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'IgM Positive | Suggests acute/recent Salmonella Typhi infection (detectable earlier than Widal, from Day 2-3 of fever).',
    'IgG Only Positive | Suggests past exposure or carrier state; correlate with clinical picture and blood culture.'
) WHERE code = 'TYPHIDOT';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Scrub Typhus IgM Positive | Indicates acute Orientia tsutsugamushi infection (common cause of acute undifferentiated febrile illness in Nepal). Correlate for eschar, thrombocytopenia, and transaminitis.'
) WHERE code = 'SCRUB';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'IgM Positive | Suggests recent/acute infection; confirm Toxoplasma/CMV/Rubella timing in pregnancy with IgG Avidity testing.',
    'IgG Positive + IgM Negative | Indicates past infection or vaccination immunity.'
) WHERE code = 'TORCH';

-- ---- Clinical Pathology & Microbiology -------------------------------------

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Pus Cells (> 5/HPF) & Nitrite / Leukocyte Esterase | Strongly suggestive of Urinary Tract Infection (UTI); correlate with Urine Culture & Sensitivity.',
    'Proteinuria | Trace/1+ may be transient (fever, exercise); persistent >= 1+ warrants Urine Albumin-Creatinine Ratio and Renal Function evaluation.',
    'Haematuria (RBCs > 3/HPF) | Evaluate for calculi, UTI, glomerular disease (dysmorphic RBCs / RBC casts), or urological pathology.',
    'Glycosuria / Ketonuria | Correlate with blood glucose (diabetes mellitus or diabetic ketoacidosis).'
) WHERE code = 'URE';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Pus Cells / RBCs / Mucus | Suggests invasive bacterial enteritis, amoebic/bacillary dysentery, or inflammatory bowel disease.',
    'Ova / Cysts / Trophozoites | Identifies parasitic infestation (Giardia, Entamoeba, Ascaris, Hookworm, etc.); three consecutive samples increase sensitivity.',
    'Occult Blood Positive | Indicates upper or lower GI bleeding; evaluate clinically.'
) WHERE code = 'SRE';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'WHO 6th Edition Lower Reference Limits | Volume >= 1.4 mL; Concentration >= 16 million/mL; Total Count >= 39 million/ejaculate; Progressive Motility >= 30%; Total Motility >= 42%; Normal Morphology >= 4%.',
    'Note: Abnormal findings should be confirmed with a repeat analysis after 2-3 months (3-5 days sexual abstinence).'
) WHERE code = 'SEMEN';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'AFB Detected (Scanty / 1+ / 2+ / 3+) | Presence of Acid-Fast Bacilli consistent with Mycobacterium species; confirm species and Rifampicin susceptibility via GeneXpert (MTB/RIF) or culture.',
    'No AFB Seen | Does not exclude pulmonary tuberculosis (smear-negative TB); correlate clinically with chest radiograph and molecular testing.'
) WHERE code = 'AFB';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'Significant Bacteriuria (>= 10^5 CFU/mL) | Pure growth of a uropathogen indicates active UTI; choose antimicrobial therapy guided by the S/I/R antibiogram.',
    'Mixed Growth (>= 3 Organisms) | Suggests peri-urethral contamination during collection; recollect clean-catch midstream specimen if symptomatic.',
    'No Growth | UTI unlikely unless patient received prior antibiotics.'
) WHERE code = 'URC';

UPDATE master_lab_test SET clinical_interpretation = CONCAT_WS('\n',
    'MTB Detected (Rifampicin Resistance Not Detected) | Confirms Mycobacterium tuberculosis complex; initiate standard first-line ATT per National TB Program guidelines.',
    'MTB Detected (Rifampicin Resistance Detected) | Indicates probable MDR-TB; refer immediately to DR-TB treatment center and perform phenotypic DST.',
    'MTB Not Detected | M. tuberculosis DNA not detected; does not completely rule out extrapulmonary or paucibacillary TB.'
) WHERE code = 'TBPCR';

-- ---- Safely backfill existing clinic lab_test rows where interpretation is blank ----
UPDATE lab_test lt
JOIN master_lab_test m ON UPPER(lt.code) = UPPER(m.code)
SET lt.clinical_interpretation = m.clinical_interpretation
WHERE m.clinical_interpretation IS NOT NULL
  AND (lt.clinical_interpretation IS NULL OR TRIM(lt.clinical_interpretation) = '');

-- Common code aliases used by clinics (e.g. FBS, PPBS, TFT, TSH, KFT, URINE-RE, CBC-5)
UPDATE lab_test lt
JOIN master_lab_test m ON m.code = 'BSUGAR'
SET lt.clinical_interpretation = m.clinical_interpretation
WHERE UPPER(lt.code) IN ('FBS', 'PPBS', 'FBG', 'PPBG', 'GLU', 'GLUCOSE')
  AND (lt.clinical_interpretation IS NULL OR TRIM(lt.clinical_interpretation) = '');

UPDATE lab_test lt
JOIN master_lab_test m ON m.code = 'THYROID'
SET lt.clinical_interpretation = m.clinical_interpretation
WHERE UPPER(lt.code) IN ('TFT', 'TSH', 'FT3', 'FT4', 'THY')
  AND (lt.clinical_interpretation IS NULL OR TRIM(lt.clinical_interpretation) = '');

UPDATE lab_test lt
JOIN master_lab_test m ON m.code = 'RFT'
SET lt.clinical_interpretation = m.clinical_interpretation
WHERE UPPER(lt.code) IN ('KFT', 'CREAT', 'CREATININE', 'RENAL', 'UREA')
  AND (lt.clinical_interpretation IS NULL OR TRIM(lt.clinical_interpretation) = '');

UPDATE lab_test lt
JOIN master_lab_test m ON m.code = 'URE'
SET lt.clinical_interpretation = m.clinical_interpretation
WHERE UPPER(lt.code) IN ('URINE-RE', 'URINE_RE', 'URINE', 'URINERE')
  AND (lt.clinical_interpretation IS NULL OR TRIM(lt.clinical_interpretation) = '');

UPDATE lab_test lt
JOIN master_lab_test m ON m.code = 'SRE'
SET lt.clinical_interpretation = m.clinical_interpretation
WHERE UPPER(lt.code) IN ('STOOL-RE', 'STOOL_RE', 'STOOL')
  AND (lt.clinical_interpretation IS NULL OR TRIM(lt.clinical_interpretation) = '');

UPDATE lab_test lt
JOIN master_lab_test m ON m.code = 'CBC'
SET lt.clinical_interpretation = m.clinical_interpretation
WHERE UPPER(lt.code) IN ('CBC-5', 'CBC5', 'FBC', 'HB', 'HEMOGRAM')
  AND (lt.clinical_interpretation IS NULL OR TRIM(lt.clinical_interpretation) = '');

UPDATE lab_test lt
JOIN master_lab_test m ON m.code = 'URICAC'
SET lt.clinical_interpretation = m.clinical_interpretation
WHERE UPPER(lt.code) IN ('URIC', 'UA', 'URIC-ACID')
  AND (lt.clinical_interpretation IS NULL OR TRIM(lt.clinical_interpretation) = '');

UPDATE lab_test lt
JOIN master_lab_test m ON m.code = 'ELECT'
SET lt.clinical_interpretation = m.clinical_interpretation
WHERE UPPER(lt.code) IN ('ELEC', 'NA-K', 'ELECTROLYTES')
  AND (lt.clinical_interpretation IS NULL OR TRIM(lt.clinical_interpretation) = '');

UPDATE lab_test lt
JOIN master_lab_test m ON m.code = 'PTINR'
SET lt.clinical_interpretation = m.clinical_interpretation
WHERE UPPER(lt.code) IN ('PT', 'PT-INR', 'INR')
  AND (lt.clinical_interpretation IS NULL OR TRIM(lt.clinical_interpretation) = '');

UPDATE lab_test lt
JOIN master_lab_test m ON m.code = 'VITD'
SET lt.clinical_interpretation = m.clinical_interpretation
WHERE UPPER(lt.code) IN ('VIT-D', '25OHD', 'VITAMIND')
  AND (lt.clinical_interpretation IS NULL OR TRIM(lt.clinical_interpretation) = '');

UPDATE lab_test lt
JOIN master_lab_test m ON m.code = 'VITB12'
SET lt.clinical_interpretation = m.clinical_interpretation
WHERE UPPER(lt.code) IN ('B12', 'VIT-B12', 'VITAMINB12')
  AND (lt.clinical_interpretation IS NULL OR TRIM(lt.clinical_interpretation) = '');
