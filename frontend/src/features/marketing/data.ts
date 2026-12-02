import type { ComponentType } from 'react';
import {
  FlatDashDuesIcon,
  FlatDashIpdBedIcon,
  FlatDashLabIcon,
  FlatDashOpdIcon,
  FlatDashPatientsIcon,
  FlatDashPharmacyIcon,
  FlatDashRadiologyIcon,
  FlatDashReportsIcon,
  FlatDashRevenueIcon,
} from '@/features/dashboard/components/DashboardFlatIcons';
import { FlatCatalogFlaskIcon, FlatSampleTubeIcon } from '@/features/pathology/PathologyFlatIcons';
import { FlatPlatformRolesIcon } from '@/features/platform/PlatformFlatIcons';

export const PRODUCT_NAME = 'LIMS';

/**
 * Contextual photography. Paths resolve to `frontend/public/marketing/` — the
 * README there lists the expected files. Missing files fall back to an on-brand
 * placeholder via the `<Photo>` component.
 */
export const IMAGES = {
  problem: {
    src: '/marketing/laboratory-sample-processing.webp',
    alt: 'A laboratory technician holding a blood sample tube, with icons for a paper form, a spreadsheet, a payment card and a report floating above — each marked with a red cross, as separate tools that do not connect',
  },
  samples: {
    src: '/marketing/laboratory-technician-samples.webp',
    alt: 'Laboratory technician handling barcoded specimen tubes at the bench',
  },
  pathologist: {
    src: '/marketing/pathologist-reviewing-results.png',
    alt: 'Pathologist reviewing digital pathology slides at a workstation',
  },
  labEnvironment: {
    src: '/marketing/modern-diagnostic-laboratory.webp',
    alt: 'Clean modern diagnostic laboratory with analytical instruments',
  },
} as const;

export interface NavItem {
  label: string;
  /**
   * Where the link goes — normally a landing-page section (`/#pricing`). The leading `/` means it
   * still works from any other marketing page, going back home and scrolling to the section.
   */
  href: string;
  /** Opens the features mega-menu (desktop hover/focus); the link itself still jumps to `href`. */
  hasFeatureMenu?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Solutions', href: '/#solutions' },
  { label: 'Features', href: '/#features', hasFeatureMenu: true },
  { label: 'How It Works', href: '/#how-it-works' },
  { label: 'Pricing', href: '/#pricing' },
  { label: 'Blogs', href: '/#blogs' },
  { label: 'About', href: '/#about' },
];

/** Sales contact shown in the navbar's top strip & footer. `href`s are what the number actually opens. */
export const CONTACT_EMAIL = 'support@limssoftwarenepal.com';
export const CONTACT_EMAIL_HREF = `mailto:${CONTACT_EMAIL}`;
export const CONTACT_WHATSAPP = { display: '+977 974-7214634', href: 'https://wa.me/9779747214634' } as const;
export const CONTACT_PHONE = { display: '+977 970-6127862', href: 'tel:+9779706127862' } as const;

/** Opens a WhatsApp chat with the sales number, with the demo request already typed in. */
export const DEMO_WHATSAPP_HREF = `${CONTACT_WHATSAPP.href}?text=${encodeURIComponent(
  `Hello, I would like to request a demo of ${PRODUCT_NAME}.`,
)}`;

export interface TeamContact {
  name: string;
  /** Shown as written, e.g. "+977 981-7253042". */
  display: string;
  /** What WhatsApp and the dialler need: country code and number, no symbols. */
  digits: string;
  /** Portrait under `public/marketing/team/`; until that file exists the row shows the person's initials. */
  avatar: string;
  /**
   * First name of the Leadership profile whose uploaded photo this person uses (the one managed at
   * Platform > Leadership). When that profile has a photo it is shown instead of `avatar`.
   */
  leader?: string;
}

/** Listed under "More" in the navbar's top strip. The same number serves for both WhatsApp and calls. */
export const TEAM_CONTACTS: TeamContact[] = [
  { name: 'Mr. Karan', display: '+977 970-6127862', digits: '9779706127862', avatar: '/marketing/team/karan.webp', leader: 'Karan' },
  { name: 'Ms. Namita', display: '+977 981-7253042', digits: '9779817253042', avatar: '/marketing/team/namita.webp', leader: 'Namita' },
  {
    name: 'Neural Software Solutions Nepal',
    display: '+977 974-7214634',
    digits: '9779747214634',
    avatar: '/marketing/team/neural-software.webp',
  },
];

