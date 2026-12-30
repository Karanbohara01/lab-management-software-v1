import { useMemo, useState, type ChangeEvent } from 'react';
import {
  Dna,
  ExternalLink,
  FlaskConical,
  ImagePlus,
  Pencil,
  Plus,
  Printer,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Combobox, type ComboboxOption } from '@/components/ui/Combobox';
import { Textarea } from '@/components/ui/Textarea';
import { Modal, ModalCancelButton } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { councilRegistration, signatoryName, signatoryRole } from '@/lib/signatory';
import { PrintLetterhead, usePrintBranding } from '@/components/print';
import { Code128Barcode, CompactQrCode } from '@/components/print/ReportCodes';
import { useToast } from '@/components/ui/toast';
import { adToBs } from '@/lib/nepaliDate';
import { ApiError } from '@/types/api';
import type { ReportSignatory } from '@/features/settings/api';
import type { PatientListItem } from '@/features/patients/types';
import type { Doctor } from '@/features/doctors/types';
import type { SampleListItem } from '@/features/samples/types';
import { useFormDirty } from '@/hooks/useFormDirty';
import { pathologyOpsApi } from './api';
import type {
  HistopathImage,
  IhcMarkerRow,
  LabHistopathReport,
  MolecularTargetRow,
} from './types';

interface Props {
  mode: 'IHC' | 'MOLECULAR';
  reports: LabHistopathReport[];
  patients: PatientListItem[];
  doctors: Doctor[];
  samples: SampleListItem[];
  signatories: ReportSignatory[];
  patientOptions: ComboboxOption[];
  doctorOptions: ComboboxOption[];
  sampleOptions: ComboboxOption[];
  signatoryOptions: ComboboxOption[];
  onRefresh: () => void | Promise<void>;
}

const IHC_PRESETS: Array<{
  id: string;
  label: string;
  panelName: string;
  methodology: string;
  fixationInfo: string;
  controlsNote: string;
  markers: IhcMarkerRow[];
}> = [
  {
    id: 'breast',
    label: 'Breast Prognostic Panel (ER, PR, HER2, Ki-67)',
    panelName: 'BREAST PROGNOSTIC PANEL - IHC (ER, PR, HER2/neu, Ki-67)',
    methodology: 'Polymer-HRP Automated IHC (Ventana Benchmark ULTRA / DAKO Link 48)',
    fixationInfo: '10% Neutral Buffered Formalin (Cold ischemia < 1 hr; Fixation 6-72 hrs)',
    controlsNote:
      'IHC carried out on formalin-fixed paraffin-embedded (FFPE) sections. All external positive controls and internal normal breast ductal epithelium show appropriate reactivity (ASCO/CAP guidelines).',
    markers: [
      { marker: 'Estrogen Receptor (ER)', clone: 'SP1', platform: 'Ventana', result: 'Positive', score: 'Allred 8/8 (>90%, 3+)', pattern: 'Nuclear', remarks: '' },
      { marker: 'Progesterone Receptor (PR)', clone: '1E2', platform: 'Ventana', result: 'Positive', score: 'Allred 7/8 (70%, 3+)', pattern: 'Nuclear', remarks: '' },
      { marker: 'HER2 / neu (c-erbB-2)', clone: '4B5', platform: 'Ventana', result: 'Negative', score: 'Score 0 / 1+', pattern: 'Membranous', remarks: 'ASCO/CAP 2023' },
      { marker: 'Ki-67 (Proliferation Index)', clone: 'SP6 / 30-9', platform: 'Ventana', result: 'Low / Moderate', score: '15%', pattern: 'Nuclear', remarks: 'Hotspot count' },
    ],
  },
  {
    id: 'custom_onco',
    label: 'Custom Oncology / Undifferentiated Tumor Panel',
    panelName: 'CUSTOM PANEL - IHC',
    methodology: 'ultraView / OptiView Universal DAB Detection on Ventana Benchmark ULTRA & EnVision FLEX on DAKO Link 48',
    fixationInfo: 'Formalin-fixed paraffin-embedded (FFPE) tissue block',
    controlsNote:
      'IHC carried out on formalin-fixed paraffin-embedded sections. All controls (Internal Negative patient tissue and External Positive control) show appropriate reactivity.',
    markers: [
      { marker: 'Cytokeratin (Pan-CK)', clone: 'AE1/AE3', platform: 'Ventana', result: 'Positive', score: 'Diffuse Strong', pattern: 'Cytoplasmic', remarks: '' },
      { marker: 'EMA', clone: 'E29', platform: 'Ventana', result: 'Positive', score: 'Strong', pattern: 'Membranous', remarks: '' },
      { marker: 'p40', clone: 'ZR8', platform: 'DAKO', result: 'Positive', score: 'Diffuse', pattern: 'Nuclear', remarks: '' },
      { marker: 'p63', clone: '4A4', platform: 'Ventana', result: 'Positive', score: 'Diffuse', pattern: 'Nuclear', remarks: '' },
      { marker: 'CK5/6', clone: 'D6/16 B4', platform: 'Ventana', result: 'Positive', score: 'Focal / Diffuse', pattern: 'Cytoplasmic', remarks: '' },
      { marker: 'CK7', clone: 'OV-TL 12/30', platform: 'Ventana', result: 'Negative', score: '—', pattern: '—', remarks: '' },
      { marker: 'CK20', clone: 'Ks 20.8', platform: 'Ventana', result: 'Negative', score: '—', pattern: '—', remarks: '' },
      { marker: 'Synaptophysin', clone: 'GR007', platform: 'Ventana', result: 'Negative', score: '—', pattern: '—', remarks: '' },
      { marker: 'LCA (CD45)', clone: '2B11+PD7/26', platform: 'DAKO', result: 'Negative in tumor', score: 'Positive in background lymphoid cells', pattern: 'Membranous', remarks: '' },
      { marker: 'Ki-67', clone: 'SP6', platform: 'Ventana', result: 'Proliferation Index', score: '50%', pattern: 'Nuclear', remarks: '' },
    ],
  },
  {
    id: 'lymphoma',
    label: 'Lymphoma Immunophenotyping Panel',
    panelName: 'LYMPHOMA PANEL - IHC',
    methodology: 'Polymer-HRP Automated IHC (Ventana / DAKO Platform)',
    fixationInfo: '10% Neutral Buffered Formalin (FFPE Block)',
    controlsNote:
      'IHC carried out on FFPE sections. Appropriate external positive controls and internal lymphoid controls verified.',
    markers: [
      { marker: 'CD20 (B-Cell)', clone: 'L26', platform: 'Ventana', result: 'Positive', score: 'Diffuse Strong', pattern: 'Membranous', remarks: '' },
      { marker: 'CD3 (T-Cell)', clone: '2GV6', platform: 'Ventana', result: 'Negative in neoplastic cells', score: 'Highlights reactive T-cells', pattern: 'Membranous', remarks: '' },
      { marker: 'CD10', clone: 'SP67', platform: 'Ventana', result: 'Negative', score: '—', pattern: '—', remarks: '' },
      { marker: 'BCL2', clone: '124', platform: 'DAKO', result: 'Positive', score: 'Strong', pattern: 'Cytoplasmic', remarks: '' },
      { marker: 'BCL6', clone: 'GI191E/A8', platform: 'Ventana', result: 'Positive', score: '>30%', pattern: 'Nuclear', remarks: '' },
      { marker: 'CD30', clone: 'Ber-H2', platform: 'DAKO', result: 'Negative', score: '—', pattern: '—', remarks: '' },
      { marker: 'Ki-67', clone: 'SP6', platform: 'Ventana', result: 'Proliferation Index', score: '70%', pattern: 'Nuclear', remarks: '' },
    ],
  },
  {
    id: 'lung',
    label: 'Lung Carcinoma Panel (TTF-1, Napsin A, p40, PD-L1)',
    panelName: 'LUNG CARCINOMA SUBTYPING PANEL - IHC',
    methodology: 'Automated Polymer-HRP IHC (Ventana / DAKO Platform)',
    fixationInfo: '10% Neutral Buffered Formalin (FFPE Block)',
    controlsNote:
      'All external positive controls and internal pneumocyte/bronchial epithelium controls show expected reactivity.',
    markers: [
      { marker: 'TTF-1', clone: '8G7G3/1', platform: 'Ventana', result: 'Positive', score: 'Diffuse Strong', pattern: 'Nuclear', remarks: '' },
      { marker: 'Napsin A', clone: 'MRQ-60', platform: 'Ventana', result: 'Positive', score: 'Granular', pattern: 'Cytoplasmic', remarks: '' },
      { marker: 'p40', clone: 'ZR8', platform: 'DAKO', result: 'Negative', score: '—', pattern: '—', remarks: '' },
      { marker: 'CK7', clone: 'OV-TL 12/30', platform: 'Ventana', result: 'Positive', score: 'Diffuse', pattern: 'Cytoplasmic', remarks: '' },
      { marker: 'PD-L1', clone: '22C3', platform: 'DAKO', result: 'TPS Evaluated', score: 'TPS < 1%', pattern: 'Membranous', remarks: '' },
    ],
  },
  {
    id: 'mmr',
    label: 'Colorectal / Endometrial MMR Panel (MLH1, MSH2, MSH6, PMS2)',
    panelName: 'MISMATCH REPAIR (MMR) PROTEINS PANEL - IHC',
    methodology: 'Automated Polymer-HRP IHC (Ventana Benchmark ULTRA)',
    fixationInfo: '10% Neutral Buffered Formalin (FFPE Block)',
    controlsNote:
      'Internal positive control (normal colonic crypts / stromal lymphocytes) shows intact nuclear staining in all four markers.',
    markers: [
      { marker: 'MLH1', clone: 'M1', platform: 'Ventana', result: 'Intact (Retained)', score: 'Nuclear expression retained', pattern: 'Nuclear', remarks: '' },
      { marker: 'MSH2', clone: 'G219-1129', platform: 'Ventana', result: 'Intact (Retained)', score: 'Nuclear expression retained', pattern: 'Nuclear', remarks: '' },
      { marker: 'MSH6', clone: 'SP93', platform: 'Ventana', result: 'Intact (Retained)', score: 'Nuclear expression retained', pattern: 'Nuclear', remarks: '' },
      { marker: 'PMS2', clone: 'A16-4', platform: 'Ventana', result: 'Intact (Retained)', score: 'Nuclear expression retained', pattern: 'Nuclear', remarks: '' },
    ],
  },
];

