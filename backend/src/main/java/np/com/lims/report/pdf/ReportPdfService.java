package np.com.lims.report.pdf;

import com.lowagie.text.pdf.BaseFont;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.time.AppClock;
import np.com.lims.report.dto.ReportDtos.Detail;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.xhtmlrenderer.pdf.ITextRenderer;

import java.io.ByteArrayOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Renders a released report to a PDF file.
 *
 * <p>Until now the report existed only as HTML on a screen, and the only way to get a file was a
 * human pressing Print and choosing "Save as PDF". That left the lab unable to email a report, and
 * left a B2B client — whose whole business is sending samples in and getting results back — with
 * nothing but a link to a web page.
 *
 * <p>Flying Saucer lays the document out in-process from XHTML + CSS 2.1. Headless Chrome would
 * have matched the on-screen report pixel for pixel, but it adds roughly 350MB to an image that is
 * already 565MB against 936MB free on the production volume; these jars total about five.
 */
@Service
public class ReportPdfService {

    private static final Logger log = LoggerFactory.getLogger(ReportPdfService.class);

    /** Matches the CSS family names in {@link ReportPdfHtml}; both fall back to the built-ins. */
    private static final String SANS_FAMILY = "ReportSans";
    private static final String MONO_FAMILY = "ReportMono";

    private final AppClock clock;
    private final String publicBaseUrl;
    private final String sansFontPath;
    private final String monoFontPath;

    public ReportPdfService(
            AppClock clock,
            @Value("${lims.app.public-url:}") String publicBaseUrl,
            @Value("${lims.report.pdf.sans-font:}") String sansFontPath,
            @Value("${lims.report.pdf.mono-font:}") String monoFontPath) {
        this.clock = clock;
        this.publicBaseUrl = publicBaseUrl == null ? "" : publicBaseUrl.trim().replaceAll("/+$", "");
        this.sansFontPath = sansFontPath;
        this.monoFontPath = monoFontPath;
    }

    /** The file name a browser or mail client should save this report under. */
    public String fileName(Detail report) {
        String base = report.reportNumber() == null ? "report" : report.reportNumber();
        // Anything a filesystem or a Content-Disposition header would argue about.
        return base.replaceAll("[^A-Za-z0-9._-]", "_") + ".pdf";
    }

    public byte[] render(Detail report) {
        return render(report, ReportPdfHtml.PageLayout.CONTINUOUS);
    }

    public byte[] render(Detail report, ReportPdfHtml.PageLayout layout) {
        String verifyUrl = report.verificationToken() == null || publicBaseUrl.isEmpty()
                ? null
                : publicBaseUrl + "/verify/" + report.verificationToken();

        ReportPdfHtml.Context ctx = new ReportPdfHtml.Context(
                clock.zone(),
                verifyUrl,
                verifyUrl == null ? null : ReportCodeImages.qrDataUri(verifyUrl, 240),
                ReportCodeImages.code128DataUri(report.reportNumber(), 480, 120),
                layout);

        String html = ReportPdfHtml.build(report, ctx);
        try {
            ITextRenderer renderer = new ITextRenderer();
            registerFonts(renderer);
            renderer.setDocumentFromString(html);
            renderer.layout();
            ByteArrayOutputStream out = new ByteArrayOutputStream(64 * 1024);
            renderer.createPDF(out);
            return out.toByteArray();
        } catch (Exception e) {
            // The caller is delivering a clinical document; a half-built or empty PDF would be
            // worse than an error, so this fails rather than returning something unreadable.
            log.error("Could not render report {} to PDF", report.reportNumber(), e);
            throw new ApiException(ErrorCode.INTERNAL_ERROR,
                    "The report PDF could not be produced. The report itself is unaffected — "
                            + "view or print it from the report page while this is looked into.");
        }
    }

    /**
     * Embeds the configured TrueType faces, if any.
     *
     * <p>The built-in PDF fonts are Latin-only, so a lab whose name, footer or patient names are in
     * Devanagari needs a Unicode face embedded. Rather than bundle a megabyte of font every
     * deployment pays for, the path is configuration: point {@code lims.report.pdf.sans-font} at a
     * TTF (Noto Sans Devanagari, say) and it is used throughout. Unset, the report renders in
     * Helvetica exactly as before.
     */
    private void registerFonts(ITextRenderer renderer) {
        addFont(renderer, sansFontPath, SANS_FAMILY);
        addFont(renderer, monoFontPath, MONO_FAMILY);
    }

    private void addFont(ITextRenderer renderer, String path, String family) {
        if (path == null || path.isBlank()) return;
        Path file = Path.of(path.trim());
        if (!Files.isReadable(file)) {
            log.warn("Report PDF font for {} is configured as {} but is not readable — falling back "
                    + "to the built-in face", family, path);
            return;
        }
        try {
            renderer.getFontResolver().addFont(file.toAbsolutePath().toString(), family,
                    BaseFont.IDENTITY_H, BaseFont.EMBEDDED, null);
        } catch (Exception e) {
            // A missing glyph is a degraded report; a failed render is no report at all.
            log.warn("Could not embed the report PDF font {} — falling back to the built-in face",
                    path, e);
        }
    }
}
