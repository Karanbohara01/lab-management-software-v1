package np.com.lims.settings.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import np.com.lims.settings.entity.LaboratoryProfile;

public final class LaboratoryProfileDtos {

    private LaboratoryProfileDtos() {
    }

    public record UpdateRequest(
            @NotBlank @Size(max = 200) String name,
            @Size(max = 300) String addressLine,
            @Size(max = 120) String city,
            @Size(max = 64) String phone,
            @Email @Size(max = 160) String email,
            @Size(max = 40) String panNumber,
            @Size(max = 60) String accreditationNumber,
            @Size(max = 1000) String reportFooter,
            @Size(max = 2_000_000) String logoDataUri,
            @jakarta.validation.constraints.NotBlank @Size(max = 16) String invoicePrefix,
            @jakarta.validation.constraints.PositiveOrZero java.math.BigDecimal defaultTaxRate,
            @jakarta.validation.constraints.Min(1) Integer inventoryExpiryAlertDays,
            boolean requirePaymentBeforeCollection,
            boolean printReportLetterhead,
            boolean printInvoiceLetterhead
    ) {
    }

    public record Response(
            String name,
            String addressLine,
            String city,
            String phone,
            String email,
            String panNumber,
            String accreditationNumber,
            String reportFooter,
            String logoDataUri,
            /** Always the live-computed current fiscal year (see BikramSambatCalendar.currentFiscalYear) — never stored/edited. */
            String fiscalYear,
            String invoicePrefix,
            java.math.BigDecimal defaultTaxRate,
            int inventoryExpiryAlertDays,
            boolean requirePaymentBeforeCollection,
            boolean printReportLetterhead,
            boolean printInvoiceLetterhead
    ) {
        public static Response from(LaboratoryProfile p) {
            return new Response(p.getName(), p.getAddressLine(), p.getCity(), p.getPhone(), p.getEmail(),
                    p.getPanNumber(), p.getAccreditationNumber(), p.getReportFooter(), p.getLogoDataUri(),
                    np.com.lims.common.calendar.BikramSambatCalendar.currentFiscalYear(java.time.Instant.now()),
                    p.getInvoicePrefix(), p.getDefaultTaxRate(), p.getInventoryExpiryAlertDays(),
                    p.isRequirePaymentBeforeCollection(), p.isPrintReportLetterhead(), p.isPrintInvoiceLetterhead());
        }
    }

    /**
     * What every signed-in role may read about the clinic: the identity shown in the app header and
     * printed on every document (letterhead, receipts, labels). Deliberately excludes settings a
     * receptionist has no business seeing (tax rate, fiscal year, gateway flags) - those stay on the
     * SETTINGS_READ-guarded {@link Response}. Print components must read this, never the full
     * profile, so a pharmacist or technician can print a receipt with the real clinic name and PAN.
     */
    public record Branding(String name, String logoDataUri, String addressLine, String city, String phone,
                           String email, String panNumber, String accreditationNumber, String reportFooter,
                           boolean printReportLetterhead, boolean printInvoiceLetterhead) {
        public static Branding from(LaboratoryProfile p) {
            return new Branding(p.getName(), p.getLogoDataUri(), p.getAddressLine(), p.getCity(), p.getPhone(),
                    p.getEmail(), p.getPanNumber(), p.getAccreditationNumber(), p.getReportFooter(),
                    p.isPrintReportLetterhead(), p.isPrintInvoiceLetterhead());
        }
    }
}
