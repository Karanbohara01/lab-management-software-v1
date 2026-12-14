package np.com.lims.report.pdf;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * How a signatory reads on a printed report.
 *
 * <p>Drawn from one lab's three rows for the same pathologist — "Om Prakash Jha" / "23479" copied
 * onto a case, "Dr.Om prakash jha" / "NMC-123" on another, and the correct "NMC-23479" in the
 * signatory master. A report must read the same whichever row it was printed from.
 *
 * <p>Kept in step with {@code frontend/src/lib/signatory.test.ts}: labs print from both the
 * browser view and this PDF, and a difference between them would show up as two versions of the
 * same signed report.
 */
class SignatoryTextTest {

    @Test
    void aBareNameGainsTheTitleAClinicianExpects() {
        assertThat(SignatoryText.name("Om Prakash Jha", null)).isEqualTo("Dr. Om Prakash Jha");
    }

    @Test
    void aTitleIsNeverDoubled() {
        assertThat(SignatoryText.name("Dr. Om Prakash Jha", null)).isEqualTo("Dr. Om Prakash Jha");
        assertThat(SignatoryText.name("Prof. Ramesh Shah", null)).isEqualTo("Prof. Ramesh Shah");
    }

    @Test
    void theMissingSpaceInDrOmIsRepaired() {
        assertThat(SignatoryText.name("Dr.Om prakash jha", null)).isEqualTo("Dr. Om prakash jha");
        assertThat(SignatoryText.name("DR Om Prakash Jha", null)).isEqualTo("Dr. Om Prakash Jha");
    }

    @Test
    void anotherTitleIsLeftAsTyped() {
        assertThat(SignatoryText.name("Assoc. Prof. Sita Rai", null)).isEqualTo("Assoc. Prof. Sita Rai");
    }

    /** A blank stays blank so {@code notBlank} still skips the line rather than printing "Dr.". */
    @Test
    void aBlankNamePrintsNothing() {
        assertThat(SignatoryText.name(null, null)).isEmpty();
        assertThat(SignatoryText.name("   ", null)).isEmpty();
    }

    /** A lab technologist is not a physician, and the report must not say he is. */
    @Test
    void aNonMedicalTitleIsRespected() {
        assertThat(SignatoryText.name("Ramuji Psd Yadav", "Mr")).isEqualTo("Mr. Ramuji Psd Yadav");
        assertThat(SignatoryText.name("Sita Rai", "Mrs.")).isEqualTo("Mrs. Sita Rai");
    }

    @Test
    void aDoctorAndAClinicalRoleBothStillTitleAsDoctor() {
        assertThat(SignatoryText.name("Om Prakash Jha", "Dr")).isEqualTo("Dr. Om Prakash Jha");
        assertThat(SignatoryText.name("Om Prakash Jha", "Consultant Pathologist"))
                .isEqualTo("Dr. Om Prakash Jha");
    }

    /** NHPC numbers a technologist with a single-letter series; A-2370 is not an NMC number. */
    @Test
    void aSingleLetterRegisterSeriesIsLeftAlone() {
        assertThat(SignatoryText.councilRegistration("A-2370")).isEqualTo("A-2370");
        assertThat(SignatoryText.councilRegistration("B 118")).isEqualTo("B 118");
    }

    @Test
    void aBareNumberIsGivenItsRegister() {
        assertThat(SignatoryText.councilRegistration("23479")).isEqualTo("NMC-23479");
    }

    @Test
    void aRegistrationKeepsThePrefixItAlreadyHas() {
        assertThat(SignatoryText.councilRegistration("NMC-23479")).isEqualTo("NMC-23479");
        assertThat(SignatoryText.councilRegistration("NMC 23479")).isEqualTo("NMC 23479");
        assertThat(SignatoryText.councilRegistration("NMC-123")).isEqualTo("NMC-123");
    }

    /** Other councils sign reports too — NHPC for health professionals, NPC for pharmacists. */
    @Test
    void anotherCouncilIsNotRelabelledNmc() {
        assertThat(SignatoryText.councilRegistration("NHPC-4410")).isEqualTo("NHPC-4410");
    }

    /**
     * A field holding "test" or "N/A" is not a registration, and prefixing it would have the
     * report assert one that does not exist. Seen in production on a finalised molecular case.
     */
    @Test
    void aPlaceholderIsNotTurnedIntoARegistration() {
        assertThat(SignatoryText.councilRegistration("test")).isEqualTo("test");
        assertThat(SignatoryText.councilRegistration("N/A")).isEqualTo("N/A");
        assertThat(SignatoryText.councilRegistration("pending")).isEqualTo("pending");
    }

    @Test
    void aBlankRegistrationPrintsNothing() {
        assertThat(SignatoryText.councilRegistration(null)).isEmpty();
        assertThat(SignatoryText.councilRegistration("  ")).isEmpty();
    }

    /** The reported bug: "Dr. Om Prakash Jha / NMC-23479 / DR". */
    @Test
    void aCourtesyTitleTheNameAlreadyCarriesIsDropped() {
        assertThat(SignatoryText.role("Dr", "Consultant Pathologist"))
                .isEqualTo("Consultant Pathologist");
        assertThat(SignatoryText.role("Dr.", "Consultant Pathologist"))
                .isEqualTo("Consultant Pathologist");
    }

    @Test
    void arealDesignationIsKept() {
        assertThat(SignatoryText.role("Consultant Histopathologist", "Consultant Pathologist"))
                .isEqualTo("Consultant Histopathologist");
    }

    /** "Dr" alone is an honorific; "Prof. of Pathology" is a designation that starts with one. */
    @Test
    void aDesignationThatMerelyStartsWithATitleIsKept() {
        assertThat(SignatoryText.role("Prof. of Pathology", "Consultant Pathologist"))
                .isEqualTo("Prof. of Pathology");
    }

    @Test
    void noRecordedTitleFallsBackToTheRole() {
        assertThat(SignatoryText.role(null, "Consultant Pathologist"))
                .isEqualTo("Consultant Pathologist");
        assertThat(SignatoryText.role("  ", "Consultant Pathologist"))
                .isEqualTo("Consultant Pathologist");
    }
}
