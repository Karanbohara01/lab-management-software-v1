import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Baby,
  BedDouble,
  CheckCircle2,
  CreditCard,
  FlaskConical,
  HeartHandshake,
  Pill,
  Plus,
  Printer,
  ScanLine,
  Snowflake,
  TestTube2,
  Trash2,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';
import { useToast } from '@/components/ui/toast';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { SignaturePad } from '@/components/ui/SignaturePad';
import { PatientPicker } from '@/features/patients/PatientPicker';
import type { PatientListItem } from '@/features/patients/types';
import { doctorsApi } from '@/features/doctors/api';
import { ivfApi } from './api';
import {
  CryoTankVisualMap,
  FolliculometryGrowthChart,
  GardnerBlastocystPicker,
} from './IvfInfographics';
import type {
  IvfAndrology,
  IvfCouple,
  IvfCryoStraw,
  IvfCycle,
  IvfEmbryo,
  IvfStats,
  IvfStimulationDay,
} from './types';

type IvfTab = 'couples' | 'stimulation' | 'embryology' | 'andrology' | 'cryo' | 'consents';

const IVF_NAV: Array<{ id: IvfTab; to: string; label: string }> = [
  { id: 'couples', to: '/app/ivf', label: 'Couples & Cycles' },
  { id: 'stimulation', to: '/app/ivf/stimulation', label: 'Stimulation Chart' },
  { id: 'embryology', to: '/app/ivf/embryology', label: 'Embryology Lab' },
  { id: 'andrology', to: '/app/ivf/andrology', label: 'Andrology & Prep' },
  { id: 'cryo', to: '/app/ivf/cryo', label: 'Cryo Tank (LN₂)' },
  { id: 'consents', to: '/app/ivf/consents', label: 'Dual Consents' },
];

function tabFromPath(pathname: string): IvfTab {
  if (pathname.startsWith('/app/ivf/stimulation')) return 'stimulation';
  if (pathname.startsWith('/app/ivf/embryology')) return 'embryology';
  if (pathname.startsWith('/app/ivf/andrology')) return 'andrology';
  if (pathname.startsWith('/app/ivf/cryo')) return 'cryo';
  if (pathname.startsWith('/app/ivf/consents')) return 'consents';
  return 'couples';
}

function outcomeBadgeClass(outcome: string): string {
  switch (outcome) {
    case 'CLINICAL_PREGNANCY':
    case 'LIVE_BIRTH':
      return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
    case 'BIOCHEMICAL':
    case 'FREEZE_ALL':
      return 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300';
    case 'NEGATIVE':
    case 'CANCELLED':
      return 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300';
    default:
      return 'border-border bg-surface-muted text-muted-foreground';
  }
}

