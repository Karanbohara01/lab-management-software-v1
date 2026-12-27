import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { cn } from '@/lib/cn';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  ImagePlus,
  MessageSquarePlus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { PathologyHeader } from '@/features/pathology/PathologyHeader';
import { PathologyJourneyBar, PathologyPageMotion } from '@/features/pathology/PathologyUi';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Alert } from '@/components/ui/Alert';
import { clearDraft, pruneExpiredDrafts, readDraft, writeDraft } from './draftStorage';
import { Textarea } from '@/components/ui/Textarea';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { LinkFrom, useBackTarget, useNavigateFrom } from '@/lib/navigation';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { useT, LOCALE_TAG, getLocale } from '@/i18n';
import { formatGender } from '@/features/patients/format';
import { resultsApi } from './api';
import { approveWithPrompts, verifyWithPrompts } from './overrides';
import { useOverrideReason } from './useOverrideReason';
import {
  RESULT_STATUS_LABEL,
  RESULT_STATUS_TONE,
  flagLabel,
  flagTone,
  type CommentTemplate,
  type ResultValue,
  type ValueInput,
} from './types';
import { evaluateResultFlag, evaluateDelta, computeCalculatedValues } from './evaluator';
import { AmendResultModal } from './AmendResultModal';
import { PrescriptionViewerModal } from '@/features/orders/PrescriptionViewerModal';
import { CriticalCallbackModal } from './CriticalCallbackModal';
import { CultureEntryForm } from './CultureEntryForm';
import { ReportGenerationModal } from '@/features/reports/ReportGenerationModal';
import { SelectiveReportModal } from '@/features/reports/SelectiveReportModal';
import { reportsApi } from '@/features/reports/api';
import type { ReportDetail } from '@/features/reports/types';
import { parseStructuredInterpretation } from '@/features/catalog/clinicalInterpretationPresets';

// Deliberately not translated: these are the stored qualitative RESULT values themselves
// (what gets saved as valueText), not UI chrome — like the S/I/R codes in a culture report,
// mistranslating a diagnostic result (e.g. "Positive"/"Reactive") is a patient-safety risk.
const CHOICE_OPTIONS: Partial<Record<ResultValue['dataType'], string[]>> = {
  POSITIVE_NEGATIVE: ['Positive', 'Negative'],
  REACTIVE_NONREACTIVE: ['Reactive', 'Non-reactive'],
};

