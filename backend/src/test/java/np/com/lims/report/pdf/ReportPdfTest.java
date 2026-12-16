package np.com.lims.report.pdf;

import np.com.lims.common.time.AppClock;
import np.com.lims.report.dto.ReportDtos.CriticalNotice;
import np.com.lims.report.dto.ReportDtos.Detail;
import np.com.lims.report.dto.ReportDtos.LabHeader;
import np.com.lims.report.dto.ReportDtos.ParameterLine;
import np.com.lims.report.dto.ReportDtos.SignatoryLine;
import np.com.lims.report.dto.ReportDtos.TestBlock;
import np.com.lims.report.entity.ReportStatus;
import np.com.lims.result.entity.ResultFlag;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Covers the printable report end to end without a Spring context: the markup is asserted directly,
 * and the renderer is driven once to prove the document Flying Saucer is handed actually lays out.
 */
class ReportPdfTest {

    private static final ZoneId KATHMANDU = ZoneId.of("Asia/Kathmandu");
    /** 18:15 UTC is already the next day in Kathmandu (+05:45) — the timezone test leans on this. */
    private static final Instant EVENING_UTC = Instant.parse("2026-12-11T18:15:00Z");

    private static ReportPdfHtml.Context ctx() {
        return new ReportPdfHtml.Context(KATHMANDU, "https://lab.example.np/verify/tok", null, null);
    }

    // ------------------------------------------------------------ critical record

    @Test
    void printsWhoWasNotifiedAndThatTheValueWasReadBack() {
        String html = ReportPdfHtml.build(reportWith(builder -> {
            builder.hasCritical = true;
            builder.criticalNotices = List.of(new CriticalNotice("Serum Potassium", "Dr. A. Thapa",
                    "Treating physician", "PHONE", true, EVENING_UTC, "labtech", false, null));
        }), ctx());

        assertThat(html).contains("Serum Potassium")
                .contains("Dr. A. Thapa")
                .contains("Treating physician")
                .contains("read-back confirmed");
    }

    @Test
    void saysPlainlyWhenNoCallbackWasLogged() {
        // A blank space reads as "no call was needed"; the absence of a record is the thing the
        // lab most needs to see on a report carrying a critical value.
        String html = ReportPdfHtml.build(reportWith(b -> {
            b.hasCritical = true;
            b.criticalNotices = List.of();
        }), ctx());

        assertThat(html).contains("No callback has been logged for this report.");
    }

    @Test
    void saysNothingAboutCallbacksWhenNothingWasCritical() {
        String html = ReportPdfHtml.build(reportWith(b -> b.hasCritical = false), ctx());

        assertThat(html).doesNotContain("Critical value present")
                .doesNotContain("No callback has been logged");
    }

    // ------------------------------------------------------------ result table

    @Test
    void marksAnAbnormalValueWithItsDirection() {
        String html = ReportPdfHtml.build(reportWith(b -> b.tests = List.of(
                panel("CBC", param("Haemoglobin", ResultFlag.LOW, "8.2"),
                        param("Platelets", ResultFlag.HIGH, "540")))), ctx());

        String down = ReportCodeImages.arrowDataUri(false, false);
        String up = ReportCodeImages.arrowDataUri(true, false);
        assertThat(down).isNotEqualTo(up); // guards the fixture: the two must be distinguishable
        assertThat(html).contains("8.2<img src=\"" + down).contains("540<img src=\"" + up);
    }

    @Test
    void drawsACriticalArrowDifferentlyFromAMerelyAbnormalOne() {
        assertThat(ReportCodeImages.arrowDataUri(false, true))
                .isNotEqualTo(ReportCodeImages.arrowDataUri(false, false));
    }

    @Test
    void usesNoCharacterTheStandardPdfFontsCannotPrint() {
        // The regression this exists for: ↑ ↓ ⚠ were typed into the markup, asserted on happily,
        // and then dropped in silence by the renderer because Helvetica has no such glyph — a
        // finished-looking report with its abnormal markers missing. Template text must stay
        // inside WinAnsi unless a Unicode face is embedded. (Report *content* may be anything;
        // these fixtures are Latin so what is under test here is the template.)
        String html = ReportPdfHtml.build(reportWith(b -> {
            b.hasCritical = true;
            b.criticalNotices = List.of(new CriticalNotice("Potassium", "Dr. A. Thapa", "Physician",
                    "PHONE", true, EVENING_UTC, "labtech", false, null));
            b.tests = List.of(longPanel("Complete Blood Count",
                    param("Haemoglobin", ResultFlag.CRITICAL_LOW, "6.1"),
                    param("Platelets", ResultFlag.HIGH, "540")));
        }), ctx());

        for (int i = 0; i < html.length(); i++) {
            char c = html.charAt(i);
            if (c <= 0x00FF || WIN_ANSI_EXTRAS.indexOf(c) >= 0) continue;
            throw new AssertionError(String.format(
                    "Template character U+%04X ('%c') is outside WinAnsi and will vanish from the PDF",
                    (int) c, c));
        }
    }

