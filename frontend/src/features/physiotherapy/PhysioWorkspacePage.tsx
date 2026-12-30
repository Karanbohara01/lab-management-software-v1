import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BadgeDollarSign,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Edit3,
  HeartPulse,
  Home,
  MessageCircle,
  MoreHorizontal,
  Package,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  TrendingDown,
  Zap,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { formatMoney } from '@/lib/money';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { patientsApi } from '@/features/patients/api';
import type { PatientListItem } from '@/features/patients/types';
import { doctorsApi } from '@/features/doctors/api';
import type { Doctor } from '@/features/doctors/types';
import { hrApi } from '@/features/hr/api';
import type { EmploymentType, Gender, HrEmployee } from '@/features/hr/types';
import { settingsApi } from '@/features/settings/api';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import {
  physioApi,
  type PhysioConcessionType,
  type PhysioDashboardStats,
  type PhysioModality,
  type PhysioSession,
  type PhysioSettledPayout,
  type PhysioTreatmentPlan,
  type PhysioVisit,
  type TherapistPayoutRow,
  type TherapistPayoutSummary,
} from './api';
import {
  BodyPainMap,
  CONTRAINDICATIONS,
  ContraindicationBanner,
  parseContraindications,
  parsePainMap,
  type BodyPainPoint,
} from './BodyPainMap';
import {
  DEFAULT_MACHINE_PARAMS,
  PHYSIO_TEMPLATES,
  printCitizenCharterPoster,
  printPhysioDischargeSummary,
  printPhysioPrescriptionAndCard,
  shareMissedSessionWhatsApp,
  sharePhysioWhatsApp,
} from './physioPrint';
import { PhysioProgressChart } from './PhysioProgressChart';
import {
  DigitalConsentPad,
  OutcomeScorePanel,
  parseOutcomeAnswers,
  type OutcomeScaleKey,
} from './PhysioOutcomeAndConsent';

type PhysioTab = 'desk' | 'plans' | 'sessions' | 'catalog' | 'payouts';

const CONCESSION_OPTIONS: { value: PhysioConcessionType; label: string; pct: number }[] = [
  { value: 'NONE', label: 'Regular (No Discount)', pct: 0 },
  { value: 'SENIOR_CITIZEN', label: 'Senior Citizen (15% Off)', pct: 15 },
  { value: 'INDIGENT_FREE', label: 'Indigent / Disabled (100% Free)', pct: 100 },
  { value: 'STAFF', label: 'Staff / Courtesy (20% Off)', pct: 20 },
];

const CATEGORY_LABELS: Record<string, string> = {
  ALL: 'All Modalities',
  ELECTROTHERAPY: 'Electrotherapy',
  HEAT_COLD: 'Heat & Cold',
  MANUAL_THERAPY: 'Manual Therapy',
  EXERCISE_REHAB: 'Exercise & Rehab',
  SPECIAL_THERAPY: 'Special Therapy',
  PACKAGE: 'Full Packages',
};

const TIERS = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'] as const;

function priceOfTier(m: PhysioModality, tier: (typeof TIERS)[number]): number | null {
  switch (tier) {
    case 'P1': return m.priceP1;
    case 'P2': return m.priceP2;
    case 'P3': return m.priceP3;
    case 'P4': return m.priceP4;
    case 'P5': return m.priceP5;
    case 'P6': return m.priceP6;
  }
}

function concessionBadge(type: string, pct: number) {
  if (type === 'INDIGENT_FREE' || pct >= 100) {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-muted">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
        Free Waiver (100%)
      </span>
    );
  }
  if (type === 'SENIOR_CITIZEN' || pct > 0) {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-muted">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden />
        {type === 'SENIOR_CITIZEN' ? 'Senior Citizen' : 'Concession'} · {pct}% off
      </span>
    );
  }
  return null;
}

function paymentStatusMeta(status: string): { dot: string; label: string; text: string } {
  switch (status) {
    case 'PAID':
      return { dot: 'bg-emerald-500', label: 'Paid', text: 'text-muted' };
    case 'PACKAGE':
      return { dot: 'bg-indigo-500', label: 'Package', text: 'text-muted' };
    case 'WAIVED':
      return { dot: 'bg-sky-500', label: 'Waived', text: 'text-muted' };
    case 'PARTIAL':
      return { dot: 'bg-amber-500', label: 'Partial', text: 'text-foreground' };
    default:
      return { dot: 'bg-rose-500', label: 'Unpaid', text: 'text-rose-600 dark:text-rose-400' };
  }
}

function visitStatusMeta(status: string): { dot: string; label: string } {
  switch (status) {
    case 'WAITING':
      return { dot: 'bg-amber-500', label: 'Waiting' };
    case 'IN_ASSESSMENT':
      return { dot: 'bg-primary', label: 'In Assessment' };
    case 'IN_THERAPY':
      return { dot: 'bg-sky-500', label: 'In Therapy' };
    case 'COMPLETED':
      return { dot: 'bg-emerald-500', label: 'Completed' };
    case 'CANCELLED':
      return { dot: 'bg-rose-500', label: 'Cancelled' };
    default:
      return { dot: 'bg-muted-foreground', label: status.replace(/_/g, ' ') };
  }
}

function vasColor(score: number | null) {
  if (score == null) return 'text-muted';
  if (score >= 7) return 'text-rose-600 dark:text-rose-400 font-semibold';
  if (score >= 4) return 'text-foreground font-semibold';
  return 'text-emerald-600 dark:text-emerald-400 font-semibold';
}

interface SessionCartLine {
  uid: string;
  modalityId: number;
  modalityCode: string;
  modalityName: string;
  tierCode: string;
  unitPrice: number;
  durationMin: number;
  quantity: number;
  bodyArea: string;
  machineParams: string;
}

