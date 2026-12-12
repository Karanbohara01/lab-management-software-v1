package np.com.lims.report;

import np.com.lims.common.time.AppClock;
import np.com.lims.messaging.gateway.EmailGateway;
import np.com.lims.report.dto.ReportDtos.Detail;
import np.com.lims.report.dto.ReportDtos.LabHeader;
import np.com.lims.report.dto.ReportDtos.ParameterLine;
import np.com.lims.report.dto.ReportDtos.TestBlock;
import np.com.lims.report.entity.ReportStatus;
import np.com.lims.report.pdf.ReportPdfService;
import np.com.lims.result.entity.ResultFlag;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The channel that used to record "Delivered (EMAIL)" while sending nothing at all.
 *
 * <p>Hand-written stub rather than a mocking framework: Mockito cannot instrument this JDK (see
 * the dev-test notes), and a recording stub says more plainly what is being asserted anyway.
 */
class ReportEmailSenderTest {

    private static final Instant WHEN = Instant.parse("2026-12-11T18:15:00Z");

    /** Captures what was handed to the transport, and answers with whatever the test needs. */
    private static final class RecordingGateway implements EmailGateway {
        private final Result answer;
        String to;
        String subject;
        String body;
        List<Attachment> attachments = List.of();
        int sends;

        RecordingGateway(Result answer) {
            this.answer = answer;
        }

        @Override
        public String provider() {
            return "TEST";
        }

        @Override
        public boolean isConfigured() {
            return true;
        }

        @Override
        public Result send(String toEmail, String subject, String textBody, List<Attachment> attachments) {
            this.sends++;
            this.to = toEmail;
            this.subject = subject;
            this.body = textBody;
            this.attachments = attachments;
            return answer;
        }
    }

    private static ReportEmailSender sender(RecordingGateway gateway) {
        return new ReportEmailSender(gateway,
                new ReportPdfService(new AppClock(Clock.fixed(WHEN, ZoneId.of("Asia/Kathmandu"))),
                        "https://lab.example.np", "", ""),
                "https://lab.example.np");
    }

    @Test
    void attachesTheReportAsAPdf() {
        RecordingGateway gateway = new RecordingGateway(EmailGateway.Result.sent());

        EmailGateway.Result result = sender(gateway).send(report(), "dr.sharma@clinic.np", "Himal Diagnostic");

        assertThat(result.isSent()).isTrue();
        assertThat(gateway.to).isEqualTo("dr.sharma@clinic.np");
        assertThat(gateway.attachments).hasSize(1);
        EmailGateway.Attachment attachment = gateway.attachments.get(0);
        assertThat(attachment.fileName()).isEqualTo("RPT-2083-000412.pdf");
        assertThat(attachment.contentType()).isEqualTo("application/pdf");
        assertThat(new String(attachment.content(), 0, 5, StandardCharsets.ISO_8859_1)).isEqualTo("%PDF-");
    }

    @Test
    void namesTheReportAndThePatientSoTheMailIsFilableWithoutOpeningIt() {
        RecordingGateway gateway = new RecordingGateway(EmailGateway.Result.sent());

        sender(gateway).send(report(), "dr.sharma@clinic.np", "Himal Diagnostic");

        assertThat(gateway.subject).contains("Himal Diagnostic")
                .contains("RPT-2083-000412").contains("Sarita Tamang");
        assertThat(gateway.body).contains("P000007").contains("ORD000412")
                .contains("https://lab.example.np/verify/tok")
                .contains("confidential");
    }

    @Test
    void reportsATransportFailureRatherThanSwallowingIt() {
        // The caller must be able to refuse to record a delivery that did not happen.
        RecordingGateway gateway = new RecordingGateway(
                EmailGateway.Result.transportError("EMAIL_NOT_CONFIGURED", "No SMTP host is set."));

        EmailGateway.Result result = sender(gateway).send(report(), "dr.sharma@clinic.np", "Himal");

        assertThat(result.isSent()).isFalse();
        assertThat(result.errorMessage()).isEqualTo("No SMTP host is set.");
        assertThat(gateway.sends).isEqualTo(1);
    }

    @Test
    void recognisesTheChannelTheDeliverDialogSends() {
        assertThat(ReportEmailSender.isEmailChannel("EMAIL")).isTrue();
        assertThat(ReportEmailSender.isEmailChannel(" email ")).isTrue();
        assertThat(ReportEmailSender.isEmailChannel("WHATSAPP_DIRECT")).isFalse();
        assertThat(ReportEmailSender.isEmailChannel(null)).isFalse();
    }

    private static Detail report() {
        List<ParameterLine> parameters = new ArrayList<>();
        parameters.add(new ParameterLine("Haemoglobin", "g/dL", "8.2", ResultFlag.LOW, "12.0 – 15.0", null, null));
        TestBlock cbc = new TestBlock("CBC", "Complete Blood Count", "Haematology", "Automated",
                null, null, null, null, null, null, "WHOLE_BLOOD_EDTA", "ACC-1", WHEN, WHEN, null,
                "S. Gurung", "Dr. R. Pandey", WHEN, parameters);
        return new Detail(
                1L, "RPT-2083-000412", 5L, "ORD000412",
                7L, "Sarita Tamang", "P000007", "FEMALE", 34, "9801234567",
                "Dr. R. Sharma",
                ReportStatus.RELEASED, "FINAL", 1, false,
                "tok", "abc123", "Dr. R. Pandey", "MD Pathology", WHEN,
                WHEN, "labtech", WHEN, "labtech",
                null, null, null, null,
                new LabHeader("Himal Diagnostic", "Lazimpat", "Kathmandu", "01-4411223",
                        "lab@himal.np", "301234567", null, null, null, true),
                List.of(), List.of(), List.of(cbc));
    }
}