export interface Feature {
  /** Illustration under `public/marketing/features/` (160×160 transparent PNG). */
  image: string;
  /** Cohesive Rose multi-tone flat icon when rendered in the marketing suite. */
  icon?: ComponentType<{ className?: string }>;
  title: string;
  description: string;
  /** The on-page section that covers this feature — where the navbar's features menu jumps to. */
  href: string;
}

export const FEATURES: Feature[] = [
  {
    image: '/marketing/features/patient-management.png',
    icon: FlatDashOpdIcon,
    title: 'Outpatient (OPD) & EMR',
    description: 'Token queues, nursing triage vitals, SOAP consultation EMR, and Queue TV display.',
    href: '/#features',
  },
  {
    image: '/marketing/features/laboratory-workflow.png',
    icon: FlatDashLabIcon,
    title: 'Pathology & LIMS',
    description: 'Manage orders, samples, analyzer results, verification, and QC in one connected flow.',
    href: '/#how-it-works',
  },
  {
    image: '/marketing/features/result-management.png',
    icon: FlatDashRadiologyIcon,
    title: 'Radiology & PACS',
    description: 'Modality worklists, DICOM study capture, and structured radiologist reporting.',
    href: '/#features',
  },
  {
    image: '/marketing/features/inventory.png',
    icon: FlatDashIpdBedIcon,
    title: 'Inpatient (IPD) & Beds',
    description: 'Live ward bed census matrix, admissions, nursing vitals, deposits, and discharge clearance.',
    href: '/#features',
  },
  {
    image: '/marketing/features/billing-payments.png',
    icon: FlatDashPharmacyIcon,
    title: 'Pharmacy POS & Rx',
    description: 'Counter POS, Doctor Rx e-queue, IPD ward indents, expiry tracking, and narcotics register.',
    href: '/#features',
  },
  {
    image: '/marketing/features/patient-management.png',
    icon: FlatDashPatientsIcon,
    title: 'Patient 360° Records',
    description: 'Unified timeline across OPD visits, lab reports, imaging, IPD stays, and pharmacy bills.',
    href: '/#product',
  },
  {
    image: '/marketing/features/barcode-tracking.png',
    icon: FlatSampleTubeIcon,
    title: 'Barcode Sample Tracking',
    description: 'Track every specimen with Code 128 barcodes from collection through sign-off.',
    href: '/#samples',
  },
  {
    image: '/marketing/features/professional-reports.png',
    icon: FlatDashReportsIcon,
    title: 'Professional Reports',
    description: 'Generate print- and PDF-ready pathology & imaging reports on your letterhead.',
    href: '/#reports',
  },
  {
    image: '/marketing/features/billing-payments.png',
    icon: FlatDashRevenueIcon,
    title: 'Unified Billing & Payments',
    description: 'Consolidated invoices, discounts, partial dues, eSewa/Khalti, and refunds across departments.',
    href: '/#billing',
  },
  {
    image: '/marketing/features/ird-e-billing.png',
    icon: FlatDashDuesIcon,
    title: 'IRD / CBMS e-Billing',
    description: 'Track electronic tax billing submissions, credit notes, status, and retry queues.',
    href: '/#ebilling',
  },
  {
    image: '/marketing/features/inventory.png',
    icon: FlatCatalogFlaskIcon,
    title: 'Inventory & Purchasing',
    description: 'Reagents, pharmacy batches, GRN purchases, reorder POs, and satellite store transfers.',
    href: '/#inventory',
  },
  {
    image: '/marketing/features/role-based-access.png',
    icon: FlatPlatformRolesIcon,
    title: 'SMS, WhatsApp & RBAC',
    description: 'Automated report & token alerts, 8 roles, 40+ permissions, and full audit history.',
    href: '/#security',
  },
];

export const WORKFLOW_STEPS = [
  'Patient registration',
  'Lab order',
  'Billing',
  'Sample collection',
  'Barcode tracking',
  'Processing',
  'Result entry',
  'Verification',
  'Pathologist approval',
  'Report',
  'Payment / e-Billing',
];

export const TRADITIONAL_WORKFLOW = [
  'Paper OPD tokens & charts',
  'Manual duplicate entry',
  'Disconnected lab, scan & pharmacy apps',
  'Unclear sample or bed status',
  'Delayed reporting',
  'Fragmented department financials',
];

export const CONNECTED_WORKFLOW = [
  'Unified Patient 360° records',
  '1-click OPD to Lab / Scan / Rx',
  'Live specimen, bed & study tracking',
  'Verified pathology & radiology reports',
  'Connected Pharmacy POS & stock',
  'Hospital-wide billing & IRD e-Billing',
];

