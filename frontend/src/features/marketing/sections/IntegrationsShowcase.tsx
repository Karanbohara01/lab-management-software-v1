import { Cpu, FileCheck2, Lock, Printer, QrCode, Wallet } from 'lucide-react';
import { Section, SectionHeading } from '../components/primitives';
import { Reveal, staggerDelay } from '../components/Reveal';
import { TYPE } from '../components/typography';
import { cn } from '@/lib/cn';

interface IntegrationCard {
  icon: typeof Cpu;
  tag: string;
  title: string;
  description: string;
  badges: string[];
}

const INTEGRATIONS: IntegrationCard[] = [
  {
    icon: Cpu,
    tag: 'Lab Analyzers',
    title: 'HL7 & ASTM Bi-Directional LIS Bridge',
    description:
      'Auto-pull Hematology & Biochemistry results directly from benchtop analyzers into patient worksheets — eliminating manual transcription errors.',
    badges: ['ACON HA-360', 'Coralyzer Smart', 'Mindray', 'Erba / Sysmex'],
  },
  {
    icon: Printer,
    tag: 'Lab & Counter Hardware',
    title: 'Code 128 Barcodes & Thermal POS Printers',
    description:
      'Print specimen tube barcode stickers, 80mm counter billing receipts, pharmacy dosage labels, and IPD patient wristbands out of the box.',
    badges: ['Code 128 Tubes', '80mm Thermal', 'Rx Labels', 'IPD Wristbands'],
  },
  {
    icon: QrCode,
    tag: 'Patient Delivery',
    title: 'WhatsApp, SMS & Bilingual QR Portal',
    description:
      'Notify patients the moment a pathologist signs off. Patients scan the receipt QR to verify and download their PDF report in English or नेपाली.',
    badges: ['WhatsApp Ready', 'SMS Gateway', 'QR Verification', 'EN / नेपाली'],
  },
  {
    icon: FileCheck2,
    tag: 'Nepal Tax Compliance',
    title: 'IRD CBMS e-Billing & Bikram Sambat FY',
    description:
      'Automatic IRD CBMS submission tracking, Credit Notes, Anusuchi-5 Master Sales Book, and native dual AD / Bikram Sambat fiscal reporting.',
    badges: ['IRD CBMS', 'Anusuchi-5', 'Credit Notes', 'BS Calendar'],
  },
  {
    icon: Wallet,
    tag: 'Payments & Finance',
    title: 'eSewa, Khalti, Split Tenders & P&L',
    description:
      'Collect digital wallet payments alongside Cash, Card, Bank, and B2B Partner Credit — reconciled against Reagent COGS, Doctor Commissions, and Payroll.',
    badges: ['eSewa', 'Khalti', 'Doctor TDS', 'Gross Margin P&L'],
  },
  {
    icon: Lock,
    tag: 'Enterprise Security',
    title: 'Branch Isolation, RBAC & Audit Trail',
    description:
      'Enforce 40+ role permissions across reception, lab, pharmacy, and accounts with strict branch scoping and append-only audit logs.',
    badges: ['40+ Permissions', 'Multi-Branch', 'Audit Logs', 'Role Scoped'],
  },
];

/**
 * Hardware, analyzer bridge, and Nepal compliance ecosystem showcase — directly addresses the
 * technical & operational checklist lab owners and hospital directors ask before booking a demo.
 */
export function IntegrationsShowcase() {
  return (
    <Section id="integrations" className="border-b border-border/60 bg-[#F7FAFC]">
      <Reveal>
        <SectionHeading
          eyebrow="Hardware & Nepal Ecosystem"
          title="Built for the analyzers, printers, and compliance Nepal labs run on."
          lead="Connect your existing lab machines, barcode printers, digital wallets, and IRD reporting without costly third-party middleware."
          align="center"
        />
      </Reveal>

      <div className="mt-8 grid gap-4 sm:mt-11 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
        {INTEGRATIONS.map((item, i) => {
          const Icon = item.icon;
          return (
            <Reveal key={item.title} delay={staggerDelay(i, 50)} as="div">
              <div className="group flex h-full flex-col rounded-2xl border border-border/80 bg-surface p-5 shadow-[0_6px_24px_-14px_rgba(15,23,42,0.14)] transition-all duration-200 ease-premium hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_18px_36px_-16px_rgba(10,72,127,0.2)] sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-gradient-to-br from-white via-slate-50 to-primary/[0.07] text-primary shadow-sm transition-transform duration-200 group-hover:scale-105 group-hover:border-primary/30">
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="rounded-full border border-border/80 bg-surface-muted/70 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
                    {item.tag}
                  </span>
                </div>

                <h3 className={cn('mt-4 font-display transition-colors group-hover:text-primary', TYPE.h4)}>
                  {item.title}
                </h3>
                <p className={cn('mt-2 flex-1 leading-relaxed', TYPE.bodySm)}>{item.description}</p>

                <div className="mt-4 flex flex-wrap gap-1.5 border-t border-border/60 pt-3.5">
                  {item.badges.map((badge) => (
                    <span
                      key={badge}
                      className="rounded-md bg-primary/[0.06] px-2 py-0.5 font-mono text-[10px] font-medium text-primary/90"
                    >
                      {badge}
                    </span>
                  ))}
                </div>
              </div>
            </Reveal>
          );
        })}
      </div>
    </Section>
  );
}
