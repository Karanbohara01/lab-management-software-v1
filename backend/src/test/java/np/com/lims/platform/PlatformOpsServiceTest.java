package np.com.lims.platform;

import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import np.com.lims.backup.BackupRunRepository;
import np.com.lims.platform.dto.PlatformOpsDtos.SystemHealthResponse;
import np.com.lims.platform.entity.Organization;
import np.com.lims.platform.entity.OrganizationType;
import np.com.lims.platform.web.PlatformOpsController;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.test.util.ReflectionTestUtils;

import javax.sql.DataSource;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class PlatformOpsServiceTest {

    @Test
    void platformOpsControllerRequiresPlatformManage() {
        PreAuthorize annotation = PlatformOpsController.class.getAnnotation(PreAuthorize.class);
        assertThat(annotation).isNotNull();
        assertThat(annotation.value()).isEqualTo("hasAuthority('PERM_PLATFORM_MANAGE')");
    }

    @Test
    void systemHealthReportsRuntimeDiskOrgTypesAndAnalyzerOnlineCutoff() {
        EntityManager em = mock(EntityManager.class);
        DataSource ds = mock(DataSource.class);
        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles("docker");
        OrganizationRepository orgRepo = mock(OrganizationRepository.class);
        BackupRunRepository backupRepo = mock(BackupRunRepository.class);

        Organization lab = mock(Organization.class);
        when(lab.getId()).thenReturn(7L);
        when(lab.getName()).thenReturn("GM Diagnostic Lab");
        when(lab.getOrganizationType()).thenReturn(OrganizationType.PATHOLOGY_LAB);

        Organization hosp = mock(Organization.class);
        when(hosp.getId()).thenReturn(8L);
        when(hosp.getName()).thenReturn("City Hospital");
        when(hosp.getOrganizationType()).thenReturn(OrganizationType.HOSPITAL);
        when(orgRepo.findAll()).thenReturn(List.of(lab, hosp));
        when(backupRepo.findAll(any(Pageable.class))).thenReturn(new PageImpl<>(List.of()));

        Query versionQ = mock(Query.class);
        when(versionQ.getSingleResult()).thenReturn("8.4.3");
        Query threadsQ = mock(Query.class);
        when(threadsQ.getResultList()).thenReturn(List.<Object[]>of(new Object[]{"Threads_connected", "6"}));
        Query dbSumQ = mock(Query.class);
        when(dbSumQ.getSingleResult()).thenReturn("102.50");
        Query tablesQ = mock(Query.class);
        when(tablesQ.getResultList()).thenReturn(List.<Object[]>of(
                new Object[]{"audit_log", 4500L, "80.00", "9.40", "89.40"}
        ));
        Query analyzerQ = mock(Query.class);
        when(analyzerQ.getResultList()).thenReturn(List.of(
                new Object[]{1L, 7L, "HA360", "Mission HA-360", "HL7", Timestamp.from(Instant.now().minus(2, ChronoUnit.MINUTES))},
                new Object[]{2L, 7L, "BIO1", "Coralyzer Smart", "ASTM", Timestamp.from(Instant.now().minus(45, ChronoUnit.MINUTES))}
        ));
        Query irdQ = mock(Query.class);
        when(irdQ.getSingleResult()).thenReturn(new Object[]{120L, 5L, 2L, 1L, 0L});
        Query auditQ = mock(Query.class);
        when(auditQ.getResultList()).thenReturn(List.of());

        when(em.createNativeQuery(anyString())).thenAnswer(inv -> {
            String sql = inv.getArgument(0, String.class);
            if (sql.contains("SELECT VERSION()")) return versionQ;
            if (sql.contains("Threads_connected")) return threadsQ;
            if (sql.contains("SUM(DATA_LENGTH")) return dbSumQ;
            if (sql.contains("ORDER BY (DATA_LENGTH")) return tablesQ;
            if (sql.contains("FROM lab_analyzer")) return analyzerQ;
            if (sql.contains("FROM ird_submission")) return irdQ;
            return auditQ;
        });

        PlatformOpsService service = new PlatformOpsService(em, ds, env, orgRepo, backupRepo);
        SystemHealthResponse health = service.systemHealth();

        assertThat(health.runtime().activeProfiles()).containsExactly("docker");
        assertThat(health.disks()).isNotEmpty();
        assertThat(health.database().databaseVersion()).isEqualTo("8.4.3");
        assertThat(health.database().activeConnections()).isEqualTo(6);
        assertThat(health.database().largestTables()).hasSize(1);
        assertThat(health.organizationsByType()).containsEntry("PATHOLOGY_LAB", 1L).containsEntry("HOSPITAL", 1L);
        assertThat(health.analyzers()).hasSize(2);
        assertThat(health.analyzers().get(0).online()).isTrue();
        assertThat(health.analyzers().get(1).online()).isFalse();
        assertThat(health.irdHealth().submittedCount()).isEqualTo(120L);
        assertThat(health.irdHealth().failedCount()).isEqualTo(2L);
    }
}