    /** The characters WinAnsi adds above Latin-1 — curly quotes, dashes, bullet, ellipsis, euro. */
    private static final String WIN_ANSI_EXTRAS =
            "€‚ƒ„…†‡ˆ‰Š‹ŒŽ"
                    + "‘’“”•–—˜™š›œžŸ";

    @Test
    void leavesTheStatusCellBlankForAnInRangeResult() {
        // Labelling every normal row "Normal" spends the reader's attention on the rows that need none.
        String html = ReportPdfHtml.build(reportWith(b -> b.tests = List.of(
                panel("CBC", param("Haemoglobin", ResultFlag.NORMAL, "13.1")))), ctx());

        assertThat(html).doesNotContain(">Normal<").contains("Haemoglobin");
    }

    @Test
    void stillNamesTheFlagOnARowThatIsOutOfRange() {
        String html = ReportPdfHtml.build(reportWith(b -> b.tests = List.of(
                panel("CBC", param("Haemoglobin", ResultFlag.CRITICAL_LOW, "4.1")))), ctx());

        assertThat(html).contains("Critical Low");
    }

    @Test
    void omitsUnperformedParametersAndDoesNotShowNotPerformedBanner() {
        String html = ReportPdfHtml.build(reportWith(b -> b.tests = List.of(
                panel("LFT",
                        new ParameterLine("Alkaline Phosphatase", "U/L", "123", ResultFlag.NORMAL, "40 - 129", null, "LIVER ENZYMES"),
                        new ParameterLine("GGT", "U/L", null, ResultFlag.NONE, "8 - 61", null, "LIVER ENZYMES"),
                        new ParameterLine("Globulin", "g/dL", "", ResultFlag.NONE, "2.0 - 3.5", null, "EMPTY GROUP")))), ctx());

        assertThat(html).contains("Alkaline Phosphatase").contains("123").contains("LIVER ENZYMES");
        assertThat(html).doesNotContain("GGT")
                .doesNotContain("Globulin")
                .doesNotContain("EMPTY GROUP")
                .doesNotContain("Not performed")
                .doesNotContain("were not performed");
    }

    // ------------------------------------------------------------ out-of-range summary

    @Test
    void summarisesOutOfRangeFindingsCriticalFirst() {
        String html = ReportPdfHtml.build(reportWith(b -> b.tests = List.of(
                longPanel("Complete Blood Count",
                        param("Platelets", ResultFlag.HIGH, "540"),
                        param("Potassium", ResultFlag.CRITICAL_HIGH, "7.1")))), ctx());

        assertThat(html).contains("Out-of-range findings (2 of 12)");
        assertThat(html.indexOf("Potassium")).isLessThan(html.indexOf("Platelets"));
    }

    @Test
    void namesEachPanelOnceRatherThanOncePerFinding() {
        String html = ReportPdfHtml.build(reportWith(b -> b.tests = List.of(
                longPanel("Complete Blood Count",
                        param("Haemoglobin", ResultFlag.LOW, "8.2"),
                        param("Platelets", ResultFlag.HIGH, "540")),
                panel("Liver Function Test", param("ALT", ResultFlag.HIGH, "212")))), ctx());

        String summary = html.substring(html.indexOf("Out-of-range findings"), html.indexOf("class=\"test\""));
        assertThat(summary.split("COMPLETE BLOOD COUNT|Complete Blood Count")).hasSize(2);
    }

    @Test
    void putsThePanelHoldingACriticalAheadOfTheOthers() {
        String html = ReportPdfHtml.build(reportWith(b -> b.tests = List.of(
                panel("Liver Function Test", param("ALT", ResultFlag.HIGH, "212")),
                longPanel("Complete Blood Count", param("Potassium", ResultFlag.CRITICAL_HIGH, "7.1")))), ctx());

        String summary = html.substring(html.indexOf("Out-of-range findings"), html.indexOf("class=\"test\""));
        assertThat(summary.indexOf("Complete Blood Count")).isLessThan(summary.indexOf("Liver Function Test"));
    }

    @Test
    void staysOffAShortPanelWhereTheTableIsAlreadyOneGlance() {
        String html = ReportPdfHtml.build(reportWith(b -> b.tests = List.of(
                panel("CBC", param("Haemoglobin", ResultFlag.LOW, "8.2")))), ctx());

        assertThat(html).doesNotContain("Out-of-range findings");
    }

