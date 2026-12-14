package np.com.lims.report.pdf;

import java.util.regex.Pattern;

/**
 * Presents a report signatory the way a clinician expects to see one.
 *
 * <p>The same person is typed by hand in two places — the signatory master in settings and the
 * pathologist fields copied onto each case — so one lab has "Om Prakash Jha" with "23479" on one
 * report and "Dr.Om prakash jha" with "NMC-123" on another. Normalising as the report is rendered
 * keeps a signed PDF consistent without asking the lab to re-key its history.
 *
 * <p>Mirrors {@code frontend/src/lib/signatory.ts}, which does the same for the on-screen print
 * views; the two must agree, because a lab prints from both. Every method is idempotent, so a
 * value that already carries its prefix is returned untouched and nothing ever reads "Dr. Dr.".
 */
final class SignatoryText {

    /** A name that already carries a title, including "Dr", "Dr.", "Prof" and "Assoc. Prof". */
    private static final Pattern ALREADY_TITLED =
            Pattern.compile("^\\s*(dr|prof|assoc\\.?\\s*prof|asst\\.?\\s*prof|mr|mrs|ms)\\b\\.?",
                    Pattern.CASE_INSENSITIVE);

    /**
     * A registration that already carries a register prefix — "NMC-123", "NMC 123", and also
     * single-letter series like "A-2370", which is how NHPC numbers a lab technologist.
     */
    private static final Pattern ALREADY_PREFIXED =
            Pattern.compile("^\\s*[A-Za-z]+\\s*[-/]?\\s*\\d");

    /**
     * A registration has to contain a number to be one. One lab's molecular case carries the
     * literal "test" in this field, and placeholders like "N/A" or "pending" are the same shape —
     * prefixing those would have the report assert a council registration that does not exist.
     */
    private static final Pattern HAS_A_NUMBER = Pattern.compile("\\d");

    /** A title that is only a courtesy honorific, not a professional designation. */
    private static final Pattern BARE_HONORIFIC =
            Pattern.compile("^\\s*(dr|prof|mr|mrs|ms|miss)\\.?\\s*$", Pattern.CASE_INSENSITIVE);

    /** The missing space in the common typo "Dr.Om prakash jha", which reads badly when signed. */
    private static final Pattern LEADING_DR =
            Pattern.compile("^\\s*dr\\.?\\s*", Pattern.CASE_INSENSITIVE);

    private SignatoryText() {
    }

    /** A courtesy title that is explicitly NOT a medical one. */
    private static final Pattern NON_MEDICAL_TITLE =
            Pattern.compile("^\\s*(mr|mrs|ms|miss)\\.?\\s*$", Pattern.CASE_INSENSITIVE);

    /**
     * The signatory's name with a title.
     *
     * <p>The recorded title decides which one. Not every signatory is a physician — a lab
     * technologist signs reports too, and prefixing "Dr." regardless would state a medical
     * qualification the person does not hold, on a clinical document carrying their name.
     */
    static String name(String raw, String title) {
        String trimmed = raw == null ? "" : raw.trim();
        if (trimmed.isEmpty()) {
            return trimmed;
        }
        if (ALREADY_TITLED.matcher(trimmed).find()) {
            return LEADING_DR.matcher(trimmed).lookingAt()
                    ? LEADING_DR.matcher(trimmed).replaceFirst("Dr. ")
                    : trimmed;
        }
        String recorded = title == null ? "" : title.trim();
        if (!recorded.isEmpty() && NON_MEDICAL_TITLE.matcher(recorded).matches()) {
            return recorded.replaceAll("\\.?\\s*$", "") + ". " + trimmed;
        }
        return "Dr. " + trimmed;
    }

    /**
     * The registration with its council prefix. Nepal Medical Council numbers are quoted as
     * "NMC-23479"; a bare number on a report says nothing about which register it belongs to.
     */
    static String councilRegistration(String raw) {
        String trimmed = raw == null ? "" : raw.trim();
        if (trimmed.isEmpty()
                || ALREADY_PREFIXED.matcher(trimmed).find()
                || !HAS_A_NUMBER.matcher(trimmed).find()) {
            return trimmed;
        }
        return "NMC-" + trimmed;
    }

    /**
     * The line under the registration number, which says what the signatory IS — "Consultant
     * Pathologist" — rather than repeating their courtesy title. A lab that typed "Dr" into the
     * master's free-text title ended up with a report reading "Dr. Om Prakash Jha / NMC-23479 / DR".
     */
    static String role(String title, String fallback) {
        String trimmed = title == null ? "" : title.trim();
        if (trimmed.isEmpty() || BARE_HONORIFIC.matcher(trimmed).matches()) {
            return fallback;
        }
        return trimmed;
    }
}