export function ResultEntryPage() {
  const { id } = useParams<{ id: string }>();
  const { back } = useBackTarget();
  const navigate = useNavigateFrom();
  const toast = useToast();
  const t = useT();
  const { hasPermission } = useAuth();

  const { data: result, loading, error, refetch } = useQuery(() => resultsApi.get(Number(id)), [id]);
  const siblingsQ = useQuery(
    // Generous enough that no real order is truncated; `siblingsComplete` below is what makes the
    // derived "all approved" answer correct rather than merely probable.
    () => (result?.orderId ? resultsApi.list({ orderId: result.orderId, size: 200 }) : Promise.resolve(null)),
    [result?.orderId],
  );
  const orderReportsQ = useQuery(
    () => (result?.orderId ? reportsApi.listByOrder(result.orderId).catch(() => [] as ReportDetail[]) : Promise.resolve([] as ReportDetail[])),
    [result?.orderId],
  );
  const [reportGenOpen, setReportGenOpen] = useState(false);
  const [selectiveReportOpen, setSelectiveReportOpen] = useState(false);

  const [draft, setDraft] = useState<Record<number, string>>({});
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [revealedNotes, setRevealedNotes] = useState<Record<number, boolean>>({});
  const [pendingNoteFocusId, setPendingNoteFocusId] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [stripImageDataUri, setStripImageDataUri] = useState<string | null>(null);
  const [lotNumber, setLotNumber] = useState('');
  const [incubationDate, setIncubationDate] = useState('');
  const [templates, setTemplates] = useState<CommentTemplate[]>([]);
  const [saving, setSaving] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [fillNegativesOpen, setFillNegativesOpen] = useState(false);
  const [amendOpen, setAmendOpen] = useState(false);
  const [callbackOpen, setCallbackOpen] = useState(false);
  const [prescriptionModalOpen, setPrescriptionModalOpen] = useState(false);
  const [incompleteAction, setIncompleteAction] = useState<'verify' | 'approve' | null>(null);
  // Asks for a verify/approve override reason in a real dialog; this used to be a `window.prompt`,
  // which Chrome stops answering once "prevent this page from creating additional dialogs" is
  // ticked — after which Verify, the most-repeated action in the app, did nothing at all.
  // `onAsk` closes the incomplete-panel challenge first: two stacked Modals fight over one focus
  // trap, so only one of the two is ever open.
  const overridePrompt = useOverrideReason({ onAsk: () => setIncompleteAction(null) });

  // The unsaved-changes baseline this page compares against — set from the same values the form
  // is prefilled from, right below, so a freshly loaded/reloaded result never reports as dirty.
  const baseline = useRef<string | null>(null);

  useEffect(() => {
    if (result) {
      const draftInit = Object.fromEntries(
        result.values.map((v) => [
          v.parameterId,
          v.valueNumeric != null ? String(v.valueNumeric) : (v.valueText ?? ''),
        ]),
      );
      const notesInit = Object.fromEntries(result.values.map((v) => [v.parameterId, v.comment ?? '']));
      setDraft(draftInit);
      setNotes(notesInit);
      // Rows that already carry a note (e.g. re-opening a partially-entered result) start revealed
      // so nothing already-filled is silently hidden behind the toggle.
      setRevealedNotes(
        Object.fromEntries(result.values.map((v) => [v.parameterId, !!(v.comment && v.comment.trim())])),
      );
      setComment(result.comment ?? '');
      setStripImageDataUri(result.stripImageDataUri ?? null);
      setLotNumber(result.lotNumber ?? '');
      setIncubationDate(result.incubationDate ?? '');
      baseline.current = JSON.stringify({
        draft: draftInit,
        notes: notesInit,
        comment: result.comment ?? '',
        stripImageDataUri: result.stripImageDataUri ?? null,
        lotNumber: result.lotNumber ?? '',
        incubationDate: result.incubationDate ?? '',
      });
    }
  }, [result]);

  useEffect(() => {
    if (result?.testId) {
      resultsApi.commentTemplates(result.testId).then(setTemplates).catch(() => setTemplates([]));
    }
  }, [result?.testId]);

  const editable = useMemo(
    () => !!result && (result.status === 'PENDING' || result.status === 'ENTERED') && hasPermission(PERMISSIONS.RESULT_ENTER),
    [result, hasPermission],
  );

  const draftSnapshot = useMemo(
    () => JSON.stringify({ draft, notes, comment, stripImageDataUri, lotNumber, incubationDate }),
    [draft, notes, comment, stripImageDataUri, lotNumber, incubationDate],
  );
  const isDirty = editable && baseline.current !== null && draftSnapshot !== baseline.current;
  const { allowNextNavigation, dialog: unsavedDialog } = useUnsavedChanges(isDirty);

  // Keep a copy in this browser while there is unsaved work. The blocker and the tab-close prompt
  // only help a user who is present to answer them; this is what survives the machine going down.
  const [recoverable, setRecoverable] = useState<{ snapshot: string; savedAt: number } | null>(null);

  useEffect(() => {
    pruneExpiredDrafts();
  }, []);

  useEffect(() => {
    if (!result || !editable || !isDirty) return;
    const id = window.setTimeout(() => writeDraft(result.id, draftSnapshot), 800);
    return () => window.clearTimeout(id);
  }, [result, editable, isDirty, draftSnapshot]);

  // Offered, never applied silently: the stored copy may be stale, and another technician may have
  // entered values since. Quietly overwriting a clinical form with whatever a browser remembered
  // is worse than losing it.
  useEffect(() => {
    if (!result || !editable || baseline.current === null) return;
    const stored = readDraft(result.id);
    if (!stored || stored.snapshot === baseline.current) {
      setRecoverable(null);
      return;
    }
    setRecoverable({ snapshot: stored.snapshot, savedAt: stored.savedAt });
  }, [result, editable]);

  const applyRecovered = () => {
    if (!recoverable) return;
    try {
      const parsed = JSON.parse(recoverable.snapshot) as {
        draft?: Record<number, string>;
        notes?: Record<number, string>;
        comment?: string;
        stripImageDataUri?: string | null;
        lotNumber?: string;
        incubationDate?: string;
      };
      if (parsed.draft) setDraft(parsed.draft);
      if (parsed.notes) {
        setNotes(parsed.notes);
        setRevealedNotes(
          Object.fromEntries(
            Object.entries(parsed.notes).map(([id, note]) => [id, !!note?.trim()]),
          ),
        );
      }
      if (parsed.comment !== undefined) setComment(parsed.comment);
      if (parsed.stripImageDataUri !== undefined) setStripImageDataUri(parsed.stripImageDataUri);
      if (parsed.lotNumber !== undefined) setLotNumber(parsed.lotNumber);
      if (parsed.incubationDate !== undefined) setIncubationDate(parsed.incubationDate);
      toast.success(t('Recovered your unsaved entry — check it before saving'));
    } catch {
      toast.error(t('That recovered draft could not be read. Nothing was changed.'));
    }
    setRecoverable(null);
  };

  const discardRecovered = () => {
    if (result) clearDraft(result.id);
    setRecoverable(null);
  };

  const valuesTableRef = useRef<HTMLTableElement>(null);
  const noteInputRefs = useRef<Record<number, HTMLInputElement | null>>({});

  // After a toggle reveals a parameter's note field, focus it once it mounts.
  useEffect(() => {
    if (pendingNoteFocusId == null) return;
    noteInputRefs.current[pendingNoteFocusId]?.focus();
    setPendingNoteFocusId(null);
  }, [pendingNoteFocusId]);

  const revealNote = (parameterId: number) => {
    setRevealedNotes((p) => ({ ...p, [parameterId]: true }));
    setPendingNoteFocusId(parameterId);
  };

  const buildPayload = (): ValueInput[] =>
    result
      ? result.values
          .filter((v) => !v.calculated)
          .map((v) => {
            const raw = (draft[v.parameterId] ?? '').trim();
            const note = (notes[v.parameterId] ?? '').trim() || null;
            return v.dataType === 'NUMERIC'
              ? { parameterId: v.parameterId, valueNumeric: raw === '' ? null : Number(raw), comment: note }
              : { parameterId: v.parameterId, valueText: raw || null, comment: note };
          })
      : [];

  const save = async (options?: { nextId?: number; alsoVerify?: boolean }) => {
    if (!result) return;
    setSaving(true);
    try {
      const savedRes = await resultsApi.saveValues(result.id, buildPayload(), comment || undefined, {
        stripImageDataUri: stripImageDataUri ?? '',
        lotNumber: lotNumber.trim(),
        incubationDate: incubationDate || null,
      });

      if (options?.alsoVerify && savedRes.status === 'ENTERED') {
        const outcome = await verifyWithPrompts(
          result.id,
          {
            incomplete: t('Give a documented reason for verifying it as partial.'),
            other: t('Give a documented reason for verifying it yourself.'),
          },
          overridePrompt.ask,
        );
        if (outcome.ok) {
          toast.success(outcome.overridden ? t('Saved & verified with override') : t('Results saved & verified'));
        } else {
          toast.success(t('Results saved'));
        }
      } else {
        toast.success(t('Results saved'));
      }

      // The server now holds it, so the local safety copy has nothing left to protect.
      clearDraft(result.id);
      setRecoverable(null);

      siblingsQ.refetch();
      if (options?.nextId) {
        allowNextNavigation();
        navigate(`/app/results/${options.nextId}`, { replace: true });
      } else {
        refetch();
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to save results'));
    } finally {
      setSaving(false);
    }
  };

  const onStripImageSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      toast.error(t('Strip / gel image must be under 1.5 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setStripImageDataUri(String(reader.result));
    reader.readAsDataURL(file);
  };

  const computedValues = useMemo(() => {
    if (!result) return {};
    return computeCalculatedValues(result.values, draft, {
      gender: result.patientGender,
      ageYears: result.patientAgeYears,
    });
  }, [result, draft]);

  /**
   * Blank qualitative parameters that have a negative/non-reactive option to default to.
   *
   * <p>Numeric parameters are deliberately excluded. This used to write the arithmetic midpoint of
   * the reference range into every blank numeric field — a fabricated measurement, indistinguishable
   * from a real one in the payload, and in-range by construction with no delta breach, which is
   * precisely the profile that trips server-side auto-verification. One click plus Save took an
   * analyte nobody had run all the way to "verified normal" on a patient's chart. A reference range
   * has no "normal value" to fill in; only a measurement does.
   *
   * <p>A categorical default is a different thing: "Negative" is a real result a panel can carry,
   * and ticking only the positives on a twenty-line serology screen is how the work is actually done.
   */
  const fillableNegatives = useMemo(() => {
    if (!result) return [];
    return result.values.filter((v) => {
      if (v.calculated || v.dataType === 'NUMERIC') return false;
      if ((draft[v.parameterId] ?? '').trim() !== '') return false;
      const choices = v.allowedValues.length ? v.allowedValues : CHOICE_OPTIONS[v.dataType];
      return Boolean(choices?.some((c) => /negative|non-reactive/i.test(c)));
    });
  }, [result, draft]);

  const fillNegatives = () => {
    setDraft((prev) => {
      const next = { ...prev };
      for (const v of fillableNegatives) {
        const choices = v.allowedValues.length ? v.allowedValues : CHOICE_OPTIONS[v.dataType];
        const negative = choices?.find((c) => /negative|non-reactive/i.test(c));
        if (negative) next[v.parameterId] = negative;
      }
      return next;
    });
    toast.success(
      t('{count} parameter(s) set to negative', { count: fillableNegatives.length }),
    );
  };

  /**
   * Spreadsheet-style rapid keyboard navigation:
   * - Enter / ArrowDown: advances to the next parameter value input and selects its text.
   * - ArrowUp: moves to the previous parameter value input and selects its text.
   * - Escape: reverts the current parameter to its saved/initial value.
   * - +/- or P/N: quick shortcuts for Positive/Negative & Reactive/Non-reactive choices.
   * - Ctrl+Enter / Cmd+Enter: saves all results immediately without using the mouse.
   */
  /** Every value input in the grid, in the order the eye reads them. */
  const valueInputs = () =>
    Array.from(valuesTableRef.current?.querySelectorAll<HTMLElement>('[data-value-input]') ?? []);

  const focusValueInput = (el: HTMLElement | undefined) => {
    if (!el) return false;
    el.focus();
    if (el instanceof HTMLInputElement) el.select();
    return true;
  };

  /**
   * Enter inside a per-parameter note jumps to the next value, the same as Enter inside a value.
   *
   * <p>Notes sit in DOM order between one value and the next but were outside the Enter chain, so
   * Tab walked value → note → value while Enter skipped notes — two users taught different habits
   * would disagree about where the cursor goes. Enter advancing to the next value either way is
   * the resolution that keeps notes reachable by Tab without making a forty-row panel stop at
   * every optional field.
   */
  const handleNoteKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, parameterId: number) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      void save();
      return;
    }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const inputs = valueInputs();
    const ownIndex = inputs.findIndex(
      (el) => Number(el.getAttribute('data-parameter-id')) === parameterId,
    );
    if (!focusValueInput(inputs[ownIndex + 1])) e.currentTarget.blur();
  };

  /**
   * Puts the cursor in the first blank value as soon as an editable result loads.
   *
   * <p>Arriving from the queue used to mean clicking, or tabbing past the whole page header, before
   * a single character could be typed — on every result, all day. Lands on the first BLANK value
   * rather than the first value, so reopening a part-entered panel resumes where the work stopped.
   */
  const autoFocusedFor = useRef<number | null>(null);
  useEffect(() => {
    if (!result || !editable) return;
    if (autoFocusedFor.current === result.id) return;
    autoFocusedFor.current = result.id;
    // After paint, so the grid exists to be queried.
    const frame = requestAnimationFrame(() => {
      const inputs = valueInputs();
      const firstBlank = inputs.find((el) => {
        const id = Number(el.getAttribute('data-parameter-id'));
        return (draft[id] ?? '').trim() === '';
      });
      focusValueInput(firstBlank ?? inputs[0]);
    });
    return () => cancelAnimationFrame(frame);
    // Keyed on the loaded result, not on draft — refocusing as the user types would be a nightmare.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result?.id, editable]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLSelectElement | HTMLInputElement | HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      save();
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      const paramId = Number(e.currentTarget.getAttribute('data-parameter-id'));
      const orig = result?.values.find((val) => val.parameterId === paramId);
      if (orig) {
        const origVal = orig.valueNumeric != null ? String(orig.valueNumeric) : (orig.valueText ?? '');
        setDraft((p) => ({ ...p, [paramId]: origVal }));
      }
      return;
    }

    const hasChoices = e.currentTarget.getAttribute('data-has-choices');
    if (hasChoices === 'true') {
      const k = e.key.toLowerCase();
      if (k === '+' || k === 'p') {
        const paramId = Number(e.currentTarget.getAttribute('data-parameter-id'));
        const v = result?.values.find((val) => val.parameterId === paramId);
        const opts = v ? (v.allowedValues.length ? v.allowedValues : CHOICE_OPTIONS[v.dataType]) : null;
        const match = opts?.find((c) => /positive|reactive/i.test(c));
        if (match) {
          e.preventDefault();
          setDraft((p) => ({ ...p, [paramId]: match }));
          return;
        }
      } else if (k === '-' || k === 'n') {
        const paramId = Number(e.currentTarget.getAttribute('data-parameter-id'));
        const v = result?.values.find((val) => val.parameterId === paramId);
        const opts = v ? (v.allowedValues.length ? v.allowedValues : CHOICE_OPTIONS[v.dataType]) : null;
        const match = opts?.find((c) => /negative|non-reactive/i.test(c));
        if (match) {
          e.preventDefault();
          setDraft((p) => ({ ...p, [paramId]: match }));
          return;
        }
      }
    }

    const table = valuesTableRef.current;
    if (!table) return;

    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      if (e.currentTarget instanceof HTMLTextAreaElement) {
        return;
      }
      // For select elements, let ordinary ArrowDown browse choices unless combined with Alt/Ctrl
      if (e.currentTarget instanceof HTMLSelectElement && e.key === 'ArrowDown' && !e.altKey && !e.ctrlKey) {
        return;
      }
      e.preventDefault();
      const inputs = Array.from(table.querySelectorAll<HTMLElement>('[data-value-input]'));
      const currentIndex = inputs.indexOf(e.currentTarget);
      const next = inputs[currentIndex + 1];
      if (next) {
        next.focus();
        if (next instanceof HTMLInputElement) next.select();
      } else {
        (e.currentTarget as HTMLElement).blur();
      }
    } else if (e.key === 'ArrowUp') {
      // For select elements, let ordinary ArrowUp browse choices unless combined with Alt/Ctrl
      if (e.currentTarget instanceof HTMLSelectElement && !e.altKey && !e.ctrlKey) {
        return;
      }
      e.preventDefault();
      const inputs = Array.from(table.querySelectorAll<HTMLElement>('[data-value-input]'));
      const currentIndex = inputs.indexOf(e.currentTarget);
      const prev = inputs[currentIndex - 1];
      if (prev) {
        prev.focus();
        if (prev instanceof HTMLInputElement) prev.select();
      }
    }
  };

  const cultureSaveRef = useRef<(() => Promise<void>) | null>(null);
  const [cultureDirty, setCultureDirty] = useState(false);

  const saveShortcutRef = useRef<{
    save: (opts?: { nextId?: number; alsoVerify?: boolean }) => Promise<void>;
    isCulture: boolean;
    editable: boolean;
    saving: boolean;
    nextPendingId?: number;
  }>({ save, isCulture: false, editable, saving });
  saveShortcutRef.current = {
    save,
    isCulture: result?.resultMode === 'CULTURE',
    editable,
    saving,
    nextPendingId: (siblingsQ.data?.content ?? []).find((s) => s.id !== result?.id && s.status === 'PENDING')?.id,
  };

  // Global Mod+S to save results (preventing the browser's Save Page dialog) and Mod+Shift+Enter
  // to save and jump straight to the next pending test on the same order.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const cur = saveShortcutRef.current;
      if (!cur.editable || cur.saving) return;
      if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (cur.isCulture) {
          void cultureSaveRef.current?.();
        } else {
          void cur.save();
        }
      } else if (e.shiftKey && e.key === 'Enter' && !cur.isCulture) {
        e.preventDefault();
        void cur.save({ nextId: cur.nextPendingId });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (loading && !result) return <LoadingState label={t('Loading result…')} />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (!result) return null;

  /**
   * Returns whether it actually went through. A declined or failed secondary prompt (self-verify,
   * QC override) resolves {@code {ok: false}} from verifyWithPrompts/approveWithPrompts rather
   * than throwing — this still reports that honestly to the caller, rather than only toasting it,
   * so a caller driving a ConfirmDialog (which closes unconditionally once its onConfirm resolves)
   * can tell the difference and keep the dialog open instead of closing as if it had succeeded.
   */
  const runVerify = async (initial: { incompleteOverrideReason?: string } = {}) => {
    setBusyAction(true);
    try {
      const outcome = await verifyWithPrompts(
        result.id,
        {
          incomplete: t('Give a documented reason for verifying it as partial.'),
          other: t('Give a documented reason for verifying it yourself.'),
        },
        overridePrompt.ask,
        initial,
      );
      if (outcome.ok) {
        toast.success(outcome.overridden ? t('Result verified with override') : t('Result verified'));
        refetch();
        siblingsQ.refetch();
      }
      return outcome.ok;
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Action failed'));
      return false;
    } finally {
      setBusyAction(false);
    }
  };

  const runApprove = async (initial: { incompleteOverrideReason?: string } = {}) => {
    setBusyAction(true);
    try {
      const outcome = await approveWithPrompts(
        result.id,
        {
          incomplete: t('Give a documented reason for approving it as partial.'),
          other: t('Give a documented reason for approving it despite the QC failure.'),
        },
        overridePrompt.ask,
        initial,
      );
      if (outcome.ok) {
        toast.success(outcome.overridden ? t('Result approved with override') : t('Result approved'));
        refetch();
        siblingsQ.refetch();
      }
      return outcome.ok;
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Action failed'));
      return false;
    } finally {
      setBusyAction(false);
    }
  };

  // An incomplete panel is challenged up front, in a proper dialog that names the blank
  // parameters, rather than discovered as a 409 after the click — the person must see exactly
  // what's missing before deciding to report it as partial.
  const verifyResult = () => (result.complete ? runVerify() : setIncompleteAction('verify'));
  const approveResult = () => (result.complete ? runApprove() : setIncompleteAction('approve'));

  const enterable = result.values.filter((v) => !v.calculated);
  // While editing, only what the technician can actually type into is checked — a calculated
  // value isn't resolved until the server recomputes it on save. Once saved, the server's own
  // completeness (result.missingParameters) is authoritative and does include a calculated slot
  // that failed to compute (e.g. a formula dividing by zero) — that's a real gap with nothing
  // else to point to, not noise, so it isn't filtered back out here.
  const blank = editable
    ? enterable.filter((v) => (draft[v.parameterId] ?? '').trim() === '')
    : result.values.filter((v) => v.valueNumeric == null && !(v.valueText ?? '').trim());
  const totalForBanner = editable ? enterable.length : result.values.length;
  // Nothing to warn about on a fresh, untouched panel — only once something has been entered.
  const showIncomplete =
    result.resultMode !== 'CULTURE' && blank.length > 0 && (result.status !== 'PENDING' || blank.length < totalForBanner);

  const doReject = async (reason: string) => {
    try {
      await resultsApi.reject(result.id, reason);
      toast.success(t('Sent back for correction'));
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to send back'));
      throw err;
    }
  };

  const siblings = siblingsQ.data?.content ?? [];
  const nextPendingSibling = siblings.find((s) => s.id !== result.id && s.status === 'PENDING') ?? null;
  const nextVerifySibling = siblings.find((s) => s.id !== result.id && s.status === 'ENTERED') ?? null;
  const nextApproveSibling = siblings.find((s) => s.id !== result.id && s.status === 'VERIFIED') ?? null;
  /**
   * Whether the fetched page actually covers every test on the order.
   *
   * <p>The switcher asks for one page, and the "all tests approved — generate the report" banner
   * below was derived from whatever came back. On an order with more tests than fit, the banner
   * could appear while tests nobody had seen were still unapproved. The page size is generous
   * now, but a cap that is merely unlikely to be hit is not the same as a correct answer.
   */
  const siblingsComplete =
    siblingsQ.data != null && siblings.length >= siblingsQ.data.totalElements;

  const allOrderApproved =
    siblingsComplete &&
    siblings.length > 0 &&
    siblings.every((s) => (s.id === result.id ? result.status === 'APPROVED' : s.status === 'APPROVED'));

  const canSaveAndVerify =
    editable &&
    result.resultMode !== 'CULTURE' &&
    hasPermission(PERMISSIONS.RESULT_VERIFY) &&
    blank.length === 0;

  return (
    <PathologyPageMotion>
      <PathologyHeader />
      {/* result.testName and result.priority are clinical catalog/order data — left untranslated. */}
      <PageHeader
        back={back}
        title={result.testName}
        description={t('{code} · {department} · Order {order}', {
          code: result.testCode,
          department: result.departmentName,
          order: result.orderNumber,
        })}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {result.priority !== 'ROUTINE' && (
              <Badge tone={result.priority === 'STAT' ? 'critical' : 'warning'}>{result.priority}</Badge>
            )}
            {result.overdue && <Badge tone="danger">{t('Overdue')}</Badge>}
            <Badge tone={RESULT_STATUS_TONE[result.status]}>{t(RESULT_STATUS_LABEL[result.status])}</Badge>
          </div>
        }
      />

      <div className="mb-4">
        <PathologyJourneyBar mode="result" status={result.status} variant="full" />
      </div>

      {/* Sticky identity & quick-save bar — keeps patient, sample, test, and save status visible while scrolling long panels */}
      <div className="sticky top-14 z-10 mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-primary/30 bg-surface/95 px-4 py-2.5 shadow-sm backdrop-blur-md">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="font-semibold text-foreground">{result.patientName}</span>
          <span className="font-mono text-xs font-semibold text-primary">{result.patientMrn}</span>
          <span className="text-xs text-muted">
            {t(formatGender(result.patientGender as never))}
            {result.patientAgeYears != null ? ` · ${t('{age}y', { age: result.patientAgeYears })}` : ''}
          </span>
          <span className="text-muted">·</span>
          <LinkFrom to={`/app/samples/${result.sampleId}`} className="font-mono text-xs text-muted hover:text-primary hover:underline">
            {result.accessionNumber}
          </LinkFrom>
          <span className="hidden text-muted sm:inline">·</span>
          <span className="hidden truncate text-xs font-medium text-foreground sm:inline">{result.testName}</span>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {(isDirty || cultureDirty) && (
            <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-semibold text-warning">
              <span className="h-1.5 w-1.5 rounded-full bg-warning" aria-hidden />
              {t('Unsaved')}
            </span>
          )}
          {result.prescription && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-7 text-xs"
              onClick={() => setPrescriptionModalOpen(true)}
              title={result.prescription.title}
            >
              <FileText className="h-3.5 w-3.5 text-primary" />
              <span>{t('View Prescription')}</span>
            </Button>
          )}
          {editable && (
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs"
              loading={saving}
              onClick={() => {
                if (result.resultMode === 'CULTURE') {
                  void cultureSaveRef.current?.();
                } else {
                  void save();
                }
              }}
              title="Ctrl+S"
            >
              {t('Save')}
              <kbd className="ml-1 hidden rounded bg-white/15 px-1 py-px text-[10px] font-normal sm:inline">Ctrl+S</kbd>
            </Button>
          )}
        </div>
      </div>

      {/* Order Sibling Test Switcher — instant switching across all tests in the same order */}
      {siblings.length > 1 && (
        <div className="mb-4 rounded-xl border border-border bg-surface p-3 shadow-sm">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-foreground">
              {t('Order {order} · All Tests ({done}/{total} approved)', {
                order: result.orderNumber,
                done: siblings.filter((s) => (s.id === result.id ? result.status === 'APPROVED' : s.status === 'APPROVED')).length,
                total: siblings.length,
              })}
            </span>
            <LinkFrom to={`/app/orders/${result.orderId}`} className="font-medium text-primary hover:underline">
              {t('Open Order')}
            </LinkFrom>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {siblings.map((sib) => {
              const isCurrent = sib.id === result.id;
              const st = isCurrent ? result.status : sib.status;
              const dotClass =
                st === 'APPROVED'
                  ? 'bg-emerald-500'
                  : st === 'VERIFIED'
                    ? 'bg-blue-500'
                    : st === 'ENTERED'
                      ? 'bg-amber-500'
                      : 'bg-slate-400';
              return (
                <button
                  key={sib.id}
                  type="button"
                  onClick={() => {
                    if (!isCurrent) navigate(`/app/results/${sib.id}`, { replace: true });
                  }}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
                    isCurrent
                      ? 'border-primary bg-primary text-white shadow-sm'
                      : 'border-border bg-surface-muted/40 text-foreground hover:border-primary/40 hover:bg-primary/5',
                  )}
                >
                  <span className={cn('h-2 w-2 rounded-full shrink-0', isCurrent ? 'bg-white' : dotClass)} />
                  <span className="font-mono text-[11px] opacity-80">{sib.testCode}</span>
                  <span>{sib.testName}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Instant Report Generation prompt once every test in the order is approved */}
      {allOrderApproved && hasPermission(PERMISSIONS.REPORT_GENERATE) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3">
          <div className="flex items-center gap-2 text-sm text-emerald-900 dark:text-emerald-200">
            <Sparkles className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
            <span className="font-semibold">
              {t('All {count} test(s) on Order {order} are approved!', {
                count: siblings.length,
                order: result.orderNumber,
              })}
            </span>
          </div>
          <Button
            size="sm"
            onClick={() =>
              siblings.length > 1 || (orderReportsQ.data?.length ?? 0) > 0
                ? setSelectiveReportOpen(true)
                : setReportGenOpen(true)
            }
          >
            <FileText className="h-3.5 w-3.5" aria-hidden />
            {t('Generate & Release Report')}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Button>
        </div>
      )}

      {/* Partial Report prompt when some test(s) on a multi-test order are approved while others are still waiting */}
      {!allOrderApproved &&
        siblings.length > 1 &&
        siblings.some((s) => s.status === 'APPROVED') &&
        hasPermission(PERMISSIONS.REPORT_GENERATE) && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs sm:text-sm text-foreground">
              <FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden />
              <span>
                <span className="font-semibold">
                  {siblings.filter((s) => s.status === 'APPROVED').length} of {siblings.length}
                </span>{' '}
                tests on Order {result.orderNumber} are approved ({siblings.filter((s) => s.status !== 'APPROVED').length} still pending).
              </span>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setSelectiveReportOpen(true)}>
              <FileText className="h-3.5 w-3.5" aria-hidden />
              Generate report for ready test(s)
            </Button>
          </div>
        )}

      {recoverable && (
        <div className="mb-4">
          <Alert tone="warning" title={t('Unsaved entry recovered from this browser')}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>
                {t(
                  'Work from {when} was found on this machine and has not been saved to the server. Check it against the sample before saving.',
                  { when: new Date(recoverable.savedAt).toLocaleString(LOCALE_TAG[getLocale()]) },
                )}
              </span>
              <span className="flex shrink-0 gap-2">
                <Button size="sm" onClick={applyRecovered}>
                  {t('Restore it')}
                </Button>
                <Button size="sm" variant="secondary" onClick={discardRecovered}>
                  {t('Discard')}
                </Button>
              </span>
            </div>
          </Alert>
        </div>
      )}

      {result.autoVerified && result.status !== 'PENDING' && (
        <div className="mb-4">
          <Alert tone="success" title={t('Auto-verified')}>
            {t('All values were normal and in range with no delta breach, so this result was verified automatically. A pathologist still approves it.')}
          </Alert>
        </div>
      )}
      {result.sampleCondition && (
        <div className="mb-4">
          <Alert tone="warning" title={t('Specimen condition')}>
            {result.sampleCondition}. {t('This is recorded and printed on the report.')}
          </Alert>
        </div>
      )}
      {result.values.some((v) => v.deltaBreach) && (
        <div className="mb-4">
          <Alert tone="warning" title={t('Delta check flagged')}>
            {t("One or more values changed sharply from this patient's previous result. Review before verifying.")}
          </Alert>
        </div>
      )}
      {showIncomplete && (
        <div className="mb-4">
          <Alert tone="warning" title={t('Incomplete result')}>
            {t('{missing} of {total} parameters have no value: {names}.', {
              missing: blank.length,
              total: totalForBanner,
              names: blank.map((v) => v.parameterName).join(', '),
            })}{' '}
            {result.status === 'APPROVED'
              ? t('They print as "Not performed" on the report.')
              : editable
                ? t('It will not auto-verify, and a verifier will have to document a reason to accept it as partial.')
                : t('Verifying or approving it will require a documented reason, and the report will print them as "Not performed".')}
          </Alert>
        </div>
      )}

      {result.criticalAckRequired && (
        <div className="mb-4">
          <Alert tone="danger" title={t('Critical-value callback required')}>
            {t('This approved result has a critical value that has not yet been communicated with read-back.')}
            <button
              type="button"
              onClick={() => setCallbackOpen(true)}
              className="ml-2 font-semibold underline"
            >
              {t('Log the callback')}
            </button>
          </Alert>
        </div>
      )}
      {result.criticalCallbacks.length > 0 && (
        <div className="mb-4 rounded-lg border border-border bg-surface p-3 text-sm">
          <p className="font-semibold text-foreground">{t('Critical-value callbacks')}</p>
          <ul className="mt-1 space-y-1 text-muted">
            {result.criticalCallbacks.map((c) => (
              <li key={c.id}>
                {c.waived
                  ? t('Waived — {reason}', { reason: c.waivedReason ?? '' })
                  : t('Notified {name} via {method}', {
                      name: c.notifiedRole ? `${c.notifiedName} (${c.notifiedRole})` : (c.notifiedName ?? ''),
                      method: c.contactMethod,
                    }) + (c.readBackConfirmed ? `, ${t('read-back confirmed')}` : '')}
                <span className="ml-1 text-xs">
                  · {new Date(c.notifiedAt).toLocaleString(LOCALE_TAG[getLocale()])} · {c.loggedBy}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {result.hasCritical && (
        <div className="mb-4">
          <Alert tone="danger" title={t('Critical value present')}>
            {t("One or more parameters are outside the critical range. Follow your laboratory's critical-value notification protocol.")}
          </Alert>
        </div>
      )}
      {result.rejectionReason && result.status !== 'APPROVED' && (
        <div className="mb-4">
          <Alert tone="warning" title={t('Returned for correction')}>
            {result.rejectionReason}
          </Alert>
        </div>
      )}

      {editable && result.values.some((v) => {
        if (v.calculated) {
          const live = computedValues[v.parameterId];
          if (live?.value == null) return false;
          const flag = evaluateResultFlag(String(live.value), v.dataType, {
            lowValue: v.lowValue,
            highValue: v.highValue,
            criticalLow: v.criticalLow,
            criticalHigh: v.criticalHigh,
          });
          return flag === 'CRITICAL_LOW' || flag === 'CRITICAL_HIGH';
        }
        const val = draft[v.parameterId];
        if (!val || !val.trim()) return false;
        const flag = evaluateResultFlag(val, v.dataType, {
          lowValue: v.lowValue,
          highValue: v.highValue,
          criticalLow: v.criticalLow,
          criticalHigh: v.criticalHigh,
        });
        return flag === 'CRITICAL_LOW' || flag === 'CRITICAL_HIGH';
      }) && (
        <div className="mb-4">
          <Alert tone="danger" title={t('Critical panic value detected')}>
            {t('One or more values currently entered exceed critical panic limits. Please double-check entered digits before saving and prepare to initiate critical value read-back protocol.')}
          </Alert>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          {result.resultMode === 'CULTURE' ? (
            <CultureEntryForm
              result={result}
              editable={editable}
              onSaved={refetch}
              saveRef={cultureSaveRef}
              onDirtyChange={setCultureDirty}
            />
          ) : (
          <Card>
            <CardHeader
              title={t('Parameters')}
              description={t('Enter measured values. Navigating with keyboard automatically selects text.')}
            />
            {editable && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-muted/30 px-5 py-2 text-xs text-muted">
                <div className="flex items-center gap-3">
                  <span>
                    <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">↵</kbd>
                    {' / '}
                    <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">↓</kbd>
                    {' '}{t('Next')}
                  </span>
                  <span>
                    <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">↑</kbd>
                    {' '}{t('Previous')}
                  </span>
                  <span>
                    <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">Esc</kbd>
                    {' '}{t('Revert')}
                  </span>
                  <span>
                    <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">Ctrl+↵</kbd>
                    {' '}{t('Save')}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {fillableNegatives.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setFillNegativesOpen(true)}
                      className="rounded border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-foreground hover:bg-surface-muted transition-colors"
                    >
                      {t('Set {count} blank to negative', { count: fillableNegatives.length })}
                    </button>
                  )}
                  <span className="text-[11px] font-medium text-primary">
                    {t('Live calculation & flags active')}
                  </span>
                </div>
              </div>
            )}
            <div className="overflow-x-auto">
              <table ref={valuesTableRef} className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-label uppercase text-muted">
                    <th scope="col" className="px-5 py-2.5">{t('Parameter')}</th>
                    <th scope="col" className="px-5 py-2.5">{t('Result')}</th>
                    <th scope="col" className="px-5 py-2.5">{t('Reference')}</th>
                    <th scope="col" className="px-5 py-2.5">{t('Flag')}</th>
                  </tr>
                </thead>
                <tbody>
                  {result.values.map((v, i) => {
                    const choices = v.allowedValues.length ? v.allowedValues : CHOICE_OPTIONS[v.dataType];
                    const heading = v.groupHeading && v.groupHeading !== result.values[i - 1]?.groupHeading
                      ? v.groupHeading
                      : null;
                    const isCalculated = v.calculated;
                    const liveComputed = isCalculated ? computedValues[v.parameterId] : null;
                    const currentRaw = draft[v.parameterId];

                    const displayValue = isCalculated
                      ? (liveComputed ? liveComputed.display : (v.valueNumeric != null ? String(v.valueNumeric) : (v.valueText ?? '')))
                      : (currentRaw ?? (v.valueNumeric != null ? String(v.valueNumeric) : (v.valueText ?? '')));

                    const effectiveFlag = editable && !isCalculated && currentRaw !== undefined && currentRaw.trim() !== ''
                      ? evaluateResultFlag(currentRaw, v.dataType, {
                          lowValue: v.lowValue,
                          highValue: v.highValue,
                          criticalLow: v.criticalLow,
                          criticalHigh: v.criticalHigh,
                        })
                      : isCalculated && liveComputed?.value != null
                        ? evaluateResultFlag(String(liveComputed.value), v.dataType, {
                            lowValue: v.lowValue,
                            highValue: v.highValue,
                            criticalLow: v.criticalLow,
                            criticalHigh: v.criticalHigh,
                          })
                        : v.flag;

                    const deltaInfo = editable && !isCalculated && currentRaw !== undefined && currentRaw.trim() !== '' && !isNaN(Number(currentRaw))
                      ? evaluateDelta(Number(currentRaw), v.previousValue, v.deltaCheckPercent)
                      : { deltaPercent: v.deltaPercent, deltaBreach: v.deltaBreach };

                    const isCritical = flagTone(effectiveFlag) === 'critical';
                    const isWarning = flagTone(effectiveFlag) === 'warning';
                    return (
                      <Fragment key={v.parameterId}>
                        {heading && (
                          <tr className="bg-surface-muted/60">
                            <td colSpan={4} className="px-5 py-1.5 text-label uppercase font-semibold text-muted">
                              {heading}
                            </td>
                          </tr>
                        )}
                      <tr
                        className={cn(
                          'border-b border-border last:border-0 transition-colors focus-within:bg-primary/5',
                          isCritical && 'bg-critical/10 border-l-4 border-l-critical',
                          isWarning && !isCritical && 'bg-warning/5 border-l-2 border-l-warning',
                        )}
                      >
                        <td className="px-5 py-2.5">
                          <span className={cn('font-medium', isCritical ? 'text-critical font-bold' : 'text-foreground')}>
                            {v.parameterName}
                          </span>
                          {v.unit && <span className="ml-1 text-muted">({v.unit})</span>}
                          {isCalculated && (
                            <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                              {t('calculated')}
                            </span>
                          )}
                          {!editable && isCalculated && v.valueNumeric == null && !v.valueText && liveComputed != null && (
                            <span className="ml-1.5 rounded bg-warning/15 px-1.5 py-0.5 text-[10px] font-medium text-warning">
                              {t('preview · click Regenerate or Amend')}
                            </span>
                          )}
                          {v.method && <span className="ml-2 text-[11px] text-muted">· {v.method}</span>}
                        </td>
                        <td className="px-5 py-2.5">
                          {editable && !isCalculated ? (
                            choices ? (
                              <select
                                data-value-input
                                data-parameter-id={v.parameterId}
                                data-has-choices="true"
                                // The analyte name lives in a sibling cell, so a screen reader
                                // read every row of the grid as "edit text, blank". The unit goes
                                // in too — "Haemoglobin in g/dL" is what the bench would say.
                                aria-label={
                                  v.unit
                                    ? t('{name} in {unit}', { name: v.parameterName, unit: v.unit })
                                    : v.parameterName
                                }
                                value={draft[v.parameterId] ?? ''}
                                onChange={(e) => setDraft((p) => ({ ...p, [v.parameterId]: e.target.value }))}
                                onKeyDown={handleInputKeyDown}
                                className={cn(
                                  'h-9 w-40 rounded-md border border-input bg-surface px-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary',
                                  isCritical && 'border-critical bg-critical/5 text-critical font-bold',
                                  isWarning && !isCritical && 'border-warning bg-warning/5 text-warning font-semibold',
                                )}
                              >
                                <option value="">—</option>
                                {choices.map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                            ) : v.dataType === 'LONG_TEXT' ? (
                              <textarea
                                data-value-input
                                data-parameter-id={v.parameterId}
                                aria-label={v.parameterName}
                                rows={4}
                                value={draft[v.parameterId] ?? ''}
                                onChange={(e) => setDraft((p) => ({ ...p, [v.parameterId]: e.target.value }))}
                                onKeyDown={handleInputKeyDown}
                                placeholder={t('Describe the findings. Line breaks are kept exactly as typed.')}
                                className="min-h-[5.5rem] w-full min-w-[22rem] rounded-md border border-input bg-surface px-2.5 py-2 text-sm leading-relaxed focus:border-primary focus:ring-1 focus:ring-primary"
                              />
                            ) : (
                              <input
                                data-value-input
                                data-parameter-id={v.parameterId}
                                // The analyte name lives in a sibling cell, so a screen reader
                                // read every row of the grid as "edit text, blank". The unit goes
                                // in too — "Haemoglobin in g/dL" is what the bench would say.
                                aria-label={
                                  v.unit
                                    ? t('{name} in {unit}', { name: v.parameterName, unit: v.unit })
                                    : v.parameterName
                                }
                                type={v.dataType === 'NUMERIC' ? 'number' : 'text'}
                                step="any"
                                inputMode={v.dataType === 'NUMERIC' ? 'decimal' : undefined}
                                value={draft[v.parameterId] ?? ''}
                                onChange={(e) => setDraft((p) => ({ ...p, [v.parameterId]: e.target.value }))}
                                onKeyDown={handleInputKeyDown}
                                className={cn(
                                  'h-9 w-40 rounded-md border border-input bg-surface px-2.5 font-mono tabular-nums text-sm focus:border-primary focus:ring-1 focus:ring-primary',
                                  isCritical && 'border-critical bg-critical/5 text-critical font-bold',
                                  isWarning && !isCritical && 'border-warning bg-warning/5 text-warning font-semibold',
                                )}
                              />
                            )
                          ) : isCalculated ? (
                            <span className="font-semibold text-primary font-mono tabular-nums">
                              {displayValue || <span className="italic text-muted font-normal">{t('Computing…')}</span>}
                            </span>
                          ) : displayValue ? (
                            v.dataType === 'LONG_TEXT' ? (
                              // Already saved: show the paragraph as written, not as a monospace
                              // run-on. tabular-nums is for columns of figures, not prose.
                              <p className="max-w-prose whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                                {displayValue}
                              </p>
                            ) : (
                              <span className="font-medium text-foreground font-mono tabular-nums">
                                {displayValue}
                              </span>
                            )
                          ) : (
                            <span className="italic text-warning">{t('Not resulted')}</span>
                          )}
                          {editable && !isCalculated ? (
                            revealedNotes[v.parameterId] || (notes[v.parameterId] ?? '').trim() ? (
                              <input
                                ref={(el) => {
                                  noteInputRefs.current[v.parameterId] = el;
                                }}
                                type="text"
                                placeholder={t('note (optional)')}
                                value={notes[v.parameterId] ?? ''}
                                onChange={(e) => setNotes((p) => ({ ...p, [v.parameterId]: e.target.value }))}
                                onKeyDown={(e) => handleNoteKeyDown(e, v.parameterId)}
                                aria-label={t('Note for {name}', { name: v.parameterName })}
                                className="mt-1 block h-7 w-full rounded border border-input bg-surface px-2 text-xs sm:w-52"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => revealNote(v.parameterId)}
                                aria-label={t('Add note for {name}', { name: v.parameterName })}
                                className="mt-1 inline-flex items-center gap-1 text-xs text-muted hover:text-foreground"
                              >
                                <MessageSquarePlus className="h-3 w-3" aria-hidden />
                                {t('Note')}
                              </button>
                            )
                          ) : (
                            v.comment && <p className="mt-0.5 text-xs italic text-muted">{v.comment}</p>
                          )}
                        </td>
                        <td className="px-5 py-2.5 text-muted font-mono tabular-nums text-xs">
                          {v.referenceText ?? '—'}
                          {v.previousValue != null && (
                            <span
                              className={cn(
                                'ml-2 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-mono tabular-nums',
                                deltaInfo.deltaBreach ? 'bg-danger/10 text-danger font-semibold' : 'text-muted bg-surface-muted',
                              )}
                            >
                              {deltaInfo.deltaBreach && <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden />}
                              {t('prev')} {v.previousValue}
                              {deltaInfo.deltaPercent != null ? ` · Δ ${deltaInfo.deltaPercent > 0 ? '+' : ''}${deltaInfo.deltaPercent}%` : ''}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-2.5">
                          {effectiveFlag !== 'NONE' && (
                            <Badge
                              tone={flagTone(effectiveFlag)}
                              variant="subtle"
                              dot={isCritical}
                              icon={isCritical ? <AlertTriangle className="h-3 w-3" aria-hidden /> : undefined}
                            >
                              {t(flagLabel(effectiveFlag))}
                            </Badge>
                          )}
                        </td>
                      </tr>
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <CardBody className="space-y-2">
              {editable && templates.length > 0 && (
                <select
                  value=""
                  // Its only visible text is the placeholder option, which a screen reader reads
                  // as the current value rather than as a name for the control.
                  aria-label={t('Insert a standard comment')}
                  onChange={(e) => {
                    const tpl = templates.find((x) => String(x.id) === e.target.value);
                    if (tpl) setComment((c) => (c ? `${c}\n${tpl.body}` : tpl.body));
                  }}
                  className="h-9 w-full rounded-md border border-input bg-surface px-2 text-sm"
                >
                  <option value="">{t('Insert a standard comment…')}</option>
                  {/* Comment template category/title are lab-authored content, not UI copy — left as-is. */}
                  {templates.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.category ? `${tpl.category} · ` : ''}
                      {tpl.title}
                    </option>
                  ))}
                </select>
              )}
              <Textarea
                label={t('Comment / interpretation')}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                disabled={!editable}
                rows={3}
              />

              {/* Optional Assay Metadata & Line-Blot / Gel Strip Image Attachment */}
              <details
                className="rounded-md border border-border bg-surface-muted/20 p-3"
                open={Boolean(stripImageDataUri || lotNumber || incubationDate)}
              >
                <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-muted">
                  {t('Assay lot, incubation date & line-blot / gel strip image (optional)')}
                </summary>
                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block text-xs">
                      <span className="mb-1 block font-medium text-foreground">{t('Reagent / Kit Lot #')}</span>
                      <input
                        type="text"
                        placeholder="e.g. D240417AC"
                        value={lotNumber}
                        disabled={!editable}
                        onChange={(e) => setLotNumber(e.target.value)}
                        className="h-9 w-full rounded-md border border-input bg-surface px-2.5 text-sm disabled:opacity-60"
                      />
                    </label>
                    <label className="block text-xs">
                      <span className="mb-1 block font-medium text-foreground">{t('Date of Incubation / Run')}</span>
                      <input
                        type="date"
                        value={incubationDate}
                        disabled={!editable}
                        onChange={(e) => setIncubationDate(e.target.value)}
                        className="h-9 w-full rounded-md border border-input bg-surface px-2.5 text-sm disabled:opacity-60"
                      />
                    </label>
                  </div>
                  <div className="space-y-2">
                    {editable && (
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:bg-surface-muted/40">
                          <ImagePlus className="h-4 w-4 text-primary" aria-hidden />
                          {stripImageDataUri ? t('Replace Strip / Gel Image') : t('Attach Line-Blot Strip / Gel Scan')}
                          <input type="file" accept="image/*" onChange={onStripImageSelected} className="hidden" />
                        </label>
                        {stripImageDataUri && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setStripImageDataUri(null)}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden /> {t('Remove image')}
                          </Button>
                        )}
                      </div>
                    )}
                    {stripImageDataUri && (
                      <div className="rounded border border-border bg-white p-2">
                        <img
                          src={stripImageDataUri}
                          alt={t('Assay strip / gel scan')}
                          className="max-h-28 w-full object-contain"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </details>
            </CardBody>
          </Card>
          )}

          {result.history.length > 0 && (
            <Card>
              <CardHeader title={t('Result history')} />
              <CardBody>
                <ul className="space-y-2 text-sm">
                  {result.history.map((h) => (
                    <li key={h.id} className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-medium text-foreground">{h.parameterName}</span>
                      {(h.oldValue || h.newValue) && (
                        <span className="text-muted">
                          {h.oldValue ?? '∅'} <span aria-hidden>→</span> {h.newValue ?? '∅'}
                        </span>
                      )}
                      {h.reason && <span className="text-muted">· {h.reason}</span>}
                      <span className="text-xs text-muted">
                        · {new Date(h.changedAt).toLocaleString(LOCALE_TAG[getLocale()])} · {h.changedBy}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title={t('Actions')} />
            <CardBody className="space-y-2">
              {editable && result.resultMode !== 'CULTURE' && (
                <>
                  {nextPendingSibling && (
                    <Button
                      className="w-full"
                      onClick={() => save({ nextId: nextPendingSibling.id })}
                      loading={saving}
                    >
                      <Save className="h-4 w-4" aria-hidden />
                      {t('Save & Next ({code})', { code: nextPendingSibling.testCode })}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </Button>
                  )}
                  <Button
                    className="w-full"
                    variant={nextPendingSibling ? 'secondary' : 'primary'}
                    onClick={() => save()}
                    loading={saving}
                  >
                    <Save className="h-4 w-4" aria-hidden />
                    {t('Save results')}
                  </Button>
                  {canSaveAndVerify && (
                    <Button
                      className="w-full"
                      variant="secondary"
                      onClick={() => save({ alsoVerify: true, nextId: nextPendingSibling?.id })}
                      loading={saving}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden />
                      {t('Save & Verify')}
                    </Button>
                  )}
                </>
              )}
              {result.resultMode === 'CULTURE' && (
                <p className="text-xs text-muted">{t('Enter culture findings in the panel on the left, then verify.')}</p>
              )}
              {result.status === 'ENTERED' && hasPermission(PERMISSIONS.RESULT_VERIFY) && (
                <Button
                  className="w-full"
                  variant="secondary"
                  disabled={busyAction}
                  onClick={verifyResult}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden />
                  {t('Verify')}
                </Button>
              )}
              {result.status === 'VERIFIED' && hasPermission(PERMISSIONS.RESULT_APPROVE) && (
                <Button
                  className="w-full"
                  disabled={busyAction}
                  onClick={approveResult}
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden />
                  {t('Approve')}
                </Button>
              )}
              {result.status === 'APPROVED' && nextApproveSibling && (
                <Button
                  className="w-full"
                  variant="secondary"
                  onClick={() => navigate(`/app/results/${nextApproveSibling.id}`, { replace: true })}
                >
                  {t('Next to Approve ({code})', { code: nextApproveSibling.testCode })}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Button>
              )}
              {result.status === 'VERIFIED' && !hasPermission(PERMISSIONS.RESULT_APPROVE) && nextVerifySibling && (
                <Button
                  className="w-full"
                  variant="secondary"
                  onClick={() => navigate(`/app/results/${nextVerifySibling.id}`, { replace: true })}
                >
                  {t('Next to Verify ({code})', { code: nextVerifySibling.testCode })}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Button>
              )}
              {(result.status === 'ENTERED' || result.status === 'VERIFIED') &&
                hasPermission(PERMISSIONS.RESULT_VERIFY) && (
                  <Button className="w-full" variant="ghost" onClick={() => setRejectOpen(true)}>
                    <Undo2 className="h-4 w-4" aria-hidden />
                    {t('Send back for correction')}
                  </Button>
                )}
              {result.status === 'APPROVED' && hasPermission(PERMISSIONS.RESULT_AMEND) && (
                <Button className="w-full" variant="secondary" onClick={() => setAmendOpen(true)}>
                  {t('Amend approved result')}
                </Button>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Workflow')} />
            <CardBody className="space-y-2 text-sm">
              <Row label={t('Entered')} value={by(result.enteredAt, result.enteredBy)} />
              <Row label={t('Verified')} value={by(result.verifiedAt, result.verifiedBy)} />
              <Row label={t('Approved')} value={by(result.approvedAt, result.approvedBy)} />
              {result.amendedAt && <Row label={t('Amended')} value={by(result.amendedAt, result.amendedBy)} />}
            </CardBody>
          </Card>

          {result.clinicalInterpretation && (() => {
            const parsed = parseStructuredInterpretation(result.clinicalInterpretation);
            return (
              <Card>
                <CardHeader
                  title={t('Clinical Interpretation Guide')}
                  description={t('Catalog reference printed on patient report')}
                />
                <CardBody className="space-y-2 text-xs">
                  {parsed.rows.map((r, idx) => (
                    <div key={idx} className="rounded-md border border-border bg-surface-muted/30 p-2">
                      <p className="font-semibold text-foreground">{r.left}</p>
                      <p className="mt-0.5 text-muted leading-snug">{r.right}</p>
                    </div>
                  ))}
                  {parsed.notes.trim() && (
                    <p className="text-muted leading-snug whitespace-pre-wrap">{parsed.notes}</p>
                  )}
                </CardBody>
              </Card>
            );
          })()}
        </div>
      </div>

      <ConfirmDialog
        open={fillNegativesOpen}
        onClose={() => setFillNegativesOpen(false)}
        onConfirm={() => fillNegatives()}
        title={t('Record these as negative?')}
        message={t(
          'This records an actual result for {count} parameter(s): {names}. Only do it for tests that were performed and read as negative.',
          {
            count: fillableNegatives.length,
            names: fillableNegatives.map((v) => v.parameterName).join(', '),
          },
        )}
        confirmLabel={t('Record as negative')}
      />
      <ConfirmDialog
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        onConfirm={doReject}
        title={t('Send back for correction?')}
        message={t('The result returns to the technician for re-entry.')}
        confirmLabel={t('Send back')}
        reason="required"
      />
      <ConfirmDialog
        open={incompleteAction !== null}
        onClose={() => setIncompleteAction(null)}
        onConfirm={async (reason) => {
          const ok =
            incompleteAction === 'approve'
              ? await runApprove({ incompleteOverrideReason: reason })
              : await runVerify({ incompleteOverrideReason: reason });
          // A failed secondary override (self-verify, QC) already toasted why — throwing here keeps
          // this dialog open instead of closing as though it had gone through. If the person was
          // asked a second question and declined it, `onAsk` has already taken this dialog down,
          // which is the right outcome: they cancelled, deliberately, in a dialog of their own.
          if (!ok) throw new Error(t('Not completed — see the notification, then try again.'));
        }}
        title={incompleteAction === 'approve' ? t('Approve an incomplete result?') : t('Verify an incomplete result?')}
        message={t(
          '{count} parameter(s) have no value: {names}. Going ahead reports this panel as partial — they will print as "Not performed". The reason is recorded in the audit trail.',
          { count: result.missingParameters.length, names: result.missingParameters.join(', ') },
        )}
        confirmLabel={incompleteAction === 'approve' ? t('Approve as partial') : t('Verify as partial')}
        tone="danger"
        reason="required"
      />
      {overridePrompt.dialog}
      <CriticalCallbackModal
        open={callbackOpen}
        onClose={() => setCallbackOpen(false)}
        result={result}
        onLogged={refetch}
      />
      <AmendResultModal open={amendOpen} onClose={() => setAmendOpen(false)} result={result} onDone={refetch} />
      <PrescriptionViewerModal
        open={prescriptionModalOpen}
        patientId={result.patientId}
        prescription={result.prescription ?? null}
        onClose={() => setPrescriptionModalOpen(false)}
      />
      {reportGenOpen && (
        <ReportGenerationModal
          open={reportGenOpen}
          orderId={result.orderId}
          orderNumber={result.orderNumber}
          patientName={result.patientName}
          onClose={() => setReportGenOpen(false)}
          onSuccess={() => orderReportsQ.refetch()}
        />
      )}
      {selectiveReportOpen && (
        <SelectiveReportModal
          open={selectiveReportOpen}
          orderId={result.orderId}
          orderNumber={result.orderNumber}
          patientName={result.patientName}
          results={siblings}
          existingReports={orderReportsQ.data ?? []}
          onClose={() => setSelectiveReportOpen(false)}
          onSuccess={() => orderReportsQ.refetch()}
        />
      )}
      {unsavedDialog}
    </PathologyPageMotion>
  );
}

function Row({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted">{label}</span>
      <span className="text-right text-foreground">{value ?? '—'}</span>
    </div>
  );
}

function by(iso: string | null, who: string | null): string | null {
  if (!iso) return null;
  return `${new Date(iso).toLocaleString(LOCALE_TAG[getLocale()], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}${who ? ` · ${who}` : ''}`;
}