    @Test
    void doesNotCountAnUnperformedParameterAsAFinding() {
        String html = ReportPdfHtml.build(reportWith(b -> b.tests = List.of(
                longPanel("Complete Blood Count",
                        param("Platelets", ResultFlag.HIGH, "540"),
                        param("Reticulocytes", ResultFlag.LOW, null)))), ctx());

        assertThat(html).contains("Out-of-range findings (1 of 12)");
    }

    // ------------------------------------------------------------ every page stands alone

    /** The frame table's own header — the first one in the document; result tables have their own. */
    private static String frameHead(String html) {
        int from = html.indexOf("<thead>");
        return html.substring(from, html.indexOf("</thead>", from));
    }

    private static String frameFoot(String html) {
        int from = html.indexOf("<tfoot>");
        return html.substring(from, html.indexOf("</tfoot>", from));
    }

    @Test
    void carriesTheLetterheadIntoEveryPageViaTheFrameHeader() {
        // The letterhead used to print once, so page 2 of a report carried no laboratory identity
        // at all. Pages get separated — filed, faxed, handed over one at a time — and a sheet of
        // results with no letterhead is not a document anyone can act on.
        //
        // thead/tfoot repetition is what makes it repeat. A position:fixed box was tried first and
        // Flying Saucer clipped it outside the page content box, printing nothing from page 2 on,
        // so asserting it merely exists somewhere in the markup would not have caught that.
        String html = ReportPdfHtml.build(reportWith(b -> {}), ctx());

        assertThat(html).contains("class=\"page-frame\"");
        assertThat(frameHead(html)).contains("HIMAL DIAGNOSTIC CENTRE").contains("LABORATORY REPORT");
        assertThat(frameFoot(html)).contains("RPT-2083-000412").contains("class=\"pageno\"");
    }

    @Test
    void printsTheLetterheadOnlyOnceInTheMarkup() {
        // It is the engine that repeats the frame header; emitting it in the body as well would
        // print the letterhead twice on page one.
        String html = ReportPdfHtml.build(reportWith(b -> {}), ctx());

        assertThat(html.split("HIMAL DIAGNOSTIC CENTRE")).hasSize(2);
    }

    @Test
    void omitsTheLabIdentityOnPreprintedStationeryButKeepsTheRepeatingFrame() {
        // The paper already carries the lab's identity; printing it again overprints the letterhead.
        // The frame header still repeats so the document title and number reach every page.
        String html = ReportPdfHtml.build(reportWith(b -> b.printLetterhead = false), ctx());

        // The element, not the stylesheet: the .brandbar rule is always present.
        assertThat(html).doesNotContain("HIMAL DIAGNOSTIC CENTRE").doesNotContain("class=\"brandbar\"");
        assertThat(frameHead(html)).contains("LABORATORY REPORT").contains("RPT-2083-000412");
    }

    @Test
    void givesEachSignatoryColumnAShareOfThePageNoMatterHowManyThereAre() {
        // The .sig-rule box used to be a flat 48mm regardless of signatory count: fine for the one
        // or two this was ever tested with, but 4 real signatories (216mm) ran past the 186mm A4
        // content width, clipping the last column and letting its signature bleed into the next.
        // table-layout:fixed only respects a column's width if a cell in that row states it.
        List<SignatoryLine> four = List.of(
                new SignatoryLine(1L, "Consultant Pathologist", "Dr. Om Prakash Jha", "MBBS, MD Pathology", "NMC-23479", null),
                new SignatoryLine(2L, "Lab Technician", "Ramuji Psd Yadav", "BSc. MLT", "A-2370", null),
                new SignatoryLine(3L, "Med. Biochemist", "Rohit Sah", "MSc. Med. Biochemistry", "NMC-121", null),
                new SignatoryLine(4L, "Med. Microbiologist", "Bhudev Singh", "MSc. Med. Microbiology", "S-203", null));

        String html = ReportPdfHtml.build(reportWith(b -> b.signatories = four), ctx());

        assertThat(html).contains("<td class=\"sig\" style=\"width:25.0%\">");
        assertThat(html.split("class=\"sig\"").length - 1).isEqualTo(4);
    }