const MOLECULAR_PRESETS: Array<{
  id: string;
  label: string;
  panelName: string;
  specimenType: string;
  methodology: string;
  controlsNote: string;
  targets: MolecularTargetRow[];
}> = [
  {
    id: 'hbv',
    label: 'HBV DNA Quantitative Viral Load (RT-PCR)',
    panelName: 'HBV DNA QUANTITATIVE VIRAL LOAD (REAL-TIME PCR)',
    specimenType: 'EDTA Plasma (2 mL)',
    methodology: 'Real-Time Quantitative PCR (TaqMan Hydrolysis Probe)',
    controlsNote:
      'Internal Control (IC) amplified within valid range. Positive & Negative run controls passed. Analytical Measurement Range: 20 IU/mL to 1.7 × 10^8 IU/mL (LoD: 20 IU/mL; 1 IU/mL ≈ 5.82 copies/mL).',
    targets: [
      { target: 'HBV DNA Viral Load', gene: 'HBV Core / Surface Region', result: 'Not Detected', value: '< 20', unit: 'IU/mL', interpretation: 'Below Limit of Detection' },
      { target: 'Log10 Viral Load', gene: 'Calculated', result: '—', value: '—', unit: 'log10 IU/mL', interpretation: 'Correlate with HBsAg, HBeAg & LFT' },
    ],
  },
  {
    id: 'hcv',
    label: 'HCV RNA Quantitative Viral Load (RT-PCR)',
    panelName: 'HCV RNA QUANTITATIVE VIRAL LOAD (REAL-TIME RT-PCR)',
    specimenType: 'EDTA Plasma (2 mL)',
    methodology: 'Real-Time Reverse Transcriptase Quantitative PCR (RT-qPCR)',
    controlsNote:
      'Internal Control (IC) valid. Positive & Negative controls passed. Limit of Detection (LoD): 15 IU/mL; Linear Range: 15 to 1.0 × 10^8 IU/mL.',
    targets: [
      { target: 'HCV RNA Viral Load', gene: "5'-UTR Conserved Region", result: 'Not Detected', value: '< 15', unit: 'IU/mL', interpretation: 'No active HCV viraemia detected' },
      { target: 'Log10 Viral Load', gene: 'Calculated', result: '—', value: '—', unit: 'log10 IU/mL', interpretation: 'Monitor SVR12 if post-DAA therapy' },
    ],
  },
  {
    id: 'mtb',
    label: 'MTB Complex & Rifampicin Resistance (GeneXpert / PCR)',
    panelName: 'MYCOBACTERIUM TUBERCULOSIS (MTB) & RIF RESISTANCE (CBNAAT / RT-PCR)',
    specimenType: 'Sputum / Tissue / Body Fluid',
    methodology: 'Automated Cartridge-Based Real-Time PCR (GeneXpert MTB/RIF Ultra)',
    controlsNote:
      'Sample Processing Control (SPC) and Probe Check Control (PCC) passed. Analytical sensitivity: ~16 CFU/mL (MTB/RIF Ultra).',
    targets: [
      { target: 'Mycobacterium tuberculosis Complex', gene: 'IS6110 / IS1081', result: 'Not Detected', value: '—', unit: 'Ct', interpretation: 'Negative for MTB DNA in submitted specimen' },
      { target: 'Rifampicin Resistance Mutation', gene: 'rpoB Gene (81-bp RRDR)', result: 'Not Applicable', value: '—', unit: '—', interpretation: 'Evaluated when MTB is detected' },
    ],
  },
  {
    id: 'egfr',
    label: 'EGFR Mutation Analysis (Exons 18–21, FFPE)',
    panelName: 'EGFR SOMATIC MUTATION PANEL (EXONS 18, 19, 20 & 21)',
    specimenType: 'FFPE Paraffin Tissue Block (Tumor Cellularity ≥ 20%)',
    methodology: 'Real-Time ARMS-PCR (CE-IVD / FDA-Approved Kit)',
    controlsNote:
      'DNA extraction quality (A260/280) and internal housekeeping gene control valid. Analytical sensitivity: 1%–5% mutant allele frequency (MAF).',
    targets: [
      { target: 'Exon 18 (G719X)', gene: 'EGFR', result: 'Not Detected (Wild Type)', value: '—', unit: 'Ct', interpretation: 'No activating mutation' },
      { target: 'Exon 19 Deletions', gene: 'EGFR', result: 'Not Detected (Wild Type)', value: '—', unit: 'Ct', interpretation: 'Sensitizing to EGFR-TKI if detected' },
      { target: 'Exon 20 (T790M / S768I / Ins)', gene: 'EGFR', result: 'Not Detected (Wild Type)', value: '—', unit: 'Ct', interpretation: 'T790M confers 1st/2nd-gen TKI resistance' },
      { target: 'Exon 21 (L858R / L861Q)', gene: 'EGFR', result: 'Not Detected (Wild Type)', value: '—', unit: 'Ct', interpretation: 'Sensitizing to EGFR-TKI if detected' },
    ],
  },
  {
    id: 'kras_braf',
    label: 'KRAS / NRAS / BRAF Oncology Panel',
    panelName: 'KRAS, NRAS & BRAF V600E MUTATION ANALYSIS',
    specimenType: 'FFPE Paraffin Tissue Block',
    methodology: 'Real-Time PCR / Targeted Molecular Assay',
    controlsNote:
      'DNA quality and internal control verified. Analytical sensitivity: 1%–5% mutant allele fraction.',
    targets: [
      { target: 'KRAS (Codons 12, 13, 59, 61, 117, 146)', gene: 'KRAS', result: 'Not Detected (Wild Type)', value: '—', unit: '—', interpretation: '' },
      { target: 'NRAS (Codons 12, 13, 59, 61, 117, 146)', gene: 'NRAS', result: 'Not Detected (Wild Type)', value: '—', unit: '—', interpretation: '' },
      { target: 'BRAF V600E / V600K', gene: 'BRAF', result: 'Not Detected (Wild Type)', value: '—', unit: '—', interpretation: '' },
    ],
  },
  {
    id: 'hpv',
    label: 'HPV High-Risk Genotyping (16, 18 & Others)',
    panelName: 'HIGH-RISK HUMAN PAPILLOMAVIRUS (HR-HPV) DNA GENOTYPING',
    specimenType: 'Cervical Swab in Liquid-Based Cytology (LBC) Vial',
    methodology: 'Multiplex Real-Time PCR (CE-IVD)',
    controlsNote:
      'Cellular Beta-Globin Internal Control amplified — adequate cellularity confirmed. Positive & Negative controls valid.',
    targets: [
      { target: 'HPV Genotype 16', gene: 'L1 / E6-E7', result: 'Not Detected', value: '—', unit: 'Ct', interpretation: 'Highest cervical cancer risk' },
      { target: 'HPV Genotype 18', gene: 'L1 / E6-E7', result: 'Not Detected', value: '—', unit: 'Ct', interpretation: 'High adenocarcinoma risk' },
      { target: 'Other High-Risk HPV (31,33,35,39,45,51,52,56,58,59,66,68)', gene: 'Pooled HR-HPV', result: 'Not Detected', value: '—', unit: 'Ct', interpretation: 'Follow ASCCP / WHO screening interval' },
    ],
  },
  {
    id: 'hlab27',
    label: 'HLA-B27 Qualitative PCR',
    panelName: 'HLA-B27 ALLELE DETECTION (REAL-TIME PCR)',
    specimenType: 'EDTA Whole Blood (2 mL)',
    methodology: 'Sequence-Specific Primer Real-Time PCR (SSP-PCR)',
    controlsNote:
      'Internal housekeeping gene amplification confirmed valid. Positive & Negative controls passed.',
    targets: [
      { target: 'HLA-B27 Allele', gene: 'MHC Class I (HLA-B*27)', result: 'Not Detected', value: '—', unit: 'Ct', interpretation: 'Correlate with sacroiliitis / clinical spondyloarthropathy' },
    ],
  },
];

