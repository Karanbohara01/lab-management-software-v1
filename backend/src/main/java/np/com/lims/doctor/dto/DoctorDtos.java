package np.com.lims.doctor.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import np.com.lims.doctor.entity.Doctor;
import np.com.lims.doctor.entity.ReferrerType;

import java.math.BigDecimal;

public final class DoctorDtos {

    private DoctorDtos() {
    }

    public record UpsertRequest(
            ReferrerType referrerType,
            @NotBlank @Size(max = 160) String fullName,
            @Size(max = 160) String contactPerson,
            @Size(max = 120) String specialization,
            @Size(max = 160) String qualification,
            @Size(max = 40) String nmcNumber,
            @Size(max = 32) String phone,
            @Email @Size(max = 160) String email,
            @Size(max = 200) String affiliatedOrganization,
            @DecimalMin("0.0") @DecimalMax("100.0") BigDecimal commissionRate,
            @Size(max = 20) String panNumber,
            @DecimalMin("0.0") @DecimalMax("100.0") BigDecimal tdsRate,
            @Size(max = 120) String bankName,
            @Size(max = 64) String bankAccountNumber,
            Boolean excludeReferralTests,
            /**
             * Institutional client this referrer bills through, so the order builder can offer that
             * client's contract rates when they are selected. Null leaves their orders on
             * catalogue pricing. Does not affect commission, which stays with the referrer.
             */
            Long b2bPartnerId,
            @DecimalMin("0.0") BigDecimal consultationFee,
            @DecimalMin("0.0") BigDecimal followUpFee
    ) {
        public UpsertRequest(ReferrerType referrerType, String fullName, String contactPerson,
                             String specialization, String qualification, String nmcNumber,
                             String phone, String email, String affiliatedOrganization, BigDecimal commissionRate,
                             String panNumber, BigDecimal tdsRate, String bankName, String bankAccountNumber,
                             Boolean excludeReferralTests, Long b2bPartnerId) {
            this(referrerType, fullName, contactPerson, specialization, qualification, nmcNumber,
                    phone, email, affiliatedOrganization, commissionRate, panNumber, tdsRate,
                    bankName, bankAccountNumber, excludeReferralTests, b2bPartnerId, null, null);
        }

        public UpsertRequest(String fullName, String specialization, String qualification, String nmcNumber,
                             String phone, String email, String affiliatedOrganization, BigDecimal commissionRate,
                             String panNumber, BigDecimal tdsRate, String bankName, String bankAccountNumber,
                             Boolean excludeReferralTests) {
            this(ReferrerType.DOCTOR, fullName, null, specialization, qualification, nmcNumber,
                    phone, email, affiliatedOrganization, commissionRate, panNumber, tdsRate,
                    bankName, bankAccountNumber, excludeReferralTests, null, null, null);
        }

        public UpsertRequest(String fullName, String specialization, String qualification, String nmcNumber,
                             String phone, String email, String affiliatedOrganization, BigDecimal commissionRate) {
            this(ReferrerType.DOCTOR, fullName, null, specialization, qualification, nmcNumber,
                    phone, email, affiliatedOrganization, commissionRate, null, null, null, null, null, null, null, null);
        }
    }

    public record Response(
            Long id,
            ReferrerType referrerType,
            String fullName,
            String contactPerson,
            String specialization,
            String qualification,
            String nmcNumber,
            String panNumber,
            String phone,
            String email,
            String affiliatedOrganization,
            BigDecimal commissionRate,
            BigDecimal consultationFee,
            BigDecimal followUpFee,
            BigDecimal tdsRate,
            String bankName,
            String bankAccountNumber,
            boolean excludeReferralTests,
            Long b2bPartnerId,
            boolean active
    ) {
        public static Response from(Doctor d) {
            return new Response(
                    d.getId(), d.getReferrerType(), d.getFullName(), d.getContactPerson(),
                    d.getSpecialization(), d.getQualification(),
                    d.getNmcNumber(), d.getPanNumber(), d.getPhone(), d.getEmail(), d.getAffiliatedOrganization(),
                    d.getCommissionRate(), d.getConsultationFee(), d.getFollowUpFee(),
                    d.getTdsRate(), d.getBankName(), d.getBankAccountNumber(),
                    d.isExcludeReferralTests(), d.getB2bPartnerId(), d.isActive());
        }
    }
}