export function IvfWorkspacePage() {
  const t = useT();
  const toast = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const activeTab = tabFromPath(location.pathname);

  const [stats, setStats] = useState<IvfStats | null>(null);
  const [couples, setCouples] = useState<IvfCouple[]>([]);
  const [cycles, setCycles] = useState<IvfCycle[]>([]);
  const [andrologyList, setAndrologyList] = useState<IvfAndrology[]>([]);
  const [cryoList, setCryoList] = useState<IvfCryoStraw[]>([]);
  const [doctorNames, setDoctorNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Quick Payment Modal (posts to GL 4090)
  const [payCycle, setPayCycle] = useState<IvfCycle | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('CASH');

  // Selected entities across tabs
  const [selectedCycleId, setSelectedCycleId] = useState<number | null>(null);
  const [stimDays, setStimDays] = useState<IvfStimulationDay[]>([]);
  const [embryos, setEmbryos] = useState<IvfEmbryo[]>([]);
  const [selectedCanister, setSelectedCanister] = useState<string | null>(null);
  const [consentCoupleId, setConsentCoupleId] = useState<number | null>(null);

  // Modals
  const [coupleModalOpen, setCoupleModalOpen] = useState(false);
  const [cycleModalOpen, setCycleModalOpen] = useState(false);
  const [editCycle, setEditCycle] = useState<IvfCycle | null>(null);
  const [cryoModalOpen, setCryoModalOpen] = useState(false);

  // Forms
  const [coupleForm, setCoupleForm] = useState({
    femalePatientId: undefined as number | undefined,
    femaleName: '',
    femaleMrn: '',
    femaleAge: '',
    femalePhone: '',
    femaleAmh: '',
    femaleAfc: '',
    malePatientId: undefined as number | undefined,
    maleName: '',
    maleMrn: '',
    maleAge: '',
    malePhone: '',
    infertilityType: 'PRIMARY',
    durationYears: '',
    primaryFactor: 'UNEXPLAINED',
    assignedSpecialist: '',
    notes: '',
  });

  const [cycleForm, setCycleForm] = useState({
    coupleId: '',
    cycleType: 'IVF_ICSI',
    protocolType: 'ANTAGONIST',
    lmpDate: '',
    startDate: new Date().toISOString().slice(0, 10),
    packageAmount: '250000',
    paidAmount: '50000',
    notes: '',
  });

  const [stimForm, setStimForm] = useState({
    stimDay: '1',
    monitorDate: new Date().toISOString().slice(0, 10),
    rightOvaryFollicles: '',
    leftOvaryFollicles: '',
    leadFollicleMm: '',
    endometriumMm: '',
    endometriumPattern: 'TRILAMINAR',
    estradiolE2: '',
    lhLevel: '',
    progesteroneP4: '',
    medicationDose: '',
    notes: '',
  });

  const [embryoForm, setEmbryoForm] = useState({
    embryoCode: '',
    fertilizationMethod: 'ICSI',
    day0Maturity: 'MII',
    day1Pn: '2PN',
    day3Cells: '8-cell G1',
    day5Grade: '4AA',
    disposition: 'CULTURING',
    embryologistName: '',
    notes: '',
  });

  const [androForm, setAndroForm] = useState({
    coupleId: '',
    sampleDate: new Date().toISOString().slice(0, 10),
    abstinenceDays: '3',
    volumeMl: '',
    concentrationMillionMl: '',
    totalMotilityPct: '',
    progressiveMotilityPct: '',
    normalMorphologyPct: '',
    prepMethod: 'DENSITY_GRADIENT',
    postWashConcentration: '',
    postWashMotilityPct: '',
    postWashVolumeMl: '0.5',
    andrologistName: '',
    impression: '',
  });

  const [cryoForm, setCryoForm] = useState({
    coupleId: '',
    cycleId: '',
    specimenType: 'EMBRYO',
    tankCode: 'TANK-A',
    canisterNo: 'C1',
    caneCode: 'A1',
    gobletColor: 'BLUE',
    gradeSummary: '',
    freezeDate: new Date().toISOString().slice(0, 10),
    annualFeeNpr: '15000',
    notes: '',
  });

  // Consent state
  const [femaleSig, setFemaleSig] = useState<string | null>(null);
  const [maleSig, setMaleSig] = useState<string | null>(null);
  const [witnessName, setWitnessName] = useState('');
  const [savingConsent, setSavingConsent] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [st, cpl, cyc, andro, cry, docs] = await Promise.all([
        ivfApi.stats().catch(() => null),
        ivfApi.couples.list(search).catch(() => []),
        ivfApi.cycles.list().catch(() => []),
        ivfApi.andrology.list().catch(() => []),
        ivfApi.cryo.list().catch(() => []),
        doctorsApi.list({ page: 0, size: 100 }).catch(() => ({ content: [] })),
      ]);
      setStats(st);
      setCouples(cpl);
      setCycles(cyc);
      setAndrologyList(andro);
      setCryoList(cry);
      setDoctorNames((docs.content || []).map((d) => d.fullName).filter(Boolean));
      if (!selectedCycleId && cyc.length > 0 && cyc[0]) {
        setSelectedCycleId(cyc[0].id);
      }
      if (!consentCoupleId && cpl.length > 0 && cpl[0]) {
        setConsentCoupleId(cpl[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [search, selectedCycleId, consentCoupleId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const loadCycleDetails = useCallback(async (cycleId: number | null) => {
    if (!cycleId) {
      setStimDays([]);
      setEmbryos([]);
      return;
    }
    const [days, embs] = await Promise.all([
      ivfApi.stimulation.list(cycleId).catch(() => []),
      ivfApi.embryos.list(cycleId).catch(() => []),
    ]);
    setStimDays(days);
    setEmbryos(embs);
    setStimForm((prev) => ({ ...prev, stimDay: String(days.length > 0 ? Math.max(...days.map((d) => d.stimDay)) + 1 : 1) }));
  }, []);

  useEffect(() => {
    void loadCycleDetails(selectedCycleId);
  }, [selectedCycleId, loadCycleDetails]);

  const selectedCycle = useMemo(
    () => cycles.find((c) => c.id === selectedCycleId) ?? null,
    [cycles, selectedCycleId],
  );

  const selectedCycleCouple = useMemo(
    () => (selectedCycle ? couples.find((c) => c.id === selectedCycle.coupleId) ?? null : null),
    [selectedCycle, couples],
  );

  const handleCollectCyclePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payCycle || !payAmount || Number(payAmount) <= 0) return;
    try {
      await ivfApi.cycles.recordPayment(payCycle.id, Number(payAmount), payMethod);
      toast.success(t('Payment recorded and posted to Accounting GL (4090 IVF Revenue)'));
      setPayCycle(null);
      setPayAmount('');
      void loadAll();
    } catch {
      toast.error(t('Failed to record payment'));
    }
  };

  const consentCouple = useMemo(
    () => couples.find((c) => c.id === consentCoupleId) ?? null,
    [couples, consentCoupleId],
  );

  useEffect(() => {
    if (consentCouple) {
      setWitnessName(consentCouple.witnessName || '');
    }
  }, [consentCouple]);

  const filteredCryo = useMemo(() => {
    if (!selectedCanister) return cryoList;
    const [tank, can] = selectedCanister.split(':');
    return cryoList.filter((s) => s.tankCode === tank && s.canisterNo.toUpperCase() === can);
  }, [cryoList, selectedCanister]);

  // Handlers
  const applyFemalePatient = (p: PatientListItem) => {
    setCoupleForm((prev) => ({
      ...prev,
      femalePatientId: p.id,
      femaleName: p.fullName,
      femaleMrn: p.mrn || '',
      femaleAge: p.ageYears != null ? String(p.ageYears) : prev.femaleAge,
      femalePhone: p.phone || '',
    }));
  };

  const applyMalePatient = (p: PatientListItem) => {
    setCoupleForm((prev) => ({
      ...prev,
      malePatientId: p.id,
      maleName: p.fullName,
      maleMrn: p.mrn || '',
      maleAge: p.ageYears != null ? String(p.ageYears) : prev.maleAge,
      malePhone: p.phone || '',
    }));
  };

  const handleCreateCouple = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coupleForm.femaleName.trim()) {
      toast.error(t('Female partner name is required'));
      return;
    }
    try {
      await ivfApi.couples.create({
        femalePatientId: coupleForm.femalePatientId,
        femaleName: coupleForm.femaleName.trim(),
        femaleMrn: coupleForm.femaleMrn || undefined,
        femaleAge: coupleForm.femaleAge ? Number(coupleForm.femaleAge) : undefined,
        femalePhone: coupleForm.femalePhone || undefined,
        femaleAmh: coupleForm.femaleAmh ? Number(coupleForm.femaleAmh) : undefined,
        femaleAfc: coupleForm.femaleAfc ? Number(coupleForm.femaleAfc) : undefined,
        malePatientId: coupleForm.malePatientId,
        maleName: coupleForm.maleName || undefined,
        maleMrn: coupleForm.maleMrn || undefined,
        maleAge: coupleForm.maleAge ? Number(coupleForm.maleAge) : undefined,
        malePhone: coupleForm.malePhone || undefined,
        infertilityType: coupleForm.infertilityType,
        durationYears: coupleForm.durationYears ? Number(coupleForm.durationYears) : undefined,
        primaryFactor: coupleForm.primaryFactor,
        assignedSpecialist: coupleForm.assignedSpecialist || undefined,
        notes: coupleForm.notes || undefined,
      });
      toast.success(t('IVF Couple case file registered'));
      setCoupleModalOpen(false);
      setCoupleForm({
        femalePatientId: undefined,
        femaleName: '',
        femaleMrn: '',
        femaleAge: '',
        femalePhone: '',
        femaleAmh: '',
        femaleAfc: '',
        malePatientId: undefined,
        maleName: '',
        maleMrn: '',
        maleAge: '',
        malePhone: '',
        infertilityType: 'PRIMARY',
        durationYears: '',
        primaryFactor: 'UNEXPLAINED',
        assignedSpecialist: '',
        notes: '',
      });
      void loadAll();
    } catch {
      toast.error(t('Failed to register couple'));
    }
  };

  const handleCreateCycle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cycleForm.coupleId) {
      toast.error(t('Select a registered couple first'));
      return;
    }
    try {
      const created = await ivfApi.cycles.create({
        coupleId: Number(cycleForm.coupleId),
        cycleType: cycleForm.cycleType,
        protocolType: cycleForm.protocolType,
        lmpDate: cycleForm.lmpDate || undefined,
        startDate: cycleForm.startDate,
        packageAmount: cycleForm.packageAmount ? Number(cycleForm.packageAmount) : 0,
        paidAmount: cycleForm.paidAmount ? Number(cycleForm.paidAmount) : 0,
        notes: cycleForm.notes || undefined,
      });
      toast.success(t('Cycle started'));
      setCycleModalOpen(false);
      setSelectedCycleId(created.id);
      void loadAll();
    } catch {
      toast.error(t('Failed to start cycle'));
    }
  };

  const handleUpdateCycle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editCycle) return;
    try {
      await ivfApi.cycles.update(editCycle.id, {
        status: editCycle.status,
        outcome: editCycle.outcome,
        triggerDate: editCycle.triggerDate || undefined,
        triggerDrug: editCycle.triggerDrug || undefined,
        opuDate: editCycle.opuDate || undefined,
        etDate: editCycle.etDate || undefined,
        betaHcgDate: editCycle.betaHcgDate || undefined,
        betaHcgValue: editCycle.betaHcgValue ?? undefined,
        oocytesRetrieved: editCycle.oocytesRetrieved,
        miiCount: editCycle.miiCount,
        miCount: editCycle.miCount,
        gvCount: editCycle.gvCount,
        fertilized2pn: editCycle.fertilized2pn,
        embryosTransferred: editCycle.embryosTransferred,
        embryosFrozen: editCycle.embryosFrozen,
        paidAmount: editCycle.paidAmount,
        notes: editCycle.notes || undefined,
      });
      toast.success(t('Cycle milestones & outcome updated'));
      setEditCycle(null);
      void loadAll();
    } catch {
      toast.error(t('Failed to update cycle'));
    }
  };

  const handleAddStimDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCycleId) return;
    try {
      await ivfApi.stimulation.add({
        cycleId: selectedCycleId,
        stimDay: Number(stimForm.stimDay) || 1,
        monitorDate: stimForm.monitorDate,
        rightOvaryFollicles: stimForm.rightOvaryFollicles || undefined,
        leftOvaryFollicles: stimForm.leftOvaryFollicles || undefined,
        leadFollicleMm: stimForm.leadFollicleMm ? Number(stimForm.leadFollicleMm) : undefined,
        endometriumMm: stimForm.endometriumMm ? Number(stimForm.endometriumMm) : undefined,
        endometriumPattern: stimForm.endometriumPattern,
        estradiolE2: stimForm.estradiolE2 ? Number(stimForm.estradiolE2) : undefined,
        lhLevel: stimForm.lhLevel ? Number(stimForm.lhLevel) : undefined,
        progesteroneP4: stimForm.progesteroneP4 ? Number(stimForm.progesteroneP4) : undefined,
        medicationDose: stimForm.medicationDose || undefined,
        notes: stimForm.notes || undefined,
      });
      toast.success(t('Stimulation monitoring day logged'));
      setStimForm((prev) => ({
        ...prev,
        rightOvaryFollicles: '',
        leftOvaryFollicles: '',
        leadFollicleMm: '',
        endometriumMm: '',
        estradiolE2: '',
        lhLevel: '',
        progesteroneP4: '',
        notes: '',
      }));
      void loadCycleDetails(selectedCycleId);
    } catch {
      toast.error(t('Failed to add stimulation day'));
    }
  };

  const handleAddEmbryo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCycle) return;
    try {
      await ivfApi.embryos.save({
        cycleId: selectedCycle.id,
        coupleId: selectedCycle.coupleId,
        embryoCode: embryoForm.embryoCode || undefined,
        fertilizationMethod: embryoForm.fertilizationMethod,
        day0Maturity: embryoForm.day0Maturity,
        day1Pn: embryoForm.day1Pn,
        day3Cells: embryoForm.day3Cells || undefined,
        day5Grade: embryoForm.day5Grade || undefined,
        disposition: embryoForm.disposition,
        embryologistName: embryoForm.embryologistName || undefined,
        notes: embryoForm.notes || undefined,
      });
      toast.success(t('Embryo logged to cohort'));
      setEmbryoForm((prev) => ({ ...prev, embryoCode: '', notes: '' }));
      void loadCycleDetails(selectedCycle.id);
    } catch {
      toast.error(t('Failed to save embryo'));
    }
  };

  const handleFreezeEmbryoToCryo = async (emb: IvfEmbryo) => {
    try {
      await ivfApi.embryos.update(emb.id, { disposition: 'FROZEN' });
      await ivfApi.cryo.create({
        coupleId: emb.coupleId,
        cycleId: emb.cycleId,
        specimenType: 'EMBRYO',
        tankCode: 'TANK-A',
        canisterNo: 'C1',
        caneCode: 'A1',
        gobletColor: 'BLUE',
        gradeSummary: `${emb.embryoCode} · ${emb.fertilizationMethod} · Day-5 ${emb.day5Grade || emb.day3Cells || 'Cultured'}`,
      });
      toast.success(t('Embryo vitrified & stored in LN₂ TANK-A / C1'));
      void loadCycleDetails(emb.cycleId);
      void loadAll();
    } catch {
      toast.error(t('Failed to freeze embryo'));
    }
  };

  const handleAddAndrology = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!androForm.coupleId) {
      toast.error(t('Select a couple first'));
      return;
    }
    try {
      await ivfApi.andrology.create({
        coupleId: Number(androForm.coupleId),
        sampleDate: androForm.sampleDate,
        abstinenceDays: androForm.abstinenceDays ? Number(androForm.abstinenceDays) : undefined,
        volumeMl: androForm.volumeMl ? Number(androForm.volumeMl) : undefined,
        concentrationMillionMl: androForm.concentrationMillionMl ? Number(androForm.concentrationMillionMl) : undefined,
        totalMotilityPct: androForm.totalMotilityPct ? Number(androForm.totalMotilityPct) : undefined,
        progressiveMotilityPct: androForm.progressiveMotilityPct ? Number(androForm.progressiveMotilityPct) : undefined,
        normalMorphologyPct: androForm.normalMorphologyPct ? Number(androForm.normalMorphologyPct) : undefined,
        prepMethod: androForm.prepMethod,
        postWashConcentration: androForm.postWashConcentration ? Number(androForm.postWashConcentration) : undefined,
        postWashMotilityPct: androForm.postWashMotilityPct ? Number(androForm.postWashMotilityPct) : undefined,
        postWashVolumeMl: androForm.postWashVolumeMl ? Number(androForm.postWashVolumeMl) : undefined,
        andrologistName: androForm.andrologistName || undefined,
        impression: androForm.impression || undefined,
      });
      toast.success(t('Andrology & sperm prep record saved'));
      setAndroForm((prev) => ({
        ...prev,
        volumeMl: '',
        concentrationMillionMl: '',
        totalMotilityPct: '',
        progressiveMotilityPct: '',
        normalMorphologyPct: '',
        postWashConcentration: '',
        postWashMotilityPct: '',
        impression: '',
      }));
      void loadAll();
    } catch {
      toast.error(t('Failed to save andrology record'));
    }
  };

  const handleCreateCryo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cryoForm.coupleId) {
      toast.error(t('Select a couple first'));
      return;
    }
    try {
      await ivfApi.cryo.create({
        coupleId: Number(cryoForm.coupleId),
        cycleId: cryoForm.cycleId ? Number(cryoForm.cycleId) : undefined,
        specimenType: cryoForm.specimenType,
        tankCode: cryoForm.tankCode,
        canisterNo: cryoForm.canisterNo,
        caneCode: cryoForm.caneCode,
        gobletColor: cryoForm.gobletColor,
        gradeSummary: cryoForm.gradeSummary || undefined,
        freezeDate: cryoForm.freezeDate,
        annualFeeNpr: cryoForm.annualFeeNpr ? Number(cryoForm.annualFeeNpr) : 15000,
        notes: cryoForm.notes || undefined,
      });
      toast.success(t('Cryo straw stored in LN₂ tank'));
      setCryoModalOpen(false);
      void loadAll();
    } catch {
      toast.error(t('Failed to store cryo straw'));
    }
  };

  const handleRenewCryo = async (straw: IvfCryoStraw) => {
    const base = straw.expiryDate ? new Date(straw.expiryDate) : new Date();
    base.setFullYear(base.getFullYear() + 1);
    const nextDate = base.toISOString().slice(0, 10);
    try {
      await ivfApi.cryo.updateStatus(straw.id, { status: 'STORED', nextExpiryDate: nextDate });
      toast.success(t('Cryo storage renewed for +1 year'));
      void loadAll();
    } catch {
      toast.error(t('Failed to renew cryo storage'));
    }
  };

  const handleSaveConsent = async () => {
    if (!consentCouple) return;
    setSavingConsent(true);
    try {
      await ivfApi.couples.saveConsent(consentCouple.id, {
        femaleConsentSig: femaleSig || consentCouple.femaleConsentSig || undefined,
        maleConsentSig: maleSig || consentCouple.maleConsentSig || undefined,
        witnessName: witnessName || undefined,
      });
      toast.success(t('Dual-partner IVF consent recorded'));
      void loadAll();
    } catch {
      toast.error(t('Failed to save consent'));
    } finally {
      setSavingConsent(false);
    }
  };

  const printConsentCertificate = () => {
    if (!consentCouple) return;
    const w = window.open('', '_blank', 'width=850,height=920');
    if (!w) return;
    const fSig = femaleSig || consentCouple.femaleConsentSig || '';
    const mSig = maleSig || consentCouple.maleConsentSig || '';
    w.document.write(
      `<!doctype html><html><head><meta charset="utf-8"><title>IVF Dual-Partner Informed Consent — ${consentCouple.coupleCode}</title>` +
        `<style>body{font-family:system-ui,-apple-system,sans-serif;color:#0f172a;background:#fff;margin:28px;line-height:1.5;font-size:12px;}h1{font-size:18px;margin:0 0 4px;}table{width:100%;border-collapse:collapse;margin:14px 0;}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;}.sigs{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:24px;}.sig-box{border:1px solid #cbd5e1;border-radius:8px;padding:12px;min-height:110px;}.sig-box img{max-height:74px;display:block;margin-bottom:6px;}@media print{body{margin:16mm;}}</style></head><body>` +
        `<h1>IVF / ART Dual-Partner Informed Consent Certificate</h1>` +
        `<p style="color:#475569;margin:0 0 14px;">Couple ID: <strong>${consentCouple.coupleCode}</strong> &nbsp;·&nbsp; Specialist: <strong>${consentCouple.assignedSpecialist || 'Fertility Specialist'}</strong></p>` +
        `<table><tr><th>Female Partner</th><td>${consentCouple.femaleName} (${consentCouple.femaleAge ?? '—'}Y)</td><th>Male Partner</th><td>${consentCouple.maleName || '—'} (${consentCouple.maleAge ?? '—'}Y)</td></tr>` +
        `<tr><th>Infertility Type</th><td>${consentCouple.infertilityType} (${consentCouple.durationYears ?? '—'} yrs)</td><th>Primary Factor</th><td>${consentCouple.primaryFactor}</td></tr></table>` +
        `<p>We, the undersigned partners, hereby provide voluntary informed consent for Assisted Reproductive Technology (ART / IUI / IVF / ICSI / Oocyte Pick-Up / Embryo Transfer / Cryopreservation). The procedures, success probabilities, risks (including OHSS and multiple gestation), and cryo-storage terms have been explained clearly in a language we understand.</p>` +
        `<div class="sigs">` +
        `<div class="sig-box">${fSig ? `<img src="${fSig}" alt="Female signature" />` : '<div style="height:74px;"></div>'}<strong>Female Partner:</strong> ${consentCouple.femaleName}</div>` +
        `<div class="sig-box">${mSig ? `<img src="${mSig}" alt="Male signature" />` : '<div style="height:74px;"></div>'}<strong>Male Partner:</strong> ${consentCouple.maleName || '—'}</div>` +
        `</div>` +
        `<p style="margin-top:18px;"><strong>Witness / Counselor:</strong> ${witnessName || consentCouple.witnessName || '—'} &nbsp;·&nbsp; <strong>Signed At:</strong> ${consentCouple.consentSignedAt ? new Date(consentCouple.consentSignedAt).toLocaleString() : new Date().toLocaleString()}</p>` +
        `</body></html>`,
    );
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 250);
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Clean Flat Enterprise Header + Underline Tab Bar */}
      <div className="bg-surface border-b border-border" data-print-hide>
        <div className="px-4 lg:px-6 pt-4 pb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg font-semibold text-foreground tracking-tight">
              {t('IVF & Fertility Center')}
            </h1>
            <p className="text-xs text-muted mt-0.5">
              {t('Couple case files, ovarian stimulation charts, embryology grading, WHO andrology, LN₂ cryo tank & dual consents')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setCoupleModalOpen(true)}>
              <Users className="h-3.5 w-3.5" aria-hidden />
              {t('Register Couple')}
            </Button>
            <Button variant="primary" size="sm" onClick={() => setCycleModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" aria-hidden />
              {t('Start Cycle')}
            </Button>
          </div>
        </div>

        <nav
          aria-label={t('IVF sections')}
          className="flex items-center gap-1 px-4 lg:px-6 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
        >
          {IVF_NAV.map((item) => {
            const active = activeTab === item.id;
            return (
              <Link
                key={item.id}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex shrink-0 items-center gap-2 whitespace-nowrap px-3.5 py-2.5 text-xs font-medium transition-colors border-b-2 -mb-px',
                  active
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted hover:text-foreground hover:border-border',
                )}
              >
                {t(item.label)}
              </Link>
            );
          })}
        </nav>
      </div>

      <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto space-y-5">
        {/* Flat KPI Row */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <div className="p-4 rounded-xl bg-surface border border-border flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-muted">{t('Registered Couples')}</div>
              <div className="mt-1.5 text-2xl font-semibold text-foreground tabular-nums">
                {stats?.totalCouples ?? couples.length}
              </div>
            </div>
            <Users className="h-4 w-4 text-muted/70 mt-0.5" />
          </div>
          <div className="p-4 rounded-xl bg-surface border border-border flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-muted">{t('Active Cycles')}</div>
              <div className="mt-1.5 text-2xl font-semibold text-foreground tabular-nums">
                {stats?.activeCycles ?? 0}
              </div>
            </div>
            <Activity className="h-4 w-4 text-muted/70 mt-0.5" />
          </div>
          <div className="p-4 rounded-xl bg-surface border border-border flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-muted">{t('Clinical Preg. Rate')}</div>
              <div className="mt-1.5 text-2xl font-semibold text-foreground tabular-nums">
                {stats ? `${stats.clinicalPregnancyRatePct}%` : '0%'}
              </div>
            </div>
            <Baby className="h-4 w-4 text-muted/70 mt-0.5" />
          </div>
          <div className="p-4 rounded-xl bg-surface border border-border flex items-start justify-between">
            <div>
              <div className="text-xs font-medium text-muted">{t('Stored Cryo Straws')}</div>
              <div className="mt-1.5 text-2xl font-semibold text-foreground tabular-nums">
                {stats?.storedCryoStraws ?? 0}
              </div>
            </div>
            <Snowflake className="h-4 w-4 text-muted/70 mt-0.5" />
          </div>
          <div className="p-4 rounded-xl bg-surface border border-border flex items-start justify-between col-span-2 md:col-span-1">
            <div>
              <div className="text-xs font-medium text-muted">{t('Expiring Cryo (30d)')}</div>
              <div className="mt-1.5 text-2xl font-semibold text-foreground tabular-nums">
                {stats?.expiringCryoIn30Days ?? 0}
              </div>
            </div>
            <FlaskConical className="h-4 w-4 text-muted/70 mt-0.5" />
          </div>
        </div>

        {/* Connected Clinical Cross-Module Action Strip (Lab, USG, Pharmacy, IPD, Billing Counter) */}
        {selectedCycle && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-xs">
            <div className="text-muted">
              Active Cycle: <strong className="text-foreground font-mono">{selectedCycle.cycleNumber}</strong> ·{' '}
              <strong className="text-foreground">{selectedCycle.coupleLabel}</strong>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  navigate(
                    selectedCycleCouple?.femalePatientId
                      ? `/app/orders/new?patientId=${selectedCycleCouple.femalePatientId}`
                      : '/app/orders/new',
                  )
                }
              >
                <FlaskConical className="h-3.5 w-3.5" /> {t('Hormone Lab')}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  navigate(
                    selectedCycleCouple?.femalePatientId
                      ? `/app/radiology?patientId=${selectedCycleCouple.femalePatientId}`
                      : '/app/radiology',
                  )
                }
              >
                <ScanLine className="h-3.5 w-3.5" /> {t('Follicular USG')}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  navigate(
                    selectedCycleCouple?.femalePatientId
                      ? `/app/pharmacy/pos?patientId=${selectedCycleCouple.femalePatientId}`
                      : '/app/pharmacy/pos',
                  )
                }
              >
                <Pill className="h-3.5 w-3.5" /> {t('IVF Rx / Pharmacy')}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => navigate('/app/ipd/admissions')}>
                <BedDouble className="h-3.5 w-3.5" /> {t('Daycare IPD (OPU/ET)')}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => navigate('/app/billing-counter')}>
                <CreditCard className="h-3.5 w-3.5" /> {t('Billing Counter')}
              </Button>
            </div>
          </div>
        )}

        {/* TAB 1: COUPLES & CYCLES */}
        {activeTab === 'couples' && (
          <div className="space-y-5">
            <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-foreground">
                  {t('Active Fertility Cycles')} ({cycles.length})
                </h2>
                <Button size="sm" variant="primary" onClick={() => setCycleModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> {t('New Cycle')}
                </Button>
              </div>
              {cycles.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted">
                  {loading ? t('Loading cycles...') : t('No IVF/IUI/FET cycles started yet. Register a couple and start a cycle.')}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border text-[11px] text-muted">
                        <th className="py-2 pr-3 font-medium">{t('Cycle #')}</th>
                        <th className="py-2 pr-3 font-medium">{t('Couple')}</th>
                        <th className="py-2 pr-3 font-medium">{t('Type / Protocol')}</th>
                        <th className="py-2 pr-3 font-medium">{t('OPU / 2PN / Frozen')}</th>
                        <th className="py-2 pr-3 font-medium">{t('Outcome')}</th>
                        <th className="py-2 pr-3 font-medium text-right">{t('Package / Paid')}</th>
                        <th className="py-2 text-right font-medium">{t('Actions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {cycles.map((cy) => (
                        <tr key={cy.id} className="hover:bg-surface-muted/30">
                          <td className="py-2.5 pr-3 font-mono font-semibold text-foreground">{cy.cycleNumber}</td>
                          <td className="py-2.5 pr-3">
                            <div className="font-medium text-foreground">{cy.coupleLabel}</div>
                            <div className="text-[11px] text-muted font-mono">{cy.coupleCode}</div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="font-medium text-foreground">{cy.cycleType.replace(/_/g, ' ')}</div>
                            <div className="text-[11px] text-muted">{cy.protocolType.replace(/_/g, ' ')}</div>
                          </td>
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-foreground">
                            {cy.oocytesRetrieved} / {cy.fertilized2pn} / {cy.embryosFrozen}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className={cn('inline-flex rounded-md border px-2 py-0.5 text-[10px] font-semibold', outcomeBadgeClass(cy.outcome))}>
                              {cy.outcome.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                            <div>NPR {Number(cy.packageAmount).toLocaleString()}</div>
                            <div className="text-[10px] text-emerald-600 dark:text-emerald-400">
                              Paid {Number(cy.paidAmount).toLocaleString()}
                            </div>
                          </td>
                          <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                            {Number(cy.packageAmount) > Number(cy.paidAmount) && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                  setPayCycle(cy);
                                  setPayAmount(String(Math.max(0, Number(cy.packageAmount) - Number(cy.paidAmount))));
                                  setPayMethod('CASH');
                                }}
                              >
                                <CreditCard className="h-3 w-3" /> {t('Pay')}
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setSelectedCycleId(cy.id);
                                setEditCycle(cy);
                              }}
                            >
                              {t('Update')}
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-foreground">
                  {t('Couple Case Directory')} ({couples.length})
                </h2>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('Search couple code, name, or phone...')}
                  className="h-8 w-64 rounded-lg border border-border bg-surface px-3 text-xs text-foreground focus:border-primary focus:outline-none"
                />
              </div>
              {couples.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted">{t('No couples registered yet.')}</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border text-[11px] text-muted">
                        <th className="py-2 pr-3 font-medium">{t('Couple ID')}</th>
                        <th className="py-2 pr-3 font-medium">{t('Female Partner')}</th>
                        <th className="py-2 pr-3 font-medium">{t('Male Partner')}</th>
                        <th className="py-2 pr-3 font-medium">{t('AMH / AFC')}</th>
                        <th className="py-2 pr-3 font-medium">{t('Factor / Duration')}</th>
                        <th className="py-2 pr-3 font-medium">{t('Consent')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {couples.map((c) => (
                        <tr key={c.id} className="hover:bg-surface-muted/30">
                          <td className="py-2.5 pr-3 font-mono font-semibold text-foreground">{c.coupleCode}</td>
                          <td className="py-2.5 pr-3">
                            <div className="font-medium text-foreground">{c.femaleName}</div>
                            <div className="text-[11px] text-muted">
                              {c.femaleAge ? `${c.femaleAge}Y` : '—'} · {c.femalePhone || '—'}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="font-medium text-foreground">{c.maleName || '—'}</div>
                            <div className="text-[11px] text-muted">
                              {c.maleAge ? `${c.maleAge}Y` : '—'} · {c.malePhone || '—'}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 font-mono tabular-nums">
                            {c.femaleAmh != null ? `${c.femaleAmh} ng/mL` : '—'} / {c.femaleAfc ?? '—'}
                          </td>
                          <td className="py-2.5 pr-3">
                            <div>{c.primaryFactor.replace(/_/g, ' ')}</div>
                            <div className="text-[11px] text-muted">
                              {c.infertilityType} · {c.durationYears ? `${c.durationYears} yrs` : '—'}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">
                            {c.consentSignedAt ? (
                              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Signed
                              </span>
                            ) : (
                              <span className="text-muted">Pending</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: OVARIAN STIMULATION & FOLLICULOMETRY */}
        {activeTab === 'stimulation' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3.5">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-foreground">{t('Select Cycle')}:</span>
                <select
                  value={selectedCycleId ?? ''}
                  onChange={(e) => setSelectedCycleId(e.target.value ? Number(e.target.value) : null)}
                  className="h-8 rounded-lg border border-border bg-surface px-3 text-xs text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="">{t('-- Choose Cycle --')}</option>
                  {cycles.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.cycleNumber} · {c.coupleLabel} ({c.cycleType})
                    </option>
                  ))}
                </select>
              </div>
              {selectedCycle && (
                <div className="text-xs text-muted">
                  Protocol: <strong className="text-foreground">{selectedCycle.protocolType}</strong> · Start:{' '}
                  <strong className="text-foreground">{selectedCycle.startDate}</strong>
                </div>
              )}
            </div>

            <FolliculometryGrowthChart days={stimDays} />

            {selectedCycle && (
              <form onSubmit={handleAddStimDay} className="rounded-xl border border-border bg-surface p-4 space-y-3">
                <h3 className="text-xs font-semibold text-foreground">{t('Log Daily Folliculometry & Hormone Entry')}</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                  <Input
                    label={t('Stim Day')}
                    type="number"
                    value={stimForm.stimDay}
                    onChange={(e) => setStimForm({ ...stimForm, stimDay: e.target.value })}
                    required
                  />
                  <Input
                    label={t('Date')}
                    type="date"
                    value={stimForm.monitorDate}
                    onChange={(e) => setStimForm({ ...stimForm, monitorDate: e.target.value })}
                    required
                  />
                  <Input
                    label={t('Lead Follicle (mm)')}
                    type="number"
                    step="0.5"
                    placeholder="18.0"
                    value={stimForm.leadFollicleMm}
                    onChange={(e) => setStimForm({ ...stimForm, leadFollicleMm: e.target.value })}
                  />
                  <Input
                    label={t('Endometrium (mm)')}
                    type="number"
                    step="0.1"
                    placeholder="9.2"
                    value={stimForm.endometriumMm}
                    onChange={(e) => setStimForm({ ...stimForm, endometriumMm: e.target.value })}
                  />
                  <Select
                    label={t('Endo Pattern')}
                    value={stimForm.endometriumPattern}
                    onChange={(e) => setStimForm({ ...stimForm, endometriumPattern: e.target.value })}
                    options={[
                      { value: 'TRILAMINAR', label: 'Trilaminar (Type A)' },
                      { value: 'HOMOGENEOUS', label: 'Homogeneous (Type C)' },
                      { value: 'HYPOECHOIC', label: 'Hypoechoic (Type B)' },
                    ]}
                  />
                  <Input
                    label={t('Estradiol E2 (pg/mL)')}
                    type="number"
                    step="1"
                    placeholder="1850"
                    value={stimForm.estradiolE2}
                    onChange={(e) => setStimForm({ ...stimForm, estradiolE2: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Input
                    label={t('Right Ovary Follicles (mm)')}
                    placeholder="e.g. 17, 16, 15, 13, 12"
                    value={stimForm.rightOvaryFollicles}
                    onChange={(e) => setStimForm({ ...stimForm, rightOvaryFollicles: e.target.value })}
                  />
                  <Input
                    label={t('Left Ovary Follicles (mm)')}
                    placeholder="e.g. 18, 16, 14, 11"
                    value={stimForm.leftOvaryFollicles}
                    onChange={(e) => setStimForm({ ...stimForm, leftOvaryFollicles: e.target.value })}
                  />
                  <Input
                    label={t('Daily Medication / Dose')}
                    placeholder="Gonal-F 225 IU + Cetrotide 0.25mg"
                    value={stimForm.medicationDose}
                    onChange={(e) => setStimForm({ ...stimForm, medicationDose: e.target.value })}
                  />
                </div>
                <div className="flex justify-end">
                  <Button type="submit" size="sm">
                    <Plus className="h-3.5 w-3.5" /> {t('Add Monitoring Day')}
                  </Button>
                </div>
              </form>
            )}

            {stimDays.length > 0 && (
              <div className="rounded-xl border border-border bg-surface p-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-[11px] text-muted">
                      <th className="py-2 pr-3">Day</th>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Right Ovary (mm)</th>
                      <th className="py-2 pr-3">Left Ovary (mm)</th>
                      <th className="py-2 pr-3">Lead / Endo</th>
                      <th className="py-2 pr-3">E2 / LH / P4</th>
                      <th className="py-2 pr-3">Medications</th>
                      <th className="py-2 text-right"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {stimDays.map((d) => (
                      <tr key={d.id}>
                        <td className="py-2 pr-3 font-mono font-semibold">D{d.stimDay}</td>
                        <td className="py-2 pr-3 font-mono">{d.monitorDate}</td>
                        <td className="py-2 pr-3 font-mono">{d.rightOvaryFollicles || '—'}</td>
                        <td className="py-2 pr-3 font-mono">{d.leftOvaryFollicles || '—'}</td>
                        <td className="py-2 pr-3 font-mono">
                          {d.leadFollicleMm ?? '—'} mm / {d.endometriumMm ?? '—'} mm ({d.endometriumPattern})
                        </td>
                        <td className="py-2 pr-3 font-mono">
                          {d.estradiolE2 ?? '—'} / {d.lhLevel ?? '—'} / {d.progesteroneP4 ?? '—'}
                        </td>
                        <td className="py-2 pr-3">{d.medicationDose || '—'}</td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              await ivfApi.stimulation.remove(d.id);
                              void loadCycleDetails(selectedCycleId);
                            }}
                            className="text-muted hover:text-rose-600 p-1 cursor-pointer"
                            aria-label="Delete day"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: EMBRYOLOGY LAB (OPU -> DAY 5/6) */}
        {activeTab === 'embryology' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3.5">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-foreground">{t('Cycle Cohort')}:</span>
                <select
                  value={selectedCycleId ?? ''}
                  onChange={(e) => setSelectedCycleId(e.target.value ? Number(e.target.value) : null)}
                  className="h-8 rounded-lg border border-border bg-surface px-3 text-xs text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="">{t('-- Choose Cycle --')}</option>
                  {cycles.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.cycleNumber} · {c.coupleLabel}
                    </option>
                  ))}
                </select>
              </div>
              {selectedCycle && (
                <div className="text-xs text-muted tabular-nums">
                  Oocytes: <strong className="text-foreground">{selectedCycle.oocytesRetrieved}</strong> · MII:{' '}
                  <strong className="text-foreground">{selectedCycle.miiCount}</strong> · 2PN:{' '}
                  <strong className="text-foreground">{selectedCycle.fertilized2pn}</strong> · Embryos Logged:{' '}
                  <strong className="text-foreground">{embryos.length}</strong>
                </div>
              )}
            </div>

            {selectedCycle && (
              <form onSubmit={handleAddEmbryo} className="rounded-xl border border-border bg-surface p-4 space-y-3.5">
                <h3 className="text-xs font-semibold text-foreground">{t('Log Embryo & Gardner Blastocyst Grading')}</h3>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted">{t('Day 5/6 Gardner Blastocyst Grade (click to toggle)')}</label>
                  <GardnerBlastocystPicker
                    value={embryoForm.day5Grade}
                    onChange={(g) => setEmbryoForm({ ...embryoForm, day5Grade: g })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
                  <Input
                    label={t('Code')}
                    placeholder="Auto (E1..)"
                    value={embryoForm.embryoCode}
                    onChange={(e) => setEmbryoForm({ ...embryoForm, embryoCode: e.target.value })}
                  />
                  <Select
                    label={t('Fertilization')}
                    value={embryoForm.fertilizationMethod}
                    onChange={(e) => setEmbryoForm({ ...embryoForm, fertilizationMethod: e.target.value })}
                    options={[
                      { value: 'ICSI', label: 'ICSI' },
                      { value: 'IVF', label: 'Conventional IVF' },
                      { value: 'IMSI', label: 'IMSI' },
                    ]}
                  />
                  <Select
                    label={t('Day 0 Oocyte')}
                    value={embryoForm.day0Maturity}
                    onChange={(e) => setEmbryoForm({ ...embryoForm, day0Maturity: e.target.value })}
                    options={[
                      { value: 'MII', label: 'MII (Mature)' },
                      { value: 'MI', label: 'MI' },
                      { value: 'GV', label: 'GV' },
                    ]}
                  />
                  <Select
                    label={t('Day 1 Check')}
                    value={embryoForm.day1Pn}
                    onChange={(e) => setEmbryoForm({ ...embryoForm, day1Pn: e.target.value })}
                    options={[
                      { value: '2PN', label: '2PN (Normal)' },
                      { value: '1PN', label: '1PN' },
                      { value: '3PN', label: '3PN' },
                      { value: '0PN', label: '0PN' },
                    ]}
                  />
                  <Input
                    label={t('Day 3 Cleavage')}
                    value={embryoForm.day3Cells}
                    onChange={(e) => setEmbryoForm({ ...embryoForm, day3Cells: e.target.value })}
                  />
                  <Select
                    label={t('Disposition')}
                    value={embryoForm.disposition}
                    onChange={(e) => setEmbryoForm({ ...embryoForm, disposition: e.target.value })}
                    options={[
                      { value: 'CULTURING', label: 'Culturing' },
                      { value: 'FRESH_TRANSFER', label: 'Fresh Transfer' },
                      { value: 'FROZEN', label: 'Vitrified / Frozen' },
                      { value: 'ARRESTED', label: 'Arrested' },
                    ]}
                  />
                </div>
                <div className="flex justify-end">
                  <Button type="submit" size="sm">
                    <Plus className="h-3.5 w-3.5" /> {t('Add Embryo to Sheet')}
                  </Button>
                </div>
              </form>
            )}

            <div className="rounded-xl border border-border bg-surface p-4 overflow-x-auto">
              {embryos.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted">{t('No embryos logged for this cycle yet.')}</div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-[11px] text-muted">
                      <th className="py-2 pr-3">ID</th>
                      <th className="py-2 pr-3">Method</th>
                      <th className="py-2 pr-3">Day 0 → Day 1</th>
                      <th className="py-2 pr-3">Day 3</th>
                      <th className="py-2 pr-3">Day 5 Blastocyst</th>
                      <th className="py-2 pr-3">Disposition</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {embryos.map((e) => (
                      <tr key={e.id}>
                        <td className="py-2.5 pr-3 font-mono font-bold text-foreground">{e.embryoCode}</td>
                        <td className="py-2.5 pr-3">{e.fertilizationMethod}</td>
                        <td className="py-2.5 pr-3 font-mono">{e.day0Maturity} → {e.day1Pn}</td>
                        <td className="py-2.5 pr-3">{e.day3Cells || '—'}</td>
                        <td className="py-2.5 pr-3 font-mono font-bold text-primary">{e.day5Grade || '—'}</td>
                        <td className="py-2.5 pr-3">
                          <span className="rounded-md border border-border bg-surface-muted px-2 py-0.5 text-[10px] font-semibold">
                            {e.disposition.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-2.5 text-right space-x-1.5">
                          {e.disposition !== 'FROZEN' && (
                            <Button size="sm" variant="secondary" onClick={() => void handleFreezeEmbryoToCryo(e)}>
                              <Snowflake className="h-3 w-3" /> Freeze to LN₂
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: ANDROLOGY & SPERM PREP (WHO 6th Edition) */}
        {activeTab === 'andrology' && (
          <div className="space-y-4">
            <form onSubmit={handleAddAndrology} className="rounded-xl border border-border bg-surface p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <TestTube2 className="h-4 w-4 text-primary" />
                  {t('WHO 6th Edition Semen Analysis & IUI/ICSI Sperm Prep')}
                </h3>
                <span className="text-[11px] text-muted">
                  WHO Ref: Vol ≥1.4 mL · Conc ≥16M/mL · Total Motility ≥42% · Prog ≥30% · Morph ≥4%
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Select
                  label={t('Couple *')}
                  value={androForm.coupleId}
                  onChange={(e) => setAndroForm({ ...androForm, coupleId: e.target.value })}
                  options={[
                    { value: '', label: '-- Select Couple --' },
                    ...couples.map((c) => ({ value: String(c.id), label: `${c.coupleCode} · ${c.femaleName}` })),
                  ]}
                />
                <Input
                  label={t('Sample Date')}
                  type="date"
                  value={androForm.sampleDate}
                  onChange={(e) => setAndroForm({ ...androForm, sampleDate: e.target.value })}
                />
                <Input
                  label={t('Abstinence (days)')}
                  type="number"
                  value={androForm.abstinenceDays}
                  onChange={(e) => setAndroForm({ ...androForm, abstinenceDays: e.target.value })}
                />
                <Select
                  label={t('Sperm Prep Method')}
                  value={androForm.prepMethod}
                  onChange={(e) => setAndroForm({ ...androForm, prepMethod: e.target.value })}
                  options={[
                    { value: 'DENSITY_GRADIENT', label: 'Density Gradient' },
                    { value: 'SWIM_UP', label: 'Swim-Up' },
                    { value: 'SIMPLE_WASH', label: 'Simple Wash' },
                    { value: 'DIAGNOSTIC_ONLY', label: 'Diagnostic Only' },
                  ]}
                />
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <Input label="Volume (mL)" type="number" step="0.1" placeholder="2.5" value={androForm.volumeMl} onChange={(e) => setAndroForm({ ...androForm, volumeMl: e.target.value })} />
                <Input label="Conc (M/mL)" type="number" step="0.1" placeholder="45" value={androForm.concentrationMillionMl} onChange={(e) => setAndroForm({ ...androForm, concentrationMillionMl: e.target.value })} />
                <Input label="Total Motility %" type="number" step="1" placeholder="58" value={androForm.totalMotilityPct} onChange={(e) => setAndroForm({ ...androForm, totalMotilityPct: e.target.value })} />
                <Input label="Progressive %" type="number" step="1" placeholder="42" value={androForm.progressiveMotilityPct} onChange={(e) => setAndroForm({ ...androForm, progressiveMotilityPct: e.target.value })} />
                <Input label="Morphology %" type="number" step="1" placeholder="6" value={androForm.normalMorphologyPct} onChange={(e) => setAndroForm({ ...androForm, normalMorphologyPct: e.target.value })} />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <Input label="Post-Wash Conc (M/mL)" type="number" step="0.1" placeholder="28" value={androForm.postWashConcentration} onChange={(e) => setAndroForm({ ...androForm, postWashConcentration: e.target.value })} />
                <Input label="Post-Wash Motility %" type="number" step="1" placeholder="88" value={androForm.postWashMotilityPct} onChange={(e) => setAndroForm({ ...androForm, postWashMotilityPct: e.target.value })} />
                <Input label="Post-Wash Vol (mL)" type="number" step="0.1" placeholder="0.5" value={androForm.postWashVolumeMl} onChange={(e) => setAndroForm({ ...androForm, postWashVolumeMl: e.target.value })} />
                <Input label="Impression" placeholder="Normozoospermia · Suitable for IUI/ICSI" value={androForm.impression} onChange={(e) => setAndroForm({ ...androForm, impression: e.target.value })} />
              </div>
              <div className="flex justify-end">
                <Button type="submit" size="sm">
                  <Plus className="h-3.5 w-3.5" /> {t('Save Andrology Sheet')}
                </Button>
              </div>
            </form>

            <div className="rounded-xl border border-border bg-surface p-4 overflow-x-auto">
              {andrologyList.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted">{t('No andrology records logged yet.')}</div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-[11px] text-muted">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Couple</th>
                      <th className="py-2 pr-3">Pre-Wash (Vol / Conc / Prog / Morph)</th>
                      <th className="py-2 pr-3">Post-Wash Prep</th>
                      <th className="py-2">Impression</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {andrologyList.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2.5 pr-3 font-mono">{a.sampleDate}</td>
                        <td className="py-2.5 pr-3 font-medium text-foreground">{a.coupleLabel}</td>
                        <td className="py-2.5 pr-3 font-mono">
                          {a.volumeMl ?? '—'} mL · {a.concentrationMillionMl ?? '—'}M · {a.progressiveMotilityPct ?? '—'}% · {a.normalMorphologyPct ?? '—'}%
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-primary">
                          {a.prepMethod?.replace(/_/g, ' ')} · {a.postWashConcentration ?? '—'}M ({a.postWashMotilityPct ?? '—'}%)
                        </td>
                        <td className="py-2.5">{a.impression || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: CRYOPRESERVATION LN2 TANK */}
        {activeTab === 'cryo' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">
                {t('Liquid Nitrogen (-196°C) Dewar Tank & Canister Map')}
              </h2>
              <div className="flex items-center gap-2">
                {selectedCanister && (
                  <Button size="sm" variant="secondary" onClick={() => setSelectedCanister(null)}>
                    Clear Canister Filter ({selectedCanister})
                  </Button>
                )}
                <Button size="sm" variant="primary" onClick={() => setCryoModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> {t('Store New Straw')}
                </Button>
              </div>
            </div>

            <CryoTankVisualMap
              straws={cryoList}
              selectedCanister={selectedCanister}
              onSelectCanister={setSelectedCanister}
            />

            <div className="rounded-xl border border-border bg-surface p-4 overflow-x-auto">
              {filteredCryo.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted">{t('No cryo straws in this view.')}</div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-[11px] text-muted">
                      <th className="py-2 pr-3">Straw Code</th>
                      <th className="py-2 pr-3">Couple</th>
                      <th className="py-2 pr-3">Specimen &amp; Grade</th>
                      <th className="py-2 pr-3">Location (Tank / Can / Cane / Goblet)</th>
                      <th className="py-2 pr-3">Freeze / Renewal Due</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {filteredCryo.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 pr-3 font-mono font-semibold text-foreground">{s.strawCode}</td>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-foreground">{s.coupleLabel}</div>
                          <div className="text-[10px] font-mono text-muted">{s.coupleCode}</div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium">{s.specimenType}</div>
                          <div className="text-[11px] text-muted">{s.gradeSummary || '—'}</div>
                        </td>
                        <td className="py-2.5 pr-3 font-mono">
                          {s.tankCode} / {s.canisterNo} / {s.caneCode} ({s.gobletColor})
                        </td>
                        <td className="py-2.5 pr-3 font-mono">
                          <div>{s.freezeDate}</div>
                          <div className="text-[11px] text-muted">Due: {s.expiryDate || '—'}</div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="rounded-md border border-border bg-surface-muted px-2 py-0.5 text-[10px] font-semibold">
                            {s.status}
                          </span>
                        </td>
                        <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                          {s.status === 'STORED' && (
                            <>
                              <Button size="sm" variant="secondary" onClick={() => void handleRenewCryo(s)}>
                                Renew +1Y
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={async () => {
                                  await ivfApi.cryo.updateStatus(s.id, { status: 'THAWED_TRANSFERRED' });
                                  toast.success(t('Marked as thawed & transferred'));
                                  void loadAll();
                                }}
                              >
                                Thaw
                              </Button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* TAB 6: DUAL-PARTNER CONSENTS */}
        {activeTab === 'consents' && (
          <div className="rounded-xl border border-border bg-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <HeartHandshake className="h-4 w-4 text-primary" />
                  {t('Dual-Partner Informed ART / IVF Consent')}
                </h2>
                <p className="text-xs text-muted">
                  {t('Capture legally verifiable digital signatures from both partners plus clinic witness for OPU, Embryo Transfer, and Cryopreservation.')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={consentCoupleId ?? ''}
                  onChange={(e) => setConsentCoupleId(e.target.value ? Number(e.target.value) : null)}
                  className="h-8 rounded-lg border border-border bg-surface px-3 text-xs text-foreground"
                >
                  <option value="">{t('-- Select Couple --')}</option>
                  {couples.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.coupleCode} · {c.femaleName} {c.maleName ? `& ${c.maleName}` : ''}
                    </option>
                  ))}
                </select>
                {consentCouple && (
                  <Button size="sm" variant="secondary" onClick={printConsentCertificate}>
                    <Printer className="h-3.5 w-3.5" /> {t('Print Consent')}
                  </Button>
                )}
              </div>
            </div>

            {!consentCouple ? (
              <div className="py-10 text-center text-xs text-muted">{t('Register and select a couple to capture dual-partner signatures.')}</div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <SignaturePad
                      label={`Female Partner Signature — ${consentCouple.femaleName}`}
                      height={140}
                      onChange={setFemaleSig}
                    />
                    {consentCouple.femaleConsentSig && !femaleSig && (
                      <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                        Previously signed on file (draw above to replace).
                      </div>
                    )}
                  </div>
                  <div className="space-y-2">
                    <SignaturePad
                      label={`Male Partner Signature — ${consentCouple.maleName || 'Partner'}`}
                      height={140}
                      onChange={setMaleSig}
                    />
                    {consentCouple.maleConsentSig && !maleSig && (
                      <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                        Previously signed on file (draw above to replace).
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="w-full max-w-sm">
                    <Input
                      label={t('Witness / Fertility Counselor Name')}
                      value={witnessName}
                      onChange={(e) => setWitnessName(e.target.value)}
                      placeholder="e.g. Nurse Sita Sharma / Dr. Anjana KC"
                    />
                  </div>
                  <Button onClick={handleSaveConsent} disabled={savingConsent}>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {savingConsent ? t('Saving...') : t('Save Dual-Partner Consent')}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* MODAL: REGISTER COUPLE */}
      <Modal open={coupleModalOpen} onClose={() => setCoupleModalOpen(false)} title={t('Register IVF Couple Case File')} size="lg">
        <form onSubmit={handleCreateCouple} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2.5 rounded-lg border border-border p-3">
              <div className="text-xs font-semibold text-foreground">{t('Female Partner')}</div>
              <PatientPicker onSelect={applyFemalePatient} />
              <Input label="Full Name *" required value={coupleForm.femaleName} onChange={(e) => setCoupleForm({ ...coupleForm, femaleName: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <Input label="Age" type="number" value={coupleForm.femaleAge} onChange={(e) => setCoupleForm({ ...coupleForm, femaleAge: e.target.value })} />
                <Input label="Phone" value={coupleForm.femalePhone} onChange={(e) => setCoupleForm({ ...coupleForm, femalePhone: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Input label="AMH (ng/mL)" type="number" step="0.01" placeholder="2.4" value={coupleForm.femaleAmh} onChange={(e) => setCoupleForm({ ...coupleForm, femaleAmh: e.target.value })} />
                <Input label="Total AFC" type="number" placeholder="14" value={coupleForm.femaleAfc} onChange={(e) => setCoupleForm({ ...coupleForm, femaleAfc: e.target.value })} />
              </div>
            </div>

            <div className="space-y-2.5 rounded-lg border border-border p-3">
              <div className="text-xs font-semibold text-foreground">{t('Male Partner')}</div>
              <PatientPicker onSelect={applyMalePatient} />
              <Input label="Full Name" value={coupleForm.maleName} onChange={(e) => setCoupleForm({ ...coupleForm, maleName: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <Input label="Age" type="number" value={coupleForm.maleAge} onChange={(e) => setCoupleForm({ ...coupleForm, maleAge: e.target.value })} />
                <Input label="Phone" value={coupleForm.malePhone} onChange={(e) => setCoupleForm({ ...coupleForm, malePhone: e.target.value })} />
              </div>
              <Input
                label="Assigned Fertility Specialist"
                list="ivf-doctors-list"
                placeholder="Select from Doctors Directory or type..."
                value={coupleForm.assignedSpecialist}
                onChange={(e) => setCoupleForm({ ...coupleForm, assignedSpecialist: e.target.value })}
              />
              <datalist id="ivf-doctors-list">
                {doctorNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              label="Infertility Type"
              value={coupleForm.infertilityType}
              onChange={(e) => setCoupleForm({ ...coupleForm, infertilityType: e.target.value })}
              options={[
                { value: 'PRIMARY', label: 'Primary Infertility' },
                { value: 'SECONDARY', label: 'Secondary Infertility' },
              ]}
            />
            <Input label="Duration (Years)" type="number" step="0.5" placeholder="3.5" value={coupleForm.durationYears} onChange={(e) => setCoupleForm({ ...coupleForm, durationYears: e.target.value })} />
            <Select
              label="Primary Factor"
              value={coupleForm.primaryFactor}
              onChange={(e) => setCoupleForm({ ...coupleForm, primaryFactor: e.target.value })}
              options={[
                { value: 'UNEXPLAINED', label: 'Unexplained' },
                { value: 'FEMALE_PCOS', label: 'Female — PCOS / Ovulatory' },
                { value: 'FEMALE_TUBAL', label: 'Female — Tubal / Endometriosis' },
                { value: 'FEMALE_DOR', label: 'Female — Diminished Ovarian Reserve' },
                { value: 'MALE_FACTOR', label: 'Male Factor' },
                { value: 'COMBINED', label: 'Combined Factor' },
              ]}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCoupleModalOpen(false)}>{t('Cancel')}</Button>
            <Button type="submit">{t('Register Couple')}</Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: START CYCLE */}
      <Modal open={cycleModalOpen} onClose={() => setCycleModalOpen(false)} title={t('Start New IVF / IUI / FET Cycle')} size="md">
        <form onSubmit={handleCreateCycle} className="space-y-3">
          <Select
            label="Couple *"
            value={cycleForm.coupleId}
            onChange={(e) => setCycleForm({ ...cycleForm, coupleId: e.target.value })}
            options={[
              { value: '', label: '-- Select Couple --' },
              ...couples.map((c) => ({ value: String(c.id), label: `${c.coupleCode} · ${c.femaleName}` })),
            ]}
          />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Cycle Type"
              value={cycleForm.cycleType}
              onChange={(e) => setCycleForm({ ...cycleForm, cycleType: e.target.value })}
              options={[
                { value: 'IVF_ICSI', label: 'IVF / ICSI (Fresh)' },
                { value: 'FET', label: 'Frozen Embryo Transfer (FET)' },
                { value: 'IUI', label: 'IUI' },
                { value: 'OOCYTE_FREEZE', label: 'Oocyte Freezing' },
                { value: 'DONOR_EGG', label: 'Donor Oocyte Cycle' },
              ]}
            />
            <Select
              label="Protocol"
              value={cycleForm.protocolType}
              onChange={(e) => setCycleForm({ ...cycleForm, protocolType: e.target.value })}
              options={[
                { value: 'ANTAGONIST', label: 'GnRH Antagonist' },
                { value: 'LONG_AGONIST', label: 'Long Agonist' },
                { value: 'HRT_FET', label: 'HRT (FET)' },
                { value: 'NATURAL_FET', label: 'Natural Cycle (FET)' },
                { value: 'MILD_STIM', label: 'Mild Stimulation / IUI' },
              ]}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="LMP Date" type="date" value={cycleForm.lmpDate} onChange={(e) => setCycleForm({ ...cycleForm, lmpDate: e.target.value })} />
            <Input label="Cycle Start Date" type="date" value={cycleForm.startDate} onChange={(e) => setCycleForm({ ...cycleForm, startDate: e.target.value })} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Package Fee (NPR)" type="number" value={cycleForm.packageAmount} onChange={(e) => setCycleForm({ ...cycleForm, packageAmount: e.target.value })} />
            <Input label="Advance Paid (NPR)" type="number" value={cycleForm.paidAmount} onChange={(e) => setCycleForm({ ...cycleForm, paidAmount: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCycleModalOpen(false)}>{t('Cancel')}</Button>
            <Button type="submit">{t('Start Cycle')}</Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: UPDATE CYCLE OPU / OUTCOME */}
      <Modal open={Boolean(editCycle)} onClose={() => setEditCycle(null)} title={editCycle ? `Update ${editCycle.cycleNumber} — ${editCycle.coupleLabel}` : ''} size="lg">
        {editCycle && (
          <form onSubmit={handleUpdateCycle} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Select
                label="Cycle Stage"
                value={editCycle.status}
                onChange={(e) => setEditCycle({ ...editCycle, status: e.target.value })}
                options={[
                  { value: 'STIMULATION', label: 'Stimulation' },
                  { value: 'TRIGGERED', label: 'Triggered' },
                  { value: 'OPU_DONE', label: 'OPU Completed' },
                  { value: 'EMBRYOLOGY', label: 'Embryology Culture' },
                  { value: 'TRANSFERRED', label: 'Embryo Transferred' },
                  { value: 'BETA_WAIT', label: 'Beta-hCG Wait' },
                  { value: 'COMPLETED', label: 'Completed' },
                  { value: 'CANCELLED', label: 'Cancelled' },
                ]}
              />
              <Select
                label="Clinical Outcome"
                value={editCycle.outcome}
                onChange={(e) => setEditCycle({ ...editCycle, outcome: e.target.value })}
                options={[
                  { value: 'ONGOING', label: 'Ongoing' },
                  { value: 'FREEZE_ALL', label: 'Freeze All' },
                  { value: 'BIOCHEMICAL', label: 'Biochemical Pregnancy' },
                  { value: 'CLINICAL_PREGNANCY', label: 'Clinical Pregnancy (Sac + FHR)' },
                  { value: 'LIVE_BIRTH', label: 'Live Birth' },
                  { value: 'NEGATIVE', label: 'Negative Beta-hCG' },
                  { value: 'CANCELLED', label: 'Cancelled' },
                ]}
              />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Input label="Trigger Date" type="date" value={editCycle.triggerDate || ''} onChange={(e) => setEditCycle({ ...editCycle, triggerDate: e.target.value })} />
              <Input label="OPU Date" type="date" value={editCycle.opuDate || ''} onChange={(e) => setEditCycle({ ...editCycle, opuDate: e.target.value })} />
              <Input label="ET Date" type="date" value={editCycle.etDate || ''} onChange={(e) => setEditCycle({ ...editCycle, etDate: e.target.value })} />
              <Input label="Beta-hCG (mIU/mL)" type="number" step="0.1" value={editCycle.betaHcgValue ?? ''} onChange={(e) => setEditCycle({ ...editCycle, betaHcgValue: e.target.value ? Number(e.target.value) : null })} />
            </div>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
              <Input label="Oocytes" type="number" value={editCycle.oocytesRetrieved} onChange={(e) => setEditCycle({ ...editCycle, oocytesRetrieved: Number(e.target.value) || 0 })} />
              <Input label="MII" type="number" value={editCycle.miiCount} onChange={(e) => setEditCycle({ ...editCycle, miiCount: Number(e.target.value) || 0 })} />
              <Input label="2PN" type="number" value={editCycle.fertilized2pn} onChange={(e) => setEditCycle({ ...editCycle, fertilized2pn: Number(e.target.value) || 0 })} />
              <Input label="Transferred" type="number" value={editCycle.embryosTransferred} onChange={(e) => setEditCycle({ ...editCycle, embryosTransferred: Number(e.target.value) || 0 })} />
              <Input label="Frozen" type="number" value={editCycle.embryosFrozen} onChange={(e) => setEditCycle({ ...editCycle, embryosFrozen: Number(e.target.value) || 0 })} />
              <Input label="Paid (NPR)" type="number" value={editCycle.paidAmount} onChange={(e) => setEditCycle({ ...editCycle, paidAmount: Number(e.target.value) || 0 })} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setEditCycle(null)}>{t('Cancel')}</Button>
              <Button type="submit">{t('Save Milestones')}</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODAL: COLLECT IVF CYCLE PAYMENT (AUTO-POSTS TO GL 4090) */}
      <Modal
        open={Boolean(payCycle)}
        onClose={() => setPayCycle(null)}
        title={payCycle ? `Collect Payment — ${payCycle.cycleNumber}` : ''}
        size="sm"
      >
        {payCycle && (
          <form onSubmit={handleCollectCyclePayment} className="space-y-3">
            <div className="rounded-lg border border-border bg-surface-muted/40 p-3 text-xs space-y-1 tabular-nums">
              <div className="font-semibold text-foreground">{payCycle.coupleLabel}</div>
              <div className="text-muted">
                Package: NPR {Number(payCycle.packageAmount).toLocaleString()} · Paid: NPR {Number(payCycle.paidAmount).toLocaleString()}
              </div>
              <div className="font-semibold text-primary">
                Due Balance: NPR {Math.max(0, Number(payCycle.packageAmount) - Number(payCycle.paidAmount)).toLocaleString()}
              </div>
            </div>
            <Input
              label="Amount Received (NPR) *"
              type="number"
              step="0.01"
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
            />
            <Select
              label="Payment Method"
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value)}
              options={[
                { value: 'CASH', label: 'Cash' },
                { value: 'ESEWA', label: 'eSewa' },
                { value: 'KHALTI', label: 'Khalti' },
                { value: 'FONEPAY', label: 'Fonepay QR' },
                { value: 'CARD', label: 'Card / POS' },
                { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
              ]}
            />
            <p className="text-[11px] text-muted">
              Automatically posts a balanced double-entry receipt voucher to GL Account 4090 (IVF &amp; Fertility Services Revenue).
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="secondary" onClick={() => setPayCycle(null)}>{t('Cancel')}</Button>
              <Button type="submit">{t('Record Payment & Post GL')}</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODAL: STORE CRYO STRAW */}
      <Modal open={cryoModalOpen} onClose={() => setCryoModalOpen(false)} title={t('Store Specimen in LN₂ Cryo Tank')} size="md">
        <form onSubmit={handleCreateCryo} className="space-y-3">
          <Select
            label="Couple *"
            value={cryoForm.coupleId}
            onChange={(e) => setCryoForm({ ...cryoForm, coupleId: e.target.value })}
            options={[
              { value: '', label: '-- Select Couple --' },
              ...couples.map((c) => ({ value: String(c.id), label: `${c.coupleCode} · ${c.femaleName}` })),
            ]}
          />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Specimen"
              value={cryoForm.specimenType}
              onChange={(e) => setCryoForm({ ...cryoForm, specimenType: e.target.value })}
              options={[
                { value: 'EMBRYO', label: 'Embryo (Blastocyst)' },
                { value: 'OOCYTE', label: 'Oocyte (Eggs)' },
                { value: 'SPERM', label: 'Sperm Vial / Straw' },
              ]}
            />
            <Input label="Freeze Date" type="date" value={cryoForm.freezeDate} onChange={(e) => setCryoForm({ ...cryoForm, freezeDate: e.target.value })} required />
          </div>
          <div className="grid grid-cols-4 gap-2">
            <Input label="Tank" value={cryoForm.tankCode} onChange={(e) => setCryoForm({ ...cryoForm, tankCode: e.target.value })} />
            <Select label="Canister" value={cryoForm.canisterNo} onChange={(e) => setCryoForm({ ...cryoForm, canisterNo: e.target.value })} options={['C1', 'C2', 'C3', 'C4', 'C5', 'C6'].map((c) => ({ value: c, label: c }))} />
            <Input label="Cane" value={cryoForm.caneCode} onChange={(e) => setCryoForm({ ...cryoForm, caneCode: e.target.value })} />
            <Select label="Goblet" value={cryoForm.gobletColor} onChange={(e) => setCryoForm({ ...cryoForm, gobletColor: e.target.value })} options={['BLUE', 'PINK', 'WHITE', 'YELLOW', 'GREEN'].map((c) => ({ value: c, label: c }))} />
          </div>
          <Input label="Grade / Contents Summary" placeholder="2x Day-5 Blastocysts (4AA, 4AB)" value={cryoForm.gradeSummary} onChange={(e) => setCryoForm({ ...cryoForm, gradeSummary: e.target.value })} />
          <Input label="Annual Storage Fee (NPR)" type="number" value={cryoForm.annualFeeNpr} onChange={(e) => setCryoForm({ ...cryoForm, annualFeeNpr: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCryoModalOpen(false)}>{t('Cancel')}</Button>
            <Button type="submit">{t('Store in LN₂ Tank')}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
