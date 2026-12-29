package np.com.lims.dermatology;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.time.AppClock;
import np.com.lims.dermatology.dto.DermatologyDtos.*;
import np.com.lims.dermatology.entity.DermHairTransplant;
import np.com.lims.dermatology.entity.DermProcedureSession;
import np.com.lims.dermatology.entity.DermProviderPayout;
import np.com.lims.dermatology.entity.DermVisit;
import np.com.lims.dermatology.repository.DermHairTransplantRepository;
import np.com.lims.dermatology.repository.DermProcedureSessionRepository;
import np.com.lims.dermatology.repository.DermProviderPayoutRepository;
import np.com.lims.dermatology.repository.DermVisitRepository;
import np.com.lims.dermatology.service.DermatologyEnterpriseService;
import np.com.lims.patient.PatientRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DermatologyEnterpriseServiceTest {

    @Mock private DermVisitRepository visitRepository;
    @Mock private DermProcedureSessionRepository sessionRepository;
    @Mock private DermHairTransplantRepository hairTransplantRepository;
    @Mock private DermProviderPayoutRepository payoutRepository;
    @Mock private PatientRepository patientRepository;
    @Mock private SequenceService sequenceService;
    @Mock private AuditService auditService;
    @Mock private AppClock appClock;
    @Mock private AccountingBridgeService accountingBridgeService;

    private DermatologyEnterpriseService service;

    @BeforeEach
    void setUp() {
        TenantContext.set(1L);
        lenient().when(appClock.today()).thenReturn(LocalDate.of(2026, 12, 26));
        lenient().when(appClock.instant()).thenReturn(Instant.parse("2026-12-26T10:00:00Z"));
        service = new DermatologyEnterpriseService(
                visitRepository, sessionRepository, hairTransplantRepository, payoutRepository,
                patientRepository, sequenceService, auditService, appClock, accountingBridgeService);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void createHairTransplant_computesGraftsHairsAndPostsGlOnPayment() {
        when(sequenceService.next("DERM_HT_2026")).thenReturn(1L);
        when(hairTransplantRepository.save(any())).thenAnswer(inv -> {
            DermHairTransplant h = inv.getArgument(0);
            ReflectionTestUtils.setField(h, "id", 101L);
            ReflectionTestUtils.setField(h, "organizationId", 1L);
            return h;
        });

        HairTransplantResponse res = service.createHairTransplant(new HairTransplantRequest(
                null, "Ramesh Thapa", "P00010", "9841000001", null,
                LocalDate.of(2026, 12, 26), "FUE", "Norwood IV",
                "Dr. Namita Giri", "Suman, Rina", "OCCIPITAL_PARIETAL",
                new BigDecimal("0.80"), "LOCAL_TUMESCENT",
                700, 1200, 750, 150, new BigDecimal("3.1"), "[]",
                "09:30", "12:00", "13:00", "16:30", true,
                new BigDecimal("55"), new BigDecimal("150000"), new BigDecimal("50000"),
                "DIGITAL_WALLET",
                "COMPLETED", "Chilled RL holding", "Saline spray"
        ));

        assertEquals("HT-2026-0001", res.caseNumber());
        assertEquals(2800, res.totalGrafts());
        assertEquals(700 + 2400 + 2250 + 600, res.totalHairs());
        assertEquals("PARTIAL", res.paymentStatus());
        assertEquals("DIGITAL_WALLET", res.paymentMethod());
        verify(accountingBridgeService).onDermHairTransplantPaymentCollected(
                eq(101L), eq("HT-2026-0001"), eq("Ramesh Thapa"), contains("2800 grafts"),
                eq(new BigDecimal("50000")), eq("DIGITAL_WALLET"));
    }

    @Test
    void previewAndPayProviderPayout_deductsConsumablesAndTdsAndPostsGl5046() {
        DermProcedureSession s = new DermProcedureSession();
        s.setPerformedBy("Dr. Namita Giri");
        s.setPaidAmount(new BigDecimal("40000.00"));
        s.setStatus("COMPLETED");
        DermProcedureSession otherProvider = new DermProcedureSession();
        otherProvider.setPerformedBy("Dr. Namita Giri Sharma");
        otherProvider.setPaidAmount(new BigDecimal("99000.00"));
        otherProvider.setStatus("COMPLETED");
        when(visitRepository.findByVisitDateBetween(any(), any())).thenReturn(List.of());
        when(sessionRepository.findByScheduledDateBetween(any(), any())).thenReturn(List.of(s, otherProvider));
        when(hairTransplantRepository.findByProcedureDateBetweenOrderByProcedureDateDescIdDesc(any(), any())).thenReturn(List.of());

        DermPayoutPreviewResponse preview = service.previewPayout(
                null, "Dr. Namita Giri", LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 26),
                new BigDecimal("40"), new BigDecimal("10000"), new BigDecimal("15"));
        // Exact name match must NOT pull in "Dr. Namita Giri Sharma"
        assertEquals(1, preview.sessionsCount());
        assertEquals(new BigDecimal("30000.00"), preview.netCommissionableBase());
        assertEquals(new BigDecimal("12000.00"), preview.payoutAmount());
        assertEquals(new BigDecimal("1800.00"), preview.tdsAmount());
        assertEquals(new BigDecimal("10200.00"), preview.netPayableAmount());

        DermProviderPayout stored = new DermProviderPayout();
        ReflectionTestUtils.setField(stored, "id", 77L);
        ReflectionTestUtils.setField(stored, "organizationId", 1L);
        stored.setPayoutNumber("DPO-2026-0001");
        stored.setProviderName("Dr. Namita Giri");
        stored.setPayoutAmount(new BigDecimal("12000.00"));
        stored.setTdsPct(new BigDecimal("15.00"));
        stored.setTdsAmount(new BigDecimal("1800.00"));
        stored.setNetPayableAmount(new BigDecimal("10200.00"));
        stored.setStatus("APPROVED");

        when(payoutRepository.findById(77L)).thenReturn(Optional.of(stored));
        when(accountingBridgeService.onDermProviderPayoutPaid(anyLong(), anyString(), anyString(), any(), any(), anyString(), any()))
                .thenReturn(999L);
        when(payoutRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        DermPayoutResponse settled = service.payPayout(77L, new PayDermPayoutRequest("BANK_TRANSFER"));
        assertEquals("PAID", settled.status());
        assertEquals(999L, settled.journalEntryId());
        assertEquals(new BigDecimal("10200.00"), settled.netPayableAmount());
        verify(accountingBridgeService).onDermProviderPayoutPaid(
                eq(77L), eq("DPO-2026-0001"), eq("Dr. Namita Giri"),
                eq(new BigDecimal("12000.00")), eq(new BigDecimal("1800.00")),
                eq("BANK_TRANSFER"), any());
    }

    @Test
    void getAnalytics_aggregatesVisitsSessionsPackagesAndTransplants() {
        DermVisit v = new DermVisit();
        v.setVisitDate(LocalDate.of(2026, 12, 26));
        v.setDoctorName("Dr. Namita Giri");
        v.setConsultationFee(new BigDecimal("800.00"));
        v.setPaidAmount(new BigDecimal("800.00"));
        v.setStatus("COMPLETED");

        DermProcedureSession s = new DermProcedureSession();
        s.setScheduledDate(LocalDate.of(2026, 12, 26));
        s.setCategory("LASER");
        s.setProcedureName("Diode Laser Hair Removal");
        s.setPerformedBy("Dr. Namita Giri");
        s.setPackageCode("PKG-001");
        s.setTotalSessions(4);
        s.setFeeAmount(new BigDecimal("22000.00"));
        s.setDiscountAmount(BigDecimal.ZERO);
        s.setPaidAmount(new BigDecimal("22000.00"));
        s.setStatus("COMPLETED");

        DermHairTransplant ht = new DermHairTransplant();
        ht.setProcedureDate(LocalDate.of(2026, 12, 26));
        ht.setLeadSurgeon("Dr. Namita Giri");
        ht.setTotalGrafts(3000);
        ht.setPackageFee(new BigDecimal("160000.00"));
        ht.setPaidAmount(new BigDecimal("100000.00"));
        ht.setStatus("COMPLETED");

        when(visitRepository.findByVisitDateBetween(any(), any())).thenReturn(List.of(v));
        when(sessionRepository.findByScheduledDateBetween(any(), any())).thenReturn(List.of(s));
        when(hairTransplantRepository.findByProcedureDateBetweenOrderByProcedureDateDescIdDesc(any(), any())).thenReturn(List.of(ht));

        DermAnalyticsResponse analytics = service.getAnalytics(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 26));
        assertEquals(1, analytics.totalVisits());
        assertEquals(1, analytics.totalSessions());
        assertEquals(new BigDecimal("122800.00"), analytics.totalCollected());
        assertEquals(new BigDecimal("60000.00"), analytics.totalDues());
        assertEquals(3000L, analytics.totalTransplantGrafts());
        assertEquals(25.0, analytics.packageCompletionRatePct());
        assertFalse(analytics.revenueByCategory().isEmpty());
    }
}