const emptyIhcRow = (): IhcMarkerRow => ({
  marker: '',
  clone: '',
  platform: 'Ventana',
  result: 'Positive',
  score: '',
  pattern: '',
  remarks: '',
});

const emptyMolRow = (): MolecularTargetRow => ({
  target: '',
  gene: '',
  result: 'Not Detected',
  value: '',
  unit: '',
  interpretation: '',
});

function formatAgeSex(ageYears: number | null | undefined, gender: string | null | undefined): string {
  const g = gender ? (gender.startsWith('M') ? 'M' : gender.startsWith('F') ? 'F' : gender) : '';
  const a = ageYears != null ? `${ageYears}Y` : '';
  return [a, g].filter(Boolean).join(' / ');
}

function formatDualDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const bs = adToBs(isoDate);
  return bs ? `${bs.formatted} BS` : isoDate;
}

function parseJsonArray<T>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function SpecialtyPathologyPanel({
  mode,
  reports,
  patients,
  doctors,
  samples,
  signatories,
  patientOptions,
  doctorOptions,
  sampleOptions,
  signatoryOptions,
  onRefresh,
}: Props) {
  const toast = useToast();
  const isIhc = mode === 'IHC';
  const { branding } = usePrintBranding();
  const isPreprinted = branding ? !branding.printReportLetterhead : false;

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingFinalized, setEditingFinalized] = useState(false);
  const [showAmendConfirm, setShowAmendConfirm] = useState(false);
  const [finalizeTarget, setFinalizeTarget] = useState<LabHistopathReport | null>(null);
  const [printReport, setPrintReport] = useState<LabHistopathReport | null>(null);

  // Lookup comboboxes
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [selectedSampleId, setSelectedSampleId] = useState('');
  const [selectedSigId, setSelectedSigId] = useState('');

  // Form fields
  const [acc, setAcc] = useState('');
  const [patient, setPatient] = useState('');
  const [ageSex, setAgeSex] = useState('');
  const [refDoc, setRefDoc] = useState('');
  const [specimen, setSpecimen] = useState('');
  const [blockId, setBlockId] = useState('');
  const [fixationInfo, setFixationInfo] = useState('');
  const [procedure, setProcedure] = useState('');
  const [panelName, setPanelName] = useState('');
  const [methodology, setMethodology] = useState('');
  const [receiptDate, setReceiptDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dispatchDate, setDispatchDate] = useState('');
  const [clinicalHistory, setClinicalHistory] = useState('');
  const [microscopy, setMicroscopy] = useState('');
  const [narrativeResults, setNarrativeResults] = useState('');
  const [controlsNote, setControlsNote] = useState('');
  const [impression, setImpression] = useState('');
  const [clinicalComment, setClinicalComment] = useState('');
  const [pathologist, setPathologist] = useState('');
  const [qualification, setQualification] = useState('');
  const [councilNo, setCouncilNo] = useState('');
  const [images, setImages] = useState<HistopathImage[]>([]);
  const [ihcRows, setIhcRows] = useState<IhcMarkerRow[]>([]);
  const [molRows, setMolRows] = useState<MolecularTargetRow[]>([]);

  // So a stray click on the backdrop stops silently throwing away a half-written case.
  const caseFormDirty = useFormDirty(
    showModal,
    JSON.stringify([acc, patient, specimen, microscopy, impression, clinicalComment, ihcRows, molRows]),
  );

  const openNewModal = () => {
    setEditingId(null);
    setEditingFinalized(false);
    setSelectedPatientId('');
    setSelectedDoctorId('');
    setSelectedSampleId('');
    setAcc('');
    setPatient('');
    setAgeSex('');
    setRefDoc('');
    setSpecimen(isIhc ? '' : 'EDTA Whole Blood (2 mL)');
    setBlockId('');
    setFixationInfo(isIhc ? '10% Neutral Buffered Formalin (FFPE Block)' : '');
    setProcedure('');
    setPanelName(isIhc ? 'CUSTOM PANEL - IHC' : '');
    setMethodology(
      isIhc
        ? 'Polymer-HRP Automated IHC (Ventana Benchmark ULTRA / DAKO Link 48)'
        : 'Real-Time Quantitative PCR (TaqMan)',
    );
    setReceiptDate(new Date().toISOString().slice(0, 10));
    setDispatchDate('');
    setClinicalHistory('');
    setMicroscopy('');
    setNarrativeResults('');
    setControlsNote(
      isIhc
        ? 'IHC carried out on formalin-fixed paraffin-embedded sections. All controls (Internal Negative patient tissue and External Positive control) show appropriate reactivity.'
        : 'Internal Control (IC), Positive Control, and Negative Control passed within acceptable assay limits.',
    );
    setImpression('');
    setClinicalComment(
      isIhc
        ? 'Correlation with clinical, radiological, and serological studies is recommended.'
        : 'Please correlate molecular findings with clinical presentation, histopathology, and therapeutic history.',
    );
    const defaultPath = signatories.find((s) => /patholog|molecular/i.test(s.title)) ?? signatories[0];
    setSelectedSigId(defaultPath ? String(defaultPath.id) : '');
    setPathologist(defaultPath?.signatoryName || '');
    setQualification(defaultPath?.qualification || '');
    setCouncilNo(defaultPath?.councilRegNo || '');
    setImages([]);
    setIhcRows(isIhc ? [emptyIhcRow()] : []);
    setMolRows(isIhc ? [] : [emptyMolRow()]);
    setShowModal(true);
  };

  const openEditModal = (r: LabHistopathReport) => {
    setEditingId(r.id);
    setEditingFinalized(r.status === 'FINALIZED');
    setSelectedPatientId('');
    setSelectedDoctorId('');
    setSelectedSampleId('');
    setAcc(r.accessionNumber ?? '');
    setPatient(r.patientName);
    setAgeSex(r.patientAgeSex ?? '');
    setRefDoc(r.referringPhysician ?? '');
    setSpecimen(r.specimenType);
    setBlockId(r.blockId ?? '');
    setFixationInfo(r.fixationInfo ?? '');
    setProcedure(r.procedurePerformed ?? '');
    setPanelName(r.panelName ?? '');
    setMethodology(r.methodology ?? '');
    setReceiptDate(r.receiptDate ?? new Date().toISOString().slice(0, 10));
    setDispatchDate(r.dispatchDate ?? '');
    setClinicalHistory(r.clinicalHistory ?? '');
    setMicroscopy(r.microscopy ?? '');
    setNarrativeResults(r.specialStains ?? '');
    setControlsNote(r.controlsNote ?? '');
    setImpression(r.impression);
    setClinicalComment(r.clinicalComment ?? '');
    setPathologist(r.pathologistName ?? '');
    setQualification(r.pathologistQualification ?? '');
    setCouncilNo(r.pathologistCouncilNo ?? '');
    setImages(parseJsonArray<HistopathImage>(r.imagesJson));
    if (isIhc) {
      const parsed = parseJsonArray<IhcMarkerRow>(r.markersJson);
      setIhcRows(parsed.length > 0 ? parsed : [emptyIhcRow()]);
    } else {
      const parsed = parseJsonArray<MolecularTargetRow>(r.markersJson);
      setMolRows(parsed.length > 0 ? parsed : [emptyMolRow()]);
    }
    setShowModal(true);
  };

  const applyIhcPreset = (presetId: string) => {
    const p = IHC_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setPanelName(p.panelName);
    setMethodology(p.methodology);
    setFixationInfo(p.fixationInfo);
    setControlsNote(p.controlsNote);
    setIhcRows(p.markers.map((m) => ({ ...m })));
    toast.success(`Loaded preset: ${p.label}`);
  };

  const applyMolecularPreset = (presetId: string) => {
    const p = MOLECULAR_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setPanelName(p.panelName);
    if (!specimen || specimen === 'EDTA Whole Blood (2 mL)') setSpecimen(p.specimenType);
    setMethodology(p.methodology);
    setControlsNote(p.controlsNote);
    setMolRows(p.targets.map((t) => ({ ...t })));
    toast.success(`Loaded preset: ${p.label}`);
  };

  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImages((prev) => [...prev, { caption: file.name.replace(/\.[^.]+$/, ''), dataUri: reader.result as string }]);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (amendReason?: string) => {
    if (!patient.trim() || !specimen.trim() || !impression.trim()) {
      const msg = 'Patient name, specimen, and final diagnosis / impression are required.';
      toast.error(msg);
      throw new Error(msg);
    }
    const cleanedMarkers = isIhc
      ? ihcRows.filter((r) => r.marker.trim().length > 0)
      : molRows.filter((r) => r.target.trim().length > 0);

    const payload = {
      reportCategory: mode,
      accessionNumber: acc || undefined,
      patientName: patient,
      patientAgeSex: ageSex || undefined,
      referringPhysician: refDoc || undefined,
      specimenType: specimen,
      blockId: blockId || undefined,
      fixationInfo: fixationInfo || undefined,
      procedurePerformed: procedure || undefined,
      panelName: panelName || undefined,
      methodology: methodology || undefined,
      receiptDate: receiptDate || undefined,
      dispatchDate: dispatchDate || undefined,
      clinicalHistory: clinicalHistory || undefined,
      microscopy: microscopy || undefined,
      specialStains: narrativeResults || undefined,
      markersJson: cleanedMarkers.length > 0 ? JSON.stringify(cleanedMarkers) : undefined,
      controlsNote: controlsNote || undefined,
      impression,
      clinicalComment: clinicalComment || undefined,
      pathologistName: pathologist || undefined,
      pathologistQualification: qualification || undefined,
      pathologistCouncilNo: councilNo || undefined,
      imagesJson: images.length > 0 ? JSON.stringify(images) : undefined,
      finalizeNow: false,
      amendReason: amendReason || undefined,
    };

    try {
      if (editingId) {
        await pathologyOpsApi.updateHistopathReport(editingId, payload);
        toast.success(amendReason ? 'Amendment recorded' : `${isIhc ? 'IHC' : 'Molecular'} report updated`);
      } else {
        await pathologyOpsApi.createHistopathReport(payload);
        toast.success(`${isIhc ? 'IHC' : 'Molecular'} report saved as draft`);
      }
      setShowModal(false);
      setEditingId(null);
      void onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : `Unable to save ${isIhc ? 'IHC' : 'molecular'} report`);
      throw err;
    }
  };

  const printMarkersIhc = useMemo(
    () => (printReport && isIhc ? parseJsonArray<IhcMarkerRow>(printReport.markersJson) : []),
    [printReport, isIhc],
  );
  const printTargetsMol = useMemo(
    () => (printReport && !isIhc ? parseJsonArray<MolecularTargetRow>(printReport.markersJson) : []),
    [printReport, isIhc],
  );
  const printImages = useMemo(
    () => (printReport ? parseJsonArray<HistopathImage>(printReport.imagesJson) : []),
    [printReport],
  );

  const HeaderIcon = isIhc ? FlaskConical : Dna;

  return (
    <>
      <Card>
        <CardHeader
          title={isIhc ? 'Immunohistochemistry (IHC) Reports' : 'Molecular Pathology & Diagnostics Reports'}
          description={
            isIhc
              ? 'Structured antibody panels, clone & platform documentation, H&E correlation, internal/external controls & A4 print reports'
              : 'RT-PCR viral loads, oncology somatic mutations (EGFR/KRAS/BRAF), GeneXpert MTB/RIF, HPV genotyping & CAP/NABL A4 reports'
          }
          action={
            <Button size="sm" onClick={openNewModal}>
              <Plus className="h-3.5 w-3.5" /> {isIhc ? 'New IHC Case' : 'New Molecular Case'}
            </Button>
          }
        />
        <CardBody className="p-0">
          {reports.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted">
              <div className="flex flex-col items-center gap-2">
                <HeaderIcon className="h-8 w-8 text-muted/50" />
                <div>
                  No {isIhc ? 'IHC' : 'Molecular Pathology'} cases yet. Click{' '}
                  <strong>{isIhc ? 'New IHC Case' : 'New Molecular Case'}</strong> to create one using clinical presets.
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Mobile & Tablet Stacked Cards */}
              <div className="divide-y divide-border/70 lg:hidden">
                {reports.map((r) => {
                  const rowCount = parseJsonArray<unknown>(r.markersJson).length;
                  return (
                    <div key={r.id} className="space-y-2 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-primary whitespace-nowrap">{r.caseNumber}</span>
                            {r.receiptDate && (
                              <span className="font-mono text-[11px] text-muted whitespace-nowrap">
                                {adToBs(r.receiptDate)?.formatted ?? r.receiptDate}
                              </span>
                            )}
                            <span className="rounded border border-border bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold text-foreground whitespace-nowrap">
                              {rowCount} {isIhc ? 'antibodies' : 'targets'}
                            </span>
                          </div>
                          <div className="mt-1 font-semibold text-foreground">{r.patientName}</div>
                          <div className="text-xs text-muted">
                            {r.patientAgeSex || '—'}
                            {r.referringPhysician ? ` · Ref: ${r.referringPhysician}` : ''}
                          </div>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border/80 bg-surface-muted/50 px-2 py-0.5 text-[11px] font-medium text-foreground">
                          <span className={`h-1.5 w-1.5 rounded-full ${r.status === 'FINALIZED' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                          {r.status}
                        </span>
                      </div>
                      <div className="text-xs">
                        <div className="font-medium text-foreground">{r.panelName || r.specimenType}</div>
                        <div className="text-muted">
                          {r.specimenType}
                          {r.blockId ? ` · Block: ${r.blockId}` : ''}
                        </div>
                        {r.impression && <div className="mt-1 line-clamp-2 text-muted">{r.impression}</div>}
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                        <Button size="sm" variant="secondary" onClick={() => setPrintReport(r)}>
                          <ExternalLink className="h-3.5 w-3.5" /> View / Print
                        </Button>
                        {r.status !== 'FINALIZED' ? (
                          <>
                            <Button size="sm" variant="ghost" onClick={() => openEditModal(r)}>
                              <Pencil className="h-3.5 w-3.5" /> Edit
                            </Button>
                            <Button size="sm" onClick={() => setFinalizeTarget(r)}>
                              Finalize
                            </Button>
                          </>
                        ) : (
                          <Button size="sm" variant="ghost" onClick={() => openEditModal(r)}>
                            <Pencil className="h-3.5 w-3.5" /> Amend
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Balanced Zero-Overflow Desktop Table */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full table-fixed text-sm">
                  <thead className="border-b border-border/70 bg-surface-muted/40 text-[11px] font-semibold uppercase tracking-wider text-muted">
                    <tr>
                      <th className="w-[12%] px-3.5 py-2.5 text-left">Case #</th>
                      <th className="w-[17%] px-3 py-2.5 text-left">Patient</th>
                      <th className="w-[26%] px-3 py-2.5 text-left">{isIhc ? 'Panel & Specimen / Block' : 'Assay & Specimen'}</th>
                      <th className="w-[21%] px-3 py-2.5 text-left">Diagnosis / Impression</th>
                      <th className="w-[9%] px-2 py-2.5 text-center">Status</th>
                      <th className="w-[15%] px-3.5 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {reports.map((r) => {
                      const rowCount = parseJsonArray<unknown>(r.markersJson).length;
                      return (
                        <tr key={r.id} className="hover:bg-surface-muted/35">
                          <td className="px-3.5 py-3 align-top">
                            <div className="font-mono text-xs font-bold text-primary whitespace-nowrap">{r.caseNumber}</div>
                            {r.receiptDate && (
                              <div className="mt-0.5 font-mono text-[11px] text-muted whitespace-nowrap">
                                {adToBs(r.receiptDate)?.formatted ?? r.receiptDate}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 align-top">
                            <div className="font-semibold text-foreground truncate" title={r.patientName}>
                              {r.patientName}
                            </div>
                            <div className="mt-0.5 text-xs text-muted truncate" title={`${r.patientAgeSex || ''}${r.referringPhysician ? ` · Ref: ${r.referringPhysician}` : ''}`}>
                              {r.patientAgeSex || '—'}
                              {r.referringPhysician ? ` · Ref: ${r.referringPhysician}` : ''}
                            </div>
                          </td>
                          <td className="px-3 py-3 align-top text-xs">
                            <div className="font-semibold text-foreground leading-snug line-clamp-2" title={r.panelName || r.specimenType}>
                              {r.panelName || r.specimenType}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-muted">
                              <span className="truncate">
                                {r.specimenType}
                                {r.blockId ? ` · Block: ${r.blockId}` : ''}
                              </span>
                              <span className="shrink-0 rounded border border-border bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold text-foreground">
                                {rowCount} {isIhc ? 'antibodies' : 'targets'}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-3 align-top text-xs text-muted">
                            <div className="line-clamp-2 leading-relaxed" title={r.impression || ''}>
                              {r.impression || '—'}
                            </div>
                          </td>
                          <td className="px-2 py-3 align-top text-center">
                            <span className="inline-flex items-center gap-1.5 rounded-md border border-border/80 bg-surface-muted/50 px-2 py-0.5 text-[11px] font-medium text-foreground whitespace-nowrap">
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  r.status === 'FINALIZED' ? 'bg-emerald-500' : 'bg-amber-500'
                                }`}
                              />
                              {r.status === 'FINALIZED' ? 'Final' : 'Draft'}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 align-top text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1">
                              <Button
                                size="sm"
                                variant="secondary"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => setPrintReport(r)}
                                title="View / Print A4 Report"
                              >
                                <ExternalLink className="h-3 w-3" /> Print
                              </Button>
                              {r.status !== 'FINALIZED' ? (
                                <>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 w-7 p-0"
                                    onClick={() => openEditModal(r)}
                                    title="Edit Case"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    className="h-7 px-2 text-[11px]"
                                    onClick={() => setFinalizeTarget(r)}
                                  >
                                    Finalize
                                  </Button>
                                </>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2 text-[11px]"
                                  onClick={() => openEditModal(r)}
                                >
                                  <Pencil className="h-3 w-3" /> Amend
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardBody>
      </Card>

      {/* CREATE / EDIT MODAL */}
      <Modal
        open={showModal}
        confirmClose={caseFormDirty}
        onClose={() => setShowModal(false)}
        title={
          editingId
            ? `Edit ${isIhc ? 'Immunohistochemistry (IHC)' : 'Molecular Pathology'} Report`
            : `New ${isIhc ? 'Immunohistochemistry (IHC)' : 'Molecular Pathology'} Report`
        }
        size="xl"
        footer={
          <>
            <ModalCancelButton />
            <Button
              onClick={async () => {
                if (editingId && editingFinalized) {
                  setShowAmendConfirm(true);
                  return;
                }
                try {
                  await handleSave();
                } catch {
                  // already surfaced via toast inside handleSave
                }
              }}
            >
              {editingId ? 'Save Changes' : 'Save Draft Report'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {/* 1-Click Clinical Panel Presets */}
          <div className="rounded-lg border border-primary/25 bg-primary/5 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-primary mb-2">
              <Sparkles className="h-3.5 w-3.5" />
              Quick-Load Clinical {isIhc ? 'IHC Panel' : 'Molecular Assay'} Preset
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(isIhc ? IHC_PRESETS : MOLECULAR_PRESETS).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => (isIhc ? applyIhcPreset(preset.id) : applyMolecularPreset(preset.id))}
                  className="rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-foreground hover:border-primary hover:bg-primary/10 transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Searchable Patient / Doctor / Sample Link */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-lg border border-border bg-surface-muted/30 p-3">
            <Combobox
              label="Pick Registered Patient"
              value={selectedPatientId}
              onChange={(val) => {
                setSelectedPatientId(val);
                const p = patients.find((x) => String(x.id) === val);
                if (p) {
                  setPatient(p.fullName);
                  setAgeSex(formatAgeSex(p.ageYears, p.gender));
                  if (p.referringDoctorName && !refDoc) setRefDoc(p.referringDoctorName);
                }
              }}
              placeholder="Search patient by name / MRN…"
              options={patientOptions}
            />
            <Combobox
              label="Pick Referring Physician"
              value={selectedDoctorId}
              onChange={(val) => {
                setSelectedDoctorId(val);
                const doc = doctors.find((d) => String(d.id) === val);
                if (doc) setRefDoc(doc.fullName);
              }}
              placeholder="Search registered doctor…"
              options={doctorOptions}
            />
            <Combobox
              label="Link Lab Sample Accession"
              value={selectedSampleId}
              onChange={(val) => {
                setSelectedSampleId(val);
                const s = samples.find((x) => String(x.id) === val);
                if (s) {
                  setAcc(s.accessionNumber);
                  if (!patient) {
                    setPatient(s.patientName);
                    setAgeSex(formatAgeSex(s.patientAgeYears, s.patientGender));
                  }
                }
              }}
              placeholder="Search accession #…"
              options={sampleOptions}
            />
          </div>

          {/* Patient & Dates */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input label="Patient Name *" value={patient} onChange={(e) => setPatient(e.target.value)} />
            <Input label="Age / Sex" placeholder="25Y / M" value={ageSex} onChange={(e) => setAgeSex(e.target.value)} />
            <Input label="Referring Physician" placeholder="Dr. BPKMCH" value={refDoc} onChange={(e) => setRefDoc(e.target.value)} />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input label="Accession / Lab Ref No." value={acc} onChange={(e) => setAcc(e.target.value)} />
            <Input label="Date of Receipt (AD)" type="date" value={receiptDate} onChange={(e) => setReceiptDate(e.target.value)} />
            <Input label="Date of Dispatch (AD)" type="date" value={dispatchDate} onChange={(e) => setDispatchDate(e.target.value)} />
          </div>

          {/* Panel, Specimen, Block/Fixation & Methodology */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label={isIhc ? 'IHC Panel Name' : 'Molecular Assay / Panel Name'}
              placeholder={isIhc ? 'e.g. CUSTOM PANEL - IHC / Breast Prognostic Panel' : 'e.g. EGFR Mutation Panel (Exons 18-21)'}
              value={panelName}
              onChange={(e) => setPanelName(e.target.value)}
            />
            <Input
              label={isIhc ? 'Specimen / Biopsy Site *' : 'Specimen Type *'}
              placeholder={isIhc ? 'e.g. Nasopharyngeal mass (FFPE Paraffin Block)' : 'e.g. EDTA Plasma (2 mL) / FFPE Tissue Block'}
              value={specimen}
              onChange={(e) => setSpecimen(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label={isIhc ? 'Paraffin Block / Slide Ref No.' : 'Block / Sample Reference ID'}
              placeholder={isIhc ? 'e.g. S-4996/83 (461/26)' : 'e.g. MOL-BLK-2083-04'}
              value={blockId}
              onChange={(e) => setBlockId(e.target.value)}
            />
            <Input
              label={isIhc ? 'Fixation / Cold Ischemia Info' : 'Tumor Cellularity / Extraction QC'}
              placeholder={isIhc ? '10% NBF, FFPE section' : 'e.g. Cellularity 40% · DNA 62 ng/µL'}
              value={fixationInfo}
              onChange={(e) => setFixationInfo(e.target.value)}
            />
            <Input
              label="Detection System / Platform"
              placeholder={isIhc ? 'Ventana Benchmark ULTRA / DAKO Link 48' : 'Real-Time PCR (TaqMan) / GeneXpert'}
              value={methodology}
              onChange={(e) => setMethodology(e.target.value)}
            />
          </div>

          <Textarea
            label="Clinical Findings / History"
            rows={2}
            placeholder="Brief clinical history, imaging (CT/MRI), or prior biopsy findings…"
            value={clinicalHistory}
            onChange={(e) => setClinicalHistory(e.target.value)}
          />

          {isIhc && (
            <Textarea
              label="Microscopic Examination (Recut H&E Review)"
              rows={3}
              placeholder="Reviewed recut sections of received paraffin block show…"
              value={microscopy}
              onChange={(e) => setMicroscopy(e.target.value)}
            />
          )}

          {/* STRUCTURED MARKER / TARGET TABLE */}
          <div className="rounded-lg border border-border overflow-hidden">
            <div className="flex items-center justify-between bg-surface-muted/50 px-3 py-2 border-b border-border">
              <div className="text-xs font-bold uppercase tracking-wide text-foreground">
                {isIhc ? 'Immunohistochemistry (IHC) Antibody Panel Results' : 'Molecular Assay Targets & Results'}
              </div>
              <Button
                size="sm"
                variant="secondary"
                type="button"
                onClick={() =>
                  isIhc
                    ? setIhcRows((prev) => [...prev, emptyIhcRow()])
                    : setMolRows((prev) => [...prev, emptyMolRow()])
                }
              >
                <Plus className="h-3.5 w-3.5" /> {isIhc ? 'Add Antibody' : 'Add Target'}
              </Button>
            </div>
            <div className="overflow-x-auto">
              {isIhc ? (
                <table className="w-full text-xs">
                  <thead className="bg-surface-muted/30 text-[11px] uppercase text-muted">
                    <tr>
                      <th className="px-2 py-1.5 text-left">Antibody / Marker *</th>
                      <th className="px-2 py-1.5 text-left">Clone</th>
                      <th className="px-2 py-1.5 text-left">Platform</th>
                      <th className="px-2 py-1.5 text-left">Result</th>
                      <th className="px-2 py-1.5 text-left">Score / %</th>
                      <th className="px-2 py-1.5 text-left">Pattern</th>
                      <th className="px-2 py-1.5 text-left">Remarks</th>
                      <th className="px-2 py-1.5 w-8" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {ihcRows.map((row, idx) => (
                      <tr key={idx}>
                        <td className="p-1.5">
                          <input
                            className="w-full rounded border border-border bg-surface px-2 py-1 text-xs"
                            placeholder="e.g. CK (AE1/AE3)"
                            value={row.marker}
                            onChange={(e) =>
                              setIhcRows((prev) => prev.map((r, i) => (i === idx ? { ...r, marker: e.target.value } : r)))
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            className="w-24 rounded border border-border bg-surface px-2 py-1 text-xs font-mono"
                            placeholder="SP6"
                            value={row.clone}
                            onChange={(e) =>
                              setIhcRows((prev) => prev.map((r, i) => (i === idx ? { ...r, clone: e.target.value } : r)))
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            className="w-24 rounded border border-border bg-surface px-2 py-1 text-xs"
                            placeholder="Ventana"
                            value={row.platform}
                            onChange={(e) =>
                              setIhcRows((prev) => prev.map((r, i) => (i === idx ? { ...r, platform: e.target.value } : r)))
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            className="w-28 rounded border border-border bg-surface px-2 py-1 text-xs font-medium"
                            placeholder="Positive / Negative"
                            value={row.result}
                            onChange={(e) =>
                              setIhcRows((prev) => prev.map((r, i) => (i === idx ? { ...r, result: e.target.value } : r)))
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            className="w-28 rounded border border-border bg-surface px-2 py-1 text-xs"
                            placeholder="50% / 3+ / Allred"
                            value={row.score}
                            onChange={(e) =>
                              setIhcRows((prev) => prev.map((r, i) => (i === idx ? { ...r, score: e.target.value } : r)))
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            className="w-24 rounded border border-border bg-surface px-2 py-1 text-xs"
                            placeholder="Nuclear"
                            value={row.pattern}
                            onChange={(e) =>
                              setIhcRows((prev) => prev.map((r, i) => (i === idx ? { ...r, pattern: e.target.value } : r)))
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            className="w-28 rounded border border-border bg-surface px-2 py-1 text-xs"
                            placeholder="Optional"
                            value={row.remarks}
                            onChange={(e) =>
                              setIhcRows((prev) => prev.map((r, i) => (i === idx ? { ...r, remarks: e.target.value } : r)))
                            }
                          />
                        </td>
                        <td className="p-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => setIhcRows((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-muted hover:text-danger p-1"
                            title="Remove row"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-xs">
                  <thead className="bg-surface-muted/30 text-[11px] uppercase text-muted">
                    <tr>
                      <th className="px-2 py-1.5 text-left">Target / Assay *</th>
                      <th className="px-2 py-1.5 text-left">Gene / Region</th>
                      <th className="px-2 py-1.5 text-left">Result</th>
                      <th className="px-2 py-1.5 text-left">Ct / Viral Load</th>
                      <th className="px-2 py-1.5 text-left">Unit</th>
                      <th className="px-2 py-1.5 text-left">Interpretation</th>
                      <th className="px-2 py-1.5 w-8" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {molRows.map((row, idx) => (
                      <tr key={idx}>
                        <td className="p-1.5">
                          <input
                            className="w-full rounded border border-border bg-surface px-2 py-1 text-xs"
                            placeholder="e.g. Exon 19 Deletion"
                            value={row.target}
                            onChange={(e) =>
                              setMolRows((prev) => prev.map((r, i) => (i === idx ? { ...r, target: e.target.value } : r)))
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            className="w-28 rounded border border-border bg-surface px-2 py-1 text-xs font-mono"
                            placeholder="EGFR"
                            value={row.gene}
                            onChange={(e) =>
                              setMolRows((prev) => prev.map((r, i) => (i === idx ? { ...r, gene: e.target.value } : r)))
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            className="w-32 rounded border border-border bg-surface px-2 py-1 text-xs font-medium"
                            placeholder="Detected / Not Detected"
                            value={row.result}
                            onChange={(e) =>
                              setMolRows((prev) => prev.map((r, i) => (i === idx ? { ...r, result: e.target.value } : r)))
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            className="w-24 rounded border border-border bg-surface px-2 py-1 text-xs font-mono"
                            placeholder="Ct 24.5"
                            value={row.value}
                            onChange={(e) =>
                              setMolRows((prev) => prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r)))
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            className="w-20 rounded border border-border bg-surface px-2 py-1 text-xs"
                            placeholder="IU/mL"
                            value={row.unit}
                            onChange={(e) =>
                              setMolRows((prev) => prev.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r)))
                            }
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            className="w-36 rounded border border-border bg-surface px-2 py-1 text-xs"
                            placeholder="Clinical note"
                            value={row.interpretation}
                            onChange={(e) =>
                              setMolRows((prev) => prev.map((r, i) => (i === idx ? { ...r, interpretation: e.target.value } : r)))
                            }
                          />
                        </td>
                        <td className="p-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => setMolRows((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-muted hover:text-danger p-1"
                            title="Remove row"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <Textarea
            label={isIhc ? 'Narrative Summary of IHC Results (Optional)' : 'Additional Molecular Findings / Method Notes (Optional)'}
            rows={2}
            placeholder={
              isIhc
                ? 'e.g. The tumor cells express diffuse strong CK (AE1/AE3), EMA, p40, p63, CK5/6. Ki-67 proliferation index is 50%.'
                : 'Optional narrative summary, therapeutic sensitivity/resistance implications…'
            }
            value={narrativeResults}
            onChange={(e) => setNarrativeResults(e.target.value)}
          />

          <Textarea
            label="Final Diagnosis / Impression * (displayed prominently at top)"
            rows={2}
            placeholder={
              isIhc
                ? 'e.g. Morphology and immunoprofile favoring non-keratinising squamous cell carcinoma, EBV associated.'
                : 'e.g. EGFR Exon 19 Deletion DETECTED — Sensitive to EGFR Tyrosine Kinase Inhibitors.'
            }
            value={impression}
            onChange={(e) => setImpression(e.target.value)}
          />

          <Textarea
            label={isIhc ? 'Controls & Technical Validity Note' : 'Assay Controls, Limit of Detection (LoD) & Validity'}
            rows={2}
            value={controlsNote}
            onChange={(e) => setControlsNote(e.target.value)}
          />

          <Input
            label="Comment / Clinical Correlation"
            value={clinicalComment}
            onChange={(e) => setClinicalComment(e.target.value)}
          />

          {signatories.length > 0 && (
            <Combobox
              label="Quick-Fill Reporting Consultant from Lab Signatories"
              value={selectedSigId}
              onChange={(val) => {
                setSelectedSigId(val);
                const sig = signatories.find((s) => String(s.id) === val);
                if (sig) {
                  setPathologist(sig.signatoryName || sig.title);
                  setQualification(sig.qualification || '');
                  setCouncilNo(sig.councilRegNo || '');
                }
              }}
              placeholder="Select configured pathologist / molecular specialist…"
              options={signatoryOptions}
            />
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input label="Reporting Consultant" placeholder="Dr. Om Prakash Jha" value={pathologist} onChange={(e) => setPathologist(e.target.value)} />
            <Input label="Qualification" placeholder="MBBS, MD (Pathology)" value={qualification} onChange={(e) => setQualification(e.target.value)} />
            <Input label="Council Reg. No." placeholder="NMC Reg. No." value={councilNo} onChange={(e) => setCouncilNo(e.target.value)} />
          </div>

          <div className="space-y-2">
            <label className="inline-flex items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-xs font-medium text-foreground cursor-pointer hover:bg-surface-muted/40">
              <ImagePlus className="h-4 w-4 text-primary" />
              Attach {isIhc ? 'IHC Photomicrograph' : 'Amplification Curve / Gel / Electropherogram'} ({images.length} attached)
              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            </label>
            {images.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {images.map((img, i) => (
                  <div key={i} className="rounded border border-border p-1.5 text-center">
                    <img src={img.dataUri} alt={img.caption} className="h-20 w-full object-cover rounded" />
                    <div className="mt-1 truncate text-[10px] text-muted">{img.caption}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={showAmendConfirm}
        onClose={() => setShowAmendConfirm(false)}
        onConfirm={(reason) => handleSave(reason)}
        title="Amend a finalized report?"
        message="This report has already been finalized and may have been dispatched to the patient. Document why it's being changed — the previous content and this reason are recorded against the case."
        confirmLabel="Save amendment"
        tone="danger"
        reason="required"
      />

      <ConfirmDialog
        open={Boolean(finalizeTarget)}
        onClose={() => setFinalizeTarget(null)}
        onConfirm={async () => {
          if (!finalizeTarget) return;
          try {
            await pathologyOpsApi.finalizeHistopathReport(finalizeTarget.id);
            toast.success(`${isIhc ? 'IHC' : 'Molecular'} report finalized`);
            void onRefresh();
          } catch (err) {
            toast.error(err instanceof ApiError ? err.message : 'Unable to finalize report');
            throw err;
          }
        }}
        title="Finalize this report?"
        message={`This locks case ${finalizeTarget?.caseNumber ?? ''} as the released diagnosis. Further changes afterwards will require a documented amendment.`}
        confirmLabel="Finalize"
        tone="danger"
        reason="none"
      />

      {/* ON-SCREEN VIEW / PRINT PREVIEW MODAL */}
      <Modal
        open={Boolean(printReport)}
        onClose={() => setPrintReport(null)}
        title={
          printReport
            ? `${isIhc ? 'IHC Report' : 'Molecular Pathology Report'} — ${printReport.caseNumber}`
            : 'Report'
        }
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPrintReport(null)}>Close</Button>
            <Button onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print Report
            </Button>
          </>
        }
      >
        {printReport && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-lg border border-border bg-surface-muted/30 p-3 text-xs">
              <div><strong>Patient:</strong> {printReport.patientName} ({printReport.patientAgeSex || '—'})</div>
              <div><strong>Case #:</strong> {printReport.caseNumber}{printReport.accessionNumber ? ` · Ref: ${printReport.accessionNumber}` : ''}</div>
              <div><strong>Referring Physician:</strong> {printReport.referringPhysician || '—'}</div>
              <div><strong>Date of Receipt:</strong> {formatDualDate(printReport.receiptDate)}</div>
              <div><strong>{isIhc ? 'Panel:' : 'Assay:'}</strong> {printReport.panelName || '—'}</div>
              <div><strong>Date of Dispatch:</strong> {formatDualDate(printReport.dispatchDate)}</div>
              <div><strong>Specimen:</strong> {printReport.specimenType}</div>
              <div><strong>{isIhc ? 'Block ID:' : 'Sample / Block ID:'}</strong> {printReport.blockId || '—'}</div>
              {printReport.methodology && (
                <div className="col-span-2"><strong>Platform / Method:</strong> {printReport.methodology}</div>
              )}
              {printReport.clinicalHistory && (
                <div className="col-span-2"><strong>Clinical Findings:</strong> {printReport.clinicalHistory}</div>
              )}
            </div>

            <div className="rounded-lg border-2 border-primary/40 bg-primary/5 p-3">
              <div className="text-xs font-bold uppercase tracking-wide text-primary">Diagnosis / Final Impression</div>
              <p className="mt-1 font-semibold whitespace-pre-wrap">{printReport.impression}</p>
            </div>

            {printReport.microscopy && (
              <div>
                <div className="text-xs font-bold uppercase text-muted">Microscopic Examination</div>
                <p className="mt-0.5 whitespace-pre-wrap text-xs">{printReport.microscopy}</p>
              </div>
            )}

            {isIhc && printMarkersIhc.length > 0 && (
              <div className="overflow-x-auto rounded border border-border">
                <table className="w-full text-xs">
                  <thead className="bg-surface-muted/50 text-[11px] uppercase text-muted">
                    <tr>
                      <th className="px-2.5 py-1.5 text-left">Antibody / Marker</th>
                      <th className="px-2.5 py-1.5 text-left">Result</th>
                      <th className="px-2.5 py-1.5 text-left">Score / %</th>
                      <th className="px-2.5 py-1.5 text-left">Pattern</th>
                      <th className="px-2.5 py-1.5 text-left">Clone / Platform</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {printMarkersIhc.map((m, i) => (
                      <tr key={i}>
                        <td className="px-2.5 py-1.5 font-medium">{m.marker}</td>
                        <td className="px-2.5 py-1.5 font-semibold">{m.result}</td>
                        <td className="px-2.5 py-1.5">{m.score || '—'}</td>
                        <td className="px-2.5 py-1.5">{m.pattern || '—'}</td>
                        <td className="px-2.5 py-1.5 font-mono text-[11px] text-muted">
                          {[m.clone, m.platform].filter(Boolean).join(' · ') || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {!isIhc && printTargetsMol.length > 0 && (
              <div className="overflow-x-auto rounded border border-border">
                <table className="w-full text-xs">
                  <thead className="bg-surface-muted/50 text-[11px] uppercase text-muted">
                    <tr>
                      <th className="px-2.5 py-1.5 text-left">Target</th>
                      <th className="px-2.5 py-1.5 text-left">Gene</th>
                      <th className="px-2.5 py-1.5 text-left">Result</th>
                      <th className="px-2.5 py-1.5 text-left">Value / Ct</th>
                      <th className="px-2.5 py-1.5 text-left">Interpretation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {printTargetsMol.map((t, i) => (
                      <tr key={i}>
                        <td className="px-2.5 py-1.5 font-medium">{t.target}</td>
                        <td className="px-2.5 py-1.5 font-mono text-[11px]">{t.gene || '—'}</td>
                        <td className="px-2.5 py-1.5 font-semibold">{t.result}</td>
                        <td className="px-2.5 py-1.5 font-mono">
                          {[t.value, t.unit].filter(Boolean).join(' ') || '—'}
                        </td>
                        <td className="px-2.5 py-1.5 text-muted">{t.interpretation || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {printReport.specialStains && (
              <div>
                <div className="text-xs font-bold uppercase text-muted">
                  {isIhc ? 'Summary of IHC Findings' : 'Additional Molecular Notes'}
                </div>
                <p className="mt-0.5 whitespace-pre-wrap text-xs">{printReport.specialStains}</p>
              </div>
            )}

            {printReport.controlsNote && (
              <div className="rounded border border-border bg-surface-muted/20 px-3 py-2 text-xs">
                <span className="font-semibold uppercase text-muted">Controls &amp; Technical Validity: </span>
                <span>{printReport.controlsNote}</span>
              </div>
            )}

            {printReport.clinicalComment && (
              <div className="rounded border border-border bg-surface-muted/20 px-3 py-2 text-xs">
                <span className="font-semibold uppercase text-muted">Comment: </span>
                <span className="italic">{printReport.clinicalComment}</span>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* PRINTABLE A4 REPORT */}
      {printReport && (() => {
        const matchedSig = signatories.find(
          (s) =>
            (printReport.pathologistName &&
              s.signatoryName &&
              s.signatoryName.toLowerCase().includes(printReport.pathologistName.toLowerCase())) ||
            /patholog|molecular/i.test(s.title),
        );
        return (
          <PrintPortal>
            <div id="report-print" className="mx-auto max-w-3xl bg-white text-[12px] text-black">
              {!isPreprinted && <div className="h-1.5 bg-[hsl(var(--brand-600))]" aria-hidden />}
              <div className="p-4 space-y-2.5">
                <PrintLetterhead
                  variant="full"
                  preprinted={isPreprinted}
                  documentTitle={isIhc ? 'IMMUNOHISTOCHEMISTRY (IHC) REPORT' : 'MOLECULAR PATHOLOGY REPORT'}
                  documentSubtitle={`Case #: ${printReport.caseNumber}${printReport.accessionNumber ? ` · Ref: ${printReport.accessionNumber}` : ''}`}
                />

                {printReport.panelName && (
                  <div className="rounded border-l-4 border-[hsl(var(--brand-700))] bg-[hsl(var(--brand-50))]/70 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-[hsl(var(--brand-900))]">
                    {printReport.panelName}
                  </div>
                )}

                {/* Patient & Clinical Metadata + Top Barcode */}
                <section className="flex items-center justify-between gap-4 rounded-md border border-gray-300 bg-gray-50/80 p-3 text-xs">
                  <div className="grid flex-1 grid-cols-2 gap-x-6 gap-y-1.5">
                    <div>
                      <span className="inline-block w-28 font-semibold text-gray-700">Patient Name</span>
                      <span className="font-semibold">{printReport.patientName}</span>
                    </div>
                    <div>
                      <span className="inline-block w-28 font-semibold text-gray-700">{isIhc ? 'IHC Case #' : 'Molecular #'}</span>
                      <span className="font-mono font-semibold">{printReport.caseNumber}</span>
                    </div>
                    <div>
                      <span className="inline-block w-28 font-semibold text-gray-700">Age / Sex</span>
                      <span>{printReport.patientAgeSex || '—'}</span>
                    </div>
                    <div>
                      <span className="inline-block w-28 font-semibold text-gray-700">Date of Receipt</span>
                      <span>{formatDualDate(printReport.receiptDate)}</span>
                    </div>
                    <div>
                      <span className="inline-block w-28 font-semibold text-gray-700">Referring Dr.</span>
                      <span>{printReport.referringPhysician || '—'}</span>
                    </div>
                    <div>
                      <span className="inline-block w-28 font-semibold text-gray-700">Date of Dispatch</span>
                      <span>{formatDualDate(printReport.dispatchDate)}</span>
                    </div>
                    {printReport.clinicalHistory && (
                      <div className="col-span-2 border-t border-gray-200 pt-1.5 mt-0.5">
                        <span className="inline-block w-28 font-semibold text-gray-700 align-top">Clinical Findings</span>
                        <span className="inline-block max-w-[calc(100%-7.5rem)] whitespace-pre-wrap">{printReport.clinicalHistory}</span>
                      </div>
                    )}
                  </div>
                  <div className="shrink-0 border-l border-gray-300 pl-3 flex flex-col items-center justify-center">
                    <Code128Barcode
                      value={printReport.accessionNumber || printReport.caseNumber}
                      label={`Case: ${printReport.caseNumber}`}
                      height={30}
                    />
                  </div>
                </section>

                {/* Specimen / Block / Platform Strip */}
                <section className="grid grid-cols-3 gap-3 border-y-2 border-[hsl(var(--brand-700))] py-2 text-xs">
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-500">Specimen</span>
                    <span className="font-semibold text-gray-900">{printReport.specimenType}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-500">
                      {isIhc ? 'Paraffin Block / Slide Ref' : 'Sample / Block ID'}
                    </span>
                    <span className="font-semibold text-gray-900">{printReport.blockId || '—'}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-500">
                      {isIhc ? 'Fixation / Tissue' : 'Extraction / QC'}
                    </span>
                    <span className="font-semibold text-gray-900">{printReport.fixationInfo || 'Standard FFPE / Sample'}</span>
                  </div>
                </section>

                {/* Prominent Diagnosis / Final Impression */}
                <section className="break-inside-avoid rounded border border-[hsl(var(--brand-700))] border-l-4 bg-[hsl(var(--brand-50))]/60 px-3 py-2">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-[hsl(var(--brand-900))]">
                    Diagnosis / Final Impression
                  </div>
                  <p className="mt-1 text-[12.5px] font-bold leading-snug whitespace-pre-wrap text-gray-950">
                    {printReport.impression}
                  </p>
                </section>

                {printReport.microscopy && (
                  <section className="break-inside-avoid space-y-1">
                    <div className="text-xs font-bold uppercase tracking-wide text-gray-700">Microscopic Examination</div>
                    <p className="whitespace-pre-wrap leading-relaxed text-gray-900 text-xs">{printReport.microscopy}</p>
                  </section>
                )}

                {/* Structured IHC Antibody Table */}
                {isIhc && printMarkersIhc.length > 0 && (
                  <section className="break-inside-avoid space-y-1.5">
                    <div className="text-xs font-bold uppercase tracking-wide text-gray-800">
                      Results of Immunohistochemistry (IHC)
                    </div>
                    <table className="w-full border-collapse border border-gray-300 text-xs">
                      <thead>
                        <tr className="bg-gray-100 text-[11px] uppercase text-gray-700">
                          <th className="border border-gray-300 px-2.5 py-1.5 text-left">Antibody / Marker</th>
                          <th className="border border-gray-300 px-2.5 py-1.5 text-left">Result</th>
                          <th className="border border-gray-300 px-2.5 py-1.5 text-left">Score / Intensity</th>
                          <th className="border border-gray-300 px-2.5 py-1.5 text-left">Pattern</th>
                          <th className="border border-gray-300 px-2.5 py-1.5 text-left">Remarks</th>
                        </tr>
                      </thead>
                      <tbody>
                        {printMarkersIhc.map((m, idx) => (
                          <tr key={idx}>
                            <td className="border border-gray-300 px-2.5 py-1.5 font-semibold text-gray-900">{m.marker}</td>
                            <td className="border border-gray-300 px-2.5 py-1.5 font-bold text-gray-950">{m.result}</td>
                            <td className="border border-gray-300 px-2.5 py-1.5">{m.score || '—'}</td>
                            <td className="border border-gray-300 px-2.5 py-1.5">{m.pattern || '—'}</td>
                            <td className="border border-gray-300 px-2.5 py-1.5 text-gray-700">{m.remarks || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>
                )}

                {/* Structured Molecular Target Table */}
                {!isIhc && printTargetsMol.length > 0 && (
                  <section className="break-inside-avoid space-y-1.5">
                    <div className="text-xs font-bold uppercase tracking-wide text-gray-800">
                      Molecular Assay Results
                    </div>
                    <table className="w-full border-collapse border border-gray-300 text-xs">
                      <thead>
                        <tr className="bg-gray-100 text-[11px] uppercase text-gray-700">
                          <th className="border border-gray-300 px-2.5 py-1.5 text-left">Target / Assay</th>
                          <th className="border border-gray-300 px-2.5 py-1.5 text-left">Gene / Region</th>
                          <th className="border border-gray-300 px-2.5 py-1.5 text-left">Result</th>
                          <th className="border border-gray-300 px-2.5 py-1.5 text-left">Ct / Value</th>
                          <th className="border border-gray-300 px-2.5 py-1.5 text-left">Interpretation</th>
                        </tr>
                      </thead>
                      <tbody>
                        {printTargetsMol.map((t, idx) => (
                          <tr key={idx}>
                            <td className="border border-gray-300 px-2.5 py-1.5 font-semibold text-gray-900">{t.target}</td>
                            <td className="border border-gray-300 px-2.5 py-1.5 font-mono text-[11px]">{t.gene || '—'}</td>
                            <td className="border border-gray-300 px-2.5 py-1.5 font-bold text-gray-950">{t.result}</td>
                            <td className="border border-gray-300 px-2.5 py-1.5 font-mono">
                              {[t.value, t.unit].filter(Boolean).join(' ') || '—'}
                            </td>
                            <td className="border border-gray-300 px-2.5 py-1.5 text-gray-700">{t.interpretation || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>
                )}

                {printReport.specialStains && (
                  <section className="break-inside-avoid space-y-1">
                    <div className="text-xs font-bold uppercase tracking-wide text-gray-700">
                      {isIhc ? 'Summary of IHC Findings' : 'Molecular Findings & Clinical Significance'}
                    </div>
                    <p className="whitespace-pre-wrap leading-relaxed text-gray-900 text-xs">{printReport.specialStains}</p>
                  </section>
                )}

                {printReport.clinicalComment && (
                  <section className="break-inside-avoid space-y-1">
                    <div className="text-xs font-bold uppercase tracking-wide text-gray-700">Comments</div>
                    <p className="italic text-gray-800 whitespace-pre-wrap text-xs">{printReport.clinicalComment}</p>
                  </section>
                )}

                {/* Technical Details, Controls & Antibody Clones (matches reference report Page 2) */}
                {(printReport.methodology || printReport.controlsNote || (isIhc && printMarkersIhc.some((m) => m.clone || m.platform))) && (
                  <section className="break-inside-avoid rounded border border-gray-300 bg-gray-50/60 p-3 space-y-2 text-[11px]">
                    <div className="font-bold uppercase tracking-wide text-gray-800">
                      {isIhc ? 'Detection System, Controls & Antibody Clones' : 'Methodology, Assay Controls & Quality Validity'}
                    </div>
                    {printReport.methodology && (
                      <div>
                        <strong className="text-gray-700">Platform / Detection System: </strong>
                        <span>{printReport.methodology}</span>
                      </div>
                    )}
                    {printReport.controlsNote && (
                      <div className="whitespace-pre-wrap text-gray-800">{printReport.controlsNote}</div>
                    )}
                    {isIhc && printMarkersIhc.some((m) => m.clone || m.platform) && (
                      <div className="pt-1 border-t border-gray-200">
                        <div className="font-semibold text-gray-700 mb-1">Antibody Clones Used:</div>
                        <div className="grid grid-cols-2 gap-x-6 gap-y-0.5 text-[10.5px] text-gray-800">
                          {printMarkersIhc
                            .filter((m) => m.clone || m.platform)
                            .map((m, idx) => (
                              <div key={idx}>
                                • <strong>{m.marker}</strong>: Clone &ldquo;{m.clone || '—'}&rdquo;{m.platform ? ` (${m.platform} platform)` : ''}
                              </div>
                            ))}
                        </div>
                      </div>
                    )}
                  </section>
                )}

                {printImages.length > 0 && (
                  <section className="break-inside-avoid pt-1">
                    <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-gray-600">
                      {isIhc ? 'IHC Photomicrographs' : 'Amplification Curves / Electropherograms'}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      {printImages.map((img, i) => (
                        <figure key={i} className="rounded border border-gray-300 p-2">
                          <img src={img.dataUri} alt={img.caption} className="max-h-52 w-full object-contain" />
                          <figcaption className="mt-1 text-center text-[11px] text-gray-600">{img.caption}</figcaption>
                        </figure>
                      ))}
                    </div>
                  </section>
                )}

                {/* Consultant Signature + QR Block */}
                <footer className="break-inside-avoid pt-3 space-y-2.5">
                  <div className="flex items-end justify-between gap-4">
                    {printReport.verificationToken && (
                      <CompactQrCode
                        value={`${typeof window !== 'undefined' ? window.location.origin : 'https://limssoftwarenepal.com'}/verify-case/${encodeURIComponent(printReport.verificationToken)}`}
                        caption="Scan to Verify"
                        size={52}
                      />
                    )}
                    <div className="min-w-[210px] text-center text-xs">
                      <div className="flex h-8 items-end justify-center border-b border-gray-500 pb-0.5">
                        {matchedSig?.signatureDataUri && (
                          <img
                            src={matchedSig.signatureDataUri}
                            alt="Consultant Signature"
                            className="max-h-9 max-w-full object-contain"
                          />
                        )}
                      </div>
                      <div className="mt-1 font-bold text-gray-900">
                        {signatoryName(printReport.pathologistName || matchedSig?.signatoryName, matchedSig?.title)
                          ?? 'Consultant Pathologist'}
                      </div>
                      {(printReport.pathologistQualification || matchedSig?.qualification) && (
                        <div className="text-[11px] text-gray-700">
                          {printReport.pathologistQualification || matchedSig?.qualification}
                        </div>
                      )}
                      {(printReport.pathologistCouncilNo || matchedSig?.councilRegNo) && (
                        <div className="text-[10.5px] font-mono text-gray-600">
                          {councilRegistration(printReport.pathologistCouncilNo || matchedSig?.councilRegNo)}
                        </div>
                      )}
                      <div className="text-[10.5px] uppercase tracking-wide text-gray-500">
                        {signatoryRole(matchedSig?.title,
                          isIhc ? 'Consultant Histopathologist' : 'Consultant Molecular Pathologist')}
                      </div>
                    </div>
                  </div>

                  <div className="rounded border border-gray-300 bg-gray-50 px-3 py-2 text-[10px] leading-snug text-gray-600">
                    <strong className="text-gray-800">Clinical Note:</strong>{' '}
                    {isIhc
                      ? 'Immunohistochemistry results depend on tissue fixation, antigen retrieval, and sampling adequacy of the submitted paraffin block. Findings should always be interpreted in conjunction with H&E morphology, clinical history, radiological imaging, and other laboratory data prior to therapeutic decisions.'
                      : 'Molecular diagnostic results reflect the nucleic acid extracted from the submitted specimen above the stated limit of detection (LoD). A "Not Detected" result does not completely exclude low-level targets or mutations outside the assay panel. Correlate with clinical, radiological, and pathological findings before therapeutic intervention.'}
                  </div>
                </footer>
              </div>
            </div>
          </PrintPortal>
        );
      })()}
    </>
  );
}
