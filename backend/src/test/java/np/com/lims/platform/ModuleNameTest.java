package np.com.lims.platform;

import np.com.lims.platform.entity.ModuleName;
import np.com.lims.rbac.entity.PermissionName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ModuleNameTest {

    @Test
    void everyPermissionMapsToExactlyOneModule() {
        for (PermissionName p : PermissionName.values()) {
            assertThat(ModuleName.of(p)).as(p.name()).isNotNull();
        }
    }

    @Test
    void mapsClinicalPrefixesToTheirModule() {
        assertThat(ModuleName.of(PermissionName.PHARMACY_DISPENSE)).isEqualTo(ModuleName.PHARMACY);
        assertThat(ModuleName.of(PermissionName.IPD_ADMIT)).isEqualTo(ModuleName.IPD);
    }

    @Test
    void keepsReportAndReportingApart() { // REPORT_* is PATHOLOGY; REPORTING_READ is CORE
        assertThat(ModuleName.of(PermissionName.REPORT_GENERATE)).isEqualTo(ModuleName.PATHOLOGY);
        assertThat(ModuleName.of(PermissionName.REPORTING_READ)).isEqualTo(ModuleName.CORE);
    }

    @Test
    void platformManageIsCore() {
        assertThat(ModuleName.of(PermissionName.PLATFORM_MANAGE)).isEqualTo(ModuleName.CORE);
    }

    @Test
    void optionalExcludesCore() {
        assertThat(ModuleName.optional()).doesNotContain(ModuleName.CORE);
    }
}