    @Test
    void flattensPartialAlphaSignatureOntoWhiteInsteadOfWashingItOutGrey() throws Exception {
        // A soft, anti-aliased stroke edge is an ordinary PNG alpha value, not an edge case — and
        // it is exactly what OpenPDF's legacy image path renders as a faint grey smudge instead of
        // ink (see ReportPdfHtml.opaqueOnWhite's javadoc). Half alpha black-on-transparent is the
        // minimal case that reproduces it: composited onto white it must land near rgb(128,128,128).
        BufferedImage source = new BufferedImage(2, 1, BufferedImage.TYPE_INT_ARGB);
        source.setRGB(0, 0, new Color(0, 0, 0, 255).getRGB());
        source.setRGB(1, 0, new Color(0, 0, 0, 128).getRGB());
        ByteArrayOutputStream raw = new ByteArrayOutputStream();
        ImageIO.write(source, "png", raw);
        String dataUri = "data:image/png;base64," + Base64.getEncoder().encodeToString(raw.toByteArray());

        String flattenedUri = ReportPdfHtml.opaqueOnWhite(dataUri);

        BufferedImage flattened = ImageIO.read(new ByteArrayInputStream(
                Base64.getDecoder().decode(flattenedUri.substring(flattenedUri.indexOf(',') + 1))));
        assertThat(flattened.getColorModel().hasAlpha()).isFalse();
        assertThat(flattened.getRGB(0, 0) & 0xFF).isEqualTo(0); // fully opaque ink stays black
        int halfAlphaGray = flattened.getRGB(1, 0) & 0xFF; // R=G=B for a black-on-white blend
        assertThat(halfAlphaGray).isBetween(110, 145); // ~128 expected; a little slack for rounding
    }

    @Test
    void leavesAnUndecodableImageAloneRatherThanBreakingTheReport() {
        // An SVG upload (or anything else ImageIO has no reader for) must not crash the render —
        // the same silent "no image printed" outcome as before this flattening existed.
        String svgDataUri = "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=";

        assertThat(ReportPdfHtml.opaqueOnWhite(svgDataUri)).isEqualTo(svgDataUri);
    }

    @Test
    void scalesLargeSignatureScansExplicitlySoFlyingSaucerDoesNotClipThemOrCoverTheRule() throws Exception {
        // Flying Saucer ignores max-width/max-height on <img>, rendering a 320x176 scan at 240x132pt
        // inside a 31pt clip box — chopping off the signature ink and painting over the rule below it.
        BufferedImage scan = new BufferedImage(320, 176, BufferedImage.TYPE_INT_ARGB);
        java.awt.Graphics2D g = scan.createGraphics();
        g.setColor(Color.WHITE);
        g.fillRect(0, 0, 320, 176);
        g.setColor(Color.BLACK);
        // Ink sits in the middle, surrounded by generous blank white scanner margin (just like a real scan).
        g.fillRect(30, 60, 260, 60);
        g.dispose();
        ByteArrayOutputStream raw = new ByteArrayOutputStream();
        ImageIO.write(scan, "png", raw);
        String scanUri = "data:image/png;base64," + Base64.getEncoder().encodeToString(raw.toByteArray());

        List<SignatoryLine> four = List.of(
                new SignatoryLine(1L, "Consultant Pathologist", "Dr. Om Prakash Jha", "MBBS, MD (Pathology)", "NMC-23479", scanUri),
                new SignatoryLine(2L, "Technologist", "Mr. Ramuji Psd Yadav", "BSc.MLT (Technologist)", "A-2370", scanUri),
                new SignatoryLine(3L, "Med. Biochemist", "Mr. Rohit Sah", "MSc.Med.Biochemistry", "NMC-121", null),
                new SignatoryLine(4L, "Med. Microbiologist", "Mr. Bhudev Singh Rajput", "MSc.Med.MicroBiologist", "S-203", null));

        Detail report = reportWith(b -> b.signatories = four);
        String html = ReportPdfHtml.build(report, ctx());

        // Explicit mm dimensions must be emitted (never relying on max-width/max-height alone).
        assertThat(html).containsPattern("class=\"sig-img\" style=\"width:\\d+\\.\\d{2}mm;height:\\d+\\.\\d{2}mm;margin-top:\\d+\\.\\d{2}mm;\"");

        // Render a real PDF and inspect the actual PDF CTM for both signature images: neither may
        // exceed the slot height (9.5mm ~= 26.9pt) or column width (40.5mm ~= 114.8pt).
        ReportPdfService service = new ReportPdfService(
                new AppClock(Clock.fixed(EVENING_UTC, KATHMANDU)), "https://lab.example.np", "", "");
        byte[] pdf = service.render(report);
        com.lowagie.text.pdf.PdfReader reader = new com.lowagie.text.pdf.PdfReader(pdf);
        try {
            String stream = new String(reader.getPageContent(1), StandardCharsets.ISO_8859_1);
            java.util.regex.Matcher m = java.util.regex.Pattern
                    .compile("q\\s+([0-9.]+)\\s+0\\s+0\\s+([0-9.]+)\\s+[0-9.]+\\s+[0-9.]+\\s+cm\\s+/img\\d+\\s+Do\\s+Q")
                    .matcher(stream);
            int sigDraws = 0;
            while (m.find()) {
                double wPt = Double.parseDouble(m.group(1));
                double hPt = Double.parseDouble(m.group(2));
                // Ignore barcode (90.7x25.5pt) and QR (48.2x48.2pt); signatures sit well below 28pt tall
                // and were previously 240x132pt.
                assertThat(wPt).isLessThan(120.0);
                if (hPt < 28.0 && wPt > 40.0 && wPt < 116.0 && Math.abs(wPt - 90.71) > 1.0) {
                    sigDraws++;
                }
            }
            assertThat(sigDraws).isGreaterThanOrEqualTo(2);
        } finally {
            reader.close();
        }
    }