export interface Role {
  title: string;
  /** Illustration under `public/marketing/roles/` (160×160 transparent PNG). */
  image: string;
  icon?: ComponentType<{ className?: string }>;
  flow: string[];
  blurb: string;
}

export const ROLES: Role[] = [
  {
    title: 'Reception & Front Desk',
    image: '/marketing/roles/receptionist.png',
    flow: ['Patients', 'OPD Token', 'Orders', 'Billing'],
    blurb: 'Register patients, issue OPD tokens, raise diagnostic orders, and collect payments fast.',
  },
  {
    title: 'Doctors & Nursing (OPD / IPD)',
    image: '/marketing/roles/pathologist.png',
    icon: FlatDashOpdIcon,
    flow: ['Triage', 'EMR', 'Rx / Lab / Scan', 'Admit'],
    blurb: 'Capture triage vitals, write SOAP notes, order lab/radiology, prescribe meds, or admit to IPD.',
  },
  {
    title: 'Lab Technician & Pathologist',
    image: '/marketing/roles/lab-technician.png',
    flow: ['Samples', 'Results', 'Verify', 'Approve'],
    blurb: 'Scan specimen barcodes, enter results quickly, and authorize flagged reports with confidence.',
  },
  {
    title: 'Pharmacist',
    image: '/marketing/roles/accountant.png',
    icon: FlatDashPharmacyIcon,
    flow: ['Doctor Rx', 'Counter POS', 'Ward Indents', 'Stock'],
    blurb: 'Dispense doctor prescriptions in 1 click, run counter POS, and track batch expiry & narcotics.',
  },
  {
    title: 'Accountant',
    image: '/marketing/roles/accountant.png',
    flow: ['Invoices', 'eSewa / Khalti', 'Refunds', 'IRD e-Billing'],
    blurb: 'Reconcile Lab, OPD, IPD, Radiology & Pharmacy dues with full IRD e-billing logs.',
  },
  {
    title: 'Hospital Administrator',
    image: '/marketing/roles/administrator.png',
    flow: ['Multi-Dept KPIs', 'Users', 'Inventory', 'Audit'],
    blurb: 'Monitor bed census, lab turnaround, pharmacy stock, and staff permissions across branches.',
  },
];

export interface Plan {
  name: string;
  audience: string;
  /** One line under "Request pricing" — what the quote is actually based on, since the headline is otherwise identical across every card. */
  tagline: string;
  features: string[];
  highlighted?: boolean;
}

export const PLANS: Plan[] = [
  {
    name: 'Starter',
    audience: 'For pathology labs & diagnostic clinics',
    tagline: 'Flat monthly rate — no per-report fees, ever.',
    features: [
      'Patients, lab orders & barcode tracking',
      'Result verification & professional PDF reports',
      'Billing, payments & refunds',
      'Basic reagent inventory',
      'Up to 5 users',
    ],
  },
  {
    name: 'Professional',
    audience: 'For polyclinics & diagnostic centers',
    tagline: 'Scoped to your clinic volume, locked in for 12 months.',
    highlighted: true,
    features: [
      'Everything in Starter',
      'Outpatient (OPD) tokens, triage & Doctor EMR',
      'Pharmacy POS, Doctor Rx queue & expiry tracker',
      'IRD / e-Billing & eSewa / Khalti payments',
      'SMS/WhatsApp alerts, analytics & audit log',
      'Up to 25 users',
    ],
  },
  {
    name: 'Enterprise',
    audience: 'For multispecialty hospitals & multi-branch networks',
    tagline: 'Custom hospital & multi-branch pricing, billed centrally.',
    features: [
      'Everything in Professional',
      'Inpatient (IPD) bed census, wards & discharge',
      'Radiology & PACS / DICOM reporting workstation',
      'Multi-branch & satellite pharmacy transfers',
      'Custom roles, templates & priority onboarding',
      'Unlimited users',
    ],
  },
];

export interface Faq {
  q: string;
  a: string;
}

