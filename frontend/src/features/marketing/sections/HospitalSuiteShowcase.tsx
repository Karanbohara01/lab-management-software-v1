import { useEffect, useRef, useState, type ComponentType } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ChevronRight, FileText } from 'lucide-react';
import { cn } from '@/lib/cn';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import {
  FlatDashIpdBedIcon,
  FlatDashLabIcon,
  FlatDashOpdIcon,
  FlatDashPharmacyIcon,
  FlatDashRadiologyIcon,
  FlatDashRevenueIcon,
} from '@/features/dashboard/components/DashboardFlatIcons';
import { CheckBullet, LinkButton, Section, SectionHeading } from '../components/primitives';
import { buttonClasses } from '../components/buttonStyles';
import { SampleReportModal } from '../components/SampleReportModal';
import { Reveal } from '../components/Reveal';

export type SuiteTabKey = 'opd' | 'pathology' | 'radiology' | 'ipd' | 'pharmacy' | 'billing';

interface SuiteTab {
  key: SuiteTabKey;
  shortLabel: string;
  hint: string;
  badge: string;
  headline: string;
  lead: string;
  bullets: string[];
  icon: ComponentType<{ className?: string }>;
  previewTitle: string;
  previewSubtitle: string;
  metrics: { label: string; value: string; tone?: 'rose' | 'emerald' | 'sky' | 'amber' }[];
  rows: { primary: string; secondary: string; pill: string; pillTone: string }[];
}