    // ------------------------------------------------------------ page layout

    private static ReportPdfHtml.Context ctx(ReportPdfHtml.PageLayout layout) {
        return new ReportPdfHtml.Context(KATHMANDU, "https://lab.example.np/verify/tok", null, null, layout);
    }

    /** Occurrences of the break class as an ELEMENT class, not as its always-present CSS rule. */
    private static int breaks(String html) {
        return html.split("class=\"test test-newpage\"").length - 1;
    }

    @Test
    void runsTestsTogetherByDefault() {
        String html = ReportPdfHtml.build(reportWith(b -> b.tests = List.of(
                panel("CBC", param("Haemoglobin", ResultFlag.NORMAL, "13.1")),
                panel("Liver Function Test", param("ALT", ResultFlag.NORMAL, "22")))), ctx());

        assertThat(breaks(html)).isZero();
    }

    @Test
    void startsEachTestOnItsOwnSheetWhenAsked() {
        // For labs that distribute results by department, or hand a referring doctor only the test
        // they asked for: a sheet has to be separable without cutting a test in half.
        String html = ReportPdfHtml.build(reportWith(b -> b.tests = List.of(
                panel("CBC", param("Haemoglobin", ResultFlag.NORMAL, "13.1")),
                panel("Liver Function Test", param("ALT", ResultFlag.NORMAL, "22")),
                panel("Renal Function Test", param("Urea", ResultFlag.NORMAL, "30")))),
                ctx(ReportPdfHtml.PageLayout.TEST_PER_PAGE));

        // Two breaks for three tests — never before the first, which would open with a blank sheet.
        assertThat(breaks(html)).isEqualTo(2);
    }

    @Test
    void neverBreaksBeforeTheOnlyTest() {
        String html = ReportPdfHtml.build(
                reportWith(b -> b.tests = List.of(panel("CBC", param("Haemoglobin", ResultFlag.NORMAL, "13.1")))),
                ctx(ReportPdfHtml.PageLayout.TEST_PER_PAGE));

        assertThat(breaks(html)).isZero();
    }

    @Test
    void actuallyPaginatesPerTest() throws Exception {
        // The structural assertions above only prove the class is emitted. The report body sits
        // inside the frame table that carries the repeating letterhead, and a page-break-before
        // within a paginated table cell is exactly the kind of thing a layout engine ignores — so
        // this renders both ways and compares the real page count.
        Detail report = reportWith(b -> b.tests = List.of(
                panel("CBC", param("Haemoglobin", ResultFlag.NORMAL, "13.1")),
                panel("Liver Function Test", param("ALT", ResultFlag.NORMAL, "22")),
                panel("Renal Function Test", param("Urea", ResultFlag.NORMAL, "30"))));
        ReportPdfService service = new ReportPdfService(
                new AppClock(Clock.fixed(EVENING_UTC, KATHMANDU)), "https://lab.example.np", "", "");

        int continuous = pageCount(service.render(report, ReportPdfHtml.PageLayout.CONTINUOUS));
        int perTest = pageCount(service.render(report, ReportPdfHtml.PageLayout.TEST_PER_PAGE));

        assertThat(continuous).isEqualTo(1);
        assertThat(perTest).isEqualTo(3);

        Files.write(Path.of("target", "report-sample-pertest.pdf"),
                service.render(report, ReportPdfHtml.PageLayout.TEST_PER_PAGE));
    }

    /**
     * Reads the page count out of the produced file.
     *
     * <p>Scraping {@code /Type /Page} out of the bytes was tried and always returned zero: the
     * page objects live in compressed object streams. OpenPDF is already on the classpath and can
     * simply parse what it wrote.
     */
    private static int pageCount(byte[] pdf) throws Exception {
        com.lowagie.text.pdf.PdfReader reader = new com.lowagie.text.pdf.PdfReader(pdf);
        try {
            return reader.getNumberOfPages();
        } finally {
            reader.close();
        }
    }

    // ------------------------------------------------------------ wording and safety

