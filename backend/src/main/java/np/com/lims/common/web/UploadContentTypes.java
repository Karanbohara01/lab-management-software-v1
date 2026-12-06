package np.com.lims.common.web;

import np.com.lims.common.exception.ApiException;
import org.springframework.http.MediaType;
import org.springframework.util.StringUtils;

import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * The one content-type policy for files clinic users upload and later download from the
 * application's own origin — patient documents, support-ticket attachments and whatever module
 * accepts a file next.
 *
 * <p>Everything stored is one of {@link #ALLOWED_CONTENT_TYPES}, so a download's
 * {@code Content-Type} is always a value from this list and never the raw header the browser sent
 * (an HTML or SVG payload uploaded as a "report" can therefore never execute in the clinic's
 * origin, and with {@code nosniff} the browser is not allowed to guess otherwise). Only the
 * passive formats in {@link #INLINE_CONTENT_TYPES} may be rendered in-page.
 *
 * <p>The tables used to live, byte for byte, in {@code PatientDocumentService} and
 * {@code ClinicInquiryService}, kept in step by hand; this is the shared home they both now use.
 */
public final class UploadContentTypes {

    /** The only content types an uploaded file may be stored as — and so served back as. */
    public static final Set<String> ALLOWED_CONTENT_TYPES = Set.of(
            MediaType.APPLICATION_PDF_VALUE,
            MediaType.IMAGE_PNG_VALUE,
            MediaType.IMAGE_JPEG_VALUE,
            "image/webp",
            "application/dicom",
            "text/csv",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document");

    /** The subset a browser may render in-page ({@code Content-Disposition: inline}) — passive formats only. */
    public static final Set<String> INLINE_CONTENT_TYPES = Set.of(
            MediaType.APPLICATION_PDF_VALUE,
            MediaType.IMAGE_PNG_VALUE,
            MediaType.IMAGE_JPEG_VALUE,
            "image/webp");

    /** Human-readable version of {@link #ALLOWED_CONTENT_TYPES} for error messages. */
    public static final String ALLOWED_SUMMARY = "PDF, PNG, JPEG, WebP, DICOM, CSV, XLSX, DOCX";

    /** Canonical type by file extension — the tie-breaker for the generic headers browsers send. */
    private static final Map<String, String> TYPE_BY_EXTENSION = Map.ofEntries(
            Map.entry("pdf", MediaType.APPLICATION_PDF_VALUE),
            Map.entry("png", MediaType.IMAGE_PNG_VALUE),
            Map.entry("jpg", MediaType.IMAGE_JPEG_VALUE),
            Map.entry("jpeg", MediaType.IMAGE_JPEG_VALUE),
            Map.entry("webp", "image/webp"),
            Map.entry("dcm", "application/dicom"),
            Map.entry("dicom", "application/dicom"),
            Map.entry("csv", "text/csv"),
            Map.entry("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
            Map.entry("docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"));

    /** Non-standard spellings browsers actually send for allowed formats. */
    private static final Map<String, String> TYPE_ALIASES = Map.of(
            "image/jpg", MediaType.IMAGE_JPEG_VALUE,
            "image/pjpeg", MediaType.IMAGE_JPEG_VALUE,
            "text/comma-separated-values", "text/csv",
            "application/csv", "text/csv");

    /**
     * Declared types that carry no information: the browser did not recognise the extension (or,
     * for {@code vnd.ms-excel}, Windows maps .csv to Excel). Resolved from the extension instead.
     */
    private static final Set<String> GENERIC_DECLARED_TYPES = Set.of(
            MediaType.APPLICATION_OCTET_STREAM_VALUE,
            "application/vnd.ms-excel",
            "binary/octet-stream");

    private UploadContentTypes() {
    }

    /**
     * Decides the type an upload is stored (and later served) as, from what the browser declared
     * and the file's extension. The declared header is checked against {@link #ALLOWED_CONTENT_TYPES}
     * and anything outside it is refused; where the browser sent only a generic type the
     * extension decides; and where both are informative they must agree, so a {@code .html}
     * declared as {@code application/pdf} is refused rather than stored under a type it is not.
     * The raw header is never meant to be stored — it would otherwise be echoed back verbatim as
     * the {@code Content-Type} of the download.
     *
     * @param what the noun for the error message ("file", "attachment", ...)
     */
    public static String resolve(String declared, String fileName, String what) {
        String fromHeader = canonical(declared);
        String fromExtension = TYPE_BY_EXTENSION.get(extensionOf(fileName));

        if (fromHeader == null && fromExtension == null) {
            throw ApiException.badRequest("Unsupported " + what + " type"
                    + (StringUtils.hasText(declared) ? " '" + declared + "'" : "")
                    + ". Allowed: " + ALLOWED_SUMMARY + ".");
        }
        if (fromHeader != null && fromExtension != null && !fromHeader.equals(fromExtension)) {
            throw ApiException.badRequest("File extension of '" + fileName + "' does not match its declared type '"
                    + declared + "'.");
        }
        return fromHeader != null ? fromHeader : fromExtension;
    }

    /** {@link #resolve(String, String, String)} with "file" as the noun. */
    public static String resolve(String declared, String fileName) {
        return resolve(declared, fileName, "file");
    }

    /**
     * Lower-cased, parameter-stripped, alias-resolved canonical form of a declared or stored type;
     * {@code null} when it is generic, blank or not on the allow-list.
     */
    public static String canonical(String declared) {
        if (!StringUtils.hasText(declared)) {
            return null;
        }
        String bare = declared.trim().toLowerCase(Locale.ROOT);
        int semicolon = bare.indexOf(';');
        if (semicolon >= 0) {
            bare = bare.substring(0, semicolon).trim();
        }
        if (GENERIC_DECLARED_TYPES.contains(bare)) {
            return null;
        }
        String aliased = TYPE_ALIASES.getOrDefault(bare, bare);
        return ALLOWED_CONTENT_TYPES.contains(aliased) ? aliased : null;
    }

    /**
     * The type a stored file is served as. Rows written before the allow-list existed hold
     * whatever header the browser sent at the time; anything not on the list is downgraded to
     * {@code application/octet-stream} so it can only ever be saved, never rendered.
     */
    public static MediaType downloadMediaType(String stored) {
        String canonical = canonical(stored);
        return canonical == null ? MediaType.APPLICATION_OCTET_STREAM : MediaType.parseMediaType(canonical);
    }

    /** Whether a stored type may be rendered in-page when the client asks for {@code inline}. */
    public static boolean inlineAllowed(String stored) {
        String canonical = canonical(stored);
        return canonical != null && INLINE_CONTENT_TYPES.contains(canonical);
    }

    static String extensionOf(String fileName) {
        if (fileName == null) {
            return "";
        }
        int dot = fileName.lastIndexOf('.');
        if (dot < 0 || dot == fileName.length() - 1) {
            return "";
        }
        return fileName.substring(dot + 1).toLowerCase(Locale.ROOT);
    }
}
