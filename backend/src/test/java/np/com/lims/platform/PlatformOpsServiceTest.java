package np.com.lims.platform;

import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import np.com.lims.auth.RefreshTokenDenylist;
import np.com.lims.backup.BackupRunRepository;
import np.com.lims.common.audit.AuditService;
import np.com.lims.platform.dto.PlatformOpsDtos.RevenueIntelligenceResponse;
import np.com.lims.platform.dto.PlatformOpsDtos.SupportSessionResponse;
import np.com.lims.platform.dto.PlatformOpsDtos.SystemHealthResponse;
import np.com.lims.platform.entity.Organization;
import np.com.lims.platform.entity.OrganizationStatus;
import np.com.lims.platform.entity.OrganizationType;
import np.com.lims.platform.entity.Subscription;
import np.com.lims.platform.entity.SubscriptionPlan;
import np.com.lims.platform.entity.SubscriptionStatus;
import np.com.lims.platform.web.PlatformOpsController;
import np.com.lims.security.JwtProperties;
import np.com.lims.security.JwtService;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.access.prepost.PreAuthorize;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class PlatformOpsServiceTest {

    private static JwtService realJwtService() {
        return new JwtService(new JwtProperties(
                "0123456789abcdef0123456789abcdef0123456789abcdef",
                Duration.ofMinutes(30),
                Duration.ofDays(7),
                "lims-test"));
    }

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
        SubscriptionRepository subRepo = mock(SubscriptionRepository.class);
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
        when(analyzerQ.getResultList()).thenReturn(List.<Object[]>of(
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

        PlatformOpsService service = new PlatformOpsService(
                em, ds, env, orgRepo, subRepo, backupRepo,
                mock(RefreshTokenDenylist.class), realJwtService(), mock(AuditService.class));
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

    @Test
    void revenueIntelligenceComputesArrArpuConversionAndOverdueAging() {
        EntityManager em = mock(EntityManager.class);
        OrganizationRepository orgRepo = mock(OrganizationRepository.class);
        SubscriptionRepository subRepo = mock(SubscriptionRepository.class);

        Organization lab = mock(Organization.class);
        when(lab.getId()).thenReturn(1L);
        when(lab.getStatus()).thenReturn(OrganizationStatus.ACTIVE);
        when(lab.getOrganizationType()).thenReturn(OrganizationType.PATHOLOGY_LAB);

        Organization trialClinic = mock(Organization.class);
        when(trialClinic.getId()).thenReturn(2L);
        when(trialClinic.getStatus()).thenReturn(OrganizationStatus.TRIAL);
        when(trialClinic.getOrganizationType()).thenReturn(OrganizationType.HOSPITAL);

        when(orgRepo.findAll()).thenReturn(List.of(lab, trialClinic));

        SubscriptionPlan proPlan = mock(SubscriptionPlan.class);
        when(proPlan.getPriceMonthly()).thenReturn(new BigDecimal("10000.00"));
        Subscription activeSub = mock(Subscription.class);
        when(activeSub.getStatus()).thenReturn(SubscriptionStatus.ACTIVE);
        when(activeSub.getPlan()).thenReturn(proPlan);
        when(subRepo.findFirstByOrganizationIdOrderByStartedAtDesc(1L)).thenReturn(Optional.of(activeSub));
        when(subRepo.findFirstByOrganizationIdOrderByStartedAtDesc(2L)).thenReturn(Optional.empty());

        Query overdueQ = mock(Query.class);
        when(overdueQ.setParameter(eq("now"), any())).thenReturn(overdueQ);
        when(overdueQ.getResultList()).thenReturn(List.<Object[]>of(
                new Object[]{new BigDecimal("5000.00"), Timestamp.from(Instant.now().minus(10, ChronoUnit.DAYS))},
                new Object[]{new BigDecimal("8000.00"), Timestamp.from(Instant.now().minus(45, ChronoUnit.DAYS))}
        ));
        when(em.createNativeQuery(anyString())).thenReturn(overdueQ);

        PlatformOpsService service = new PlatformOpsService(
                em, mock(DataSource.class), new MockEnvironment(), orgRepo, subRepo,
                mock(BackupRunRepository.class), mock(RefreshTokenDenylist.class), realJwtService(), mock(AuditService.class));

        RevenueIntelligenceResponse rev = service.revenueIntelligence();
        assertThat(rev.mrr()).isEqualByComparingTo("10000.00");
        assertThat(rev.arr()).isEqualByComparingTo("120000.00");
        assertThat(rev.arpu()).isEqualByComparingTo("10000.00");
        assertThat(rev.trialToPaidRatePercent()).isEqualTo(50);
        assertThat(rev.overdueAging().overdueInvoiceCount()).isEqualTo(2);
        assertThat(rev.overdueAging().bucket0To30()).isEqualByComparingTo("5000.00");
        assertThat(rev.overdueAging().bucket31To60()).isEqualByComparingTo("8000.00");
    }

    @Test
    void supportSessionIssuesReadOnlyJwtAndRecordsAudit() {
        EntityManager em = mock(EntityManager.class);
        OrganizationRepository orgRepo = mock(OrganizationRepository.class);
        AuditService audit = mock(AuditService.class);
        JwtService jwtService = realJwtService();

        Organization org = mock(Organization.class);
        when(org.getId()).thenReturn(7L);
        when(org.getName()).thenReturn("GM Diagnostic Lab");
        when(orgRepo.findById(7L)).thenReturn(Optional.of(org));

        Query userQ = mock(Query.class);
        when(userQ.setParameter("oid", 7L)).thenReturn(userQ);
        when(userQ.getResultList()).thenReturn(List.<Object[]>of(new Object[]{99L, "gm_admin", 0}));
        when(em.createNativeQuery(anyString())).thenReturn(userQ);

        PlatformOpsService service = new PlatformOpsService(
                em, mock(DataSource.class), new MockEnvironment(), orgRepo, mock(SubscriptionRepository.class),
                mock(BackupRunRepository.class), mock(RefreshTokenDenylist.class), jwtService, audit);

        SupportSessionResponse res = service.startReadOnlySupportSession(7L, "Investigating Urine R/M ticket #42");

        assertThat(res.readOnly()).isTrue();
        assertThat(res.actingAsUserId()).isEqualTo(99L);
        assertThat(res.actingAsUsername()).isEqualTo("gm_admin");

        JwtService.AccessTokenInfo parsed = jwtService.parseAccess(res.accessToken());
        assertThat(parsed.subject()).isEqualTo("99");
        assertThat(parsed.readOnly()).isTrue();
        verify(audit).record(eq("PLATFORM"), eq("SUPPORT_SESSION_START"), eq("Organization"), eq(7L), anyString(), any(), any());
    }

    @Test
    void revokeTenantUserSessionsDelegatesToDenylist() {
        EntityManager em = mock(EntityManager.class);
        OrganizationRepository orgRepo = mock(OrganizationRepository.class);
        RefreshTokenDenylist denylist = mock(RefreshTokenDenylist.class);
        AuditService audit = mock(AuditService.class);

        Organization org = mock(Organization.class);
        when(org.getName()).thenReturn("GM Diagnostic Lab");
        when(orgRepo.findById(7L)).thenReturn(Optional.of(org));

        Query userQ = mock(Query.class);
        when(userQ.setParameter("uid", 55L)).thenReturn(userQ);
        when(userQ.setParameter("oid", 7L)).thenReturn(userQ);
        when(userQ.getResultList()).thenReturn(List.<Object[]>of(new Object[]{55L, "compromised_user"}));
        when(em.createNativeQuery(anyString())).thenReturn(userQ);

        PlatformOpsService service = new PlatformOpsService(
                em, mock(DataSource.class), new MockEnvironment(), orgRepo, mock(SubscriptionRepository.class),
                mock(BackupRunRepository.class), denylist, realJwtService(), audit);

        service.revokeTenantUserSessions(7L, 55L);

        verify(denylist).revokeAllForUser(55L);
        verify(audit).record(eq("PLATFORM"), eq("FORCE_REVOKE_SESSIONS"), eq("User"), eq(55L), anyString(), any(), any());
    }
}