const TABS: SuiteTab[] = [
  {
    key: 'opd',
    shortLabel: 'OPD & EMR',
    hint: 'Tokens, triage & doctor desk',
    badge: 'Outpatient Department',
    headline: 'Move patients smoothly from front desk to doctor desk.',
    lead: 'Issue live token queues, capture nursing triage vitals and allergies, record SOAP notes, and fire Lab, Radiology, Rx, or IPD admission orders in one click.',
    bullets: [
      'Live token queue, room display TV screen & priority flagging (Urgent / Emergency)',
      'Structured nursing triage with BP, SpO2, temperature, pulse, BMI & pain score',
      'Doctor EMR workstation with 1-click Lab, Radiology, Pharmacy Rx & IPD admission',
      'Shared Patient 360° timeline and printable OPD consultation slip',
    ],
    icon: FlatDashOpdIcon,
    previewTitle: 'OPD Live Queue & Consultation',
    previewSubtitle: 'Room OPD-102 · Internal Medicine',
    metrics: [
      { label: 'Tokens today', value: '48', tone: 'sky' },
      { label: 'In triage / queue', value: '7', tone: 'amber' },
      { label: 'Emergency', value: '2', tone: 'rose' },
    ],
    rows: [
      { primary: 'OPD-019 · Bikram Rana (56Y / M)', secondary: 'BP 162/98 · SpO2 96% · Chest tightness', pill: 'Urgent Consult', pillTone: 'bg-rose-500/15 text-rose-700' },
      { primary: 'OPD-020 · Sunita Adhikari (28Y / F)', secondary: 'BP 114/72 · SpO2 99% · Follow-up', pill: 'Vitals Done', pillTone: 'bg-sky-500/15 text-sky-700' },
      { primary: 'OPD-021 · Karan Sharma (34Y / M)', secondary: 'Rx + CBC Lab ordered in 1 click', pill: 'Completed', pillTone: 'bg-emerald-500/15 text-emerald-700' },
    ],
  },
  {
    key: 'pathology',
    shortLabel: 'Pathology LIMS',
    hint: 'Samples, analyzers & reports',
    badge: 'Pathology & Clinical Lab',
    headline: 'Every specimen barcoded, verified, and signed off cleanly.',
    lead: 'From test order to Code 128 barcode generation, bench result entry, delta checks, Westgard QC, critical callback alerts, and letterhead PDF reports.',
    bullets: [
      'Auto-generated tube accessions and Code 128 barcode stickers per sample type',
      'Reference ranges by age & gender with automatic High/Low/Critical value flags',
      'Strict two-step Technician verify and Pathologist approval before release',
      'Print-ready PDF reports with QR verification and automated SMS/WhatsApp delivery',
    ],
    icon: FlatDashLabIcon,
    previewTitle: 'Laboratory Bench Pipeline',
    previewSubtitle: 'Hematology · Biochemistry · Microbiology',
    metrics: [
      { label: 'Awaiting collection', value: '6', tone: 'amber' },
      { label: 'In verification', value: '14', tone: 'sky' },
      { label: 'Critical alert', value: '1', tone: 'rose' },
    ],
    rows: [
      { primary: 'LAB-260412 · Complete Blood Count (CBC)', secondary: 'Barcode EDTA-0842 · Automated Flag', pill: 'Ready to Approve', pillTone: 'bg-emerald-500/15 text-emerald-700' },
      { primary: 'LAB-260415 · Troponin-I High Sensitivity', secondary: 'Value: 2.84 ng/mL (Critical)', pill: 'Callback Pending', pillTone: 'bg-rose-500/15 text-rose-700' },
      { primary: 'LAB-260418 · Lipid Profile + HbA1c', secondary: 'Sample received at Biochemistry', pill: 'In Progress', pillTone: 'bg-sky-500/15 text-sky-700' },
    ],
  },
  {
    key: 'radiology',
    shortLabel: 'Radiology & PACS',
    hint: 'Modalities, scans & reports',
    badge: 'Radiology & Imaging',
    headline: 'Unified imaging worklists paired with PACS study viewing.',
    lead: 'Schedule X-Ray, Ultrasound, CT, and MRI studies, track technologist acquisition, and dictate structured findings with clinical templates and critical alerts.',
    bullets: [
      'Modality worklists grouped by X-Ray, USG, CT, MRI & Echo with urgency badges',
      'DICOM & image study capture linked directly to the patient’s unified record',
      'Specialty reporting templates for Impression, Technique & Recommendations',
      'Direct referral sync from OPD consultations and IPD ward requests',
    ],
    icon: FlatDashRadiologyIcon,
    previewTitle: 'Radiology Worklist & Reporting',
    previewSubtitle: 'CT · USG · Digital X-Ray · MRI',
    metrics: [
      { label: 'Pending scans', value: '4', tone: 'amber' },
      { label: 'To report', value: '5', tone: 'sky' },
      { label: 'Critical findings', value: '1', tone: 'rose' },
    ],
    rows: [
      { primary: 'RAD-1092 · HRCT Chest (Plain)', secondary: 'Dr. Ramesh · Study acquired (240 slices)', pill: 'Report Ready', pillTone: 'bg-emerald-500/15 text-emerald-700' },
      { primary: 'RAD-1094 · USG Whole Abdomen', secondary: 'Referred from OPD-104 · Fasting verified', pill: 'Scanning', pillTone: 'bg-sky-500/15 text-sky-700' },
      { primary: 'RAD-1095 · CT Brain (Trauma)', secondary: 'Emergency triage · Priority acquisition', pill: 'Urgent', pillTone: 'bg-rose-500/15 text-rose-700' },
    ],
  },
  {
    key: 'ipd',
    shortLabel: 'Inpatient (IPD)',
    hint: 'Beds, wards & discharge',
    badge: 'Inpatient & Ward Care',
    headline: 'Real-time bed census, ward charting, and clean discharges.',
    lead: 'Visualize ICU, General, and Cabin bed occupancy across floors, manage bed transfers, record nursing vitals and MAR sheets, and settle itemized deposits at discharge.',
    bullets: [
      'Visual ward & bed census matrix showing Available, Occupied, and Maintenance beds',
      'Daily nursing notes, intake/output vitals, medication administration (MAR) & handover',
      'Automated daily bed tariff accruals, advance deposits, and ward pharmacy indents',
      'One-screen discharge clearance summary linking IPD, Lab, Radiology & Pharmacy dues',
    ],
    icon: FlatDashIpdBedIcon,
    previewTitle: 'Hospital Bed Census & Wards',
    previewSubtitle: 'ICU · Surgical · Maternity · Private Cabins',
    metrics: [
      { label: 'Occupied beds', value: '22 / 30', tone: 'sky' },
      { label: 'ICU active', value: '5', tone: 'rose' },
      { label: 'Discharges today', value: '3', tone: 'emerald' },
    ],
    rows: [
      { primary: 'ICU-02 · Gopal Krishna Joshi', secondary: 'Admitted Day 3 · Pulmonology · Deposit NPR 25,000', pill: 'Occupied', pillTone: 'bg-rose-500/15 text-rose-700' },
      { primary: 'CABIN-104 · Meera Thapa', secondary: 'Post-op Day 2 · Clear for billing', pill: 'Clearance Ready', pillTone: 'bg-amber-500/15 text-amber-700' },
      { primary: 'GEN-12 · Ward Bed Tariff NPR 1,500/day', secondary: 'Sanitized & inspected by Nursing', pill: 'Available', pillTone: 'bg-emerald-500/15 text-emerald-700' },
    ],
  },
  {
    key: 'pharmacy',
    shortLabel: 'Pharmacy POS',
    hint: 'Rx queue, batch & expiry',
    badge: 'Hospital & Retail Pharmacy',
    headline: 'Dispense doctor prescriptions in 1 click with live batch control.',
    lead: 'Speed through counter sales, fulfill digital OPD prescriptions and IPD ward indents automatically, and eliminate expired stock losses with FEFO alerts.',
    bullets: [
      'Keyboard-ready Counter POS with barcode lookup, substitutes, and partial returns',
      'Live Doctor Rx e-Queue and IPD Ward Indents — zero manual re-typing at the counter',
      'Batch-level expiry alerts, reorder PO automation, GRN & satellite store transfers',
      'Dedicated Narcotics & Controlled Substance register with full audit trail',
    ],
    icon: FlatDashPharmacyIcon,
    previewTitle: 'Pharmacy Counter & Rx Queue',
    previewSubtitle: 'Main Store + IPD Satellite Pharmacy',
    metrics: [
      { label: 'Pending Doctor Rx', value: '9', tone: 'amber' },
      { label: 'Sales today', value: 'NPR 42.8k', tone: 'emerald' },
      { label: 'Expiring < 30d', value: '3', tone: 'rose' },
    ],
    rows: [
      { primary: 'RX-4082 · Azithromycin 500mg + Montelukast', secondary: 'From OPD-101 · Batch AZ-912 (Exp 08/27)', pill: 'Dispense Now', pillTone: 'bg-emerald-500/15 text-emerald-700' },
      { primary: 'IND-118 · ICU Ward Indent (IV Fluids + Ceftriaxone)', secondary: 'Requested by ICU Station · 6 items', pill: 'Ward Indent', pillTone: 'bg-sky-500/15 text-sky-700' },
      { primary: 'PO-204 · Reorder Alert (Paracetamol IV)', secondary: 'Below minimum threshold (14 vials left)', pill: 'Low Stock', pillTone: 'bg-rose-500/15 text-rose-700' },
    ],
  },
  {
    key: 'billing',
    shortLabel: 'Billing & IRD',
    hint: 'Invoices, eSewa & RBAC audit',
    badge: 'Finance, IRD & Compliance',
    headline: 'Consolidated hospital billing, digital wallets, and IRD sync.',
    lead: 'Capture every rupee across OPD, Lab, Radiology, IPD, and Pharmacy — with eSewa & Khalti links, doctor commissions, IRD CBMS submission tracking, and role security.',
    bullets: [
      'Hospital-wide master ledger tracking dues across OPD, Lab, IPD, Radiology & Pharmacy',
      'Built-in eSewa & Khalti payment collection plus split Cash / Card / Bank / Credit',
      'IRD / CBMS electronic billing status, credit notes, attempt history & retry queue',
      '8 clinical/admin roles, 40+ permissions, and append-only audit logs on every action',
    ],
    icon: FlatDashRevenueIcon,
    previewTitle: 'Master Billing & IRD e-Billing Status',
    previewSubtitle: 'Fiscal Year 2082/83 · Multi-Department Ledger',
    metrics: [
      { label: 'Collected today', value: 'NPR 1.24L', tone: 'emerald' },
      { label: 'IRD Accepted', value: '99.4%', tone: 'sky' },
      { label: 'Hospital dues', value: 'NPR 18.5k', tone: 'rose' },
    ],
    rows: [
      { primary: 'INV-8283-0194 · Unified Visit Bill', secondary: 'OPD + CBC + Chest X-Ray · Paid via eSewa', pill: 'IRD Accepted', pillTone: 'bg-emerald-500/15 text-emerald-700' },
      { primary: 'INV-8283-0198 · IPD Discharge Settlement', secondary: 'Ward + Pharmacy + Lab · Credit Balance', pill: 'Partial Due', pillTone: 'bg-amber-500/15 text-amber-700' },
      { primary: 'AUD-9941 · Role & Price Change Audit', secondary: '40+ permissions enforced · Full diff logged', pill: 'Verified Log', pillTone: 'bg-sky-500/15 text-sky-700' },
    ],
  },
];

