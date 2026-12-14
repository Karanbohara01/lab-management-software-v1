/**
 * Presents a report signatory the way a clinician expects to see one.
 *
 * <p>Both fields are typed by hand, in two different places — the signatory master in settings and
 * the pathologist fields copied onto each case — so the same person reaches the page as
 * "Om Prakash Jha" with "23479" on one report and "Dr.Om prakash jha" with "NMC-123" on another.
 * Normalising at the point of display is what keeps a signed report consistent without forcing the
 * lab to re-key history.
 *
 * <p>Both are deliberately idempotent: a value already carrying its prefix is returned untouched,
 * so nothing ever reads "Dr. Dr." or "NMC-NMC-".
 */

/** Matches a name that already carries a title, including "Dr", "Dr.", "Prof" and "Assoc. Prof". */
const ALREADY_TITLED = /^\s*(dr|prof|assoc\.?\s*prof|asst\.?\s*prof|mr|mrs|ms)\b\.?/i;

/**
 * Matches a registration that already carries a register prefix — "NMC-123", "NMC 123", and also
 * single-letter series like "A-2370", which is how NHPC numbers a lab technologist. Requiring two
 * letters printed that one as "NMC-A-2370".
 */
const ALREADY_PREFIXED = /^\s*[A-Za-z]+\s*[-/]?\s*\d/;

/**
 * A registration has to contain a number to be one. One lab's molecular case carries the literal
 * "test" in this field, and placeholders like "N/A" or "pending" are the same shape — prefixing
 * those would have the report assert a council registration that does not exist.
 */
const HAS_A_NUMBER = /\d/;

/** A courtesy title that is explicitly NOT a medical one. */
const NON_MEDICAL_TITLE = /^\s*(mr|mrs|ms|miss)\.?\s*$/i;

/**
 * The signatory's name with a title. Returns null for a blank name so a caller can skip the line
 * rather than print a bare "Dr.".
 *
 * <p>The recorded title decides which one. Not every signatory is a physician: a lab technologist
 * signs reports too, and one lab's second signatory is recorded as "Mr" with an NHPC number.
 * Prefixing "Dr." regardless would state a medical qualification the person does not hold, on a
 * clinical document they put their name to — a different and worse kind of wrong than an
 * unprefixed name.
 */
export function signatoryName(
  name: string | null | undefined,
  title?: string | null,
): string | null {
  const trimmed = name?.trim();
  if (!trimmed) return null;
  if (ALREADY_TITLED.test(trimmed)) {
    // "Dr.Om prakash jha" — a missing space after the dot is the common typo, and it reads badly
    // on a signed report.
    return trimmed.replace(/^(\s*dr)\.?\s*/i, 'Dr. ');
  }
  const recorded = title?.trim();
  if (recorded && NON_MEDICAL_TITLE.test(recorded)) {
    const honorific = recorded.replace(/\.?\s*$/, '');
    return `${honorific}. ${trimmed}`;
  }
  return `Dr. ${trimmed}`;
}

/**
 * The council registration with its council prefix. Nepal Medical Council numbers are quoted as
 * "NMC-23479"; a bare number on a report says nothing about which register it belongs to.
 */
export function councilRegistration(councilNo: string | null | undefined): string | null {
  const trimmed = councilNo?.trim();
  if (!trimmed) return null;
  if (ALREADY_PREFIXED.test(trimmed) || !HAS_A_NUMBER.test(trimmed)) return trimmed;
  return `NMC-${trimmed}`;
}

/** A title that is only a courtesy honorific, not a professional designation. */
const BARE_HONORIFIC = /^\s*(dr|prof|mr|mrs|ms|miss)\.?\s*$/i;

/**
 * The line printed under the registration number, which is meant to say what the signatory IS —
 * "Consultant Pathologist" — not repeat their courtesy title.
 *
 * <p>The signatory master stores a free-text title, and a lab that typed "Dr" there ended up with
 * a report reading "Dr. Om Prakash Jha / NMC-23479 / DR". An honorific here is dropped in favour
 * of the role, because the name already carries it.
 */
export function signatoryRole(title: string | null | undefined, fallback: string): string {
  const trimmed = title?.trim();
  if (!trimmed || BARE_HONORIFIC.test(trimmed)) return fallback;
  return trimmed;
}