    @Test
    void neverPrintsTheRawWireConstants() {
        String html = ReportPdfHtml.build(reportWith(b -> {
            b.patientGender = "FEMALE";
            b.status = ReportStatus.RELEASED;
            b.reportType = "FINAL";
        }), ctx());

        assertThat(html).doesNotContain("FEMALE").doesNotContain("RELEASED")
                .contains("Female").contains("Released").contains("Final");
    }

    @Test
    void printsTimesInTheLaboratoryTimezoneNotUtc() {
        // 18:15 UTC is already 12 Dec in Kathmandu. A report must show the date the sample was
        // handled at the bench, whoever opens it and wherever they are.
        String html = ReportPdfHtml.build(reportWith(b -> b.generatedAt = EVENING_UTC), ctx());

        assertThat(html).contains("12 Dec 2026").doesNotContain("11 Dec 2026");
    }

    @Test
    void escapesTextThatWouldOtherwiseBreakTheDocument() {
        // Flying Saucer parses strictly: a bare ampersand in a lab's name is not a cosmetic
        // problem, it fails the whole render.
        String html = ReportPdfHtml.build(reportWith(b -> b.labName = "Shah & Sons <Diagnostics>"), ctx());

        assertThat(html).contains("SHAH &amp; SONS &lt;DIAGNOSTICS&gt;").doesNotContain("Sons <Diag");
    }

    // ------------------------------------------------------------ the renderer itself

    @Test
    void rendersARealPdfThatOpens() throws Exception {
        Detail report = reportWith(b -> {
            b.hasCritical = true;
            b.criticalNotices = List.of(new CriticalNotice("Haemoglobin", "Dr. A. Thapa",
                    "Treating physician", "PHONE", true, EVENING_UTC, "labtech", false, null));
            // Deliberately long enough to run over several pages: the repeating letterhead and
            // footer can only be judged where content actually reaches a page boundary.
            b.tests = List.of(
                    densePanel("Complete Blood Count", 26,
                            param("Haemoglobin", ResultFlag.CRITICAL_LOW, "6.1"),
                            param("Total Leucocyte Count", ResultFlag.HIGH, "14.6")),
                    densePanel("Liver Function Test", 18,
                            param("Total Bilirubin", ResultFlag.HIGH, "2.4"),
                            param("ALT (SGPT)", ResultFlag.HIGH, "212"),
                            param("Albumin", ResultFlag.LOW, "3.1")),
                    densePanel("Renal Function Test", 16,
                            param("Serum Creatinine", ResultFlag.HIGH, "2.8"),
                            param("Blood Urea", ResultFlag.HIGH, "68")));
        });

        ReportPdfService service = new ReportPdfService(
                new AppClock(Clock.fixed(EVENING_UTC, KATHMANDU)),
                "https://lab.example.np", "", "");
        byte[] pdf = service.render(report);

        assertThat(new String(pdf, 0, 5, StandardCharsets.ISO_8859_1)).isEqualTo("%PDF-");
        assertThat(pdf.length).isGreaterThan(8_000); // a blank page is ~1KB; this must hold content
        assertThat(service.fileName(report)).isEqualTo("RPT-2083-000412.pdf");

        // Left on disk so the layout can actually be looked at rather than only asserted about.
        Path out = Path.of("target", "report-sample.pdf");
        Files.createDirectories(out.getParent());
        Files.write(out, pdf);
    }

    @Test
    void namesTheFileAfterTheReportWithoutLettingItEscapeTheDirectory() {
        ReportPdfService service = new ReportPdfService(
                new AppClock(Clock.fixed(EVENING_UTC, KATHMANDU)), "https://lab.example.np", "", "");

        assertThat(service.fileName(reportWith(b -> b.reportNumber = "../../etc/passwd")))
                .isEqualTo(".._.._etc_passwd.pdf");
    }

    // ------------------------------------------------------------ fixtures

    /** Mutable holder so each test states only the field it cares about. */
    private static final class B {
        String reportNumber = "RPT-2083-000412";
        String patientGender = "FEMALE";
        String labName = "Himal Diagnostic Centre";
        boolean printLetterhead = true;
        ReportStatus status = ReportStatus.RELEASED;
        String reportType = "FINAL";
        boolean hasCritical = false;
        Instant generatedAt = EVENING_UTC;
        List<CriticalNotice> criticalNotices = List.of();
        List<TestBlock> tests = List.of(panel("CBC", param("Haemoglobin", ResultFlag.NORMAL, "13.1")));
        List<SignatoryLine> signatories = List.of(new SignatoryLine(1L, "Consultant Pathologist",
                "Dr. R. Pandey", "MD Pathology", "NMC 14882", null));
    }

