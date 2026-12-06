import {
  FaHeartPulse,
  FaNotesMedical,
  FaPills,
  FaFileInvoiceDollar,
  FaFileWaveform,
  FaArrowsTurnToDots,
  FaClipboardList,
} from 'react-icons/fa6';
import { useT } from '@/i18n';
import type { WorkspaceTab } from './types';

export interface WorkspaceTabCounts {
  vitals: number;
  notes: number;
  medications: number;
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

/** The workstation's main navigation strip: one pill per tab with a record count. */
export function WorkspaceTabs({ activeTab, counts, onSelect }: WorkspaceTabsProps) {
  const t = useT();

  return (
    <div className="bg-surface border-b border-border px-4 lg:px-6 flex items-center gap-1.5 overflow-x-auto py-2">
      {(
        [
          { key: 'VITALS', label: 'Vitals & NEWS2', icon: FaHeartPulse, count: counts.vitals },
          { key: 'SOAP_ROUNDS', label: 'SOAP Rounds', icon: FaNotesMedical, count: counts.notes },
          { key: 'MAR', label: 'eMAR', icon: FaPills, count: counts.medications },
          { key: 'FOLIO', label: 'Billing & Payment', icon: FaFileInvoiceDollar, count: counts.charges },
          { key: 'HANDOVER', label: 'Shift Handover (SBAR)', icon: FaClipboardList, count: counts.handovers },
          { key: 'TRANSFERS', label: 'Transfers', icon: FaArrowsTurnToDots, count: counts.transfers },
          { key: 'DISCHARGE', label: 'Discharge', icon: FaFileWaveform, count: counts.dischargeSummary },
        ] as const
      ).map((tab) => {
        const Icon = tab.icon;
        const active = activeTab === tab.key;
        return (
          <button
            key={tab.key}
            onClick={() => onSelect(tab.key)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
              active
                ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30 shadow-xs'
                : 'text-muted-foreground hover:bg-surface-muted hover:text-foreground'
            }`}
          >
            <Icon className={active ? 'text-teal-600 dark:text-teal-400' : 'text-muted'} />
            {t(tab.label)}
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-surface-muted text-foreground/80">
              {tab.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