export function PhysioWorkspacePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();

  const activeTab: PhysioTab = useMemo(() => {
    if (location.pathname.endsWith('/plans')) return 'plans';
    if (location.pathname.endsWith('/sessions')) return 'sessions';
    if (location.pathname.endsWith('/catalog')) return 'catalog';
    if (location.pathname.endsWith('/payouts')) return 'payouts';
    return 'desk';
  }, [location.pathname]);

  const setTab = (tab: PhysioTab) => {
    const map: Record<PhysioTab, string> = {
      desk: '/app/physiotherapy',
      plans: '/app/physiotherapy/plans',
      sessions: '/app/physiotherapy/sessions',
      catalog: '/app/physiotherapy/catalog',
      payouts: '/app/physiotherapy/payouts',
    };
    navigate(map[tab]);
  };

  const [loading, setLoading] = useState(true);
  const [clinicInfo, setClinicInfo] = useState({ name: 'Physiotherapy Clinic', address: '', phone: '', pan: '', regNo: '' });
  const [stats, setStats] = useState<PhysioDashboardStats | null>(null);
  const [visits, setVisits] = useState<PhysioVisit[]>([]);
  const [plans, setPlans] = useState<PhysioTreatmentPlan[]>([]);
  const [sessions, setSessions] = useState<PhysioSession[]>([]);
  const [openMenuVisitId, setOpenMenuVisitId] = useState<number | null>(null);
  const [catalog, setCatalog] = useState<PhysioModality[]>([]);
  const [therapists, setTherapists] = useState<Doctor[]>([]);
  const [hrEmployees, setHrEmployees] = useState<HrEmployee[]>([]);
  const [addTherapistOpen, setAddTherapistOpen] = useState(false);
  const [newThName, setNewThName] = useState('');
  const [newThQual, setNewThQual] = useState('BPT / MPT');
  const [newThSpec, setNewThSpec] = useState('Physiotherapy & Rehabilitation');
  const [newThPhone, setNewThPhone] = useState('');
  const [newThRegNo, setNewThRegNo] = useState('');
  const [newThFee, setNewThFee] = useState('600');
  const [newThComm, setNewThComm] = useState('20');
  const [newThPan, setNewThPan] = useState('');
  const [newThAddToHr, setNewThAddToHr] = useState(true);
  const [newThGender, setNewThGender] = useState<Gender>('MALE');
  const [newThEmpType, setNewThEmpType] = useState<EmploymentType>('FULL_TIME');
  const [newThSalary, setNewThSalary] = useState('35000');
  const [savingTherapist, setSavingTherapist] = useState(false);
  const [payouts, setPayouts] = useState<TherapistPayoutSummary | null>(null);
  const [settledPayouts, setSettledPayouts] = useState<PhysioSettledPayout[]>([]);
  const [settleTarget, setSettleTarget] = useState<TherapistPayoutRow | null>(null);
  const [settleMethod, setSettleMethod] = useState('BANK_TRANSFER');
  const [settleRef, setSettleRef] = useState('');
  const [settleNotes, setSettleNotes] = useState('');
  const [settlingPayout, setSettlingPayout] = useState(false);
  const modules = useModuleAccess();
  const [payoutFrom, setPayoutFrom] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [payoutTo, setPayoutTo] = useState(() => new Date().toISOString().slice(0, 10));

  const [catFilter, setCatFilter] = useState('ALL');
  const [catSearch, setCatSearch] = useState('');

  // Shared patient search state for modals
  const [patientQuery, setPatientQuery] = useState('');
  const [patientResults, setPatientResults] = useState<PatientListItem[]>([]);
  const [pickedPatient, setPickedPatient] = useState<PatientListItem | null>(null);

  // New Visit Modal
  const [visitModalOpen, setVisitModalOpen] = useState(false);
  const [visitDoctorId, setVisitDoctorId] = useState<number | undefined>(undefined);
  const [visitDoctor, setVisitDoctor] = useState('Dr. Rajesh Koirala');
  const [visitType, setVisitType] = useState('NEW_CONSULTATION');
  const [visitConcession, setVisitConcession] = useState<PhysioConcessionType>('NONE');
  const [visitFee, setVisitFee] = useState('600');
  const [visitRegion, setVisitRegion] = useState('');
  const [visitComplaint, setVisitComplaint] = useState('');
  const [visitCollectNow, setVisitCollectNow] = useState(false);
  const [visitPayMethod, setVisitPayMethod] = useState('CASH');
  const [savingVisit, setSavingVisit] = useState(false);

  // Clinical Assessment Modal (Body Pain Map + Contraindications + Templates + EN/NE Home Ex)
  const [assessVisit, setAssessVisit] = useState<PhysioVisit | null>(null);
  const [assessStatus, setAssessStatus] = useState('IN_ASSESSMENT');
  const [assessRegion, setAssessRegion] = useState('');
  const [assessPainPoints, setAssessPainPoints] = useState<BodyPainPoint[]>([]);
  const [assessContras, setAssessContras] = useState<string[]>([]);
  const [assessTemplate, setAssessTemplate] = useState('');
  const [assessComplaint, setAssessComplaint] = useState('');
  const [assessDiagnosis, setAssessDiagnosis] = useState('');
  const [assessVas, setAssessVas] = useState<number>(5);
  const [assessRom, setAssessRom] = useState('');
  const [assessMmt, setAssessMmt] = useState('4/5 (Good)');
  const [assessNotes, setAssessNotes] = useState('');
  const [assessHomeEx, setAssessHomeEx] = useState('');
  const [assessRightTab, setAssessRightTab] = useState<'emr' | 'outcome' | 'consent'>('emr');
  const [assessOutcomeScale, setAssessOutcomeScale] = useState<OutcomeScaleKey | null>(null);
  const [assessOutcomeScore, setAssessOutcomeScore] = useState<number | null>(null);
  const [assessOutcomeInterp, setAssessOutcomeInterp] = useState<string | null>(null);
  const [assessOutcomeAnswers, setAssessOutcomeAnswers] = useState<number[]>([]);
  const [assessConsentSigned, setAssessConsentSigned] = useState(false);
  const [assessConsentProc, setAssessConsentProc] = useState('Electrotherapy & Manual Physiotherapy');
  const [assessConsentSigner, setAssessConsentSigner] = useState('');
  const [assessConsentSig, setAssessConsentSig] = useState<string | null>(null);
  const [savingAssess, setSavingAssess] = useState(false);

  // Rehab Progress Chart & Discharge Summary Modal
  const [progressPlan, setProgressPlan] = useState<PhysioTreatmentPlan | null>(null);

  // New Plan Modal (supports PER_SESSION or PREPAID_PACKAGE)
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [planTherapist, setPlanTherapist] = useState('Dr. Rajesh Koirala');
  const [planDiagnosis, setPlanDiagnosis] = useState('');
  const [planRegion, setPlanRegion] = useState('');
  const [planModalities, setPlanModalities] = useState('UST (P2), IFT (P1), Therapeutic Exercise');
  const [planSessionsCount, setPlanSessionsCount] = useState('10');
  const [planFreq, setPlanFreq] = useState('DAILY');
  const [planBillingMode, setPlanBillingMode] = useState<'PER_SESSION' | 'PREPAID_PACKAGE'>('PER_SESSION');
  const [planPkgGross, setPlanPkgGross] = useState('4500');
  const [planPkgCollectNow, setPlanPkgCollectNow] = useState(false);
  const [planPkgPayMethod, setPlanPkgPayMethod] = useState('CASH');
  const [planConcession, setPlanConcession] = useState<PhysioConcessionType>('NONE');
  const [planBaselineVas, setPlanBaselineVas] = useState('7');
  const [planVisitId, setPlanVisitId] = useState<number | undefined>(undefined);
  const [savingPlan, setSavingPlan] = useState(false);

  // Log Therapy Session Modal (P1-P6 Matrix + Machine Params + Home Visit + Package Punch + Commission %)
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [sessionPlanObj, setSessionPlanObj] = useState<PhysioTreatmentPlan | null>(null);
  const [sessionVisitId, setSessionVisitId] = useState<number | undefined>(undefined);
  const [sessionTherapistId, setSessionTherapistId] = useState<number | undefined>(undefined);
  const [sessionTherapist, setSessionTherapist] = useState('Dr. Rajesh Koirala');
  const [sessionCareSetting, setSessionCareSetting] = useState<'CLINIC' | 'HOME_VISIT'>('CLINIC');
  const [sessionHomeAddress, setSessionHomeAddress] = useState('');
  const [sessionHomeFee, setSessionHomeFee] = useState('1000');
  const [sessionCommPct, setSessionCommPct] = useState('20');
  const [sessionConcession, setSessionConcession] = useState<PhysioConcessionType>('NONE');
  const [sessionPreVas, setSessionPreVas] = useState('6');
  const [sessionPostVas, setSessionPostVas] = useState('3');
  const [sessionRom, setSessionRom] = useState('');
  const [sessionNotes, setSessionNotes] = useState('');
  const [sessionSearch, setSessionSearch] = useState('');
  const [sessionCart, setSessionCart] = useState<SessionCartLine[]>([]);
  const [sessionCollectNow, setSessionCollectNow] = useState(false);
  const [sessionPayMethod, setSessionPayMethod] = useState('CASH');
  const [savingSession, setSavingSession] = useState(false);

  // Edit / Add Modality Modal
  const [editModality, setEditModality] = useState<PhysioModality | null>(null);
  const [modModalOpen, setModModalOpen] = useState(false);
  const [modCode, setModCode] = useState('');
  const [modName, setModName] = useState('');
  const [modCategory, setModCategory] = useState('ELECTROTHERAPY');
  const [modHasTiers, setModHasTiers] = useState(false);
  const [modP1, setModP1] = useState('150');
  const [modP2, setModP2] = useState('');
  const [modP3, setModP3] = useState('');
  const [modP4, setModP4] = useState('');
  const [modP5, setModP5] = useState('');
  const [modP6, setModP6] = useState('');
  const [modMins, setModMins] = useState('20');
  const [savingMod, setSavingMod] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [st, vs, pls, ses, cat, pay, hist, docsPage, hrList, prof] = await Promise.all([
        physioApi.stats(),
        physioApi.listVisits(),
        physioApi.listPlans(),
        physioApi.listSessions(),
        physioApi.listCatalog(false),
        physioApi.therapistPayouts({ from: payoutFrom, to: payoutTo }).catch(() => null),
        physioApi.settledPayoutHistory().catch(() => [] as PhysioSettledPayout[]),
        doctorsApi.list({ activeOnly: true, referrerType: 'DOCTOR', size: 200 }).catch(() => null),
        hrApi.listEmployees('ACTIVE').catch(() => [] as HrEmployee[]),
        settingsApi.getLaboratory().catch(() => settingsApi.getBranding().catch(() => null)) as Promise<any>,
      ]);
      setStats(st);
      setVisits(vs);
      setPlans(pls);
      setSessions(ses);
      setCatalog(cat);
      if (pay) setPayouts(pay);
      setSettledPayouts(hist);
      setHrEmployees(hrList);
      if (docsPage?.content) {
        setTherapists(docsPage.content);
        const firstDoc = docsPage.content[0];
        if (firstDoc) {
          setVisitDoctor((cur) => (cur && cur !== 'Dr. Rajesh Koirala' ? cur : firstDoc.fullName));
          setVisitDoctorId((cur) => cur ?? firstDoc.id);
          setPlanTherapist((cur) => (cur && cur !== 'Dr. Rajesh Koirala' ? cur : firstDoc.fullName));
          setSessionTherapist((cur) => (cur && cur !== 'Dr. Rajesh Koirala' ? cur : firstDoc.fullName));
          setSessionTherapistId((cur) => cur ?? firstDoc.id);
        }
      }
      if (prof) {
        setClinicInfo({
          name: prof.name || 'Physiotherapy Clinic',
          address: [prof.addressLine, prof.city].filter(Boolean).join(', '),
          phone: prof.phone || '',
          pan: prof.panNumber || '',
          regNo: prof.accreditationNumber || '',
        });
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load Physiotherapy workspace');
    } finally {
      setLoading(false);
    }
  }, [toast, payoutFrom, payoutTo]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Live patient search inside modals
  useEffect(() => {
    if (!patientQuery.trim() || pickedPatient) {
      setPatientResults([]);
      return;
    }
    const t = window.setTimeout(async () => {
      try {
        const res = await patientsApi.list({ query: patientQuery.trim(), size: 8, activeOnly: true });
        setPatientResults(res.content);
      } catch {
        setPatientResults([]);
      }
    }, 180);
    return () => window.clearTimeout(t);
  }, [patientQuery, pickedPatient]);

  const resetPatientPicker = () => {
    setPatientQuery('');
    setPatientResults([]);
    setPickedPatient(null);
  };

  // Unified Therapist Directory merging Doctors Directory + HR Staff Directory (PHYSIOTHERAPY / therapist staff)
  const unifiedTherapists = useMemo(() => {
    const list: Array<{
      key: string;
      doctorId?: number;
      hrEmployeeId?: number;
      employeeCode?: string;
      fullName: string;
      qualification?: string | null;
      specialization?: string | null;
      phone?: string | null;
      consultationFee?: number | null;
      commissionRate?: number | null;
      source: 'BOTH' | 'DOCTOR' | 'HR';
    }> = [];
    const seenNames = new Set<string>();

    for (const d of therapists) {
      const norm = d.fullName.trim().toLowerCase();
      seenNames.add(norm);
      const hrMatch = hrEmployees.find(
        (e) => e.doctorId === d.id || e.fullName.trim().toLowerCase() === norm,
      );
      list.push({
        key: `doc-${d.id}`,
        doctorId: d.id,
        hrEmployeeId: hrMatch?.id,
        employeeCode: hrMatch?.employeeCode,
        fullName: d.fullName,
        qualification: d.qualification,
        specialization: d.specialization,
        phone: d.phone || hrMatch?.phone,
        consultationFee: d.consultationFee,
        commissionRate: d.commissionRate,
        source: hrMatch ? 'BOTH' : 'DOCTOR',
      });
    }

    for (const e of hrEmployees) {
      const dept = `${e.departmentCode || ''} ${e.departmentName || ''} ${e.designation || ''}`.toLowerCase();
      const isPhysioStaff =
        dept.includes('physio') || dept.includes('therap') || dept.includes('rehab');
      if (!isPhysioStaff) continue;
      const norm = e.fullName.trim().toLowerCase();
      if (seenNames.has(norm)) continue;
      seenNames.add(norm);
      list.push({
        key: `hr-${e.id}`,
        doctorId: e.doctorId ?? undefined,
        hrEmployeeId: e.id,
        employeeCode: e.employeeCode,
        fullName: e.fullName,
        qualification: e.designation,
        specialization: e.departmentName || 'Physiotherapy',
        phone: e.phone,
        consultationFee: 600,
        commissionRate: null,
        source: 'HR',
      });
    }
    return list;
  }, [therapists, hrEmployees]);

  const handlePrintRxCard = async (visit?: PhysioVisit | null, plan?: PhysioTreatmentPlan | null) => {
    const pid = visit?.patientId ?? plan?.patientId;
    let portalUrl: string | null = null;
    if (pid) {
      try {
        const link = await patientsApi.portalLink(pid);
        portalUrl = link.url;
      } catch {
        portalUrl = null;
      }
    }
    await printPhysioPrescriptionAndCard({
      clinicName: clinicInfo.name,
      clinicAddress: clinicInfo.address,
      clinicPhone: clinicInfo.phone,
      clinicPan: clinicInfo.pan,
      visit,
      plan,
      portalUrl,
    });
  };

  // Patient contraindications lookup for live safety alert during therapy session logging
  const activePatientContraindications = useMemo(() => {
    if (!pickedPatient) return [];
    const matched = visits.find((v) => v.patientId === pickedPatient.id && v.contraindicationsJson);
    return parseContraindications(matched?.contraindicationsJson);
  }, [pickedPatient, visits]);

  // Computed Visit Net Fee
  const visitConcessionPct = CONCESSION_OPTIONS.find((c) => c.value === visitConcession)?.pct ?? 0;
  const visitGrossNum = Math.max(0, parseFloat(visitFee || '0') || 0);
  const visitDiscNum = Number(((visitGrossNum * visitConcessionPct) / 100).toFixed(2));
  const visitNetNum = Math.max(0, Number((visitGrossNum - visitDiscNum).toFixed(2)));

  // Computed Prepaid Package Net Fee
  const planConcessionPct = CONCESSION_OPTIONS.find((c) => c.value === planConcession)?.pct ?? 0;
  const planPkgGrossNum = Math.max(0, parseFloat(planPkgGross || '0') || 0);
  const planPkgDiscNum = Number(((planPkgGrossNum * planConcessionPct) / 100).toFixed(2));
  const planPkgNetNum = Math.max(0, Number((planPkgGrossNum - planPkgDiscNum).toFixed(2)));

  // Computed Session Net Fee (auto NPR 0 for modalities if covered by Prepaid Package!)
  const isPackageCovered =
    sessionPlanObj != null &&
    sessionPlanObj.billingMode === 'PREPAID_PACKAGE' &&
    sessionPlanObj.completedSessions < sessionPlanObj.plannedSessions;
  const sessionConcessionPct = CONCESSION_OPTIONS.find((c) => c.value === sessionConcession)?.pct ?? 0;
  const sessionModalitiesGross = sessionCart.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
  const sessionHomeFeeNum = sessionCareSetting === 'HOME_VISIT' ? Math.max(0, parseFloat(sessionHomeFee || '0') || 0) : 0;
  const sessionGrossNum = (isPackageCovered ? 0 : sessionModalitiesGross) + sessionHomeFeeNum;
  const sessionDiscNum = Number(((sessionGrossNum * sessionConcessionPct) / 100).toFixed(2));
  const sessionNetNum = Math.max(0, Number((sessionGrossNum - sessionDiscNum).toFixed(2)));

  const filteredCatalog = useMemo(() => {
    return catalog.filter((m) => {
      if (catFilter !== 'ALL' && m.category !== catFilter) return false;
      if (catSearch.trim()) {
        const q = catSearch.trim().toLowerCase();
        return m.name.toLowerCase().includes(q) || m.code.toLowerCase().includes(q);
      }
      return true;
    });
  }, [catalog, catFilter, catSearch]);

  const sessionPickerCatalog = useMemo(() => {
    const q = sessionSearch.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter((m) => m.name.toLowerCase().includes(q) || m.code.toLowerCase().includes(q));
  }, [catalog, sessionSearch]);

  const addModalityToSession = (m: PhysioModality, tier: (typeof TIERS)[number], price: number) => {
    setSessionCart((prev) => {
      const existing = prev.find((l) => l.modalityId === m.id && l.tierCode === tier);
      if (existing) {
        return prev.map((l) => (l.uid === existing.uid ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [
        ...prev,
        {
          uid: `${m.id}-${tier}-${Date.now()}`,
          modalityId: m.id,
          modalityCode: m.code,
          modalityName: m.name,
          tierCode: tier,
          unitPrice: price,
          durationMin: m.defaultDurationMin,
          quantity: 1,
          bodyArea: '',
          machineParams: DEFAULT_MACHINE_PARAMS[m.code] || '',
        },
      ];
    });
  };

  const openNewVisit = () => {
    resetPatientPicker();
    setVisitType('NEW_CONSULTATION');
    setVisitConcession('NONE');
    setVisitFee('600');
    setVisitRegion('');
    setVisitComplaint('');
    setVisitCollectNow(false);
    setVisitPayMethod('CASH');
    setVisitModalOpen(true);
  };

  const handleCreateVisit = async () => {
    if (!pickedPatient) {
      toast.error('Please select a registered patient');
      return;
    }
    setSavingVisit(true);
    try {
      await physioApi.createVisit({
        patientId: pickedPatient.id,
        doctorId: visitDoctorId,
        doctorName: visitDoctor.trim() || 'Physiotherapist',
        visitType,
        concessionType: visitConcession,
        concessionPercent: visitConcessionPct,
        chiefComplaint: visitComplaint.trim() || undefined,
        bodyRegion: visitRegion.trim() || undefined,
        consultationFee: visitGrossNum,
        paidAmount: visitCollectNow ? visitNetNum : 0,
        paymentMethod: visitCollectNow ? visitPayMethod : undefined,
      });
      toast.success(`Checked in ${pickedPatient.fullName}`);
      setVisitModalOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to create physiotherapy visit');
    } finally {
      setSavingVisit(false);
    }
  };

  const openAssessModal = (v: PhysioVisit) => {
    setAssessVisit(v);
    setAssessStatus(v.status === 'WAITING' ? 'IN_ASSESSMENT' : v.status);
    setAssessRegion(v.bodyRegion || '');
    setAssessPainPoints(parsePainMap(v.bodyPainMapJson));
    setAssessContras(parseContraindications(v.contraindicationsJson));
    setAssessTemplate(v.clinicalTemplate || '');
    setAssessComplaint(v.chiefComplaint || '');
    setAssessDiagnosis(v.diagnosis || '');
    setAssessVas(v.vasPainScore ?? 5);
    setAssessRom(v.romNotes || '');
    setAssessMmt(v.mmtGrade || '4/5 (Good)');
    setAssessNotes(v.clinicalNotes || '');
    setAssessHomeEx(v.homeExercisePlan || '');
    setAssessRightTab('emr');
    setAssessOutcomeScale((v.outcomeScale as OutcomeScaleKey) || null);
    setAssessOutcomeScore(v.outcomeScore ?? null);
    setAssessOutcomeInterp(v.outcomeInterpretation || null);
    setAssessOutcomeAnswers(parseOutcomeAnswers(v.outcomeAnswersJson));
    setAssessConsentSigned(Boolean(v.consentSigned));
    setAssessConsentProc(v.consentProcedure || 'Electrotherapy & Manual Physiotherapy');
    setAssessConsentSigner(v.consentSignerName || v.patientName);
    setAssessConsentSig(v.consentSignatureData || null);
  };

  const applyTemplate = (tplKey: string) => {
    const tpl = PHYSIO_TEMPLATES.find((x) => x.key === tplKey);
    if (!tpl) return;
    setAssessTemplate(tpl.key);
    setAssessRegion(tpl.bodyRegion);
    setAssessDiagnosis(tpl.diagnosis);
    setAssessRom(tpl.romNotes);
    setAssessMmt(tpl.mmtGrade);
    setAssessNotes(`Recommended Protocol: ${tpl.modalities}`);
    setAssessHomeEx(tpl.homeExerciseEnNe);
    toast.success(`Applied ${tpl.label} clinical template`);
  };

  const handlePainMapChange = (next: BodyPainPoint[]) => {
    setAssessPainPoints(next);
    if (next.length > 0) {
      setAssessRegion(next.map((p) => p.label).join(', '));
    }
  };

  const toggleContra = (key: string) => {
    setAssessContras((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleSaveAssessment = async (createPlanAfter = false) => {
    if (!assessVisit) return;
    setSavingAssess(true);
    try {
      const updated = await physioApi.updateVisitClinical(assessVisit.id, {
        status: assessStatus,
        bodyRegion: assessRegion.trim() || undefined,
        bodyPainMapJson: JSON.stringify(assessPainPoints),
        contraindicationsJson: JSON.stringify(assessContras),
        clinicalTemplate: assessTemplate || undefined,
        chiefComplaint: assessComplaint.trim() || undefined,
        diagnosis: assessDiagnosis.trim() || undefined,
        vasPainScore: assessVas,
        romNotes: assessRom.trim() || undefined,
        mmtGrade: assessMmt.trim() || undefined,
        clinicalNotes: assessNotes.trim() || undefined,
        homeExercisePlan: assessHomeEx.trim() || undefined,
        outcomeScale: assessOutcomeScale ?? '',
        outcomeScore: assessOutcomeScore,
        outcomeInterpretation: assessOutcomeInterp ?? '',
        outcomeAnswersJson: assessOutcomeAnswers.length > 0 ? JSON.stringify(assessOutcomeAnswers) : '',
        consentSigned: assessConsentSigned,
        consentProcedure: assessConsentProc,
        consentSignerName: assessConsentSigner.trim() || assessVisit.patientName,
        consentSignatureData: assessConsentSig ?? '',
      });
      toast.success(`Saved assessment for ${updated.patientName}`);
      setAssessVisit(null);
      await loadAll();
      if (createPlanAfter) {
        openNewPlanFromVisit(updated);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save assessment');
    } finally {
      setSavingAssess(false);
    }
  };

  const openNewPlanFromVisit = (v?: PhysioVisit) => {
    resetPatientPicker();
    if (v && v.patientId) {
      setPickedPatient({
        id: v.patientId,
        fullName: v.patientName,
        mrn: v.patientMrn || '',
        phone: v.patientPhone || '',
      } as PatientListItem);
      setPlanVisitId(v.id);
      setPlanTherapist(v.doctorName || 'Dr. Rajesh Koirala');
      setPlanDiagnosis(v.diagnosis || v.chiefComplaint || '');
      setPlanRegion(v.bodyRegion || '');
      setPlanConcession((v.concessionType as PhysioConcessionType) || 'NONE');
      setPlanBaselineVas(String(v.vasPainScore ?? 7));
    } else {
      setPlanVisitId(undefined);
      setPlanDiagnosis('');
      setPlanRegion('');
      setPlanConcession('NONE');
      setPlanBaselineVas('7');
    }
    setPlanSessionsCount('10');
    setPlanFreq('DAILY');
    setPlanBillingMode('PER_SESSION');
    setPlanPkgGross('4500');
    setPlanPkgCollectNow(false);
    setPlanModalOpen(true);
  };

  const handleCreatePlan = async () => {
    if (!pickedPatient) {
      toast.error('Select a patient');
      return;
    }
    if (!planDiagnosis.trim()) {
      toast.error('Enter diagnosis / rehab goal');
      return;
    }
    setSavingPlan(true);
    try {
      await physioApi.createPlan({
        patientId: pickedPatient.id,
        visitId: planVisitId,
        therapistName: planTherapist.trim() || 'Dr. Rajesh Koirala',
        diagnosis: planDiagnosis.trim(),
        bodyRegion: planRegion.trim() || undefined,
        recommendedModalities: planModalities.trim() || undefined,
        plannedSessions: parseInt(planSessionsCount || '10', 10) || 10,
        frequency: planFreq,
        billingMode: planBillingMode,
        packageGrossAmount: planBillingMode === 'PREPAID_PACKAGE' ? planPkgGrossNum : 0,
        packagePaidAmount: planBillingMode === 'PREPAID_PACKAGE' && planPkgCollectNow ? planPkgNetNum : 0,
        packagePaymentMethod: planBillingMode === 'PREPAID_PACKAGE' && planPkgCollectNow ? planPkgPayMethod : undefined,
        concessionType: planConcession,
        concessionPercent: planConcessionPct,
        baselineVasPain: parseInt(planBaselineVas || '6', 10) || 6,
      });
      toast.success(
        planBillingMode === 'PREPAID_PACKAGE'
          ? `Created Prepaid Package (${planSessionsCount} sessions) for ${pickedPatient.fullName}`
          : `Created Rehab Plan for ${pickedPatient.fullName}`,
      );
      setPlanModalOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to create rehab plan');
    } finally {
      setSavingPlan(false);
    }
  };

  const openSessionModal = (opts?: { plan?: PhysioTreatmentPlan; visit?: PhysioVisit }) => {
    resetPatientPicker();
    setSessionCart([]);
    setSessionSearch('');
    setSessionCollectNow(false);
    setSessionPayMethod('CASH');
    setSessionCareSetting('CLINIC');
    setSessionHomeAddress('');
    setSessionHomeFee('1000');
    setSessionCommPct('20');
    setSessionRom('');
    setSessionNotes('');
    if (opts?.plan) {
      if (opts.plan.patientId) {
        setPickedPatient({
          id: opts.plan.patientId,
          fullName: opts.plan.patientName,
          mrn: opts.plan.patientMrn || '',
          phone: opts.plan.patientPhone || '',
        } as PatientListItem);
      }
      setSessionPlanObj(opts.plan);
      setSessionVisitId(opts.plan.visitId ?? undefined);
      setSessionTherapist(opts.plan.therapistName || 'Dr. Rajesh Koirala');
      setSessionConcession((opts.plan.concessionType as PhysioConcessionType) || 'NONE');
      setSessionPreVas(String(opts.plan.latestVasPain ?? opts.plan.baselineVasPain ?? 6));
      setSessionPostVas(String(Math.max(0, (opts.plan.latestVasPain ?? 6) - 2)));
    } else if (opts?.visit) {
      if (opts.visit.patientId) {
        setPickedPatient({
          id: opts.visit.patientId,
          fullName: opts.visit.patientName,
          mrn: opts.visit.patientMrn || '',
          phone: opts.visit.patientPhone || '',
        } as PatientListItem);
      }
      setSessionPlanObj(null);
      setSessionVisitId(opts.visit.id);
      setSessionTherapist(opts.visit.doctorName || 'Dr. Rajesh Koirala');
      setSessionConcession((opts.visit.concessionType as PhysioConcessionType) || 'NONE');
      setSessionPreVas(String(opts.visit.vasPainScore ?? 6));
      setSessionPostVas(String(Math.max(0, (opts.visit.vasPainScore ?? 6) - 2)));
    } else {
      setSessionPlanObj(null);
      setSessionVisitId(undefined);
      setSessionConcession('NONE');
      setSessionPreVas('6');
      setSessionPostVas('3');
    }
    setSessionModalOpen(true);
  };

  const handleCreateSession = async () => {
    if (!pickedPatient) {
      toast.error('Please select a patient');
      return;
    }
    if (sessionCart.length === 0) {
      toast.error('Select at least one therapy modality from the P1–P6 rate card');
      return;
    }
    setSavingSession(true);
    try {
      await physioApi.createSession({
        patientId: pickedPatient.id,
        planId: sessionPlanObj?.id,
        visitId: sessionVisitId,
        therapistId: sessionTherapistId,
        therapistName: sessionTherapist.trim() || 'Dr. Rajesh Koirala',
        careSetting: sessionCareSetting,
        homeVisitAddress: sessionCareSetting === 'HOME_VISIT' ? sessionHomeAddress.trim() || undefined : undefined,
        homeVisitFee: sessionCareSetting === 'HOME_VISIT' ? sessionHomeFeeNum : 0,
        therapistCommissionPct: parseFloat(sessionCommPct || '0') || 0,
        preVasPain: parseInt(sessionPreVas, 10),
        postVasPain: parseInt(sessionPostVas, 10),
        romProgress: sessionRom.trim() || undefined,
        sessionNotes: sessionNotes.trim() || undefined,
        concessionType: sessionConcession,
        concessionPercent: sessionConcessionPct,
        paidAmount: sessionCollectNow ? sessionNetNum : 0,
        paymentMethod: sessionCollectNow ? sessionPayMethod : undefined,
        items: sessionCart.map((c) => ({
          modalityId: c.modalityId,
          modalityCode: c.modalityCode,
          modalityName: c.modalityName,
          tierCode: c.tierCode,
          bodyArea: c.bodyArea.trim() || undefined,
          machineParams: c.machineParams.trim() || undefined,
          durationMin: c.durationMin,
          unitPrice: c.unitPrice,
          quantity: c.quantity,
        })),
      });
      toast.success(
        isPackageCovered && sessionNetNum === 0
          ? `Punched Package Session #${(sessionPlanObj?.completedSessions ?? 0) + 1} (NPR 0 due)`
          : sessionCollectNow
            ? `Therapy session logged & ${formatMoney(sessionNetNum)} collected`
            : `Therapy session logged & sent to Billing Counter`,
      );
      setSessionModalOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to log therapy session');
    } finally {
      setSavingSession(false);
    }
  };

  const handleIssueVisitBill = async (v: PhysioVisit) => {
    try {
      const inv = await physioApi.issueVisitInvoice(v.id);
      toast.success(`Issued IRD Bill ${inv.invoiceNumber || '#' + inv.id}`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to issue bill');
    }
  };

  const handleIssuePlanBill = async (p: PhysioTreatmentPlan) => {
    try {
      const inv = await physioApi.issuePlanInvoice(p.id);
      toast.success(`Issued Prepaid Package IRD Bill ${inv.invoiceNumber || '#' + inv.id}`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to issue package bill');
    }
  };

  const handleIssueSessionBill = async (s: PhysioSession) => {
    try {
      const inv = await physioApi.issueSessionInvoice(s.id);
      toast.success(`Issued IRD Bill ${inv.invoiceNumber || '#' + inv.id}`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to issue bill');
    }
  };

  const handleSeedRateCard = async () => {
    try {
      const seeded = await physioApi.seedStandardRateCard();
      setCatalog(seeded);
      toast.success(`Loaded ${seeded.length} Physiotherapy modalities (P1–P6 rate card)`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to seed standard rate card');
    }
  };

  const openModalityModal = (m?: PhysioModality) => {
    if (m) {
      setEditModality(m);
      setModCode(m.code);
      setModName(m.name);
      setModCategory(m.category);
      setModHasTiers(m.hasTiers);
      setModP1(String(m.priceP1));
      setModP2(m.priceP2 != null ? String(m.priceP2) : '');
      setModP3(m.priceP3 != null ? String(m.priceP3) : '');
      setModP4(m.priceP4 != null ? String(m.priceP4) : '');
      setModP5(m.priceP5 != null ? String(m.priceP5) : '');
      setModP6(m.priceP6 != null ? String(m.priceP6) : '');
      setModMins(String(m.defaultDurationMin));
    } else {
      setEditModality(null);
      setModCode('');
      setModName('');
      setModCategory('ELECTROTHERAPY');
      setModHasTiers(false);
      setModP1('150');
      setModP2('');
      setModP3('');
      setModP4('');
      setModP5('');
      setModP6('');
      setModMins('20');
    }
    setModModalOpen(true);
  };

  const handleSaveModality = async () => {
    if (!modCode.trim() || !modName.trim()) {
      toast.error('Code and Name are required');
      return;
    }
    setSavingMod(true);
    try {
      const payload = {
        code: modCode.trim().toUpperCase(),
        name: modName.trim(),
        category: modCategory,
        hasTiers: modHasTiers,
        priceP1: parseFloat(modP1 || '0') || 0,
        priceP2: modHasTiers && modP2 ? parseFloat(modP2) : null,
        priceP3: modHasTiers && modP3 ? parseFloat(modP3) : null,
        priceP4: modHasTiers && modP4 ? parseFloat(modP4) : null,
        priceP5: modHasTiers && modP5 ? parseFloat(modP5) : null,
        priceP6: modHasTiers && modP6 ? parseFloat(modP6) : null,
        defaultDurationMin: parseInt(modMins || '20', 10) || 20,
        active: true,
      };
      if (editModality) {
        await physioApi.updateModality(editModality.id, payload);
        toast.success(`Updated ${payload.name}`);
      } else {
        await physioApi.createModality(payload);
        toast.success(`Added ${payload.name}`);
      }
      setModModalOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save modality');
    } finally {
      setSavingMod(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">Physiotherapy &amp; Rehabilitation</h1>
          <p className="mt-0.5 text-xs text-muted">
            Guided daily flow: Check-In → Assessment → Rehab Plan / Therapy → Billing &amp; Rx Card.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => void loadAll()} className="gap-1.5 text-muted hover:text-foreground">
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          <Button variant="secondary" size="sm" onClick={() => openSessionModal()} className="gap-1.5">
            <Activity className="h-3.5 w-3.5" />
            Log Direct Therapy
          </Button>
          <Button size="sm" onClick={openNewVisit} className="gap-1.5">
            <Plus className="h-3.5 w-3.5" />
            Check-In Patient
          </Button>
        </div>
      </div>

      {/* Interactive 4-Step Clinical Workflow Guide */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={openNewVisit}
          className="group flex items-center justify-between rounded-xl border border-border bg-surface px-3.5 py-3 text-left transition hover:border-primary/40 hover:bg-surface-muted/40 cursor-pointer"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-border bg-surface-muted font-mono text-[10px] text-foreground">1</span>
              Check-In
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-lg font-bold text-foreground tabular-nums">{stats?.todayVisits ?? 0}</span>
              <span className="truncate text-[11px] text-muted">{stats?.waitingVisits ?? 0} waiting</span>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-primary" />
        </button>

        <button
          type="button"
          onClick={() => setTab('desk')}
          className={`group flex items-center justify-between rounded-xl border px-3.5 py-3 text-left transition cursor-pointer ${
            activeTab === 'desk'
              ? 'border-primary/40 bg-surface'
              : 'border-border bg-surface hover:border-primary/30 hover:bg-surface-muted/40'
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-border bg-surface-muted font-mono text-[10px] text-foreground">2</span>
              Assess
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-lg font-bold text-foreground tabular-nums">
                {visits.filter((v) => v.status === 'WAITING' || v.status === 'IN_ASSESSMENT').length}
              </span>
              <span className="truncate text-[11px] text-muted">in queue today</span>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-primary" />
        </button>

        <button
          type="button"
          onClick={() => setTab('plans')}
          className={`group flex items-center justify-between rounded-xl border px-3.5 py-3 text-left transition cursor-pointer ${
            activeTab === 'plans' || activeTab === 'sessions'
              ? 'border-primary/40 bg-surface'
              : 'border-border bg-surface hover:border-primary/30 hover:bg-surface-muted/40'
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-border bg-surface-muted font-mono text-[10px] text-foreground">3</span>
              Rehab &amp; Therapy
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-lg font-bold text-foreground tabular-nums">{stats?.activePlans ?? 0}</span>
              <span className="truncate text-[11px] text-muted">{stats?.todaySessions ?? 0} sessions today</span>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-primary" />
        </button>

        <Link
          to="/app/billing-counter"
          className="group flex items-center justify-between rounded-xl border border-border bg-surface px-3.5 py-3 text-left transition hover:border-primary/40 hover:bg-surface-muted/40"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-border bg-surface-muted font-mono text-[10px] text-foreground">4</span>
              Billing
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-lg font-bold text-foreground tabular-nums">
                {formatMoney(stats?.todayRevenue ?? 0)}
              </span>
              {(stats?.unpaidPendingCount ?? 0) > 0 ? (
                <span className="truncate text-[11px] font-medium text-amber-600 dark:text-amber-400">
                  {stats?.unpaidPendingCount} unpaid
                </span>
              ) : (
                <span className="truncate text-[11px] text-muted">all settled</span>
              )}
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-primary" />
        </Link>
      </div>

      {/* Navigation Tabs: Primary Daily Work (left) vs Admin Setup (right) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-2">
        <div className="flex flex-wrap items-center gap-1">
          {[
            { key: 'desk' as PhysioTab, label: "Today's Queue", count: visits.length, icon: Stethoscope },
            { key: 'plans' as PhysioTab, label: 'Rehab Plans', count: plans.length, icon: CalendarCheck },
            { key: 'sessions' as PhysioTab, label: 'Session Log', count: sessions.length, icon: Activity },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-surface-muted hover:text-foreground'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                    active ? 'bg-white/20 text-primary-foreground' : 'bg-surface-muted text-foreground'
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {[
            { key: 'catalog' as PhysioTab, label: 'Rate Card (P1–P6)', count: catalog.length, icon: ClipboardList },
            { key: 'payouts' as PhysioTab, label: 'Therapist Payouts', count: payouts?.rows.length ?? 0, icon: BadgeDollarSign },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-surface text-muted-foreground hover:bg-surface-muted hover:text-foreground'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
                <span className="font-mono text-[10px] opacity-75">{t.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: PHYSIO DESK & QUEUE */}
      {activeTab === 'desk' && (
        <div className="space-y-3">
          {/* 1-Click Returning Rehab Patient Quick Punch Bar */}
          {plans.some((p) => p.status === 'ACTIVE') && (
            <Card className="p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                  <Zap className="h-3.5 w-3.5 text-primary" />
                  <span>Returning Rehab Patients</span>
                  <span className="text-[11px] text-muted">— click to punch today&apos;s therapy session in 1 step</span>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('plans')}
                  className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                >
                  View all plans →
                </button>
              </div>
              <div className="mt-2.5 flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 no-scrollbar sm:flex-wrap sm:overflow-visible">
                {plans
                  .filter((p) => p.status === 'ACTIVE')
                  .slice(0, 8)
                  .map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => openSessionModal({ plan: p })}
                      className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-border bg-surface-muted/40 px-2.5 py-1.5 text-xs transition hover:border-primary/50 hover:bg-surface cursor-pointer"
                    >
                      <span className="font-medium text-foreground">{p.patientName}</span>
                      <span className="font-mono text-[11px] text-muted">
                        Day {Math.min(p.plannedSessions, p.completedSessions + 1)}/{p.plannedSessions}
                      </span>
                      <ArrowRight className="h-3 w-3 text-muted" />
                    </button>
                  ))}
              </div>
            </Card>
          )}

        <Card className="overflow-visible">
          {openMenuVisitId != null && (
            <div
              className="fixed inset-0 z-20"
              onClick={() => setOpenMenuVisitId(null)}
              aria-hidden
            />
          )}
          {loading ? (
            <div className="p-8 text-center text-sm text-muted">Loading physiotherapy visits...</div>
          ) : visits.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <HeartPulse className="mx-auto h-8 w-8 text-muted/60" />
              <div className="text-sm font-semibold text-foreground">No physiotherapy visits yet</div>
              <p className="text-xs text-muted">
                Check in a patient for OPD consultation (NPR 600) or log a direct therapy session using the P1–P6 rate card.
              </p>
              <div className="pt-2 flex justify-center gap-2">
                <Button size="sm" onClick={openNewVisit}>New OPD Visit</Button>
                <Button size="sm" variant="secondary" onClick={() => openSessionModal()}>Log Therapy Session</Button>
              </div>
            </div>
          ) : (
            <>
              {/* Desktop / Laptop Responsive Table (fits cleanly 1024px–1920px with zero clipping) */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-surface-muted/40 text-[11px] font-medium uppercase tracking-wider text-muted">
                    <tr>
                      <th className="whitespace-nowrap px-3 py-3">Visit</th>
                      <th className="whitespace-nowrap px-3 py-3">Patient</th>
                      <th className="px-3 py-3">Region &amp; Diagnosis</th>
                      <th className="whitespace-nowrap px-3 py-3">Pain &amp; Safety</th>
                      <th className="whitespace-nowrap px-3 py-3 text-right">Fee</th>
                      <th className="hidden whitespace-nowrap px-3 py-3 xl:table-cell">Status</th>
                      <th className="whitespace-nowrap px-3 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {visits.map((v, idx) => {
                      const contras = parseContraindications(v.contraindicationsJson);
                      const matchedPlan = plans.find((p) => p.patientId === v.patientId && p.status === 'ACTIVE');
                      const payMeta = paymentStatusMeta(v.paymentStatus);
                      const stMeta = visitStatusMeta(v.status);
                      const concession = concessionBadge(v.concessionType, v.concessionPercent);
                      const needsAssess = v.status === 'WAITING';
                      const hasPlan = Boolean(matchedPlan);
                      const needsPlan = v.status === 'IN_ASSESSMENT' && !hasPlan;
                      const needsBill =
                        !v.invoiceId &&
                        v.netFee > 0 &&
                        v.paymentStatus !== 'PAID' &&
                        v.paymentStatus !== 'WAIVED';
                      const primaryAction = needsAssess
                        ? { label: 'Assess', variant: 'primary' as const, onClick: () => openAssessModal(v) }
                        : hasPlan && matchedPlan
                          ? {
                              label: `Day ${Math.min(matchedPlan.plannedSessions, matchedPlan.completedSessions + 1)}/${matchedPlan.plannedSessions}`,
                              variant: 'primary' as const,
                              onClick: () => openSessionModal({ plan: matchedPlan }),
                            }
                          : needsPlan
                            ? {
                                label: 'Therapy',
                                variant: 'primary' as const,
                                onClick: () => openSessionModal({ visit: v }),
                              }
                            : needsBill
                              ? {
                                  label: 'Collect',
                                  variant: 'primary' as const,
                                  onClick: () => void handleIssueVisitBill(v),
                                }
                              : {
                                  label: 'Print Rx',
                                  variant: 'secondary' as const,
                                  onClick: () => void handlePrintRxCard(v, matchedPlan),
                                };
                      const menuOpen = openMenuVisitId === v.id;
                      const openUpward = visits.length > 3 && idx >= visits.length - 2;

                      return (
                        <tr key={v.id} className="transition-colors hover:bg-surface-muted/35">
                          <td className="whitespace-nowrap px-3 py-3 align-middle">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border bg-surface font-mono text-[11px] font-semibold text-foreground">
                                {v.tokenNumber ?? '—'}
                              </span>
                              <div>
                                <div className="font-mono text-xs font-semibold text-foreground">
                                  {v.visitNumber}
                                </div>
                                <div className="flex items-center gap-1.5 text-[11px] text-muted">
                                  <span>{v.visitDate}</span>
                                  <span className="inline-flex items-center gap-1 xl:hidden">
                                    · <span className={`h-1.5 w-1.5 rounded-full ${stMeta.dot}`} /> {stMeta.label}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="max-w-[165px] px-3 py-3 align-middle xl:max-w-[195px]">
                            <div className="truncate font-medium text-foreground" title={v.patientName}>
                              {v.patientName}
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-muted">
                              <span className="font-mono">{v.patientMrn || '—'}</span>
                              {v.patientPhone ? <span> · {v.patientPhone}</span> : null}
                            </div>
                            {concession && <div className="mt-0.5">{concession}</div>}
                          </td>
                          <td className="max-w-[165px] px-3 py-3 align-middle xl:max-w-[215px]">
                            <div className="truncate font-medium text-foreground" title={v.bodyRegion || 'General Assessment'}>
                              {v.bodyRegion || 'General Assessment'}
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-muted" title={v.diagnosis || v.chiefComplaint || undefined}>
                              {v.diagnosis || v.chiefComplaint || 'Pending assessment'}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 align-middle">
                            <div className="flex items-center gap-2">
                              {v.vasPainScore != null ? (
                                <span className={`font-mono text-xs tabular-nums ${vasColor(v.vasPainScore)}`}>
                                  {v.vasPainScore}/10
                                </span>
                              ) : (
                                <span className="text-xs text-muted">—</span>
                              )}
                              {contras.length > 0 && (
                                <span
                                  title={contras.join(', ')}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400"
                                >
                                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                                  {contras.length}
                                </span>
                              )}
                            </div>
                            {(v.outcomeScale && v.outcomeScore != null) || v.consentSigned ? (
                              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
                                {v.outcomeScale && v.outcomeScore != null && (
                                  <span className="font-mono">
                                    {v.outcomeScale} {Math.round(v.outcomeScore)}%
                                  </span>
                                )}
                                {v.consentSigned && (
                                  <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
                                    <ShieldCheck className="h-3 w-3" />
                                  </span>
                                )}
                              </div>
                            ) : null}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-right align-middle">
                            <div className="font-mono text-xs font-semibold tabular-nums text-foreground">
                              {formatMoney(v.netFee)}
                            </div>
                            <div className={`mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium ${payMeta.text}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${payMeta.dot}`} aria-hidden />
                              {payMeta.label}
                            </div>
                          </td>
                          <td className="hidden whitespace-nowrap px-3 py-3 align-middle xl:table-cell">
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-medium text-foreground">
                              <span className={`h-1.5 w-1.5 rounded-full ${stMeta.dot}`} aria-hidden />
                              {stMeta.label}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-right align-middle">
                            <div className="relative inline-flex items-center justify-end gap-1">
                              <Button
                                size="sm"
                                variant={primaryAction.variant}
                                onClick={primaryAction.onClick}
                                className="h-8 gap-1 px-2.5"
                              >
                                <span>{primaryAction.label}</span>
                                {primaryAction.variant === 'primary' && <ArrowRight className="h-3 w-3" />}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 px-1.5 text-muted hover:text-foreground"
                                title="More actions"
                                aria-label="More actions"
                                onClick={() => setOpenMenuVisitId(menuOpen ? null : v.id)}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>

                              {menuOpen && (
                                <div
                                  className={`absolute right-0 z-30 w-56 rounded-xl border border-border bg-surface p-1 text-left shadow-lg ${
                                    openUpward ? 'bottom-full mb-1' : 'top-full mt-1'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuVisitId(null);
                                      openAssessModal(v);
                                    }}
                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-surface-muted cursor-pointer"
                                  >
                                    <Stethoscope className="h-3.5 w-3.5 text-muted" />
                                    {needsAssess ? 'Start Clinical Assessment' : 'Edit Assessment & Pain Map'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuVisitId(null);
                                      openSessionModal({ visit: v, plan: matchedPlan });
                                    }}
                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-surface-muted cursor-pointer"
                                  >
                                    <Activity className="h-3.5 w-3.5 text-muted" />
                                    Log Therapy Session (P1–P6)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuVisitId(null);
                                      openNewPlanFromVisit(v);
                                    }}
                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-surface-muted cursor-pointer"
                                  >
                                    <CalendarCheck className="h-3.5 w-3.5 text-muted" />
                                    Create Multi-Session Plan
                                  </button>
                                  <div className="my-1 border-t border-border" />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuVisitId(null);
                                      void handlePrintRxCard(v, matchedPlan);
                                    }}
                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-surface-muted cursor-pointer"
                                  >
                                    <Printer className="h-3.5 w-3.5 text-muted" />
                                    Print Rx &amp; QR Attendance Card
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuVisitId(null);
                                      sharePhysioWhatsApp({
                                        clinicName: clinicInfo.name,
                                        patientName: v.patientName,
                                        phone: v.patientPhone,
                                        diagnosis: v.diagnosis,
                                        modalities: matchedPlan?.recommendedModalities,
                                        homeExercise: v.homeExercisePlan,
                                      });
                                    }}
                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-surface-muted cursor-pointer"
                                  >
                                    <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                                    WhatsApp Home Exercises
                                  </button>
                                  {!v.invoiceId && v.netFee > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuVisitId(null);
                                        void handleIssueVisitBill(v);
                                      }}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-surface-muted cursor-pointer"
                                    >
                                      <Receipt className="h-3.5 w-3.5 text-muted" />
                                      Issue IRD Bill ({formatMoney(v.netFee)})
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile / Small Tablet Stacked Card View */}
              <div className="divide-y divide-border md:hidden">
                {visits.map((v) => {
                  const contras = parseContraindications(v.contraindicationsJson);
                  const matchedPlan = plans.find((p) => p.patientId === v.patientId && p.status === 'ACTIVE');
                  const payMeta = paymentStatusMeta(v.paymentStatus);
                  const stMeta = visitStatusMeta(v.status);
                  const concession = concessionBadge(v.concessionType, v.concessionPercent);
                  const needsAssess = v.status === 'WAITING';
                  const hasPlan = Boolean(matchedPlan);
                  const needsPlan = v.status === 'IN_ASSESSMENT' && !hasPlan;
                  const needsBill =
                    !v.invoiceId &&
                    v.netFee > 0 &&
                    v.paymentStatus !== 'PAID' &&
                    v.paymentStatus !== 'WAIVED';
                  const primaryAction = needsAssess
                    ? { label: 'Start Assessment', variant: 'primary' as const, onClick: () => openAssessModal(v) }
                    : hasPlan && matchedPlan
                      ? {
                          label: `Log Day ${Math.min(matchedPlan.plannedSessions, matchedPlan.completedSessions + 1)}/${matchedPlan.plannedSessions}`,
                          variant: 'primary' as const,
                          onClick: () => openSessionModal({ plan: matchedPlan }),
                        }
                      : needsPlan
                        ? {
                            label: 'Start Therapy',
                            variant: 'primary' as const,
                            onClick: () => openSessionModal({ visit: v }),
                          }
                        : needsBill
                          ? {
                              label: 'Collect Fee',
                              variant: 'primary' as const,
                              onClick: () => void handleIssueVisitBill(v),
                            }
                          : {
                              label: 'Print Rx & QR',
                              variant: 'secondary' as const,
                              onClick: () => void handlePrintRxCard(v, matchedPlan),
                            };
                  return (
                    <div key={v.id} className="space-y-2.5 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border bg-surface font-mono text-[11px] font-semibold">
                              {v.tokenNumber ?? '—'}
                            </span>
                            <span className="truncate font-semibold text-foreground">{v.patientName}</span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-muted">
                            <span className="font-mono">{v.visitNumber}</span> · {v.patientMrn || '—'}
                            {v.patientPhone ? ` · ${v.patientPhone}` : ''}
                          </div>
                          {concession && <div className="mt-0.5">{concession}</div>}
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-medium text-foreground">
                          <span className={`h-1.5 w-1.5 rounded-full ${stMeta.dot}`} />
                          {stMeta.label}
                        </span>
                      </div>

                      <div className="text-xs">
                        <div className="font-medium text-foreground">{v.bodyRegion || 'General Assessment'}</div>
                        <div className="text-muted">{v.diagnosis || v.chiefComplaint || 'Pending assessment'}</div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2.5">
                          {v.vasPainScore != null && (
                            <span className={`font-mono ${vasColor(v.vasPainScore)}`}>VAS {v.vasPainScore}/10</span>
                          )}
                          {contras.length > 0 && (
                            <span className="inline-flex items-center gap-1 font-medium text-rose-600 dark:text-rose-400">
                              <ShieldAlert className="h-3.5 w-3.5" /> {contras.length} Alert
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-foreground">{formatMoney(v.netFee)}</span>
                          <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${payMeta.text}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${payMeta.dot}`} />
                            {payMeta.label}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <Button size="sm" variant={primaryAction.variant} onClick={primaryAction.onClick} className="flex-1 gap-1">
                          {primaryAction.label}
                          {primaryAction.variant === 'primary' && <ArrowRight className="h-3.5 w-3.5" />}
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => openAssessModal(v)}>
                          Assess
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => void handlePrintRxCard(v, matchedPlan)} title="Print Rx & QR">
                          <Printer className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </Card>
        </div>
      )}

      {/* TAB 2: REHAB PLANS & PREPAID PACKAGES */}
      {activeTab === 'plans' && (
        <div className="space-y-3">
          {/* Missed-Session / Drop-Off Retention Radar */}
          {(() => {
            const overdueList = plans.filter((p) => p.overdue);
            if (overdueList.length === 0) return null;
            return (
              <Card className="border-amber-500/40 bg-amber-500/[0.06] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-600 dark:text-amber-400">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Missed-Session Retention Alerts ({overdueList.length}{' '}
                    {overdueList.length === 1 ? 'patient' : 'patients'} overdue for therapy)
                  </div>
                  <span className="text-[11px] text-muted">
                    Send 1-click bilingual WhatsApp follow-up to prevent treatment drop-off
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  {overdueList.map((op) => (
                    <div
                      key={`overdue-${op.id}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-surface p-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-foreground truncate">
                          {op.patientName}{' '}
                          <span className="ml-1 rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-600 dark:text-amber-400">
                            {op.daysSinceLastSession ?? 0}d overdue
                          </span>
                        </div>
                        <div className="text-[11px] text-muted truncate">
                          {op.diagnosis} · {op.completedSessions}/{op.plannedSessions} done · Last:{' '}
                          {op.lastSessionDate || op.startDate}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            shareMissedSessionWhatsApp({
                              clinicName: clinicInfo.name,
                              patientName: op.patientName,
                              phone: op.patientPhone,
                              diagnosis: op.diagnosis,
                              completedSessions: op.completedSessions,
                              plannedSessions: op.plannedSessions,
                              daysOverdue: op.daysSinceLastSession ?? 2,
                            })
                          }
                          className="gap-1 text-emerald-600 dark:text-emerald-400"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WhatsApp
                        </Button>
                        <Button size="sm" onClick={() => openSessionModal({ plan: op })}>
                          + Session
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            );
          })()}

          <div className="flex justify-end">
            <Button size="sm" onClick={() => openNewPlanFromVisit()} className="gap-1.5">
              <Plus className="h-3.5 w-3.5" />
              New Rehab Plan / Prepaid Package
            </Button>
          </div>
          {plans.length === 0 ? (
            <Card className="p-10 text-center text-sm text-muted">
              No active rehab plans yet. Create a 7 / 10 / 15-day treatment plan (Pay-Per-Session or Prepaid Package) to track attendance and VAS recovery.
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {plans.map((p) => {
                const pct = Math.min(100, Math.round((p.completedSessions / Math.max(1, p.plannedSessions)) * 100));
                const isPrepaid = p.billingMode === 'PREPAID_PACKAGE';
                const linkedVisit = visits.find((v) => v.id === p.visitId || v.patientId === p.patientId);
                return (
                  <Card key={p.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-primary">{p.planNumber}</span>
                          <span className="rounded border border-border bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                            {p.status}
                          </span>
                          {p.overdue && (
                            <span className="inline-flex items-center gap-0.5 rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                              <AlertTriangle className="h-2.5 w-2.5" />
                              {p.daysSinceLastSession}d overdue
                            </span>
                          )}
                          {isPrepaid ? (
                            <span className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                              <Package className="h-3 w-3" />
                              Prepaid Package · {formatMoney(p.packageNetAmount)} ({p.packagePaymentStatus})
                            </span>
                          ) : (
                            <span className="rounded border border-border px-1.5 py-0.5 text-[10px] text-muted">
                              Pay Per Session
                            </span>
                          )}
                          {concessionBadge(p.concessionType, p.concessionPercent)}
                        </div>
                        <div className="mt-1 text-sm font-bold text-foreground">{p.patientName}</div>
                        <div className="text-xs text-muted">
                          {p.diagnosis} {p.bodyRegion ? `· ${p.bodyRegion}` : ''}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                        <Button
                          size="sm"
                          variant="ghost"
                          title="VAS Progress Chart & Discharge Summary"
                          onClick={() => setProgressPlan(p)}
                          className="gap-1 text-emerald-600 dark:text-emerald-400"
                        >
                          <TrendingDown className="h-3.5 w-3.5" />
                          Progress
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          title="Print QR Attendance Card"
                          onClick={() => void handlePrintRxCard(linkedVisit, p)}
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </Button>
                        {isPrepaid && !p.packageInvoiceId && p.packageNetAmount > 0 && (
                          <Button size="sm" variant="secondary" onClick={() => void handleIssuePlanBill(p)}>
                            Bill Pkg
                          </Button>
                        )}
                        {p.status === 'ACTIVE' && (
                          <Button size="sm" onClick={() => openSessionModal({ plan: p })} className="gap-1">
                            <Activity className="h-3.5 w-3.5" />
                            {isPrepaid ? 'Punch Session' : 'Log Session'}
                          </Button>
                        )}
                      </div>
                    </div>

                    {p.recommendedModalities && (
                      <div className="text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">Protocol:</span> {p.recommendedModalities}
                      </div>
                    )}

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted">
                          Attendance: <strong className="font-mono text-foreground">{p.completedSessions} / {p.plannedSessions}</strong> sessions ({p.frequency.replace('_', ' ')})
                        </span>
                        {p.baselineVasPain != null && (
                          <span className="text-xs">
                            Pain VAS:{' '}
                            <strong className="font-mono text-foreground">{p.baselineVasPain}</strong>
                            {p.latestVasPain != null && p.latestVasPain !== p.baselineVasPain && (
                              <>
                                {' → '}
                                <strong className="font-mono text-success">{p.latestVasPain}</strong>
                              </>
                            )}
                          </span>
                        )}
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DAILY THERAPY SESSIONS & HOME VISITS */}
      {activeTab === 'sessions' && (
        <Card className="overflow-hidden">
          {sessions.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted">
              No therapy sessions logged yet. Click &ldquo;Log Therapy Session (P1–P6)&rdquo; to record clinic or home-visit therapy.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-muted/50 text-[11px] uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-4 py-3">Session # / Setting</th>
                    <th className="px-4 py-3">Patient &amp; Therapist</th>
                    <th className="px-4 py-3">Modalities &amp; Machine Params</th>
                    <th className="px-4 py-3">Pre → Post VAS</th>
                    <th className="px-4 py-3 text-right">Net / Comm.</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-surface-muted/25">
                      <td className="px-4 py-3">
                        <div className="font-mono font-semibold text-foreground">{s.sessionNumber}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-muted">
                          <span>{s.sessionDate}</span>
                          {s.sessionIndex && <span>· Day #{s.sessionIndex}</span>}
                          {s.careSetting === 'HOME_VISIT' && (
                            <span className="inline-flex items-center gap-0.5 rounded border border-violet-200 bg-violet-50 px-1 py-0.2 font-semibold text-violet-700 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-300">
                              <Home className="h-2.5 w-2.5" />
                              Home Visit
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground">{s.patientName}</div>
                        <div className="text-[11px] text-muted">{s.therapistName}</div>
                        <div className="mt-0.5">{concessionBadge(s.concessionType, s.concessionPercent)}</div>
                      </td>
                      <td className="px-4 py-3 max-w-md">
                        <div className="flex flex-wrap gap-1">
                          {s.items.map((it) => (
                            <span
                              key={it.id}
                              title={it.machineParams || undefined}
                              className="inline-flex items-center gap-1 rounded border border-border bg-surface-muted/70 px-1.5 py-0.5 text-[10px] font-medium"
                            >
                              <span className="font-semibold text-foreground">{it.modalityCode}</span>
                              <span className="text-primary font-mono">{it.tierCode}</span>
                              {!s.coveredByPackage && <span className="text-muted font-mono">{formatMoney(it.lineTotal)}</span>}
                            </span>
                          ))}
                        </div>
                        {s.items.some((i) => i.machineParams) && (
                          <div className="mt-1 truncate text-[10px] text-muted">
                            {s.items.filter((i) => i.machineParams).map((i) => `${i.modalityCode}: ${i.machineParams}`).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {s.preVasPain != null ? (
                          <span>
                            <span className={vasColor(s.preVasPain)}>{s.preVasPain}</span>
                            {' → '}
                            <span className={vasColor(s.postVasPain)}>{s.postVasPain ?? '—'}</span>
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-mono font-semibold text-foreground tabular-nums">
                          {formatMoney(s.netAmount)}
                        </div>
                        {s.therapistCommissionAmount > 0 && (
                          <div className="text-[10px] text-muted">
                            Comm: {formatMoney(s.therapistCommissionAmount)} ({s.therapistCommissionPct}%)
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {(() => {
                          const pm = paymentStatusMeta(s.paymentStatus);
                          return (
                            <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${pm.text}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${pm.dot}`} aria-hidden />
                              {pm.label}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {!s.invoiceId && s.netAmount > 0 ? (
                          <Button size="sm" variant="secondary" onClick={() => void handleIssueSessionBill(s)}>
                            Issue IRD Bill
                          </Button>
                        ) : s.invoiceNumber ? (
                          <span className="font-mono text-[11px] text-muted">{s.invoiceNumber}</span>
                        ) : (
                          <CheckCircle2 className="ml-auto h-4 w-4 text-success" />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* TAB 4: P1-P6 MATRIX RATE CARD */}
      {activeTab === 'catalog' && (
        <div className="space-y-3">
          <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative min-w-[220px] max-w-xs flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input
                  className="pl-9 h-9 text-xs"
                  placeholder="Search modality (UST, IFT, TENS, Laser...)"
                  value={catSearch}
                  onChange={(e) => setCatSearch(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setCatFilter(k)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition ${
                      catFilter === k
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-surface text-foreground hover:bg-surface-muted'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  printCitizenCharterPoster({
                    clinicName: clinicInfo.name,
                    clinicAddress: clinicInfo.address,
                    clinicPhone: clinicInfo.phone,
                    clinicPan: clinicInfo.pan,
                    clinicReg: clinicInfo.regNo,
                    catalog,
                  })
                }
                className="gap-1.5"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Citizen Charter (वडा-पत्र)
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void handleSeedRateCard()} className="gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                Load 27 Standard Modalities
              </Button>
              <Button size="sm" onClick={() => openModalityModal()} className="gap-1.5">
                <Plus className="h-3.5 w-3.5" />
                Add Modality
              </Button>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-muted/50 text-[11px] uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Treatment / Modality</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-3 py-3 text-right">P1</th>
                    <th className="px-3 py-3 text-right">P2</th>
                    <th className="px-3 py-3 text-right">P3</th>
                    <th className="px-3 py-3 text-right">P4</th>
                    <th className="px-3 py-3 text-right">P5</th>
                    <th className="px-3 py-3 text-right">P6</th>
                    <th className="px-3 py-3 text-right">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredCatalog.map((m) => (
                    <tr key={m.id} className="hover:bg-surface-muted/25">
                      <td className="px-4 py-2.5 font-mono font-semibold text-primary">{m.code}</td>
                      <td className="px-4 py-2.5 font-medium text-foreground">{m.name}</td>
                      <td className="px-4 py-2.5 text-muted">{CATEGORY_LABELS[m.category] || m.category}</td>
                      {TIERS.map((tier) => {
                        const val = priceOfTier(m, tier);
                        return (
                          <td key={tier} className="px-3 py-2.5 text-right font-mono tabular-nums">
                            {val != null ? (
                              <span className="font-semibold text-foreground">{val}</span>
                            ) : (
                              <span className="text-muted/40">—</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-3 py-2.5 text-right">
                        <Button size="sm" variant="ghost" onClick={() => openModalityModal(m)}>
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 5: THERAPIST PRODUCTIVITY & COMMISSION PAYOUTS */}
      {activeTab === 'payouts' && (
        <div className="space-y-4">
          <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-foreground">Physiotherapist Directory, Productivity &amp; Commission Payouts</div>
              <div className="text-xs text-muted">Add physiotherapists, track clinic/home-visit sessions, compute 15% Nepal TDS, and post payouts to GL.</div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => setAddTherapistOpen(true)} className="gap-1.5">
                <Plus className="h-3.5 w-3.5" />
                Add Therapist
              </Button>
              <Input type="date" className="h-8 w-36 text-xs" value={payoutFrom} onChange={(e) => setPayoutFrom(e.target.value)} />
              <span className="text-xs text-muted">to</span>
              <Input type="date" className="h-8 w-36 text-xs" value={payoutTo} onChange={(e) => setPayoutTo(e.target.value)} />
              <Button size="sm" variant="secondary" onClick={() => void loadAll()}>Apply</Button>
            </div>
          </Card>

          {/* Registered Clinic Therapists Strip (Doctors + HR Staff Directory) */}
          <Card className="p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Active Clinic Physiotherapists ({unifiedTherapists.length})
              </div>
              <div className="flex items-center gap-3">
                <Link to="/app/hr" className="text-[11px] font-semibold text-primary hover:underline">
                  HR Staff Directory →
                </Link>
                <Link to="/app/doctors" className="text-[11px] font-semibold text-primary hover:underline">
                  Doctors Directory →
                </Link>
              </div>
            </div>
            {unifiedTherapists.length === 0 ? (
              <div className="text-xs text-muted">
                No physiotherapists added yet. Click <strong>+ Add Therapist</strong> to add your team to both Clinical Directory &amp; HR Staff Directory.
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {unifiedTherapists.map((t) => (
                  <div
                    key={t.key}
                    className="rounded-lg border border-border/80 bg-surface-muted/30 px-3 py-1.5 text-xs flex items-center gap-2.5"
                  >
                    <div>
                      <div className="flex items-center gap-1.5 font-semibold text-foreground">
                        <span>{t.fullName}</span>
                        {t.employeeCode && (
                          <span className="rounded bg-emerald-500/12 border border-emerald-500/30 px-1.5 py-0.2 font-mono text-[9.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                            HR · {t.employeeCode}
                          </span>
                        )}
                      </div>
                      <div className="text-[10.5px] text-muted">
                        {[t.qualification, t.specialization, t.phone].filter(Boolean).join(' · ') || 'Physiotherapist'}
                      </div>
                    </div>
                    <div className="text-right font-mono text-[10.5px] border-l border-border/60 pl-2">
                      {t.consultationFee != null && <div className="text-foreground">OPD {formatMoney(t.consultationFee)}</div>}
                      {t.commissionRate != null && <div className="text-primary font-semibold">{t.commissionRate}% comm</div>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card className="p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Total Sessions</div>
              <div className="mt-1 font-mono text-xl font-bold text-foreground">{payouts?.totalSessions ?? 0}</div>
              <div className="text-[11px] text-muted">{payouts?.totalHomeVisits ?? 0} home visits</div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Session Revenue</div>
              <div className="mt-1 font-mono text-xl font-bold text-foreground">{formatMoney(payouts?.totalRevenue ?? 0)}</div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Gross Commission</div>
              <div className="mt-1 font-mono text-xl font-bold text-primary">{formatMoney(payouts?.totalCommission ?? 0)}</div>
              <div className="text-[11px] text-muted">TDS (15%): {formatMoney(payouts?.totalTds ?? 0)}</div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Net Payable to Therapists</div>
              <div className="mt-1 font-mono text-xl font-bold text-success">{formatMoney(payouts?.totalNetPayable ?? 0)}</div>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-muted/50 text-[11px] uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-4 py-3">Physiotherapist</th>
                    <th className="px-3 py-3 text-right">Clinic</th>
                    <th className="px-3 py-3 text-right">Home Visits</th>
                    <th className="px-3 py-3 text-right">Package</th>
                    <th className="px-3 py-3 text-right">Net Billed</th>
                    <th className="px-3 py-3 text-right">Commission</th>
                    <th className="px-3 py-3 text-right">TDS (15%)</th>
                    <th className="px-4 py-3 text-right">Net Payable</th>
                    <th className="px-4 py-3 text-right">GL Settlement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {!payouts || payouts.rows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-muted">
                        No sessions recorded in this date range.
                      </td>
                    </tr>
                  ) : (
                    payouts.rows.map((r) => (
                      <tr key={r.therapistName} className="hover:bg-surface-muted/25">
                        <td className="px-4 py-3 font-semibold text-foreground">{r.therapistName}</td>
                        <td className="px-3 py-3 text-right font-mono">{r.clinicSessions}</td>
                        <td className="px-3 py-3 text-right font-mono">{r.homeVisits}</td>
                        <td className="px-3 py-3 text-right font-mono">{r.packageSessions}</td>
                        <td className="px-3 py-3 text-right font-mono">{formatMoney(r.totalNetBilled)}</td>
                        <td className="px-3 py-3 text-right font-mono font-semibold text-primary">{formatMoney(r.commissionEarned)}</td>
                        <td className="px-3 py-3 text-right font-mono text-muted">{formatMoney(r.tdsAmount)}</td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-success">{formatMoney(r.netPayable)}</td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={r.commissionEarned <= 0}
                            onClick={() => {
                              setSettleTarget(r);
                              setSettleMethod('BANK_TRANSFER');
                              setSettleRef('');
                              setSettleNotes('');
                            }}
                          >
                            Pay &amp; Post to GL
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Settled Payouts Posted to GL Accounting */}
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-foreground">
                  Settled Therapist Payouts (Posted to GL Accounting)
                </div>
                <div className="text-[11px] text-muted">
                  Auto-posts DR 5230 Physio Commission Expense / CR Cash-Bank + CR 2110 TDS Payable (15%).
                </div>
              </div>
              <Link
                to="/app/accounting"
                className="text-xs font-semibold text-primary hover:underline"
              >
                Open General Ledger →
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-muted/50 text-[11px] uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-4 py-2.5">Payout #</th>
                    <th className="px-4 py-2.5">Therapist &amp; Period</th>
                    <th className="px-3 py-2.5 text-right">Gross</th>
                    <th className="px-3 py-2.5 text-right">15% TDS</th>
                    <th className="px-3 py-2.5 text-right">Net Paid</th>
                    <th className="px-3 py-2.5">Mode / Ref</th>
                    <th className="px-4 py-2.5 text-right">GL Journal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {settledPayouts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-muted">
                        No therapist payouts settled to GL yet. Click &ldquo;Pay &amp; Post to GL&rdquo; above to settle a therapist&rsquo;s commission.
                      </td>
                    </tr>
                  ) : (
                    settledPayouts.map((sp) => (
                      <tr key={sp.id} className="hover:bg-surface-muted/25">
                        <td className="px-4 py-2.5 font-mono font-semibold text-primary">{sp.payoutNumber}</td>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-foreground">{sp.therapistName}</div>
                          <div className="text-[10.5px] text-muted">
                            {sp.fromDate} → {sp.toDate} · {sp.sessionCount} sessions
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">{formatMoney(sp.grossCommission)}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-muted">{formatMoney(sp.tdsAmount)}</td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-success">{formatMoney(sp.netPayable)}</td>
                        <td className="px-3 py-2.5 text-muted">
                          {sp.paymentMethod.replace('_', ' ')}
                          {sp.referenceNumber ? ` · ${sp.referenceNumber}` : ''}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {sp.journalEntryId ? (
                            <Link
                              to="/app/accounting"
                              className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              JE #{sp.journalEntryId}
                            </Link>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* MODAL 1: NEW PHYSIO OPD VISIT */}
      <Modal
        open={visitModalOpen}
        onClose={() => !savingVisit && setVisitModalOpen(false)}
        title="New Physiotherapy OPD Visit"
        description="Register consultation check-in (default OPD charge NPR 600) with Senior Citizen 15% or Indigent 100% concession"
        size="lg"
        footer={
          <div className="flex w-full items-center justify-between gap-3">
            <div className="text-xs text-muted">
              Net OPD Fee:{' '}
              <strong className="font-mono text-base font-bold text-foreground tabular-nums">
                {formatMoney(visitNetNum)}
              </strong>
              {visitDiscNum > 0 && (
                <span className="ml-2 text-success">(Saved {formatMoney(visitDiscNum)})</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={() => setVisitModalOpen(false)} disabled={savingVisit}>
                Cancel
              </Button>
              <Button onClick={() => void handleCreateVisit()} disabled={savingVisit}>
                {savingVisit ? 'Checking in...' : visitCollectNow ? `Check In & Collect ${formatMoney(visitNetNum)}` : 'Check In (Send to Billing)'}
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted">Patient *</label>
            {pickedPatient ? (
              <div className="flex items-center justify-between rounded-lg border border-primary/40 bg-primary/5 px-3 py-2 text-xs">
                <div>
                  <span className="font-semibold text-foreground">{pickedPatient.fullName}</span>
                  <span className="ml-2 font-mono text-muted">{pickedPatient.mrn}</span>
                  {pickedPatient.phone && <span className="ml-2 text-muted">· {pickedPatient.phone}</span>}
                </div>
                <button type="button" onClick={resetPatientPicker} className="text-xs font-medium text-primary hover:underline cursor-pointer">
                  Change
                </button>
              </div>
            ) : (
              <div className="relative">
                <Input placeholder="Search patient by name, MRN, or phone..." value={patientQuery} onChange={(e) => setPatientQuery(e.target.value)} />
                {patientResults.length > 0 && (
                  <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-border bg-surface shadow-lg divide-y divide-border/60">
                    {patientResults.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setPickedPatient(p);
                          setPatientResults([]);
                        }}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-surface-muted cursor-pointer"
                      >
                        <span className="font-medium text-foreground">{p.fullName}</span>
                        <span className="font-mono text-muted">{p.mrn} · {p.phone}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="block text-xs font-medium text-muted">Physiotherapist / Doctor</label>
                <button
                  type="button"
                  onClick={() => setAddTherapistOpen(true)}
                  className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  + Add Therapist
                </button>
              </div>
              {unifiedTherapists.length > 0 ? (
                <select
                  value={visitDoctor}
                  onChange={(e) => {
                    const name = e.target.value;
                    setVisitDoctor(name);
                    const found = unifiedTherapists.find((d) => d.fullName === name);
                    setVisitDoctorId(found?.doctorId);
                    if (found?.consultationFee != null && found.consultationFee > 0) {
                      setVisitFee(String(found.consultationFee));
                    }
                  }}
                  className="h-9 w-full rounded-lg border border-input bg-surface px-2.5 text-xs text-foreground"
                >
                  {unifiedTherapists.map((d) => (
                    <option key={d.key} value={d.fullName}>
                      {d.fullName}{d.qualification ? ` (${d.qualification})` : ''}{d.employeeCode ? ` · ${d.employeeCode}` : ''}
                    </option>
                  ))}
                  {!unifiedTherapists.some((d) => d.fullName === visitDoctor) && visitDoctor && (
                    <option value={visitDoctor}>{visitDoctor}</option>
                  )}
                </select>
              ) : (
                <Input value={visitDoctor} onChange={(e) => setVisitDoctor(e.target.value)} />
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Visit Type</label>
              <Select
                value={visitType}
                onChange={(e) => setVisitType(e.target.value)}
                options={[
                  { value: 'NEW_CONSULTATION', label: 'New OPD Consultation' },
                  { value: 'FOLLOW_UP', label: 'Follow-Up Assessment' },
                  { value: 'THERAPY_ONLY', label: 'Direct Therapy Check-In' },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Body Region / Area</label>
              <Input placeholder="e.g. Lumbar Spine, Right Shoulder, Left Knee" value={visitRegion} onChange={(e) => setVisitRegion(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">OPD Charge (NPR)</label>
              <Input type="number" className="font-mono" value={visitFee} onChange={(e) => setVisitFee(e.target.value)} />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted">Chief Complaint</label>
            <Input placeholder="e.g. Lower back pain radiating to left leg for 2 weeks" value={visitComplaint} onChange={(e) => setVisitComplaint(e.target.value)} />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Concession / Citizen Charter Policy</label>
              <Select
                value={visitConcession}
                onChange={(e) => setVisitConcession(e.target.value as PhysioConcessionType)}
                options={CONCESSION_OPTIONS.map((c) => ({ value: c.value, label: c.label }))}
              />
            </div>
            <div className="flex flex-col justify-end">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                <input type="checkbox" checked={visitCollectNow} onChange={(e) => setVisitCollectNow(e.target.checked)} />
                Collect payment at Physio Desk now (otherwise sends to Billing Counter)
              </label>
              {visitCollectNow && (
                <div className="mt-2">
                  <Select
                    size="sm"
                    value={visitPayMethod}
                    onChange={(e) => setVisitPayMethod(e.target.value)}
                    options={[
                      { value: 'CASH', label: 'Cash' },
                      { value: 'DIGITAL_WALLET', label: 'QR / Fonepay / eSewa' },
                      { value: 'CARD', label: 'Card POS' },
                    ]}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </Modal>

      {/* MODAL 2: WIDE 2-COLUMN CLINICAL ASSESSMENT (BODY PAIN MAP + CONTRAINDICATIONS + TEMPLATES + EN/NE HOME EX) */}
      <Modal
        open={Boolean(assessVisit)}
        onClose={() => !savingAssess && setAssessVisit(null)}
        title={`Physiotherapy Clinical Assessment · ${assessVisit?.patientName || ''}`}
        description={assessVisit ? `${assessVisit.visitNumber} · ${assessVisit.patientMrn || ''}` : undefined}
        size="2xl"
        flush
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {assessVisit && (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void handlePrintRxCard(
                        {
                          ...assessVisit,
                          bodyRegion: assessRegion,
                          bodyPainMapJson: JSON.stringify(assessPainPoints),
                          contraindicationsJson: JSON.stringify(assessContras),
                          diagnosis: assessDiagnosis,
                          vasPainScore: assessVas,
                          romNotes: assessRom,
                          mmtGrade: assessMmt,
                          clinicalNotes: assessNotes,
                          homeExercisePlan: assessHomeEx,
                        },
                        plans.find((p) => p.patientId === assessVisit.patientId),
                      )
                    }
                    className="gap-1.5"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print Rx &amp; Card
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      sharePhysioWhatsApp({
                        clinicName: clinicInfo.name,
                        patientName: assessVisit.patientName,
                        phone: assessVisit.patientPhone,
                        diagnosis: assessDiagnosis,
                        modalities: assessNotes,
                        homeExercise: assessHomeEx,
                      })
                    }
                    className="gap-1.5"
                  >
                    <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                    WhatsApp Exercises
                  </Button>
                  {assessVisit.patientId && modules.hasPathology && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setAssessVisit(null);
                        navigate(`/app/orders/new?patientId=${assessVisit.patientId}`);
                      }}
                    >
                      + Order Lab
                    </Button>
                  )}
                  {assessVisit.patientId && modules.hasRadiology && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setAssessVisit(null);
                        navigate(`/app/radiology?patientId=${assessVisit.patientId}`);
                      }}
                    >
                      + X-Ray / MRI
                    </Button>
                  )}
                  {assessVisit.patientId && modules.hasPharmacy && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setAssessVisit(null);
                        navigate(`/app/pharmacy/pos?patientId=${assessVisit.patientId}`);
                      }}
                    >
                      + Pharmacy Rx
                    </Button>
                  )}
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={() => setAssessVisit(null)} disabled={savingAssess}>
                Cancel
              </Button>
              <Button variant="secondary" onClick={() => void handleSaveAssessment(true)} disabled={savingAssess}>
                Save &amp; Create Rehab Plan
              </Button>
              <Button onClick={() => void handleSaveAssessment(false)} disabled={savingAssess}>
                {savingAssess ? 'Saving...' : 'Save Assessment'}
              </Button>
            </div>
          </div>
        }
      >
        {assessVisit && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 p-4">
            {/* LEFT: 3D Interactive Body Pain Map & Safety Contraindications */}
            <div className="lg:col-span-5 space-y-3.5">
              <BodyPainMap points={assessPainPoints} onChange={handlePainMapChange} />

              <div className="rounded-2xl border border-danger/35 bg-danger/[0.04] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold tracking-tight text-danger">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    Safety Checklist (Electrotherapy)
                  </div>
                  {assessContras.length > 0 && (
                    <span className="rounded-full bg-danger/15 px-2 py-0.5 text-[10px] font-bold text-danger">
                      {assessContras.length} Flagged
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {CONTRAINDICATIONS.map((c) => {
                    const active = assessContras.includes(c.key);
                    return (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => toggleContra(c.key)}
                        className={`flex items-center gap-2 rounded-full border px-2.5 py-1.5 text-left text-[11px] font-medium transition-all cursor-pointer ${
                          active
                            ? 'border-danger bg-danger/15 text-danger font-semibold shadow-[0_0_12px_rgba(239,68,68,0.18)]'
                            : 'border-danger/25 bg-surface/60 text-foreground/85 hover:border-danger/60 hover:bg-danger/5'
                        }`}
                      >
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full border ${
                            active
                              ? 'border-danger bg-danger shadow-[0_0_6px_rgba(239,68,68,0.8)]'
                              : 'border-danger/60 bg-transparent'
                          }`}
                        />
                        <span className="truncate">{c.label}</span>
                      </button>
                    );
                  })}
                </div>
                <ContraindicationBanner items={assessContras} />
              </div>
            </div>

            {/* RIGHT: Clinical EMR / Outcome Scores (ODI-WOMAC-SPADI-NDI) / Digital Consent */}
            <div className="lg:col-span-7 space-y-3.5">
              {/* Right Panel Mode Tabs */}
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border/70 bg-surface-muted/30 p-1">
                <button
                  type="button"
                  onClick={() => setAssessRightTab('emr')}
                  className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    assessRightTab === 'emr'
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  Clinical EMR &amp; Rx
                </button>
                <button
                  type="button"
                  onClick={() => setAssessRightTab('outcome')}
                  className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    assessRightTab === 'outcome'
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  <span>Outcome Score</span>
                  {assessOutcomeScale && assessOutcomeScore != null && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${
                        assessRightTab === 'outcome'
                          ? 'bg-white/20 text-white'
                          : 'bg-primary/15 text-primary'
                      }`}
                    >
                      {assessOutcomeScale} {Math.round(assessOutcomeScore)}%
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setAssessRightTab('consent')}
                  className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    assessRightTab === 'consent'
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  <span>Digital Consent</span>
                  {assessConsentSigned && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                        assessRightTab === 'consent'
                          ? 'bg-white/20 text-white'
                          : 'bg-emerald-500/15 text-emerald-500'
                      }`}
                    >
                      ✓
                    </span>
                  )}
                </button>
              </div>

              {assessRightTab === 'outcome' && (
                <OutcomeScorePanel
                  scale={assessOutcomeScale}
                  answers={assessOutcomeAnswers}
                  onChange={(next) => {
                    setAssessOutcomeScale(next.scale);
                    setAssessOutcomeScore(next.score);
                    setAssessOutcomeInterp(next.interpretation);
                    setAssessOutcomeAnswers(next.answers);
                  }}
                />
              )}

              {assessRightTab === 'consent' && (
                <DigitalConsentPad
                  patientName={assessVisit.patientName}
                  signed={assessConsentSigned}
                  procedure={assessConsentProc}
                  signerName={assessConsentSigner}
                  signatureData={assessConsentSig}
                  signedAt={assessVisit.consentSignedAt}
                  onChange={(next) => {
                    setAssessConsentSigned(next.signed);
                    setAssessConsentProc(next.procedure);
                    setAssessConsentSigner(next.signerName);
                    setAssessConsentSig(next.signatureData);
                  }}
                />
              )}

              {assessRightTab === 'emr' && (
                <>
              {/* 1-Click Clinical Protocol Templates Card */}
              <div className="rounded-2xl border border-border/70 bg-surface-muted/20 p-3.5 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  1-Click Clinical Protocol Templates
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PHYSIO_TEMPLATES.map((tpl) => {
                    const active = assessTemplate === tpl.key;
                    return (
                      <button
                        key={tpl.key}
                        type="button"
                        onClick={() => applyTemplate(tpl.key)}
                        className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-all cursor-pointer ${
                          active
                            ? 'border-primary bg-primary text-primary-foreground shadow-[0_0_14px_rgba(37,99,235,0.35)]'
                            : 'border-border/80 bg-surface text-foreground/90 hover:border-primary/60 hover:bg-surface-muted/60'
                        }`}
                      >
                        {tpl.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Status / Affected Region / MMT Trio */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-border/70 bg-surface-muted/20 p-3 space-y-1.5">
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground/90">
                    <CalendarCheck className="h-3.5 w-3.5 text-sky-500" />
                    Visit Status
                  </label>
                  <Select
                    size="sm"
                    value={assessStatus}
                    onChange={(e) => setAssessStatus(e.target.value)}
                    options={[
                      { value: 'WAITING', label: 'Waiting' },
                      { value: 'IN_ASSESSMENT', label: 'In Assessment' },
                      { value: 'COMPLETED', label: 'Completed' },
                    ]}
                  />
                </div>
                <div className="rounded-xl border border-border/70 bg-surface-muted/20 p-3 space-y-1.5">
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground/90">
                    <HeartPulse className="h-3.5 w-3.5 text-sky-500" />
                    Affected Region
                  </label>
                  <Input className="h-8 text-xs" value={assessRegion} onChange={(e) => setAssessRegion(e.target.value)} />
                </div>
                <div className="rounded-xl border border-border/70 bg-surface-muted/20 p-3 space-y-1.5">
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground/90">
                    <Activity className="h-3.5 w-3.5 text-sky-500" />
                    MMT Muscle Grade
                  </label>
                  <Select
                    size="sm"
                    value={assessMmt}
                    onChange={(e) => setAssessMmt(e.target.value)}
                    options={[
                      { value: '5/5 (Normal)', label: '5/5 — Normal' },
                      { value: '4/5 (Good)', label: '4/5 — Good' },
                      { value: '3/5 (Fair)', label: '3/5 — Fair' },
                      { value: '2/5 (Poor)', label: '2/5 — Poor' },
                      { value: '1/5 (Trace)', label: '1/5 — Trace' },
                      { value: '0/5 (Zero)', label: '0/5 — Zero' },
                    ]}
                  />
                </div>
              </div>

              {/* VAS Pain Score Card */}
              <div className="rounded-xl border border-border/70 bg-surface-muted/20 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label className="flex items-center gap-1.5 font-semibold text-foreground">
                    <Activity className="h-3.5 w-3.5 text-primary" />
                    VAS Pain Score <span className="font-normal text-muted">(0 = No Pain, 10 = Severe)</span>
                  </label>
                  <span className={`font-mono text-base font-bold ${vasColor(assessVas)}`}>{assessVas} / 10</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  value={assessVas}
                  onChange={(e) => setAssessVas(Number(e.target.value))}
                  className="w-full accent-primary cursor-pointer"
                />
              </div>

              {/* Diagnosis & ROM Paired Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-border/70 bg-surface-muted/20 p-3 space-y-1.5">
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground/90">
                    <Stethoscope className="h-3.5 w-3.5 text-sky-500" />
                    Diagnosis
                  </label>
                  <Input
                    className="h-9 text-xs"
                    placeholder="e.g. L4–L5 Disc Prolapse"
                    value={assessDiagnosis}
                    onChange={(e) => setAssessDiagnosis(e.target.value)}
                  />
                </div>
                <div className="rounded-xl border border-border/70 bg-surface-muted/20 p-3 space-y-1.5">
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground/90">
                    <Activity className="h-3.5 w-3.5 text-sky-500" />
                    ROM / Goniometry Findings
                  </label>
                  <Input
                    className="h-9 text-xs"
                    placeholder="e.g. Flexion 110°, SLR 45° (+)"
                    value={assessRom}
                    onChange={(e) => setAssessRom(e.target.value)}
                  />
                </div>
              </div>

              {/* Home Exercise Prescription Card */}
              <div className="rounded-xl border border-border/70 bg-surface-muted/20 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <ClipboardList className="h-3.5 w-3.5 text-sky-500" />
                    Home Exercise Prescription
                  </label>
                  <span className="rounded-full border border-border/70 bg-surface px-2 py-0.5 text-[10px] font-medium text-muted">
                    English + नेपाली · Prints on Rx &amp; WhatsApp
                  </span>
                </div>
                <textarea
                  rows={5}
                  className="w-full rounded-lg border border-input bg-surface px-3 py-2.5 text-xs leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  placeholder="Enter exercises in English and/or Nepali..."
                  value={assessHomeEx}
                  onChange={(e) => setAssessHomeEx(e.target.value)}
                />
              </div>
                </>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL 3: NEW REHAB PLAN / PREPAID PACKAGE */}
      <Modal
        open={planModalOpen}
        onClose={() => !savingPlan && setPlanModalOpen(false)}
        title="Create Rehab Plan / Prepaid Session Package"
        size="lg"
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <div className="text-xs text-muted">
              {planBillingMode === 'PREPAID_PACKAGE' ? (
                <>
                  Upfront Package Net:{' '}
                  <strong className="font-mono text-base font-bold text-foreground">
                    {formatMoney(planPkgNetNum)}
                  </strong>
                  {planPkgDiscNum > 0 && <span className="ml-1.5 text-success">(-{formatMoney(planPkgDiscNum)})</span>}
                </>
              ) : (
                <span>Billed daily per session via P1–P6 rate card</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={() => setPlanModalOpen(false)} disabled={savingPlan}>
                Cancel
              </Button>
              <Button onClick={() => void handleCreatePlan()} disabled={savingPlan}>
                {savingPlan ? 'Creating...' : planBillingMode === 'PREPAID_PACKAGE' ? 'Create Prepaid Package' : 'Create Rehab Plan'}
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted">Patient *</label>
            {pickedPatient ? (
              <div className="flex items-center justify-between rounded-lg border border-primary/40 bg-primary/5 px-3 py-2 text-xs">
                <span className="font-semibold text-foreground">{pickedPatient.fullName} ({pickedPatient.mrn})</span>
                <button type="button" onClick={resetPatientPicker} className="text-primary hover:underline cursor-pointer">Change</button>
              </div>
            ) : (
              <div className="relative">
                <Input placeholder="Search patient..." value={patientQuery} onChange={(e) => setPatientQuery(e.target.value)} />
                {patientResults.length > 0 && (
                  <div className="absolute z-20 mt-1 max-h-44 w-full overflow-y-auto rounded-lg border border-border bg-surface shadow-lg divide-y divide-border/60">
                    {patientResults.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setPickedPatient(p);
                          setPatientResults([]);
                        }}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-surface-muted cursor-pointer"
                      >
                        <span className="font-medium text-foreground">{p.fullName}</span>
                        <span className="font-mono text-muted">{p.mrn}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Billing Mode Toggle: Pay-Per-Session vs Prepaid Package */}
          <div className="grid grid-cols-2 gap-2">
            {[
              { key: 'PER_SESSION' as const, title: 'Pay Per Session', desc: 'Patient pays daily for modalities applied' },
              { key: 'PREPAID_PACKAGE' as const, title: 'Prepaid Package Card', desc: '1 upfront IRD bill; punch attendance NPR 0/day' },
            ].map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setPlanBillingMode(opt.key)}
                className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                  planBillingMode === opt.key
                    ? 'border-primary bg-primary/5'
                    : 'border-border/70 bg-surface hover:bg-surface-muted/40'
                }`}
              >
                <div className="text-xs font-semibold text-foreground">{opt.title}</div>
                <div className="mt-0.5 text-[11px] text-muted">{opt.desc}</div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Diagnosis *</label>
              <Input placeholder="e.g. Cervical Spondylosis / Post-ACL Rehab" value={planDiagnosis} onChange={(e) => setPlanDiagnosis(e.target.value)} />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="block text-xs font-medium text-muted">Physiotherapist</label>
                <button
                  type="button"
                  onClick={() => setAddTherapistOpen(true)}
                  className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  + Add
                </button>
              </div>
              {unifiedTherapists.length > 0 ? (
                <select
                  value={planTherapist}
                  onChange={(e) => setPlanTherapist(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-surface px-2.5 text-xs text-foreground"
                >
                  {unifiedTherapists.map((d) => (
                    <option key={d.key} value={d.fullName}>
                      {d.fullName}{d.qualification ? ` (${d.qualification})` : ''}{d.employeeCode ? ` · ${d.employeeCode}` : ''}
                    </option>
                  ))}
                  {!unifiedTherapists.some((d) => d.fullName === planTherapist) && planTherapist && (
                    <option value={planTherapist}>{planTherapist}</option>
                  )}
                </select>
              ) : (
                <Input value={planTherapist} onChange={(e) => setPlanTherapist(e.target.value)} />
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Planned Sessions</label>
              <Input type="number" min="1" value={planSessionsCount} onChange={(e) => setPlanSessionsCount(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Frequency</label>
              <Select
                value={planFreq}
                onChange={(e) => setPlanFreq(e.target.value)}
                options={[
                  { value: 'DAILY', label: 'Daily' },
                  { value: 'ALTERNATE_DAYS', label: 'Alternate Days' },
                  { value: 'THRICE_WEEKLY', label: '3× Weekly' },
                  { value: 'WEEKLY', label: 'Weekly' },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Concession Policy</label>
              <Select
                value={planConcession}
                onChange={(e) => setPlanConcession(e.target.value as PhysioConcessionType)}
                options={CONCESSION_OPTIONS.map((c) => ({ value: c.value, label: c.label }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Baseline VAS Pain (0–10)</label>
              <Input type="number" min="0" max="10" value={planBaselineVas} onChange={(e) => setPlanBaselineVas(e.target.value)} />
            </div>
          </div>

          {planBillingMode === 'PREPAID_PACKAGE' && (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-indigo-200/70 bg-indigo-50/40 p-3 dark:border-indigo-900 dark:bg-indigo-950/30 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">Package Gross Fee (NPR)</label>
                <Input type="number" className="font-mono" value={planPkgGross} onChange={(e) => setPlanPkgGross(e.target.value)} />
              </div>
              <div className="flex flex-col justify-end space-y-1.5">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                  <input type="checkbox" checked={planPkgCollectNow} onChange={(e) => setPlanPkgCollectNow(e.target.checked)} />
                  Collect package fee now (else send to Billing Counter)
                </label>
                {planPkgCollectNow && (
                  <Select
                    size="sm"
                    value={planPkgPayMethod}
                    onChange={(e) => setPlanPkgPayMethod(e.target.value)}
                    options={[
                      { value: 'CASH', label: 'Cash' },
                      { value: 'DIGITAL_WALLET', label: 'QR / Fonepay / eSewa' },
                      { value: 'CARD', label: 'Card POS' },
                    ]}
                  />
                )}
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-muted">Recommended Modalities</label>
            <Input value={planModalities} onChange={(e) => setPlanModalities(e.target.value)} placeholder="e.g. UST (P2), IFT (P1), Therapeutic Exercise" />
          </div>
        </div>
      </Modal>

      {/* MODAL 4: WIDE 2-COLUMN P1-P6 THERAPY SESSION PICKER (+ HOME VISIT + MACHINE PARAMS + SAFETY ALERT + COMMISSION) */}
      <Modal
        open={sessionModalOpen}
        onClose={() => !savingSession && setSessionModalOpen(false)}
        title={isPackageCovered ? `Punch Package Session #${(sessionPlanObj?.completedSessions ?? 0) + 1} · ${sessionPlanObj?.planNumber}` : 'Log Physiotherapy Session · P1–P6 Matrix Picker'}
        description="Tap any modality tier (P1–P6), set electrotherapy machine parameters, choose Clinic or Home Visit & therapist commission"
        size="2xl"
        flush
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs text-muted">
              <span>{sessionCart.length} modalities selected</span>
              <span className="text-border">·</span>
              <span>
                Net Payable:{' '}
                <strong className="font-mono text-base font-bold text-foreground tabular-nums">
                  {formatMoney(sessionNetNum)}
                </strong>
                {isPackageCovered && <span className="ml-1.5 text-indigo-600 dark:text-indigo-400 font-semibold">(Covered by Prepaid Package)</span>}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={() => setSessionModalOpen(false)} disabled={savingSession}>
                Cancel
              </Button>
              <Button onClick={() => void handleCreateSession()} disabled={savingSession} className="gap-1.5 px-5">
                <CreditCard className="h-4 w-4" />
                {savingSession
                  ? 'Saving...'
                  : isPackageCovered && sessionNetNum === 0
                    ? 'Punch Package Session (NPR 0)'
                    : sessionCollectNow
                      ? `Log & Collect ${formatMoney(sessionNetNum)}`
                      : 'Log & Send to Billing Counter'}
              </Button>
            </div>
          </div>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x lg:divide-border/60">
          {/* LEFT: P1-P6 Modality Matrix Picker */}
          <div className="lg:col-span-6 p-5 space-y-3">
            <ContraindicationBanner items={activePatientContraindications} />

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input
                className="pl-9 h-9 text-xs"
                placeholder="Filter modalities (UST, IFT, MHT, TENS, PM, HSM, Laser, Acupuncture...)"
                value={sessionSearch}
                onChange={(e) => setSessionSearch(e.target.value)}
              />
            </div>

            <div className="max-h-[54vh] overflow-y-auto divide-y divide-border/50 border-y border-border/60">
              {sessionPickerCatalog.map((m) => (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-foreground">{m.name}</div>
                    <div className="font-mono text-[10px] text-muted">{m.code} · {m.defaultDurationMin} min</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {TIERS.map((tier) => {
                      const price = priceOfTier(m, tier);
                      if (price == null) return null;
                      return (
                        <button
                          key={tier}
                          type="button"
                          onClick={() => addModalityToSession(m, tier, price)}
                          className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-surface px-2 py-1 text-[11px] font-medium hover:border-primary hover:bg-primary/10 hover:text-primary transition cursor-pointer"
                        >
                          {m.hasTiers && <span className="font-mono text-[10px] text-muted">{tier}</span>}
                          <span className="font-mono font-semibold tabular-nums">{price}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* RIGHT: Patient, Care Setting (Clinic/Home), Machine Params, VAS, Commission & Payment */}
          <div className="lg:col-span-6 bg-surface-muted/20 p-5 space-y-3.5">
            {/* Patient */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-muted">Patient *</label>
              {pickedPatient ? (
                <div className="flex items-center justify-between rounded-lg border border-primary/40 bg-primary/5 px-3 py-2 text-xs">
                  <div>
                    <span className="font-semibold text-foreground">{pickedPatient.fullName}</span>
                    <span className="ml-2 font-mono text-muted">{pickedPatient.mrn}</span>
                  </div>
                  <button type="button" onClick={resetPatientPicker} className="text-primary hover:underline cursor-pointer">Change</button>
                </div>
              ) : (
                <div className="relative">
                  <Input className="h-9 text-xs" placeholder="Search patient by name, MRN, phone..." value={patientQuery} onChange={(e) => setPatientQuery(e.target.value)} />
                  {patientResults.length > 0 && (
                    <div className="absolute z-20 mt-1 max-h-44 w-full overflow-y-auto rounded-lg border border-border bg-surface shadow-lg divide-y divide-border/60">
                      {patientResults.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setPickedPatient(p);
                            setPatientResults([]);
                          }}
                          className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-surface-muted cursor-pointer"
                        >
                          <span className="font-medium text-foreground">{p.fullName}</span>
                          <span className="font-mono text-muted">{p.mrn}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Care Setting: Clinic vs Home Visit */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSessionCareSetting('CLINIC')}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition ${
                  sessionCareSetting === 'CLINIC'
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border/70 bg-surface text-foreground'
                }`}
              >
                In-Clinic Therapy
              </button>
              <button
                type="button"
                onClick={() => setSessionCareSetting('HOME_VISIT')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition ${
                  sessionCareSetting === 'HOME_VISIT'
                    ? 'border-violet-500 bg-violet-500/10 text-violet-600 dark:text-violet-300'
                    : 'border-border/70 bg-surface text-foreground'
                }`}
              >
                <Home className="h-3.5 w-3.5" />
                Home-Visit Physio
              </button>
            </div>

            {sessionCareSetting === 'HOME_VISIT' && (
              <div className="grid grid-cols-12 gap-2">
                <div className="col-span-8">
                  <Input className="h-8 text-xs" placeholder="Patient Home Address / Ward" value={sessionHomeAddress} onChange={(e) => setSessionHomeAddress(e.target.value)} />
                </div>
                <div className="col-span-4">
                  <Input type="number" className="h-8 text-xs font-mono" placeholder="Visit Fee" value={sessionHomeFee} onChange={(e) => setSessionHomeFee(e.target.value)} />
                </div>
              </div>
            )}

            {/* Selected Modalities Cart + Machine Parameters */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Selected Modalities &amp; Machine Settings ({sessionCart.length})
              </div>
              {sessionCart.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-3 text-center text-xs text-muted">
                  Tap any price button (P1–P6) on the left to add therapy modalities.
                </div>
              ) : (
                <div className="max-h-40 divide-y divide-border/50 overflow-y-auto border-y border-border/60 text-xs">
                  {sessionCart.map((c) => (
                    <div key={c.uid} className="py-2 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 font-medium text-foreground truncate">
                          {c.modalityCode} <span className="font-mono text-primary">({c.tierCode})</span>
                          {c.quantity > 1 && <span className="ml-1 text-muted">×{c.quantity}</span>}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-semibold tabular-nums">
                            {isPackageCovered ? 'PKG' : formatMoney(c.unitPrice * c.quantity)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSessionCart((prev) => prev.filter((x) => x.uid !== c.uid))}
                            className="text-danger hover:opacity-80 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <Input
                        className="h-7 text-[11px]"
                        placeholder="Machine parameters (e.g. 1 MHz · 1.5 W/cm² · 8 min)"
                        value={c.machineParams}
                        onChange={(e) =>
                          setSessionCart((prev) =>
                            prev.map((x) => (x.uid === c.uid ? { ...x, machineParams: e.target.value } : x)),
                          )
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Therapist, Commission %, Concession & VAS */}
            <div className="grid grid-cols-12 gap-2">
              <div className="col-span-6">
                <div className="mb-1 flex items-center justify-between">
                  <label className="block text-[11px] font-medium text-muted">Physiotherapist</label>
                  <button
                    type="button"
                    onClick={() => setAddTherapistOpen(true)}
                    className="text-[10.5px] font-semibold text-primary hover:underline cursor-pointer"
                  >
                    + Add
                  </button>
                </div>
                {unifiedTherapists.length > 0 ? (
                  <select
                    value={sessionTherapist}
                    onChange={(e) => {
                      const name = e.target.value;
                      setSessionTherapist(name);
                      const found = unifiedTherapists.find((d) => d.fullName === name);
                      setSessionTherapistId(found?.doctorId);
                      if (found?.commissionRate != null) {
                        setSessionCommPct(String(found.commissionRate));
                      }
                    }}
                    className="h-8 w-full rounded-lg border border-input bg-surface px-2 text-xs text-foreground"
                  >
                    {unifiedTherapists.map((d) => (
                      <option key={d.key} value={d.fullName}>
                        {d.fullName}{d.commissionRate != null ? ` (${d.commissionRate}%)` : ''}{d.employeeCode ? ` · ${d.employeeCode}` : ''}
                      </option>
                    ))}
                    {!unifiedTherapists.some((d) => d.fullName === sessionTherapist) && sessionTherapist && (
                      <option value={sessionTherapist}>{sessionTherapist}</option>
                    )}
                  </select>
                ) : (
                  <Input className="h-8 text-xs" value={sessionTherapist} onChange={(e) => setSessionTherapist(e.target.value)} />
                )}
              </div>
              <div className="col-span-3">
                <label className="mb-1 block text-[11px] font-medium text-muted">Comm %</label>
                <Input type="number" min="0" max="100" className="h-8 text-xs font-mono" value={sessionCommPct} onChange={(e) => setSessionCommPct(e.target.value)} />
              </div>
              <div className="col-span-3">
                <label className="mb-1 block text-[11px] font-medium text-muted">VAS Pre→Post</label>
                <div className="flex items-center gap-1">
                  <Input type="number" min="0" max="10" className="h-8 px-1.5 text-xs font-mono" value={sessionPreVas} onChange={(e) => setSessionPreVas(e.target.value)} />
                  <Input type="number" min="0" max="10" className="h-8 px-1.5 text-xs font-mono" value={sessionPostVas} onChange={(e) => setSessionPostVas(e.target.value)} />
                </div>
              </div>
              <div className="col-span-12">
                <label className="mb-1 block text-[11px] font-medium text-muted">Concession Policy</label>
                <Select
                  size="sm"
                  value={sessionConcession}
                  onChange={(e) => setSessionConcession(e.target.value as PhysioConcessionType)}
                  options={CONCESSION_OPTIONS.map((c) => ({ value: c.value, label: c.label }))}
                />
              </div>
            </div>

            {/* Totals + Payment Option */}
            <div className="space-y-1 border-t border-border/60 pt-2.5 text-xs">
              <div className="flex justify-between text-muted">
                <span>Gross {sessionHomeFeeNum > 0 ? `(incl. Home Visit ${formatMoney(sessionHomeFeeNum)})` : ''}</span>
                <span className="font-mono tabular-nums">{formatMoney(sessionGrossNum)}</span>
              </div>
              {sessionDiscNum > 0 && (
                <div className="flex justify-between font-medium text-success">
                  <span>Concession ({sessionConcessionPct}%)</span>
                  <span className="font-mono tabular-nums">-{formatMoney(sessionDiscNum)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-foreground">
                <span>Net Payable</span>
                <span className="font-mono tabular-nums">{formatMoney(sessionNetNum)}</span>
              </div>
            </div>

            {sessionNetNum > 0 && (
              <div className="space-y-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                  <input type="checkbox" checked={sessionCollectNow} onChange={(e) => setSessionCollectNow(e.target.checked)} />
                  Collect now at Physio Desk (uncheck to send to Billing Counter)
                </label>
                {sessionCollectNow && (
                  <Select
                    size="sm"
                    value={sessionPayMethod}
                    onChange={(e) => setSessionPayMethod(e.target.value)}
                    options={[
                      { value: 'CASH', label: 'Cash' },
                      { value: 'DIGITAL_WALLET', label: 'QR / Fonepay / eSewa' },
                      { value: 'CARD', label: 'Card POS' },
                    ]}
                  />
                )}
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* MODAL 5: ADD / EDIT MODALITY RATE CARD */}
      <Modal
        open={modModalOpen}
        onClose={() => !savingMod && setModModalOpen(false)}
        title={editModality ? `Edit Modality · ${editModality.code}` : 'Add Physiotherapy Modality'}
        size="md"
        footer={
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={() => setModModalOpen(false)} disabled={savingMod}>
              Cancel
            </Button>
            <Button onClick={() => void handleSaveModality()} disabled={savingMod}>
              {savingMod ? 'Saving...' : 'Save Modality'}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Code *</label>
              <Input value={modCode} onChange={(e) => setModCode(e.target.value)} placeholder="e.g. UST" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Category</label>
              <Select
                value={modCategory}
                onChange={(e) => setModCategory(e.target.value)}
                options={Object.entries(CATEGORY_LABELS)
                  .filter(([k]) => k !== 'ALL')
                  .map(([k, v]) => ({ value: k, label: v }))}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">Modality Name *</label>
            <Input value={modName} onChange={(e) => setModName(e.target.value)} placeholder="e.g. UST (Ultrasound Therapy)" />
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
            <input type="checkbox" checked={modHasTiers} onChange={(e) => setModHasTiers(e.target.checked)} />
            Supports P1–P6 multi-point tiered pricing
          </label>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="mb-1 block text-[11px] text-muted">{modHasTiers ? 'P1 (NPR)' : 'Rate (NPR)'}</label>
              <Input type="number" className="font-mono" value={modP1} onChange={(e) => setModP1(e.target.value)} />
            </div>
            {modHasTiers && (
              <>
                <div>
                  <label className="mb-1 block text-[11px] text-muted">P2 (NPR)</label>
                  <Input type="number" className="font-mono" value={modP2} onChange={(e) => setModP2(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-muted">P3 (NPR)</label>
                  <Input type="number" className="font-mono" value={modP3} onChange={(e) => setModP3(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-muted">P4 (NPR)</label>
                  <Input type="number" className="font-mono" value={modP4} onChange={(e) => setModP4(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-muted">P5 (NPR)</label>
                  <Input type="number" className="font-mono" value={modP5} onChange={(e) => setModP5(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-muted">P6 (NPR)</label>
                  <Input type="number" className="font-mono" value={modP6} onChange={(e) => setModP6(e.target.value)} />
                </div>
              </>
            )}
          </div>
        </div>
      </Modal>

      {/* MODAL 6: REHAB PROGRESS CURVE & PRINTABLE DISCHARGE SUMMARY */}
      <Modal
        open={Boolean(progressPlan)}
        onClose={() => setProgressPlan(null)}
        title={progressPlan ? `Rehab Progress & Discharge · ${progressPlan.patientName}` : 'Rehab Progress'}
        description={progressPlan ? `${progressPlan.planNumber} · ${progressPlan.diagnosis}` : undefined}
        size="lg"
        footer={
          progressPlan && (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const linkedVisit = visits.find(
                    (v) => v.id === progressPlan.visitId || v.patientId === progressPlan.patientId,
                  );
                  const planSess = sessions.filter(
                    (s) => s.planId === progressPlan.id || (s.patientId != null && s.patientId === progressPlan.patientId),
                  );
                  printPhysioDischargeSummary({
                    clinicName: clinicInfo.name,
                    clinicAddress: clinicInfo.address,
                    clinicPhone: clinicInfo.phone,
                    clinicPan: clinicInfo.pan,
                    plan: progressPlan,
                    visit: linkedVisit,
                    sessions: planSess,
                  });
                }}
                className="gap-1.5"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Discharge Summary (A4)
              </Button>
              <Button onClick={() => setProgressPlan(null)}>Close</Button>
            </div>
          )
        }
      >
        {progressPlan && (() => {
          const linkedVisit = visits.find(
            (v) => v.id === progressPlan.visitId || v.patientId === progressPlan.patientId,
          );
          const planSess = sessions
            .filter((s) => s.planId === progressPlan.id || (s.patientId != null && s.patientId === progressPlan.patientId))
            .sort((a, b) => (a.sessionIndex ?? 999) - (b.sessionIndex ?? 999) || a.sessionDate.localeCompare(b.sessionDate));
          return (
            <div className="p-5 space-y-4">
              <PhysioProgressChart
                sessions={planSess}
                baselineVas={progressPlan.baselineVasPain}
                startDate={progressPlan.startDate}
                title={`VAS Pain Recovery Curve — ${progressPlan.diagnosis}`}
              />

              {linkedVisit?.outcomeScale && linkedVisit?.outcomeScore != null && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-xs">
                  <div>
                    <span className="font-bold text-primary">{linkedVisit.outcomeScale} Functional Outcome Index:</span>{' '}
                    <span className="text-foreground">{linkedVisit.outcomeInterpretation || `${linkedVisit.outcomeScore}%`}</span>
                  </div>
                  {linkedVisit.consentSigned && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                      <ShieldCheck className="h-3 w-3" />
                      Digital Consent Verified
                    </span>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Session-by-Session ROM &amp; Therapy Log ({planSess.length})
                </div>
                {planSess.length === 0 ? (
                  <p className="text-xs text-muted">No sessions logged under this plan yet.</p>
                ) : (
                  <div className="max-h-56 overflow-y-auto rounded-lg border border-border/70 divide-y divide-border/50 text-xs">
                    {planSess.map((s, idx) => (
                      <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                        <div>
                          <span className="font-mono font-semibold text-primary mr-2">
                            Day #{s.sessionIndex ?? idx + 1}
                          </span>
                          <span className="text-muted mr-2">{s.sessionDate}</span>
                          <span className="font-medium text-foreground">
                            {s.items.map((i) => `${i.modalityCode} (${i.tierCode})`).join(', ')}
                          </span>
                          {s.romProgress && (
                            <div className="text-[11px] text-muted mt-0.5">ROM: {s.romProgress}</div>
                          )}
                        </div>
                        <div className="font-mono text-xs shrink-0">
                          VAS {s.preVasPain ?? '—'} → <strong className="text-emerald-500">{s.postVasPain ?? '—'}</strong>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* MODAL 7: SETTLE THERAPIST PAYOUT & POST TO GENERAL LEDGER */}
      <Modal
        open={Boolean(settleTarget)}
        onClose={() => !settlingPayout && setSettleTarget(null)}
        title={settleTarget ? `Settle Therapist Payout · ${settleTarget.therapistName}` : 'Settle Payout'}
        description={`Period ${payoutFrom} to ${payoutTo} · Auto-posts balanced GL Journal (DR 5230 / CR Cash-Bank + CR 2110 TDS Payable)`}
        size="md"
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="secondary" onClick={() => setSettleTarget(null)} disabled={settlingPayout}>
              Cancel
            </Button>
            <Button
              disabled={settlingPayout || !settleTarget}
              onClick={async () => {
                if (!settleTarget) return;
                setSettlingPayout(true);
                try {
                  const res = await physioApi.settleTherapistPayout({
                    therapistName: settleTarget.therapistName,
                    fromDate: payoutFrom,
                    toDate: payoutTo,
                    paymentMethod: settleMethod,
                    referenceNumber: settleRef.trim() || undefined,
                    notes: settleNotes.trim() || undefined,
                  });
                  toast.success(
                    `Settled ${res.payoutNumber} (${formatMoney(res.netPayable)} net)${res.journalEntryId ? ` · Posted GL JE #${res.journalEntryId}` : ''}`,
                  );
                  setSettleTarget(null);
                  await loadAll();
                } catch (err) {
                  toast.error(err instanceof ApiError ? err.message : 'Failed to settle therapist payout');
                } finally {
                  setSettlingPayout(false);
                }
              }}
            >
              {settlingPayout
                ? 'Posting to GL...'
                : `Pay ${formatMoney(settleTarget?.netPayable ?? 0)} & Post GL`}
            </Button>
          </div>
        }
      >
        {settleTarget && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-border/70 bg-surface-muted/30 p-3">
              <div>
                <div className="text-[10px] uppercase text-muted">Gross Comm.</div>
                <div className="font-mono text-sm font-bold text-foreground">{formatMoney(settleTarget.commissionEarned)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-muted">15% TDS (2110)</div>
                <div className="font-mono text-sm font-bold text-amber-500">-{formatMoney(settleTarget.tdsAmount)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-muted">Net Payable</div>
                <div className="font-mono text-sm font-bold text-success">{formatMoney(settleTarget.netPayable)}</div>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Payment Method</label>
              <Select
                value={settleMethod}
                onChange={(e) => setSettleMethod(e.target.value)}
                options={[
                  { value: 'BANK_TRANSFER', label: 'Bank Transfer (1020)' },
                  { value: 'CASH', label: 'Cash Drawer (1010)' },
                  { value: 'DIGITAL_WALLET', label: 'Fonepay / eSewa / QR (1030)' },
                  { value: 'CHEQUE', label: 'Cheque (1020)' },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Bank / Transaction Reference (optional)</label>
              <Input
                value={settleRef}
                onChange={(e) => setSettleRef(e.target.value)}
                placeholder="e.g. ConnectIPS / Cheque #40219"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Notes (optional)</label>
              <Input
                value={settleNotes}
                onChange={(e) => setSettleNotes(e.target.value)}
                placeholder="Monthly therapist commission settlement"
              />
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL 8: ADD PHYSIOTHERAPIST TO CLINIC DIRECTORY */}
      <Modal
        open={addTherapistOpen}
        onClose={() => !savingTherapist && setAddTherapistOpen(false)}
        title="Add Physiotherapist"
        description="Adds therapist to your clinic directory with default OPD consultation fee and session commission % (15% TDS)."
        size="md"
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="secondary" onClick={() => setAddTherapistOpen(false)} disabled={savingTherapist}>
              Cancel
            </Button>
            <Button
              disabled={savingTherapist}
              onClick={async () => {
                if (!newThName.trim()) {
                  toast.error('Therapist full name is required');
                  return;
                }
                setSavingTherapist(true);
                try {
                  const created = await doctorsApi.create({
                    referrerType: 'DOCTOR',
                    fullName: newThName.trim(),
                    qualification: newThQual.trim() || undefined,
                    specialization: newThSpec.trim() || 'Physiotherapy & Rehabilitation',
                    phone: newThPhone.trim() || undefined,
                    nmcNumber: newThRegNo.trim() || undefined,
                    panNumber: newThPan.trim() || undefined,
                    consultationFee: Math.max(0, parseFloat(newThFee || '600') || 600),
                    commissionRate: Math.max(0, Math.min(100, parseFloat(newThComm || '20') || 0)),
                    tdsRate: 15,
                  });

                  let hrCode: string | null = null;
                  if (newThAddToHr) {
                    try {
                      const emp = await hrApi.createEmployee({
                        fullName: created.fullName,
                        gender: newThGender,
                        phone: newThPhone.trim() || undefined,
                        departmentName: 'Physiotherapy & Rehabilitation',
                        departmentCode: 'PHYSIOTHERAPY',
                        designation: newThQual.trim() ? `Physiotherapist (${newThQual.trim()})` : 'Physiotherapist',
                        employmentType: newThEmpType,
                        status: 'ACTIVE',
                        joinDate: new Date().toISOString().slice(0, 10),
                        maritalStatus: 'SINGLE',
                        panNumber: newThPan.trim() || undefined,
                        licenseCouncil: newThRegNo.trim() ? 'NHPC' : undefined,
                        licenseNumber: newThRegNo.trim() || undefined,
                        basicSalary: Math.max(0, parseFloat(newThSalary || '0') || 0),
                        allowances: 0,
                        ssfEnrolled: newThEmpType === 'FULL_TIME',
                        pfEnrolled: false,
                        citMonthly: 0,
                        lifeInsuranceAnnual: 0,
                        medicalInsuranceAnnual: 0,
                        remoteAreaAllowance: 0,
                        disabledExemption: false,
                        consultantTdsRate: 15,
                        nightShiftAllowanceRate: 0,
                        defaultShift: 'DAY',
                        doctorId: created.id,
                      });
                      hrCode = emp.employeeCode;
                    } catch {
                      toast.error('Added therapist clinically, but could not sync to HR Staff Directory (check HR permissions)');
                    }
                  }

                  toast.success(
                    `Added therapist ${created.fullName}${hrCode ? ` · Linked to HR Staff Directory (${hrCode})` : ''}`,
                  );
                  setVisitDoctor(created.fullName);
                  setVisitDoctorId(created.id);
                  setPlanTherapist(created.fullName);
                  setSessionTherapist(created.fullName);
                  setSessionTherapistId(created.id);
                  if (created.commissionRate != null) setSessionCommPct(String(created.commissionRate));
                  setNewThName('');
                  setNewThPhone('');
                  setNewThRegNo('');
                  setNewThPan('');
                  setAddTherapistOpen(false);
                  await loadAll();
                } catch (err) {
                  toast.error(err instanceof ApiError ? err.message : 'Failed to add therapist');
                } finally {
                  setSavingTherapist(false);
                }
              }}
            >
              {savingTherapist ? 'Saving...' : 'Save Therapist'}
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">Full Name *</label>
            <Input
              value={newThName}
              onChange={(e) => setNewThName(e.target.value)}
              placeholder="e.g. Dr. Ramesh Adhikari"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Qualification</label>
              <Input value={newThQual} onChange={(e) => setNewThQual(e.target.value)} placeholder="BPT / MPT (Ortho)" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Specialization</label>
              <Input value={newThSpec} onChange={(e) => setNewThSpec(e.target.value)} placeholder="Physiotherapy" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Phone Number</label>
              <Input value={newThPhone} onChange={(e) => setNewThPhone(e.target.value)} placeholder="98XXXXXXXX" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">NHPC / NMC Reg. No.</label>
              <Input value={newThRegNo} onChange={(e) => setNewThRegNo(e.target.value)} placeholder="NHPC-PT-..." />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">OPD Consult Fee (NPR)</label>
              <Input type="number" className="font-mono" value={newThFee} onChange={(e) => setNewThFee(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Default Commission (%)</label>
              <Input type="number" min="0" max="100" className="font-mono" value={newThComm} onChange={(e) => setNewThComm(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">PAN Number (for 15% TDS certificate)</label>
            <Input value={newThPan} onChange={(e) => setNewThPan(e.target.value)} placeholder="Optional 9-digit PAN" />
          </div>

          {/* Sync to HR Staff Directory (Attendance, Roster & Payroll) */}
          <div className="rounded-xl border border-border/70 bg-surface-muted/25 p-3 space-y-2.5">
            <label className="flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={newThAddToHr}
                onChange={(e) => setNewThAddToHr(e.target.checked)}
              />
              Also add to HR Staff Directory (Attendance, Duty Roster &amp; Payroll)
            </label>
            {newThAddToHr && (
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] text-muted">Employment</label>
                  <select
                    value={newThEmpType}
                    onChange={(e) => setNewThEmpType(e.target.value as EmploymentType)}
                    className="h-8 w-full rounded-lg border border-input bg-surface px-2 text-xs text-foreground"
                  >
                    <option value="FULL_TIME">Full Time</option>
                    <option value="CONSULTANT">Consultant</option>
                    <option value="PART_TIME">Part Time</option>
                    <option value="CONTRACT">Contract</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-muted">Gender</label>
                  <select
                    value={newThGender}
                    onChange={(e) => setNewThGender(e.target.value as Gender)}
                    className="h-8 w-full rounded-lg border border-input bg-surface px-2 text-xs text-foreground"
                  >
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-muted">Basic Salary (NPR)</label>
                  <Input
                    type="number"
                    className="h-8 font-mono text-xs"
                    value={newThSalary}
                    onChange={(e) => setNewThSalary(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