    private static Detail reportWith(java.util.function.Consumer<B> customise) {
        B b = new B();
        customise.accept(b);
        return new Detail(
                1L, b.reportNumber, 5L, "ORD000412",
                7L, "Sarita Tamang", "P000007", b.patientGender, 34,
                "9801234567",
                "Dr. R. Sharma",
                b.status, b.reportType, 1, b.hasCritical,
                "tok", "a3f91c7e55b2d08e441f", "Dr. R. Pandey", "MD Pathology, NMC 14882", b.generatedAt,
                b.generatedAt, "labtech",
                b.generatedAt, "labtech",
                null, null, null, null,
                new LabHeader(b.labName, "Lazimpat Road", "Kathmandu", "01-4411223",
                        "lab@himal.com.np", "301234567", "NPHL-ACC-2219",
                        "Results relate only to the sample received.", null, b.printLetterhead),
                b.signatories,
                b.criticalNotices,
                b.tests);
    }

    // ------------------------------------------------------------ narrative layout

    /** The newline a pathologist types inside a section, kept out of string literals above. */
    private static final String LF = String.valueOf((char) 10);

    /** A descriptive test: prose sections, no units, no reference intervals. */
    private static TestBlock smear(ParameterLine... sections) {
        return new TestBlock("PBS", "Peripheral Blood Smear", "Haematology",
                "Leishman stain", "NARRATIVE", null, null, null, null, null,
                "BLOOD_EDTA", "ACC-2083-0441", EVENING_UTC, EVENING_UTC, null,
                "S. Gurung", "Dr. R. Pandey", EVENING_UTC, List.of(sections));
    }

    private static ParameterLine section(String name, String prose) {
        return new ParameterLine(name, null, prose, ResultFlag.NONE, null, null, null);
    }

    @Test
    void printsADescriptiveTestAsProseRatherThanAnAnalyteTable() {
        String html = ReportPdfHtml.build(reportWith(b -> b.tests = List.of(
                smear(section("RBC", "Predominantly normocytic normochromic red cells seen.")))), ctx());

        assertThat(html).contains("class=\"narr\"").contains("narr-label");
        // The columns the format is defined by NOT having. Asserting on the emitted cell classes
        // rather than the words, which also appear in the stylesheet.
        assertThat(html).doesNotContain("<th class=\"c-unit\">")
                .doesNotContain("<th class=\"c-ref\">")
                .doesNotContain("<th class=\"c-flag\">");
    }

    @Test
    void keepsTheLineBreaksInsideANarrativeSection() {
        String wbc = "TLC: 11,000/uL" + LF + "DLC: Neutrophils (34%), Lymphocytes (63%).";
        String html = ReportPdfHtml.build(reportWith(b -> b.tests = List.of(
                smear(section("WBC", wbc)))), ctx());

        // Both halves survive the escaper, and the style that makes the newline visible is present.
        assertThat(html).contains("TLC: 11,000/uL").contains("DLC: Neutrophils (34%)");
        assertThat(html).contains("white-space: pre-wrap");
    }

    @Test
    void setsTheImpressionApartFromTheOtherSections() {
        String html = ReportPdfHtml.build(reportWith(b -> b.tests = List.of(
                smear(section("RBC", "Normocytic normochromic."),
                        section("Impression", "Normocytic Normochromic Anaemia.")))), ctx());

        assertThat(html).contains("narr-impression");
        assertThat(ReportPdfHtml.isImpression("Impression")).isTrue();
        assertThat(ReportPdfHtml.isImpression("RBC")).isFalse();
    }

    @Test
    void leavesOutASectionNobodyFilledIn() {
        String html = ReportPdfHtml.build(reportWith(b -> b.tests = List.of(
                smear(section("RBC", "Normocytic normochromic."),
                        section("Atypical Cells", null)))), ctx());

        assertThat(html).contains("RBC").doesNotContain("ATYPICAL CELLS");
        // and never the analyte table's stand-in for a missing value
        assertThat(html).doesNotContain("Not performed");
    }

    @Test
    void neverRepeatsNarrativeProseInTheOutOfRangeBanner() {
        // A legacy row can still carry ABNORMAL from before the layout existed — the summary must
        // skip narrative tests wholesale rather than trust the flag.
        List<ParameterLine> sections = new ArrayList<>();
        sections.add(new ParameterLine("RBC", null, "Marked anisopoikilocytosis seen.",
                ResultFlag.ABNORMAL, null, null, null));
        TestBlock smear = new TestBlock("PBS", "Peripheral Blood Smear", "Haematology", null,
                "NARRATIVE", null, null, null, null, null, "BLOOD_EDTA", "ACC-2083-0441",
                EVENING_UTC, EVENING_UTC, null, "S. Gurung", "Dr. R. Pandey", EVENING_UTC, sections);

        String html = ReportPdfHtml.build(reportWith(b -> b.tests = List.of(
                smear, densePanel("CBC", 12, param("Haemoglobin", ResultFlag.LOW, "8.2")))), ctx());

        assertThat(html).contains("Out-of-range findings");
        assertThat(ReportPdfHtml.collectAbnormal(reportWith(b -> b.tests = List.of(smear))))
                .isEmpty();
    }

