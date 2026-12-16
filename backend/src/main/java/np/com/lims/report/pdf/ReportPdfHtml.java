package np.com.lims.report.pdf;

import np.com.lims.report.dto.ReportDtos.CriticalNotice;
import np.com.lims.report.dto.ReportDtos.Detail;
import np.com.lims.report.dto.ReportDtos.LabHeader;
import np.com.lims.report.dto.ReportDtos.ParameterLine;
import np.com.lims.report.dto.ReportDtos.SignatoryLine;
import np.com.lims.report.dto.ReportDtos.TestBlock;
import np.com.lims.result.entity.ResultFlag;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Builds the printable report as XHTML for {@link ReportPdfService} to lay out.
 *
 * <p>Deliberately a pure function of the DTO: no Spring, no I/O, no renderer. The markup is what
 * is worth asserting on in a test — that a critical value is marked critical, that an unperformed
 * parameter is not counted as a finding — and none of that needs a PDF to be produced first.
 *
 * <p>This mirrors the on-screen report in {@code frontend/src/features/reports/ReportDocument.tsx}.
 * The duplication is real and deliberate: Flying Saucer lays out CSS 2.1, and the screen component
 * is built on Tailwind's flex/grid and custom properties, so one source cannot serve both. The two
 * must be changed together — the flag arrows, the blank status cell for in-range results, and the
 * {@link #SUMMARY_MIN_PARAMETERS} threshold below are the parts most likely to drift.
 */
public final class ReportPdfHtml {

    /**
     * Below this many parameters the table is still one glance, and a summary would do nothing but
     * repeat a row a few centimetres further down. Mirrors {@code SUMMARY_MIN_PARAMETERS} in
     * ReportDocument.tsx.
     */
    static final int SUMMARY_MIN_PARAMETERS = 10;

    /**
     * Direction markers are drawn as images, not typed: the standard PDF fonts have no {@code ↑}
     * or {@code ↓} and drop them silently. See {@link ReportCodeImages#arrowDataUri}.
     */
    /** {@code LabTest.reportLayout} value for a descriptive test printed as prose. */
    static final String NARRATIVE_LAYOUT = "NARRATIVE";

    private static final String ARROW_UP = "up";
    private static final String ARROW_DOWN = "down";

    private static String arrowImg(String direction, boolean critical) {
        if (direction == null) return "";
        String uri = ReportCodeImages.arrowDataUri(ARROW_UP.equals(direction), critical);
        return uri == null ? "" : "<img src=\"" + uri + "\" class=\"arrow\" alt=\"\" />";
    }

    private ReportPdfHtml() {
    }

    /** Everything the markup needs that is not on the report itself. */
    public record Context(ZoneId zone, String verifyUrl, String qrDataUri, String barcodeDataUri,
                          PageLayout layout) {

        /** Back-compatible: the default layout, for callers that do not care. */
        public Context(ZoneId zone, String verifyUrl, String qrDataUri, String barcodeDataUri) {
            this(zone, verifyUrl, qrDataUri, barcodeDataUri, PageLayout.CONTINUOUS);
        }
    }

    /**
     * How a multi-test report is broken across sheets.
     *
     * <p>Labs differ, and both are legitimate: a clinic reporting a whole panel wants it compact,
     * while a lab that distributes results by department — or hands a referring doctor only the
     * test they asked for — needs each test to start its own sheet so a page can be separated
     * without cutting a test in half.
     */
    public enum PageLayout {
        /** Tests flow one after another, filling each sheet. */
        CONTINUOUS,
        /** Every test starts on a fresh sheet. */
        TEST_PER_PAGE
    }

    public static String build(Detail report, Context ctx) {
        StringBuilder h = new StringBuilder(16_384);
        h.append("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n");
        h.append("<html xmlns=\"http://www.w3.org/1999/xhtml\"><head>");
        h.append("<meta http-equiv=\"Content-Type\" content=\"text/html; charset=UTF-8\" />");
        h.append("<title>").append(esc(report.reportNumber())).append("</title>");
        h.append("<style>").append(css()).append("</style>");
        h.append("</head><body>");

        // The whole report rides inside one frame table so the letterhead and the footer repeat on
        // every page. See pageHeader for why a position:fixed box could not do this.
        h.append("<table class=\"page-frame\">");
        h.append("<thead><tr><td>");
        pageHeader(h, report);
        h.append("</td></tr></thead>");
        h.append("<tfoot><tr><td>");
        pageFooter(h, report);
        h.append("</td></tr></tfoot>");
        h.append("<tbody><tr><td>");

        banners(h, report);
        patientStrip(h, report, ctx);
        criticalBlock(h, report, ctx);
        outOfRangeSummary(h, report);
        List<TestBlock> tests = report.tests();
        for (int i = 0; i < tests.size(); i++) {
            // Never on the first: that would open the report with a blank sheet.
            boolean startsNewPage = ctx.layout() == PageLayout.TEST_PER_PAGE && i > 0;
            testSection(h, report, tests.get(i), ctx, startsNewPage);
        }
        pendingTestsNote(h, report);
        endOfReport(h);
        footer(h, report, ctx);

        h.append("</td></tr></tbody></table>");
        h.append("</body></html>");
        return h.toString();
    }

    // ---------------------------------------------------------------- sections

    /**
     * The letterhead, repeated on every page.
     *
     * <p>It used to print once, at the top of page 1, so a two-page report's second sheet carried
     * no laboratory identity at all. Pages of a report get separated — filed, faxed, handed across
     * a counter one at a time — and a page of results with no letterhead is not a document anyone
     * can act on. Flying Saucer repeats a {@code position: fixed} box on every page, and the
     * {@code @page} top margin is sized to hold it so flowing content never runs underneath.
     *
     * <p>On pre-printed stationery the laboratory's own identity is omitted but the space is still
     * reserved, so results do not overprint the letterhead already on the paper.
     */
    private static void pageHeader(StringBuilder h, Detail report) {
        LabHeader lab = report.laboratory();
        h.append("<div class=\"page-header\">");
        if (lab.printLetterhead()) {
            h.append("<div class=\"brandbar\"></div>");
        }
        h.append("<table class=\"lh\"><tr><td class=\"lh-left\">");
        if (lab.printLetterhead()) {
            h.append("<div class=\"lab-name\">").append(esc(upper(lab.name()))).append("</div>");
            String address = joinNonBlank(" &#183; ", lab.addressLine(), lab.city());
            if (!address.isEmpty()) h.append("<div class=\"lab-line\">").append(address).append("</div>");
            String contact = joinNonBlank(" &#183; ",
                    prefix("Tel: ", lab.phone()), lab.email(), prefix("PAN: ", lab.panNumber()));
            if (!contact.isEmpty()) h.append("<div class=\"lab-line\">").append(contact).append("</div>");
            if (notBlank(lab.accreditationNumber())) {
                h.append("<div class=\"lab-line\">Accreditation No: ")
                        .append(esc(lab.accreditationNumber())).append("</div>");
            }
        }
        h.append("</td><td class=\"lh-right\">");
        h.append("<div class=\"doctitle\">")
                .append("PRELIMINARY".equals(report.reportType()) ? "PRELIMINARY REPORT" : "LABORATORY REPORT")
                .append("</div>");
        h.append("<div class=\"docnum\">").append(esc(report.reportNumber()))
                .append(" &#183; ").append(esc(report.patientName()))
                .append(" &#183; MRN ").append(esc(report.patientMrn()))
                .append("</div>");
        if (report.reportVersion() > 1) {
            h.append("<div class=\"amended\">Amended &#183; v").append(report.reportVersion()).append("</div>");
        }
        h.append("</td></tr></table>");
        h.append("</div>");
    }

    /** The counterpart to {@link #pageHeader}: the lab's standing footnote and the page count. */
    private static void pageFooter(StringBuilder h, Detail report) {
        h.append("<div class=\"page-footer\">");
        if (notBlank(report.laboratory().reportFooter())) {
            h.append("<div class=\"pf-note\">")
                    .append(esc(report.laboratory().reportFooter())).append("</div>");
        }
        h.append("<div class=\"pf-line\">")
                .append(esc(report.reportNumber()))
                .append(" &#183; ").append(titleCase(report.reportType()))
                .append(" &#183; ").append(esc(report.patientName()))
                .append(" &#183; MRN ").append(esc(report.patientMrn()))
                .append("<span class=\"pageno\"></span></div>");
        h.append("</div>");
    }

    private static void banners(StringBuilder h, Detail report) {
        if ("PRELIMINARY".equals(report.reportType())) {
            h.append("<div class=\"banner banner-red\">PRELIMINARY &#8212; NOT ALL REQUESTED TESTS ARE "
                    + "REPORTED YET. A FINAL REPORT WILL FOLLOW.</div>");
        }
        // Narrative tests are excluded: an unfilled section is simply left out of a prose report,
        // so the banner would promise a "Not performed" marking that appears nowhere below it.
        boolean anyUnperformed = report.tests().stream()
                .filter(t -> !NARRATIVE_LAYOUT.equalsIgnoreCase(t.reportLayout()))
                .flatMap(t -> t.parameters().stream())
                .anyMatch(p -> p.value() == null);
        if (anyUnperformed) {
            h.append("<div class=\"banner banner-amber\">Some parameters in this report were not "
                    + "performed &#8212; they are marked &#8220;Not performed&#8221; below.</div>");
        }
    }

    private static void patientStrip(StringBuilder h, Detail report, Context ctx) {
        h.append("<table class=\"pt\"><tr><td class=\"pt-fields\">");
        h.append("<table class=\"pt-grid\">");
        row(h, "Patient", report.patientName(), "Referred by", orDash(report.referringDoctorName()));
        row(h, "MRN", report.patientMrn(), "Order no.", orDash(report.orderNumber()));
        row(h, "Age / Sex", ageSex(report), "Report date", dt(report.generatedAt(), ctx.zone()));
        h.append("</table></td>");
        h.append("<td class=\"pt-code\">");
        if (ctx.barcodeDataUri() != null) {
            h.append("<img src=\"").append(ctx.barcodeDataUri()).append("\" class=\"barcode\" alt=\"\" />");
        }
        h.append("<div class=\"codetext\">").append(esc(report.reportNumber())).append("</div>");
        h.append("</td></tr></table>");
    }

    private static void criticalBlock(StringBuilder h, Detail report, Context ctx) {
        if (!report.hasCritical()) return;
        h.append("<div class=\"crit\">");
        // No warning triangle here, unlike the screen report: it is not in the standard PDF fonts
        // and would vanish. The red rule and bold red wording carry it.
        h.append("<div class=\"crit-head\">Critical value present &#8212; verbal notification "
                + "protocol applies.</div>");
        List<CriticalNotice> notices = report.criticalNotices();
        if (notices == null || notices.isEmpty()) {
            // Saying nothing here would read as "no call was needed"; the absence of a record is
            // itself the thing the lab needs to see.
            h.append("<div class=\"crit-none\">No callback has been logged for this report.</div>");
        } else {
            for (CriticalNotice n : notices) {
                h.append("<div class=\"crit-line\">");
                if (notBlank(n.testName())) {
                    h.append("<span class=\"b\">").append(esc(n.testName())).append(": </span>");
                }
                if (n.waived()) {
                    h.append("Callback waived");
                    if (notBlank(n.waivedReason())) h.append(" &#8212; ").append(esc(n.waivedReason()));
                    if (notBlank(n.loggedBy())) h.append(" (by ").append(esc(n.loggedBy())).append(")");
                } else {
                    h.append("Notified ").append(esc(orDash(n.notifiedName())));
                    if (notBlank(n.notifiedRole())) h.append(" (").append(esc(n.notifiedRole())).append(")");
                    if (notBlank(n.contactMethod())) h.append(" by ").append(esc(n.contactMethod().toLowerCase()));
                    if (n.notifiedAt() != null) h.append(" on ").append(dt(n.notifiedAt(), ctx.zone()));
                    if (n.readBackConfirmed()) h.append(" &#183; read-back confirmed");
                    if (notBlank(n.loggedBy())) h.append(" &#183; logged by ").append(esc(n.loggedBy()));
                }
                h.append("</div>");
            }
        }
        h.append("</div>");
    }

    private static void outOfRangeSummary(StringBuilder h, Detail report) {
        List<Finding> findings = collectAbnormal(report);
        int total = report.tests().stream().mapToInt(t -> t.parameters().size()).sum();
        if (findings.isEmpty() || total < SUMMARY_MIN_PARAMETERS) return;

        boolean qualify = report.tests().size() > 1;
        h.append("<div class=\"summary\">");
        h.append("<div class=\"summary-head\">Out-of-range findings (")
                .append(findings.size()).append(" of ").append(total).append(")</div>");
        h.append("<table class=\"summary-grid\">");
        for (Map.Entry<String, List<Finding>> group : groupAbnormal(findings).entrySet()) {
            h.append("<tr>");
            if (qualify) {
                h.append("<td class=\"summary-panel\">").append(esc(group.getKey())).append("</td>");
            }
            h.append("<td class=\"summary-items\">");
            boolean first = true;
            for (Finding f : group.getValue()) {
                if (!first) h.append("&#160;&#160; ");
                first = false;
                h.append("<span class=\"").append(f.critical() ? "f-crit" : "f-abn").append("\">");
                h.append(esc(f.name())).append(' ');
                h.append("<span class=\"mono\">").append(esc(f.value()));
                if (notBlank(f.unit())) h.append(' ').append(esc(f.unit()));
                h.append("</span>");
                h.append(arrowImg(f.arrow(), f.critical()));
                h.append("</span>");
            }
            h.append("</td></tr>");
        }
        h.append("</table>");
        h.append("<div class=\"summary-note\">Orientation only &#8212; reference intervals, methods "
                + "and comments are in the tables below.</div>");
        h.append("</div>");
    }

    private static void testSection(StringBuilder h, Detail report, TestBlock test, Context ctx,
                                    boolean startsNewPage) {
        h.append("<div class=\"test").append(startsNewPage ? " test-newpage" : "").append("\">");
        h.append("<table class=\"test-head\"><tr>");
        h.append("<td class=\"test-name\">").append(esc(upper(test.testName()))).append("</td>");
        h.append("<td class=\"test-dept\">").append(esc(upper(test.departmentName()))).append("</td>");
        h.append("</tr></table>");

        String meta = joinNonBlank("  &#183;  ",
                prefix("Method: ", test.method()),
                prefix("Specimen: ", test.specimen() == null ? null : test.specimen().replace('_', ' ')),
                prefix("Accession: ", test.accessionNumber()),
                prefix("Lot: ", test.lotNumber()));
        String times = joinNonBlank("  &#183;  ",
                test.collectedAt() == null ? null : "Collected: " + dt(test.collectedAt(), ctx.zone()),
                test.receivedAt() == null ? null : "Received: " + dt(test.receivedAt(), ctx.zone()));
        if (!meta.isEmpty() || !times.isEmpty()) {
            h.append("<div class=\"test-meta\">").append(meta);
            if (!meta.isEmpty() && !times.isEmpty()) h.append("<br />");
            h.append(times).append("</div>");
        }

        if (NARRATIVE_LAYOUT.equalsIgnoreCase(test.reportLayout())) {
            narrativeBody(h, report, test);
        } else {
            resultTable(h, report, test);
        }

        if (notBlank(test.clinicalInterpretation())) {
            h.append("<div class=\"interp\"><div class=\"interp-head\">Clinical Interpretation</div>");
            for (String line : test.clinicalInterpretation().split("\\r?\\n")) {
                if (line.isBlank()) continue;
                h.append("<div class=\"interp-line\">").append(esc(line.trim())).append("</div>");
            }
            h.append("</div>");
        }
        if (notBlank(test.comment())) {
            h.append("<div class=\"test-comment\">Comment: ").append(esc(test.comment())).append("</div>");
        }
        h.append("<div class=\"test-sign\">Verified by ").append(esc(orDash(test.verifiedBy())))
                .append(" &#183; Approved by ").append(esc(orDash(test.approvedBy())));
        if (test.approvedAt() != null) h.append(" &#183; ").append(dt(test.approvedAt(), ctx.zone()));
        h.append("</div>");
        h.append("</div>");
    }

    /**
     * A descriptive test — a blood smear, a marrow report — printed as prose.
     *
     * <p>Section heading on the left, the pathologist's paragraph on the right, and none of the
     * result/unit/reference/status columns, which say nothing about a narrative. Built as a table
     * rather than the screen version's CSS grid because Flying Saucer implements CSS 2.1 only.
     * Newlines survive via {@code white-space: pre-wrap}, which Flying Saucer does support.
     */
    private static void narrativeBody(StringBuilder h, Detail report, TestBlock test) {
        h.append("<table class=\"narr\">");
        h.append("<thead>");
        // Same per-page identification the analyte table gets from its own repeating thead.
        h.append("<tr><td colspan=\"2\" class=\"res-ident\">")
                .append(esc(report.patientName())).append(" &#183; MRN ").append(esc(report.patientMrn()))
                .append(" &#183; ").append(esc(report.reportNumber())).append("</td></tr>");
        h.append("</thead><tbody>");

        for (ParameterLine p : test.parameters()) {
            // An unfilled section is left out entirely rather than printed as "Not performed":
            // on a narrative report a silent gap reads better than a row asserting a negative.
            if (!notBlank(p.value())) continue;
            boolean impression = isImpression(p.name());
            h.append("<tr>");
            h.append("<td class=\"narr-label\">").append(esc(upper(p.name()))).append(":</td>");
            h.append("<td class=\"narr-text").append(impression ? " narr-impression" : "").append("\">")
                    .append(esc(p.value())).append("</td>");
            h.append("</tr>");
            if (notBlank(p.comment())) {
                h.append("<tr><td></td><td class=\"res-comment\">").append(esc(p.comment())).append("</td></tr>");
            }
        }
        h.append("</tbody></table>");
    }

    /** The conclusion a referring doctor reads first, so it prints bold. */
    static boolean isImpression(String name) {
        if (name == null) return false;
        String n = name.trim().toUpperCase();
        return n.equals("IMPRESSION") || n.equals("CONCLUSION") || n.startsWith("IMPRESSION ")
                || n.startsWith("FINAL IMPRESSION") || n.startsWith("DIAGNOSIS");
    }

    private static void resultTable(StringBuilder h, Detail report, TestBlock test) {
        h.append("<table class=\"res\">");
        h.append("<thead>");
        // Rides on thead's repeat-per-page so page 2 onwards still identifies whose results these
        // are — the same mechanism the screen report uses.
        h.append("<tr><td colspan=\"5\" class=\"res-ident\">")
                .append(esc(report.patientName())).append(" &#183; MRN ").append(esc(report.patientMrn()))
                .append(" &#183; ").append(esc(report.reportNumber())).append("</td></tr>");
        h.append("<tr class=\"res-head\">")
                .append("<th class=\"c-name\">INVESTIGATION</th>")
                .append("<th class=\"c-val\">RESULT</th>")
                .append("<th class=\"c-unit\">UNIT</th>")
                .append("<th class=\"c-ref\">BIOLOGICAL REF. INTERVAL</th>")
                .append("<th class=\"c-flag\">STATUS</th>")
                .append("</tr>");
        h.append("</thead><tbody>");

        String previousHeading = null;
        for (ParameterLine p : test.parameters()) {
            if (notBlank(p.groupHeading()) && !p.groupHeading().equals(previousHeading)) {
                h.append("<tr><td colspan=\"5\" class=\"res-group\">")
                        .append(esc(upper(p.groupHeading()))).append("</td></tr>");
            }
            previousHeading = p.groupHeading();

            boolean performed = p.value() != null;
            ResultFlag flag = p.flag() == null ? ResultFlag.NONE : p.flag();
            boolean critical = performed && flag.isCritical();
            boolean abnormal = performed && flag.isAbnormal();
            String rowClass = critical ? "r-crit" : abnormal ? "r-abn" : "";

            h.append("<tr class=\"").append(rowClass).append("\">");
            h.append("<td class=\"c-name").append(notBlank(p.groupHeading()) ? " indent" : "").append("\">")
                    .append(esc(p.name())).append("</td>");

            h.append("<td class=\"c-val ").append(critical ? "v-crit" : abnormal ? "v-abn" : "v-norm").append("\">");
            if (performed) {
                h.append(esc(p.value()));
                h.append(arrowImg(arrowFor(flag), critical));
            } else {
                h.append("<span class=\"na\">Not performed</span>");
            }
            h.append("</td>");

            h.append("<td class=\"c-unit\">").append(esc(nullToEmpty(p.unit()))).append("</td>");
            h.append("<td class=\"c-ref\">")
                    .append(performed ? esc(p.referenceText() == null ? "—" : p.referenceText()) : "")
                    .append("</td>");

            // Deliberately blank for an in-range result: labelling every normal row "Normal" spends
            // the reader's attention on the rows that need none.
            h.append("<td class=\"c-flag\">");
            if (!performed) {
                h.append("<span class=\"na\">—</span>");
            } else if (abnormal) {
                h.append("<span class=\"badge ").append(critical ? "badge-crit" : "badge-abn").append("\">")
                        .append(labelFor(flag)).append("</span>");
            }
            h.append("</td></tr>");

            if (notBlank(p.comment())) {
                h.append("<tr><td colspan=\"5\" class=\"res-comment\">")
                        .append(esc(p.name())).append(": ").append(esc(p.comment())).append("</td></tr>");
            }
        }
        h.append("</tbody></table>");
    }

    private static void pendingTestsNote(StringBuilder h, Detail report) {
        if (!notBlank(report.pendingTestsNote())) return;
        h.append("<div class=\"pending-note\">");
        h.append("<span class=\"pending-note-title\">Pending Tests (To Follow): </span>");
        h.append(esc(report.pendingTestsNote()));
        h.append("<div class=\"pending-note-sub\">Other test(s) from order ")
                .append(esc(orDash(report.orderNumber())))
                .append(" are still in progress and will be issued once finalized.</div>");
        h.append("</div>");
    }

    private static void endOfReport(StringBuilder h) {
        h.append("<div class=\"eor\">*** End of Report ***</div>");
    }

    private static void footer(StringBuilder h, Detail report, Context ctx) {
        h.append("<div class=\"foot\">");
        List<SignatoryLine> signatories = report.signatories();
        if (signatories != null && !signatories.isEmpty()) {
            // table-layout:fixed only honours a column's width if it's set on a cell in the first
            // (here, only) row — without it, a lab with 4+ signatories pushed the row past the page
            // edge instead of each column shrinking to fit, clipping names and smearing signatures
            // across neighbouring columns.
            double colWidthPct = 100.0 / signatories.size();
            // A4 (210mm) minus 24mm page margins = 186mm content width, minus 6mm cell padding per column.
            double maxSigWidthMm = Math.max(12.0, Math.min(44.0, (186.0 / signatories.size()) - 6.0));
            double maxSigHeightMm = 9.5;
            double sigSlotContentMm = 10.2; // leaves >= 0.8mm air above the 0.5pt rule inside the 11mm slot
            h.append("<table class=\"sigs\"><tr>");
            for (SignatoryLine s : signatories) {
                h.append("<td class=\"sig\" style=\"width:").append(colWidthPct).append("%\">");
                h.append("<div class=\"sig-rule\">");
                if (notBlank(s.signatureDataUri())) {
                    PreparedSignature prepared = prepareSignature(s.signatureDataUri(), maxSigWidthMm, maxSigHeightMm);
                    h.append("<img src=\"").append(prepared.dataUri()).append("\" class=\"sig-img\"");
                    if (prepared.widthMm() != null && prepared.heightMm() != null) {
                        double topMm = Math.max(0.0, sigSlotContentMm - prepared.heightMm());
                        h.append(String.format(java.util.Locale.ROOT,
                                " style=\"width:%.2fmm;height:%.2fmm;margin-top:%.2fmm;\"",
                                prepared.widthMm(), prepared.heightMm(), topMm));
                    } else {
                        h.append(" style=\"height:9.50mm;\"");
                    }
                    h.append(" alt=\"\" />");
                }
                h.append("</div>");
                if (notBlank(s.signatoryName())) {
                    h.append("<div class=\"sig-name\">").append(esc(SignatoryText.name(s.signatoryName(), s.title()))).append("</div>");
                }
                if (notBlank(s.qualification())) {
                    h.append("<div class=\"sig-qual\">").append(esc(s.qualification())).append("</div>");
                }
                if (notBlank(s.councilRegNo())) {
                    h.append("<div class=\"sig-reg\">").append(esc(SignatoryText.councilRegistration(s.councilRegNo()))).append("</div>");
                }
                // An honorific here would only repeat the name printed above it.
                String role = notBlank(s.signatoryName())
                        ? SignatoryText.role(s.title(), "Authorised Signatory")
                        : s.title();
                h.append("<div class=\"sig-title\">").append(esc(role)).append("</div>");
                h.append("</td>");
            }
            h.append("</tr></table>");
        }

        if (notBlank(report.signedBy())) {
            h.append("<div class=\"signed\">Electronically signed by <span class=\"b\">")
                    .append(esc(report.signedBy())).append("</span>");
            if (notBlank(report.signerCredentials())) h.append(", ").append(esc(report.signerCredentials()));
            if (report.signedAt() != null) h.append(" on ").append(dt(report.signedAt(), ctx.zone()));
            h.append(".</div>");
        }

        if (notBlank(ctx.verifyUrl())) {
            h.append("<table class=\"verify\"><tr><td class=\"verify-qr\">");
            if (ctx.qrDataUri() != null) {
                h.append("<img src=\"").append(ctx.qrDataUri()).append("\" class=\"qr\" alt=\"\" />");
            }
            h.append("</td><td class=\"verify-text\">");
            h.append("<div class=\"b\">Verify Report Authenticity</div>");
            h.append("<div>Scan the QR code or visit <span class=\"mono\">")
                    .append(esc(ctx.verifyUrl())).append("</span></div>");
            if (notBlank(report.contentHash())) {
                h.append("<div class=\"hash\">SHA-256: ")
                        .append(esc(report.contentHash().substring(0, Math.min(16, report.contentHash().length()))))
                        .append("&#8230;</div>");
            }
            h.append("</td></tr></table>");
        }

        // The lab's standing footnote and the report number now ride in the repeating page footer,
        // so all that belongs here is the one fact that is about the document as a whole.
        h.append("<div class=\"labfoot\">Status: ").append(titleCase(report.status().name()))
                .append("</div>");
        h.append("</div>");
    }

    /**
     * Re-encodes a signature image flattened onto a white background, discarding its alpha channel.
     *
     * <p>Flying Saucer hands embedded images to OpenPDF's legacy AWT-based PNG path
     * ({@code Image.getInstance(byte[])} -> a {@code PixelGrabber}-era alpha-to-mask conversion that
     * predates proper PNG alpha support). A signature scan with soft, anti-aliased edges — ordinary
     * for anything not drawn with a hard pixel-art brush — comes out washed-out grey instead of
     * dark ink, while a neighbouring signatory's hard 0/255-alpha image renders fine; same code
     * path, different result, because the bug is in how *partial* alpha gets interpreted. Doing the
     * alpha compositing ourselves with {@link Graphics2D}, which implements real Porter-Duff
     * source-over, sidesteps that path entirely: the image OpenPDF receives has no alpha channel
     * left for it to misread.
     *
     * <p>Falls back to the original data URI — the previous (buggy-for-soft-alpha, but at least not
     * crashing) behaviour — for anything this can't decode, such as an SVG upload; ImageIO has no
     * SVG reader, and a missing signature image was already how that failed before this existed.
     */
    /**
     * Signature image prepared for Flying Saucer: flattened onto white, trimmed of excess blank
     * scanner margin, and given explicit display dimensions in millimetres.
     *
     * <p>Flying Saucer (CSS 2.1) ignores {@code max-width} and {@code max-height} on {@code <img>}
     * elements and renders them at their intrinsic 96-DPI pixel size instead. Inside a fixed-height
     * {@code overflow: hidden} slot, a normal 320x176 scan rendered at 85x47mm: the ink fell below
     * the 11mm clip box (leaving blank white space) and the oversized opaque image painted straight
     * over the horizontal rule. Computing explicit {@code width} and {@code height} in {@code mm}
     * scales every signature cleanly into its column above the line.
     */
    record PreparedSignature(String dataUri, Double widthMm, Double heightMm) {
    }

    static PreparedSignature prepareSignature(String dataUri, double maxWidthMm, double maxHeightMm) {
        int comma = dataUri.indexOf(',');
        if (!dataUri.startsWith("data:") || comma < 0) {
            return new PreparedSignature(dataUri, null, null);
        }
        try {
            byte[] decoded = java.util.Base64.getDecoder().decode(dataUri.substring(comma + 1));
            java.awt.image.BufferedImage source = javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(decoded));
            if (source == null || source.getWidth() <= 0 || source.getHeight() <= 0) {
                return new PreparedSignature(dataUri, null, null);
            }
            java.awt.image.BufferedImage flattened = flattenToWhite(source);
            java.awt.image.BufferedImage trimmed = trimWhiteMargin(flattened);
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            javax.imageio.ImageIO.write(trimmed, "png", out);
            String flattenedUri = "data:image/png;base64,"
                    + java.util.Base64.getEncoder().encodeToString(out.toByteArray());

            double scale = Math.min(maxWidthMm / trimmed.getWidth(), maxHeightMm / trimmed.getHeight());
            return new PreparedSignature(flattenedUri, trimmed.getWidth() * scale, trimmed.getHeight() * scale);
        } catch (Exception e) {
            return new PreparedSignature(dataUri, null, null);
        }
    }

    static String opaqueOnWhite(String dataUri) {
        int comma = dataUri.indexOf(',');
        if (!dataUri.startsWith("data:") || comma < 0) {
            return dataUri;
        }
        try {
            byte[] decoded = java.util.Base64.getDecoder().decode(dataUri.substring(comma + 1));
            java.awt.image.BufferedImage source = javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(decoded));
            if (source == null) {
                return dataUri;
            }
            java.awt.image.BufferedImage flattened = flattenToWhite(source);
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            javax.imageio.ImageIO.write(flattened, "png", out);
            return "data:image/png;base64," + java.util.Base64.getEncoder().encodeToString(out.toByteArray());
        } catch (Exception e) {
            return dataUri;
        }
    }

    private static java.awt.image.BufferedImage flattenToWhite(java.awt.image.BufferedImage source) {
        java.awt.image.BufferedImage flattened = new java.awt.image.BufferedImage(
                source.getWidth(), source.getHeight(), java.awt.image.BufferedImage.TYPE_INT_RGB);
        java.awt.Graphics2D g = flattened.createGraphics();
        g.setColor(java.awt.Color.WHITE);
        g.fillRect(0, 0, source.getWidth(), source.getHeight());
        g.drawImage(source, 0, 0, null);
        g.dispose();
        return flattened;
    }

    /** Crops empty scanner/canvas whitespace around signature ink while keeping a small breathing pad. */
    private static java.awt.image.BufferedImage trimWhiteMargin(java.awt.image.BufferedImage img) {
        int w = img.getWidth();
        int h = img.getHeight();
        int minX = w, minY = h, maxX = -1, maxY = -1;
        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                int rgb = img.getRGB(x, y);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;
                if (r < 235 || g < 235 || b < 235) {
                    if (x < minX) minX = x;
                    if (y < minY) minY = y;
                    if (x > maxX) maxX = x;
                    if (y > maxY) maxY = y;
                }
            }
        }
        if (maxX < minX || maxY < minY) {
            return img;
        }
        int pad = 3;
        int x0 = Math.max(0, minX - pad);
        int y0 = Math.max(0, minY - pad);
        int x1 = Math.min(w - 1, maxX + pad);
        int y1 = Math.min(h - 1, maxY + pad);
        return img.getSubimage(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    }

    // ---------------------------------------------------------------- findings

    record Finding(String testName, String name, String value, String unit, String arrow, boolean critical) {
    }

    /** Mirrors {@code collectAbnormal} in ReportDocument.tsx, including skipping unperformed rows. */
    static List<Finding> collectAbnormal(Detail report) {
        List<Finding> found = new ArrayList<>();
        for (TestBlock test : report.tests()) {
            // Prose is never "out of range" — it has no range. Narrative tests are skipped whole so
            // a legacy row still carrying a stale ABNORMAL flag cannot reprint a paragraph here.
            if (NARRATIVE_LAYOUT.equalsIgnoreCase(test.reportLayout())) continue;
            for (ParameterLine p : test.parameters()) {
                // A parameter that was never run is not a finding — its own banner already says so.
                if (p.value() == null) continue;
                ResultFlag flag = p.flag() == null ? ResultFlag.NONE : p.flag();
                if (!flag.isAbnormal()) continue;
                found.add(new Finding(test.testName(), p.name(), p.value(), p.unit(),
                        arrowFor(flag), flag.isCritical()));
            }
        }
        return found;
    }

    /**
     * One row per panel, criticals first at both levels. Insertion-ordered so everything else keeps
     * report order; mirrors {@code groupAbnormal} in ReportDocument.tsx.
     */
    static Map<String, List<Finding>> groupAbnormal(List<Finding> findings) {
        Map<String, List<Finding>> byTest = new LinkedHashMap<>();
        for (Finding f : findings) {
            byTest.computeIfAbsent(f.testName(), k -> new ArrayList<>()).add(f);
        }
        byTest.values().forEach(list ->
                list.sort(Comparator.comparing(Finding::critical).reversed()));
        Map<String, List<Finding>> ordered = new LinkedHashMap<>();
        byTest.entrySet().stream()
                .filter(e -> e.getValue().stream().anyMatch(Finding::critical))
                .forEach(e -> ordered.put(e.getKey(), e.getValue()));
        byTest.forEach(ordered::putIfAbsent);
        return ordered;
    }

    private static String arrowFor(ResultFlag flag) {
        return switch (flag) {
            case LOW, CRITICAL_LOW -> ARROW_DOWN;
            case HIGH, CRITICAL_HIGH -> ARROW_UP;
            // Out of range with no direction to point in — a qualitative result.
            default -> null;
        };
    }

    private static String labelFor(ResultFlag flag) {
        return switch (flag) {
            case LOW -> "Low";
            case HIGH -> "High";
            case CRITICAL_LOW -> "Critical Low";
            case CRITICAL_HIGH -> "Critical High";
            case ABNORMAL -> "Abnormal";
            default -> "";
        };
    }

    // ---------------------------------------------------------------- helpers

    private static void row(StringBuilder h, String l1, String v1, String l2, String v2) {
        h.append("<tr><td class=\"lbl\">").append(esc(l1)).append("</td><td class=\"val\">")
                .append(esc(v1)).append("</td><td class=\"lbl\">").append(esc(l2))
                .append("</td><td class=\"val\">").append(esc(v2)).append("</td></tr>");
    }

    private static String ageSex(Detail report) {
        String age = report.patientAgeYears() == null ? "—"
                : report.patientAgeYears() == 0 ? "Infant (<1 yr)" : report.patientAgeYears() + " yrs";
        return age + " / " + titleCase(report.patientGender());
    }

    static String dt(Instant instant, ZoneId zone) {
        if (instant == null) return "—";
        // The laboratory's local time, never the reader's: these are facts about when something
        // happened at the bench.
        return DateTimeFormatter.ofPattern("d MMM yyyy, h:mm a").format(instant.atZone(zone));
    }

    /** Turns a wire constant into something a patient can read: FEMALE -> Female. */
    static String titleCase(String raw) {
        if (raw == null || raw.isBlank()) return "—";
        String lower = raw.trim().toLowerCase().replace('_', ' ');
        return Character.toUpperCase(lower.charAt(0)) + lower.substring(1);
    }

    private static String upper(String s) {
        return s == null ? "" : s.toUpperCase();
    }

    private static String orDash(String s) {
        return notBlank(s) ? s : "—";
    }

    private static String nullToEmpty(String s) {
        return s == null ? "" : s;
    }

    private static boolean notBlank(String s) {
        return s != null && !s.isBlank();
    }

    private static String prefix(String label, String value) {
        return notBlank(value) ? label + esc(value) : null;
    }

    /** Joins the non-blank parts; parts are already escaped or are literal markup entities. */
    private static String joinNonBlank(String sep, String... parts) {
        StringBuilder sb = new StringBuilder();
        for (String p : parts) {
            if (p == null || p.isBlank()) continue;
            if (sb.length() > 0) sb.append(sep);
            sb.append(p.startsWith("Tel: ") || p.contains("&") ? p : esc(p));
        }
        return sb.toString();
    }

    /**
     * XML-escapes text for the XHTML the renderer parses. Flying Saucer parses strictly, so an
     * unescaped ampersand in a lab's name or a patient's comment is not a cosmetic problem — it
     * fails the whole document.
     */
    static String esc(String s) {
        if (s == null) return "";
        StringBuilder out = new StringBuilder(s.length() + 16);
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '&' -> out.append("&amp;");
                case '<' -> out.append("&lt;");
                case '>' -> out.append("&gt;");
                case '"' -> out.append("&quot;");
                case '\'' -> out.append("&#39;");
                default -> out.append(c);
            }
        }
        return out.toString();
    }

    private static String css() {
        return """
                @page { size: A4; margin: 10mm 12mm; }
                body { font-family: "ReportSans", Helvetica, sans-serif; font-size: 8.5pt; color: #000; }
                .mono { font-family: "ReportMono", Courier, monospace; }
                .b { font-weight: bold; }
                /* The frame carrying the repeating letterhead and footer. Because they are real
                   table rows rather than out-of-flow boxes, the engine reserves their height on
                   every page itself — results cannot run underneath, and no page margin has to be
                   hand-tuned to match their size. */
                /* Deliberately not height:100% to pin the footer to the foot of the final page —
                   tried, and it cost a whole extra blank page. The footer following the content on
                   the last sheet is the better trade. */
                .page-frame { width: 100%; border-collapse: collapse; -fs-table-paginate: paginate; }
                .page-frame > thead > tr > td { padding: 0 0 2mm 0; border: none; }
                .page-frame > tfoot > tr > td { padding: 2mm 0 0 0; border: none; }
                .page-frame > tbody > tr > td { padding: 0; border: none; vertical-align: top; }
                .page-footer { border-top: 0.5pt solid #ccc; padding-top: 1.5mm; }
                .pf-note { font-size: 6.5pt; color: #555; }
                .pf-line { font-size: 6.5pt; color: #777; padding-top: 0.5mm; }
                .pageno:after { content: "Page " counter(page) " of " counter(pages); float: right; }
                .arrow { width: 1.6mm; height: 2.1mm; margin-left: 0.5mm; }
                .brandbar { background-color: #1e3a8a; height: 2mm; margin-bottom: 3mm; }
                /* table-layout:fixed plus an explicit width on both cells, not just .lh-right: with
                   auto layout a long lab name/address was free to demand more than its implicit
                   share, pushing .lh-right (the report title and number) past the page's right edge
                   instead of wrapping. */
                .lh { width: 100%; border-bottom: 1pt solid #1e3a8a; padding-bottom: 2mm; margin-bottom: 2mm;
                      table-layout: fixed; }
                .lh-left { vertical-align: top; width: 58%; overflow: hidden; }
                .lh-right { vertical-align: top; text-align: right; width: 42%; overflow: hidden; }
                .lab-name { font-size: 13pt; font-weight: bold; color: #1e3a8a; }
                .lab-line { font-size: 7.5pt; color: #333; }
                .doctitle { background-color: #1e3a8a; color: #fff; font-weight: bold; font-size: 9pt;
                            padding: 1.5mm 3mm; }
                .docnum { font-size: 7.5pt; color: #444; padding-top: 1mm; }
                .amended { font-size: 7.5pt; font-weight: bold; color: #b91c1c; }
                .banner { border: 0.75pt solid #999; padding: 1.5mm; margin-bottom: 2mm;
                          text-align: center; font-size: 7.5pt; }
                .banner-red { border-color: #b91c1c; background-color: #fef2f2; color: #b91c1c;
                              font-weight: bold; }
                .banner-amber { border-color: #b45309; background-color: #fffbeb; color: #92400e; }
                .pending-note { margin-top: 3mm; padding: 1.8mm 2.5mm; border: 0.5pt solid #cbd5e1;
                                background-color: #f8fafc; font-size: 7.5pt; color: #334155; page-break-inside: avoid; }
                .pending-note-title { font-weight: bold; color: #0f172a; }
                .pending-note-sub { font-size: 6.8pt; color: #64748b; margin-top: 0.5mm; }
                .pt { width: 100%; border: 0.5pt solid #bbb; background-color: #fafafa;
                      margin-bottom: 2mm; }
                .pt-fields { vertical-align: middle; padding: 2mm; }
                .pt-grid { width: 100%; }
                .pt-grid .lbl { font-weight: bold; width: 17%; font-size: 7.5pt; padding: 0.6mm 0; }
                .pt-grid .val { width: 33%; font-size: 7.5pt; padding: 0.6mm 0; }
                .pt-code { width: 34mm; text-align: center; vertical-align: middle;
                           border-left: 0.5pt solid #ccc; padding: 2mm 1mm; }
                .barcode { width: 32mm; height: 9mm; }
                .codetext { font-family: "ReportMono", Courier, monospace; font-size: 6pt; color: #444; }
                .crit { border: 0.75pt solid #b91c1c; background-color: #fef2f2; padding: 1.5mm;
                        margin-bottom: 2mm; page-break-inside: avoid; }
                .crit-head { font-weight: bold; color: #b91c1c; font-size: 8pt; }
                .crit-line { color: #7f1d1d; font-size: 7pt; padding-top: 0.5mm; }
                .crit-none { color: #7f1d1d; font-size: 7pt; font-style: italic; padding-top: 0.5mm; }
                .summary { border: 0.5pt solid #bbb; background-color: #fafafa; padding: 2mm;
                           margin-bottom: 2mm; page-break-inside: avoid; }
                .summary-head { font-weight: bold; font-size: 7pt; color: #555;
                                text-transform: uppercase; padding-bottom: 1mm; }
                .summary-grid { width: 100%; }
                .summary-panel { width: 28mm; font-size: 6.5pt; color: #555; font-weight: bold;
                                 text-transform: uppercase; vertical-align: top; padding: 0.5mm 2mm 0.5mm 0; }
                .summary-items { font-size: 7.5pt; vertical-align: top; padding: 0.5mm 0; }
                .f-crit { color: #b91c1c; font-weight: bold; }
                .f-abn { color: #92400e; }
                .summary-note { font-size: 6pt; font-style: italic; color: #777; padding-top: 1mm; }
                .test { page-break-inside: auto; }
                .test-newpage { page-break-before: always; }
                .test-head { width: 100%; background-color: #eff6ff; border-left: 3pt solid #1e3a8a;
                             margin-top: 3mm; page-break-after: avoid; }
                .test-name { font-weight: bold; font-size: 9pt; color: #1e3a8a; padding: 1.5mm 2mm; }
                .test-dept { text-align: right; font-size: 6.5pt; color: #555; padding: 1.5mm 2mm; }
                .test-meta { font-size: 6.5pt; color: #555; padding: 1mm 1mm 0 1mm;
                             page-break-after: avoid; }
                .res { width: 100%; margin-top: 1.5mm; border-collapse: collapse;
                       -fs-table-paginate: paginate; }
                .res-ident { font-size: 6pt; color: #999; text-transform: uppercase; padding-bottom: 1mm;
                             border: none; }
                .res-head th { background-color: #eff6ff; color: #1e3a8a; font-size: 7pt;
                               text-transform: uppercase; text-align: left; padding: 1.5mm 1mm;
                               border-top: 1pt solid #1e3a8a; border-bottom: 1pt solid #1e3a8a; }
                .res td { padding: 1.2mm 1mm; border-bottom: 0.25pt solid #ddd; }
                .c-name { width: 36%; }
                .c-val { width: 16%; text-align: center; font-family: "ReportMono", Courier, monospace; }
                .c-unit { width: 13%; color: #555; }
                .c-ref { width: 22%; font-family: "ReportMono", Courier, monospace; font-size: 7.5pt;
                         color: #444; }
                .c-flag { width: 13%; text-align: right; }
                th.c-val { text-align: center; }
                th.c-flag { text-align: right; }
                .indent { padding-left: 4mm; }
                .res-group td, .res-group { background-color: #f1f1f1; font-weight: bold; font-size: 7pt;
                                            color: #444; text-transform: uppercase; }
                .r-abn { background-color: #fffbeb; }
                .r-crit { background-color: #fef2f2; }
                .v-norm { font-weight: bold; }
                .v-abn { font-weight: bold; color: #92400e; }
                .v-crit { font-weight: bold; color: #b91c1c; }
                .na { font-style: italic; color: #888; }
                .badge { font-size: 6.5pt; font-weight: bold; padding: 0.4mm 1.2mm; }
                .badge-abn { border: 0.5pt solid #d97706; background-color: #fffbeb; color: #92400e; }
                .badge-crit { border: 0.5pt solid #dc2626; background-color: #fee2e2; color: #991b1b; }
                .res-comment { font-size: 6.5pt; font-style: italic; color: #555; padding-left: 4mm; }
                .narr { width: 100%; border-collapse: collapse; margin-top: 1mm; }
                .narr-label { width: 32mm; vertical-align: top; padding: 1.6mm 3mm 1.6mm 0;
                              font-size: 7pt; font-weight: bold; color: #333;
                              letter-spacing: 0.4pt; border-bottom: 0.2pt solid #eee; }
                .narr-text { vertical-align: top; padding: 1.6mm 0; font-size: 8pt; line-height: 1.45;
                             color: #111; white-space: pre-wrap; border-bottom: 0.2pt solid #eee; }
                .narr-impression { font-weight: bold; }
                .interp { border: 0.5pt solid #bbb; margin-top: 2mm; page-break-inside: avoid; }
                .interp-head { background-color: #f1f1f1; font-weight: bold; font-size: 7pt;
                               color: #1e3a8a; text-transform: uppercase; padding: 1mm 2mm; }
                .interp-line { font-size: 7pt; padding: 0.5mm 2mm; }
                .test-comment { font-size: 7.5pt; font-style: italic; padding-top: 1mm; }
                .test-sign { font-size: 7pt; color: #555; padding-top: 1mm; }
                .eor { text-align: center; font-size: 7pt; color: #888; letter-spacing: 2pt;
                       padding: 4mm 0 2mm 0; text-transform: uppercase; }
                .foot { page-break-inside: avoid; }
                .sigs { width: 100%; margin-bottom: 3mm; table-layout: fixed; }
                .sig { text-align: center; vertical-align: bottom; padding: 0 3mm; overflow: hidden; }
                .sig-rule { border-bottom: 0.5pt solid #555; height: 11mm; max-width: 48mm; width: 100%;
                            margin-left: auto; margin-right: auto; overflow: hidden; }
                .sig-img { display: block; margin-left: auto; margin-right: auto; }
                .sig-name { font-weight: bold; font-size: 7.5pt; padding-top: 0.8mm; }
                .sig-qual { font-size: 6.5pt; color: #444; }
                .sig-reg { font-family: "ReportMono", Courier, monospace; font-size: 6pt; color: #555; }
                .sig-title { font-size: 6.5pt; color: #555; }
                .signed { font-size: 7.5pt; padding-bottom: 1.5mm; }
                .verify { border: 0.5pt solid #ccc; background-color: #fafafa; width: 100%;
                          margin-bottom: 1.5mm; }
                .verify-qr { width: 20mm; padding: 1.5mm; vertical-align: middle; }
                .qr { width: 17mm; height: 17mm; }
                .verify-text { font-size: 7pt; vertical-align: middle; padding: 1.5mm 1.5mm 1.5mm 0; }
                .hash { font-family: "ReportMono", Courier, monospace; font-size: 6pt; color: #777; }
                .labfoot { font-size: 7pt; color: #555; }
                """;
    }
}
