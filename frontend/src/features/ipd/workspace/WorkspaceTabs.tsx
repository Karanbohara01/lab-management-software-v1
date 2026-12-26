import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRightLeft,
  ClipboardList,
  CreditCard,
  FileCheck2,
  FileText,
  FlaskConical,
  Pill,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { isTestEnv } from '@/components/ui/motion';
import { useT } from '@/i18n';
import type { WorkspaceTab } from './types';

export interface WorkspaceTabCounts {
  vitals: number;
  notes: number;
  medications: number;
  pendingMeds?: number;
  charges: number;
  handovers: number;
  transfers: number;
  dischargeSummary: number;
}

export interface WorkspaceTabsProps {
  activeTab: WorkspaceTab;
  counts: WorkspaceTabCounts;
  onSelect: (tab: WorkspaceTab) => void;
}

const TAB_SPRING = { type: 'spring' as const, stiffness: 440, damping: 34, mass: 0.7 };

/** Clean enterprise workstation tab bar with shared-element sliding underline & shortcut hints. */
export function WorkspaceTabs({ activeTab, counts, onSelect }: WorkspaceTabsProps) {
  const t = useT();
  const skipMotion = isTestEnv();

  const tabs = [
    { key: 'VITALS' as const, label: 'Vitals & NEWS2', icon: Activity, count: counts.vitals, shortcut: '1' },
    { key: 'SOAP_ROUNDS' as const, label: 'SOAP Rounds', icon: FileText, count: counts.notes, shortcut: '2' },
    {
      key: 'MAR' as const,
      label: 'eMAR',
      icon: Pill,
      count: counts.medications,
      alertCount: counts.pendingMeds ?? 0,
      shortcut: '3',
    },
    { key: 'DIAGNOSTICS' as const, label: 'Lab & Radiology', icon: FlaskConical, count: null, shortcut: '4' },
    { key: 'FOLIO' as const, label: 'Folio & Billing', icon: CreditCard, count: counts.charges, shortcut: '5' },
    { key: 'HANDOVER' as const, label: 'SBAR Handover', icon: ClipboardList, count: counts.handovers, shortcut: '6' },
    { key: 'TRANSFERS' as const, label: 'Transfers', icon: ArrowRightLeft, count: counts.transfers, shortcut: '7' },
    { key: 'DISCHARGE' as const, label: 'Discharge', icon: FileCheck2, count: counts.dischargeSummary, shortcut: '8' },
  ];

  return (
    <div
      role="tablist"
      aria-label={t('Inpatient workstation tabs')}
      className="bg-surface border-b border-border px-4 lg:px-6 flex items-center gap-1 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = activeTab === tab.key;
        const hasPending = 'alertCount' in tab && (tab.alertCount ?? 0) > 0;

        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(tab.key)}
            className={cn(
              'relative flex shrink-0 items-center gap-1.5 px-3 py-2.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
              active ? 'text-foreground font-semibold' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon className={cn('h-3.5 w-3.5 shrink-0', active ? 'text-primary' : 'text-muted-foreground')} />
            <span>{t(tab.label)}</span>
            {tab.count !== null && (
              <span
                className={cn(
                  'px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums leading-none',
                  hasPending
                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                    : active
                    ? 'bg-primary/12 text-primary'
                    : 'bg-surface-muted text-muted-foreground',
                )}
                title={hasPending ? t('{count} scheduled dose(s) pending', { count: tab.alertCount ?? 0 }) : undefined}
              >
                {hasPending ? `${tab.alertCount} ${t('due')}` : tab.count}
              </span>
            )}

            {active &&
              (skipMotion ? (
                <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-primary" />
              ) : (
                <motion.span
                  layoutId="ipd-ws-tab-underline"
                  transition={TAB_SPRING}
                  className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-primary"
                />
              ))}
          </button>
        );
      })}
    </div>
  );
}
