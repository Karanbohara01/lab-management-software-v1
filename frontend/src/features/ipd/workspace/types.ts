import type { FormEvent } from 'react';

/** The tabs of the inpatient clinical workstation; the active one is mirrored in the `?tab=` query parameter. */
export type WorkspaceTab =
  | 'VITALS'
  | 'SOAP_ROUNDS'
  | 'MAR'
  | 'DIAGNOSTICS'
  | 'FOLIO'
  | 'HANDOVER'
  | 'TRANSFERS'
  | 'DISCHARGE';

export const VALID_TABS: WorkspaceTab[] = [
  'VITALS',
  'SOAP_ROUNDS',
  'MAR',
  'DIAGNOSTICS',
  'FOLIO',
  'HANDOVER',
  'TRANSFERS',
  'DISCHARGE',
];

/** Shared shape of every form dialog in the workstation: the page owns the form state, the dialog edits it. */
export interface FormDialogProps<TForm> {
  form: TForm;
  onChange: (next: TForm) => void;
  onSubmit: (e: FormEvent) => void;
  onClose: () => void;
}