    @Test
    void laysOutANarrativeReportAsARealPdf() throws java.io.IOException {
        ReportPdfService service = new ReportPdfService(
                new AppClock(Clock.fixed(EVENING_UTC, KATHMANDU)), "https://lab.example.np", "", "");
        byte[] pdf = service.render(reportWith(b -> b.tests = List.of(
                smear(section("RBC", "Predominantly normocytic normochromic red cells seen. Mild "
                                + "anisopoikilocytosis seen. No nRBCs seen."),
                        section("WBC", "TLC: 11,000/uL" + LF + "DLC: Neutrophils (34%), Lymphocytes (63%)."),
                        section("Impression", "Normocytic Normochromic Anaemia.")))),
                ReportPdfHtml.PageLayout.CONTINUOUS);

        assertThat(pdf).isNotEmpty();
        assertThat(new String(pdf, 0, 5, StandardCharsets.ISO_8859_1)).isEqualTo("%PDF-");
        // Kept on disk so the layout can be eyeballed — assertions on markup cannot see a
        // paragraph squeezed into a column or a heading colliding with its text.
        Files.write(Path.of("target", "report-sample-narrative.pdf"), pdf);
    }

    @Test
    void letterheadOverrideTogglesLabIdentityForPreprintedStationery() {
        Detail base = reportWith(b -> b.tests = List.of(panel("CBC", param("Haemoglobin", ResultFlag.NORMAL, "13.4"))));

        String withLh = ReportPdfHtml.build(base.withPrintLetterhead(true), ctx());
        String withoutLh = ReportPdfHtml.build(base.withPrintLetterhead(false), ctx());

        assertThat(withLh).contains("<div class=\"brandbar\"></div>").contains("<div class=\"lab-name\">");
        assertThat(withoutLh).doesNotContain("<div class=\"brandbar\"></div>").doesNotContain("<div class=\"lab-name\">");
        assertThat(withoutLh).contains("LABORATORY REPORT").contains("Haemoglobin").contains("13.4");
    }

    private static ParameterLine param(String name, ResultFlag flag, String value) {
        return new ParameterLine(name, "g/dL", value, flag, "11.0 – 15.0", null, null);
    }

    private static TestBlock panel(String name, ParameterLine... parameters) {
        return new TestBlock(name.replaceAll("\\s", "").toUpperCase(), name, "Haematology",
                "Automated impedance", null, null, null, null, null, null,
                "WHOLE_BLOOD_EDTA", "ACC-2083-0441", EVENING_UTC, EVENING_UTC, null,
                "S. Gurung", "Dr. R. Pandey", EVENING_UTC, List.of(parameters));
    }

    /** A panel padded to {@code size} parameters, for filling pages past a break. */
    private static TestBlock densePanel(String name, int size, ParameterLine... abnormal) {
        List<ParameterLine> all = new ArrayList<>(List.of(abnormal));
        for (int i = all.size(); i < size; i++) {
            all.add(param("Analyte " + (i + 1), ResultFlag.NORMAL, "1.0"));
        }
        return new TestBlock(name.replaceAll("\\s", "").toUpperCase(), name, "Haematology",
                "Automated impedance", null, null, null, null, null, null,
                "WHOLE_BLOOD_EDTA", "ACC-2083-0441", EVENING_UTC, EVENING_UTC, null,
                "S. Gurung", "Dr. R. Pandey", EVENING_UTC, all);
    }

    /** A panel padded to twelve parameters, enough to trip the out-of-range summary's minimum. */
    private static TestBlock longPanel(String name, ParameterLine... abnormal) {
        List<ParameterLine> all = new ArrayList<>(List.of(abnormal));
        for (int i = all.size(); i < 12; i++) {
            all.add(param("Filler " + (i + 1), ResultFlag.NORMAL, "1.0"));
        }
        return new TestBlock(name.replaceAll("\\s", "").toUpperCase(), name, "Haematology",
                "Automated impedance", null, null, null, null, null, null,
                "WHOLE_BLOOD_EDTA", "ACC-2083-0441", EVENING_UTC, EVENING_UTC, null,
                "S. Gurung", "Dr. R. Pandey", EVENING_UTC, all);
    }
}
