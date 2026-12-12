package np.com.lims.report;

import np.com.lims.messaging.gateway.EmailGateway;
import np.com.lims.report.dto.ReportDtos.Detail;
import np.com.lims.report.pdf.ReportPdfService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Emails a released report with the PDF attached.
 *
 * <p>Until this existed, {@code EMAIL} was an option in the Deliver dialog that sent nothing:
 * {@code markDelivered} only transmitted for SMS and WhatsApp, so choosing Email wrote
 * {@code delivery_method='EMAIL'} with a recipient address, stamped the report "Delivered", and
 * stopped. Staff had every reason to believe a report had gone to a doctor when nothing had left
 * the server — the system asserting something false about patient care, which is worse than the
 * feature simply being absent.
 */
@Service
public class ReportEmailSender {

    /** The method string the UI sends for this channel. */
    public static final String METHOD = "EMAIL";

    private final EmailGateway gateway;
    private final ReportPdfService pdfService;
    private final String publicBaseUrl;

    public ReportEmailSender(EmailGateway gateway,
                             ReportPdfService pdfService,
                             @Value("${lims.app.public-url:}") String publicBaseUrl) {
        this.gateway = gateway;
        this.pdfService = pdfService;
        this.publicBaseUrl = publicBaseUrl == null ? "" : publicBaseUrl.trim().replaceAll("/+$", "");
    }

    public static boolean isEmailChannel(String method) {
        return METHOD.equalsIgnoreCase(method == null ? null : method.trim());
    }

    /**
     * Renders the report and sends it. Never throws for a transport problem — the caller decides
     * what a failed send means, and must not record a delivery that did not happen.
     */
    public EmailGateway.Result send(Detail report, String toEmail, String labName) {
        byte[] pdf = pdfService.render(report);
        String subject = labName + " — laboratory report " + report.reportNumber()
                + " for " + report.patientName();
        return gateway.send(toEmail, subject, body(report, labName),
                List.of(new EmailGateway.Attachment(pdfService.fileName(report), "application/pdf", pdf)));
    }

    private String body(Detail report, String labName) {
        StringBuilder b = new StringBuilder();
        b.append("Laboratory report ").append(report.reportNumber())
                .append(" for ").append(report.patientName())
                .append(" (MRN ").append(report.patientMrn()).append(") is attached as a PDF.\n\n");
        if (report.referringDoctorName() != null && !report.referringDoctorName().isBlank()) {
            b.append("Referred by: ").append(report.referringDoctorName()).append('\n');
        }
        b.append("Order: ").append(report.orderNumber()).append('\n');
        if (report.verificationToken() != null && !publicBaseUrl.isEmpty()) {
            b.append("\nVerify this report: ")
                    .append(publicBaseUrl).append("/verify/").append(report.verificationToken())
                    .append('\n');
        }
        b.append("\nThis message was sent by ").append(labName)
                .append(". It contains confidential patient information — if it has reached you in "
                        + "error, please delete it and tell us.\n");
        return b.toString();
    }
}
