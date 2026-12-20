package np.com.lims.platform;

import np.com.lims.platform.entity.ModuleName;
import np.com.lims.platform.entity.OrganizationType;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class OrganizationTypeTest {

    @Test
    void hospitalEnablesEveryOptionalModule() {
        assertThat(OrganizationType.HOSPITAL.presetModules()).isEqualTo(ModuleName.optional());
    }

    @Test
    void pathologyLabExcludesTheSixClinicalHospitalModules() {
        assertThat(OrganizationType.PATHOLOGY_LAB.presetModules())
                .doesNotContain(ModuleName.PHARMACY, ModuleName.RADIOLOGY, ModuleName.OPD,
                        ModuleName.IPD, ModuleName.DENTAL, ModuleName.DERMATOLOGY)
                .contains(ModuleName.PATHOLOGY, ModuleName.BILLING);
    }

    @Test
    void customPresetsNothing() {
        assertThat(OrganizationType.CUSTOM.presetModules()).isEmpty();
    }

    @Test
    void noPresetEverContainsCore() {
        for (OrganizationType t : OrganizationType.values()) {
            assertThat(t.presetModules()).as(t.name()).doesNotContain(ModuleName.CORE);
        }
    }

    @Test
    void polyclinicPresetMatchesSpecTable() {
        assertThat(OrganizationType.POLYCLINIC.presetModules()).containsExactlyInAnyOrder(
                ModuleName.PATHOLOGY, ModuleName.OPD, ModuleName.PHARMACY, ModuleName.BILLING,
                ModuleName.ACCOUNTING, ModuleName.INVENTORY, ModuleName.APPOINTMENTS,
                ModuleName.COMMUNICATION);
    }

    @Test
    void pathologyLabPresetMatchesSpecTableExactly() {
        assertThat(OrganizationType.PATHOLOGY_LAB.presetModules()).containsExactlyInAnyOrder(
                ModuleName.PATHOLOGY, ModuleName.BILLING, ModuleName.ACCOUNTING,
                ModuleName.INVENTORY, ModuleName.COMMISSION, ModuleName.COMMUNICATION,
                ModuleName.APPOINTMENTS, ModuleName.HR);
    }

    @Test
    void selfSignupDefaultIsPathologyLab() {
        assertThat(OrganizationType.SELF_SIGNUP_DEFAULT).isEqualTo(OrganizationType.PATHOLOGY_LAB);
    }

    @Test
    void presetModulesReturnsAnIndependentCopy() {
        // Mutating the returned set must never corrupt the enum constant's own preset.
        OrganizationType.POLYCLINIC.presetModules().clear();
        assertThat(OrganizationType.POLYCLINIC.presetModules()).isNotEmpty();
    }
}
