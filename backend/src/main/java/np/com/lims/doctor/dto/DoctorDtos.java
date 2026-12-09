package np.com.lims.doctor.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import np.com.lims.doctor.entity.Doctor;

import java.math.BigDecimal;

public final class DoctorDtos {

    private DoctorDtos() {
    }

    public record UpsertRequest(
            @NotBlank @Size(max = 160) String fullName,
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
            Boolean excludeReferralTests
    ) {
        public UpsertRequest(String fullName, String specialization, String qualification, String nmcNumber,
                             String phone, String email, String affiliatedOrganization, BigDecimal commissionRate) {
            this(fullName, specialization, qualification, nmcNumber, phone, email, affiliatedOrganization,
                    commissionRate, null, null, null, null, null);
        }
    }

    public record Response(
            Long id,
            String fullName,
            String specialization,
            String qualification,
            String nmcNumber,
            String panNumber,
            String phone,
            String email,
            String affiliatedOrganization,
            BigDecimal commissionRate,
            BigDecimal tdsRate,
            String bankName,
            String bankAccountNumber,
            boolean excludeReferralTests,
            boolean active
    ) {
        public static Response from(Doctor d) {
            return new Response(
                    d.getId(), d.getFullName(), d.getSpecialization(), d.getQualification(),
                    d.getNmcNumber(), d.getPanNumber(), d.getPhone(), d.getEmail(), d.getAffiliatedOrganization(),
                    d.getCommissionRate(), d.getTdsRate(), d.getBankName(), d.getBankAccountNumber(),
                    d.isExcludeReferralTests(), d.isActive());
        }
    }
}
