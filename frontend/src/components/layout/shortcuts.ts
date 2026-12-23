/**
 * "Go to" leader-key navigation: press `g` then the mapped key within GO_TO_TIMEOUT_MS.
 * The `to` values must match an entry in NAV_SECTIONS (navigation.ts) — the label and
 * permission check are looked up from there so this list can't drift out of sync with
 * what's actually in the sidebar.
 */
export const GO_TO_SHORTCUTS: { key: string; to: string }[] = [
  { key: 'd', to: '/app' },
  { key: 'p', to: '/app/patients' },
  { key: 'a', to: '/app/appointments' },
  { key: 'o', to: '/app/orders' },
  { key: 's', to: '/app/samples' },
  { key: 'r', to: '/app/results' },
  { key: 'e', to: '/app/reports' },
  { key: 'i', to: '/app/invoices' },
  { key: 'n', to: '/app/inventory' },
  { key: 't', to: '/app/tests' },
  { key: 'q', to: '/app/qc' },
];

export const GO_TO_TIMEOUT_MS = 1200;

export interface ShortcutEntry {
  keys: string[];
  description: string;
}

export const GENERAL_SHORTCUTS: ShortcutEntry[] = [
  { keys: ['Mod', 'K'], description: 'Open command palette (search, pages, actions)' },
  { keys: ['/'], description: 'Filter the sidebar menu' },
  { keys: ['j', 'k'], description: 'Move selection down / up in tables' },
  { keys: ['↵'], description: 'Open selected table row' },
  { keys: ['?'], description: 'Show this shortcuts list' },
  { keys: ['Esc'], description: 'Close a dialog, drawer, or menu' },
];

/**
 * The spreadsheet keys inside result entry, which are the ones a technician uses most and could
 * previously only discover from a hint bar on the page itself — and that bar never mentioned the
 * qualitative shortcuts at all. These are handled by the page, not the global listener (which
 * stands down while you are typing), so they are listed rather than registered here.
 */
export const RESULT_ENTRY_SHORTCUTS: ShortcutEntry[] = [
  { keys: ['↵'], description: 'Save the value and move to the next parameter' },
  { keys: ['↓'], description: 'Move to the next parameter' },
  { keys: ['↑'], description: 'Move to the previous parameter' },
  { keys: ['Esc'], description: 'Revert this parameter to its saved value' },
  { keys: ['+'], description: 'Set Positive / Reactive on a qualitative parameter' },
  { keys: ['−'], description: 'Set Negative / Non-reactive on a qualitative parameter' },
  { keys: ['P'], description: 'Set Positive / Reactive (same as +)' },
  { keys: ['N'], description: 'Set Negative / Non-reactive (same as −)' },
  { keys: ['Mod', 'S'], description: 'Save the whole result from anywhere on the page' },
  { keys: ['Mod', '↵'], description: 'Save the whole result' },
  { keys: ['Mod', '⇧', '↵'], description: 'Save and jump to next pending test on the order' },
];