const HASH_TO_TAB: Record<string, SuiteTabKey> = {
  '#product': 'opd',
  '#samples': 'pathology',
  '#results': 'radiology',
  '#reports': 'ipd',
  '#billing': 'pharmacy',
  '#ebilling': 'billing',
  '#inventory': 'pharmacy',
  '#security': 'billing',
};

const METRIC_TONE = {
  rose: 'border-rose-500/20 bg-rose-500/10 text-rose-700',
  emerald: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700',
  sky: 'border-sky-500/20 bg-sky-500/10 text-sky-700',
  amber: 'border-amber-500/20 bg-amber-500/10 text-amber-700',
};

export function HospitalSuiteShowcase() {
  const { hash } = useLocation();
  const [active, setActive] = useState<SuiteTabKey>('opd');
  const [sampleOpen, setSampleOpen] = useState(false);
  const tablistRef = useRef<HTMLDivElement>(null);
  const skipMotion = isTestEnv();

  useEffect(() => {
    const mapped = HASH_TO_TAB[hash];
    if (mapped) setActive(mapped);
  }, [hash]);

  // Keep the active pill smoothly centered in the horizontal mobile tab ribbon
  useEffect(() => {
    const list = tablistRef.current;
    const btn = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!list || !btn || typeof list.scrollTo !== 'function') return;
    list.scrollTo({
      left: btn.offsetLeft - (list.clientWidth - btn.offsetWidth) / 2,
      behavior: skipMotion ? 'auto' : 'smooth',
    });
  }, [active, skipMotion]);

  const tab = TABS.find((t) => t.key === active) ?? TABS[0]!;
  const ActiveIcon = tab.icon;

  return (
    <Section id="product" className="relative border-b border-border/60 bg-[#F7FAFC]">
      {/* Preserve anchor targets used by navigation, features mega-menu, and footer links */}
      <span id="samples" className="sr-only" aria-hidden />
      <span id="results" className="sr-only" aria-hidden />
      <span id="reports" className="sr-only" aria-hidden />
      <span id="billing" className="sr-only" aria-hidden />
      <span id="ebilling" className="sr-only" aria-hidden />
      <span id="inventory" className="sr-only" aria-hidden />
      <span id="security" className="sr-only" aria-hidden />

      <Reveal>
        <SectionHeading
          eyebrow="Connected Hospital & Lab Suite"
          size="lg"
          title="Six departments. One shared patient & billing spine."
          lead="Explore each workspace interactively — every module talks to the next in real time without duplicate entry."
          align="center"
        />
      </Reveal>

      {/* Interactive 6-step Care Flow Tab Ribbon */}
      <div
        ref={tablistRef}
        role="tablist"
        aria-label="Hospital and laboratory modules"
        className="mobile-scroll-rail -mx-4 mt-7 flex snap-x snap-mandatory items-center gap-1.5 overflow-x-auto border-y border-border/80 bg-surface-muted/60 px-4 py-2 sm:mx-0 sm:mt-10 sm:rounded-2xl sm:border sm:p-2 sm:shadow-card"
      >
        {TABS.map((item, i) => {
          const Icon = item.icon;
          const isCurrent = item.key === active;
          return (
            <div key={item.key} className="flex shrink-0 snap-center items-center gap-1.5">
              <motion.button
                type="button"
                role="tab"
                aria-selected={isCurrent}
                onClick={() => setActive(item.key)}
                whileHover={skipMotion ? undefined : { y: -2 }}
                whileTap={skipMotion ? undefined : { scale: 0.97 }}
                transition={SPRING_SNAPPY}
                className={cn(
                  'group flex min-h-[44px] items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors sm:gap-2.5',
                  isCurrent
                    ? 'border-primary/35 bg-surface shadow-sm'
                    : 'border-transparent bg-transparent hover:border-border hover:bg-surface/80',
                )}
              >
                <span
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-transform duration-200 group-hover:scale-110 sm:h-8 sm:w-8',
                    isCurrent
                      ? 'border-primary/25 bg-gradient-to-br from-white to-primary/[0.08] shadow-sm'
                      : 'border-border/70 bg-surface',
                  )}
                >
                  <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                </span>
                <span className="leading-tight">
                  <span
                    className={cn(
                      'block whitespace-nowrap text-xs font-bold',
                      isCurrent ? 'text-primary' : 'text-foreground',
                    )}
                  >
                    {i + 1}. {item.shortLabel}
                  </span>
                  <span className="hidden whitespace-nowrap text-[11px] text-muted sm:block">{item.hint}</span>
                </span>
              </motion.button>
              {i < TABS.length - 1 && (
                <motion.span
                  aria-hidden="true"
                  animate={skipMotion ? undefined : { x: [0, 3, 0] }}
                  transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut', delay: i * 0.18 }}
                  className="hidden shrink-0 text-primary/45 sm:inline-flex"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </motion.span>
              )}
            </div>
          );
        })}
      </div>

      {/* Tabbed Showcase Body */}
      <div className="mt-5 rounded-2xl border border-border bg-surface p-4 shadow-[0_18px_48px_-24px_rgb(15_23_42/0.28)] sm:mt-8 sm:rounded-3xl sm:p-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={tab.key}
            role="tabpanel"
            initial={skipMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={skipMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="grid items-center gap-7 sm:gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-12"
          >
            {/* Copy column */}
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/[0.06] px-2.5 py-0.5 text-label uppercase text-primary sm:gap-2 sm:px-3 sm:py-1">
                <ActiveIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span>{tab.badge}</span>
              </div>

              <h3 className="mt-3 text-balance text-heading-2 text-foreground sm:mt-4 sm:text-display-3">{tab.headline}</h3>
              <p className="mt-2 text-pretty text-body text-muted sm:mt-3 sm:text-body-lg">{tab.lead}</p>

              <ul className="mt-5 space-y-2.5 sm:mt-6">
                {tab.bullets.map((b) => (
                  <CheckBullet key={b} tileClassName="bg-primary/10 text-primary">
                    {b}
                  </CheckBullet>
                ))}
              </ul>

              <div className="mt-6 flex flex-col items-stretch gap-2.5 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                <LinkButton to="/signup" size="lg" className="w-full rounded-2xl sm:w-auto sm:rounded-lg">
                  Start 14-day free trial
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </LinkButton>
                {tab.key === 'pathology' ? (
                  <button
                    type="button"
                    onClick={() => setSampleOpen(true)}
                    className={buttonClasses({
                      variant: 'secondary',
                      size: 'lg',
                      className: 'w-full rounded-2xl sm:w-auto sm:rounded-lg',
                    })}
                  >
                    <FileText className="h-4 w-4 text-primary" aria-hidden />
                    Preview Sample Report
                  </button>
                ) : (
                  <span className="text-center text-xs font-medium text-muted sm:text-left">
                    No credit card required · Ready in minutes
                  </span>
                )}
              </div>
            </div>

            {/* Interactive Module Preview Card */}
            <div className="min-w-0 rounded-2xl border border-border bg-surface-muted/40 p-3.5 shadow-card sm:p-5">
              <div className="flex items-center justify-between gap-2 border-b border-border pb-3 sm:gap-3 sm:pb-3.5">
                <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-gradient-to-br from-white via-slate-50 to-primary/[0.06] shadow-sm sm:h-9 sm:w-9">
                    <ActiveIcon className="h-4 w-4 sm:h-5 sm:w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-foreground sm:text-sm">{tab.previewTitle}</p>
                    <p className="truncate text-[11px] text-muted sm:text-xs">{tab.previewSubtitle}</p>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 sm:gap-1.5 sm:px-2.5 sm:text-[11px]">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
                  Live
                </span>
              </div>

              <div className="mt-3.5 grid grid-cols-3 gap-2 sm:mt-4 sm:gap-2.5">
                {tab.metrics.map((m) => (
                  <div
                    key={m.label}
                    className={cn(
                      'min-w-0 rounded-xl border px-2 py-2 sm:px-3 sm:py-2.5',
                      METRIC_TONE[m.tone ?? 'sky'],
                    )}
                  >
                    <p className="truncate text-[10px] font-medium opacity-85 sm:text-[11px]">{m.label}</p>
                    <p className="mt-0.5 truncate text-sm font-extrabold tabular-nums sm:text-lg">{m.value}</p>
                  </div>
                ))}
              </div>

              <div className="mt-3.5 space-y-2 sm:mt-4 sm:space-y-2.5">
                {tab.rows.map((r) => (
                  <div
                    key={r.primary}
                    className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 rounded-xl border border-border/80 bg-surface px-3 py-2.5 shadow-sm sm:flex-nowrap sm:gap-3 sm:px-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-foreground">{r.primary}</p>
                      <p className="mt-0.5 truncate text-[11px] text-muted">{r.secondary}</p>
                    </div>
                    <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold sm:px-2.5', r.pillTone)}>
                      {r.pill}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      <SampleReportModal open={sampleOpen} onClose={() => setSampleOpen(false)} />
    </Section>
  );
}