export const FAQS: Faq[] = [
  {
    q: `What is ${PRODUCT_NAME}?`,
    a: `${PRODUCT_NAME} is a unified hospital, clinic, and laboratory operating system that connects Outpatient (OPD), Pathology LIMS, Radiology & PACS, Inpatient (IPD), Pharmacy POS, unified billing, and daily operations in one platform built for pathology labs, polyclinics, diagnostic centers, and multispecialty hospitals.`,
  },
  {
    q: 'Can we start with Pathology Lab only and enable OPD, IPD, Radiology or Pharmacy later?',
    a: 'Yes. Permissions and modules are modular — standalone pathology labs can run patients, lab orders, samples, results, reports, and billing cleanly on Day 1, and clinics or hospitals can activate OPD, Radiology, IPD, and Pharmacy without migrating to a new system.',
  },
  {
    q: 'How do OPD, Lab, Radiology, Pharmacy, and IPD work together?',
    a: 'All departments share one Patient 360° record and master billing ledger. From the Doctor Desk during an OPD consultation, clinicians can send lab orders, radiology requests, and e-prescriptions straight to each department queue or admit the patient to an IPD ward bed in one click.',
  },
  {
    q: 'Can it manage multiple laboratory departments?',
    a: 'Yes. Tests, samples, results and work queues are organised by department — hematology, biochemistry, microbiology, serology, clinical pathology and more.',
  },
  {
    q: 'Does it support barcode-based sample tracking?',
    a: 'Every sample gets a unique accession number and a Code 128 barcode. Samples are generated automatically when an order is confirmed, and staff can scan or look them up at any point in the workflow.',
  },
  {
    q: 'Can technicians and pathologists have different permissions?',
    a: 'Yes. Access is controlled by 8 roles and 40+ fine-grained permissions. A technician can enter and verify results; only a pathologist can approve them and authorise the report.',
  },
  {
    q: 'Can reports be customized?',
    a: 'Reports use a configurable laboratory profile — name, address, PAN/VAT, logo and footer disclaimer — and are generated from approved results in a print- and PDF-ready layout.',
  },
  {
    q: 'How does billing work?',
    a: 'An invoice is raised from a confirmed order. Discounts and tax are applied, the invoice is issued with a fiscal-year number, and payments (cash, card, bank transfer, digital wallet, cheque or credit) are recorded against it. Refunds follow a request-and-approve flow.',
  },
  {
    q: 'How does e-Billing / IRD integration work?',
    a: `${PRODUCT_NAME} tracks the electronic billing submission lifecycle — not submitted, pending, submitted, accepted, failed — with a full attempt log and retry handling. The integration sits behind a dedicated service so billing is never blocked by an external system. ${PRODUCT_NAME} is designed to support Nepal's digital billing workflows; it is not itself an IRD registration.`,
  },
  {
    q: 'Can the system support multiple branches?',
    a: 'The Enterprise plan is built for hospitals and multi-branch organisations with centralised administration.',
  },
  {
    q: 'Is the application responsive?',
    a: 'Yes. Every screen is designed for phone, tablet and desktop — collection staff and technicians can work from a mobile device at the bench or the draw station.',
  },
  {
    q: 'How is access controlled?',
    a: 'Users sign in with their own account, every account is assigned roles, and the backend enforces permissions on every request. Every sensitive action is written to an append-only audit log.',
  },
];

export interface FooterLink {
  label: string;
  href: string;
}

export const FOOTER_COLUMNS: { heading: string; links: FooterLink[] }[] = [
  {
    heading: 'Product',
    links: [
      { label: 'OPD & EMR', href: '/#product' },
      { label: 'Pathology LIMS', href: '/#samples' },
      { label: 'Radiology & PACS', href: '/#results' },
      { label: 'Inpatient (IPD)', href: '/#reports' },
      { label: 'Pharmacy POS', href: '/#billing' },
      { label: 'IRD e-Billing', href: '/#ebilling' },
    ],
  },
  {
    heading: 'Solutions',
    links: [
      { label: 'Pathology Labs', href: '/#solutions' },
      { label: 'Polyclinics & OPD', href: '/#features' },
      { label: 'Diagnostic Centers', href: '/#how-it-works' },
      { label: 'Multispecialty Hospitals', href: '/#pricing' },
    ],
  },
  {
    heading: 'Resources',
    links: [
      { label: 'Workflow Guide', href: '/#how-it-works' },
      { label: 'FAQ', href: '/#faq' },
      { label: 'Blog & Insights', href: '/blog' },
    ],
  },
  {
    heading: 'Company',
    links: [
      { label: 'About Us', href: '/#about' },
      { label: 'Contact & Demo', href: '/#contact' },
      { label: 'Start Free Trial', href: '/signup' },
    ],
  },
  {
    heading: 'Portal',
    links: [
      { label: 'Clinic Sign In', href: '/login' },
      { label: 'Plan & Pricing', href: '/#pricing' },
      { label: 'Role Security', href: '/#security' },
    ],
  },
];
