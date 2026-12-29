package np.com.lims.dermatology;

import np.com.lims.billing.InvoiceService;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.time.AppClock;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.communication.PatientFollowUpService;
import np.com.lims.communication.dto.CommunicationDtos;
import np.com.lims.communication.entity.FollowUpStatus;
import np.com.lims.dermatology.dto.DermatologyDtos.*;
import np.com.lims.dermatology.entity.DermProcedureCatalog;
import np.com.lims.dermatology.entity.DermProcedureSession;
import np.com.lims.dermatology.entity.DermVisit;
import np.com.lims.dermatology.repository.DermClinicalPhotoRepository;
import np.com.lims.dermatology.repository.DermPrescriptionLinkRepository;
import np.com.lims.dermatology.repository.DermProcedureCatalogRepository;
import np.com.lims.dermatology.repository.DermProcedureSessionRepository;
import np.com.lims.dermatology.repository.DermVisitRepository;
import np.com.lims.dermatology.service.DermatologyService;
import np.com.lims.dermatology.storage.DermPhotoRecordStore;
import np.com.lims.dermatology.storage.DermPhotoStorageProperties;
import np.com.lims.dermatology.storage.DermPhotoStorageService;
import np.com.lims.doctor.DoctorRepository;
import np.com.lims.encounter.entity.Encounter;
import np.com.lims.encounter.entity.EncounterType;
import np.com.lims.encounter.service.EncounterService;
import np.com.lims.inventory.InventoryItemService;
import np.com.lims.inventory.dto.InventoryDtos;
import np.com.lims.order.entity.DiscountType;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Gender;
import np.com.lims.patient.entity.Patient;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Proxy;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

class DermatologyServiceTest {

    private List<DermProcedureCatalog> savedCatalog;
    private List<CommunicationDtos.FollowUpRequest> scheduledFollowUps;
    private List<String> deductedStocks;
    private AtomicInteger maxPkgIndex;
    private DermVisit visitStub;
    private DermVisit walkInVisitStub;
    private DermProcedureSession sessionStub;
    private DermatologyService service;

    @SuppressWarnings("unchecked")
    private static <T> T repoProxy(Class<T> iface, java.lang.reflect.InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(iface.getClassLoader(), new Class<?>[]{iface}, handler);
    }

    @BeforeEach
    void setUp() {
        TenantContext.set(1L);
        savedCatalog = new ArrayList<>();
        scheduledFollowUps = new ArrayList<>();
        deductedStocks = new ArrayList<>();
        maxPkgIndex = new AtomicInteger(0);

        DermProcedureCatalog lhrCatalog = new DermProcedureCatalog();
        lhrCatalog.setCode("LHR-FULL");
        lhrCatalog.setName("Diode Laser Hair Removal");
        lhrCatalog.setCategory("LASER");
        lhrCatalog.setDefaultSessions(6);
        lhrCatalog.setUnitPrice(new BigDecimal("4500.00"));
        lhrCatalog.setPackagePrice(new BigDecimal("22000.00"));
        lhrCatalog.setDeviceName("Diode 808");
        lhrCatalog.setWavelengthNm("808 nm");
        ReflectionTestUtils.setField(lhrCatalog, "id", 5L);
        ReflectionTestUtils.setField(lhrCatalog, "organizationId", 1L);

        Patient patient = Patient.register("MRN-1001", "Sita Rai", Gender.FEMALE);
        ReflectionTestUtils.setField(patient, "id", 10L);
        ReflectionTestUtils.setField(patient, "organizationId", 1L);

        sessionStub = new DermProcedureSession();
        sessionStub.setSessionNumber("PROC-20261205-001-ABCD");
        sessionStub.setPatientId(10L);
        sessionStub.setPatientName("Sita Rai");
        sessionStub.setPatientMrn("MRN-1001");
        sessionStub.setProcedureName("Diode Laser Hair Removal");
        sessionStub.setCategory("LASER");
        sessionStub.setFeeAmount(new BigDecimal("4500.00"));
        sessionStub.setPackageCode("PKG-20261205-ABCD");
        sessionStub.setSessionIndex(1);
        sessionStub.setTotalSessions(2);
        ReflectionTestUtils.setField(sessionStub, "id", 99L);
        ReflectionTestUtils.setField(sessionStub, "organizationId", 1L);

        visitStub = new DermVisit();
        visitStub.setVisitNumber("DERM-20261205-001-WXYZ");
        visitStub.setVisitDate(LocalDate.of(2026, 12, 5));
        visitStub.setPatientId(10L);
        visitStub.setPatientName("Sita Rai");
        visitStub.setPatientMrn("MRN-1001");
        visitStub.setDoctorName("Dr. Sunita Gurung");
        visitStub.setConsultationFee(new BigDecimal("1000.00"));
        visitStub.setPaidAmount(new BigDecimal("1000.00"));
        visitStub.setPaymentStatus("PAID");
        visitStub.setPaymentMethod("CASH");
        ReflectionTestUtils.setField(visitStub, "id", 77L);
        ReflectionTestUtils.setField(visitStub, "organizationId", 1L);

        walkInVisitStub = new DermVisit();
        walkInVisitStub.setVisitNumber("DERM-20261205-002-WALK");
        walkInVisitStub.setVisitDate(LocalDate.of(2026, 12, 5));
        walkInVisitStub.setPatientId(null);
        walkInVisitStub.setPatientName("Walk-In Patient");
        walkInVisitStub.setDoctorName("Dr. Sunita Gurung");
        walkInVisitStub.setConsultationFee(new BigDecimal("800.00"));
        ReflectionTestUtils.setField(walkInVisitStub, "id", 78L);
        ReflectionTestUtils.setField(walkInVisitStub, "organizationId", 1L);

        DermProcedureCatalogRepository catalogRepo = repoProxy(DermProcedureCatalogRepository.class, (proxy, method, args) ->
                switch (method.getName()) {
                    case "findById" -> Optional.of(lhrCatalog);
                    case "existsByCodeIgnoreCase" -> "LHR-FULL".equalsIgnoreCase(String.valueOf(args[0]));
                    case "save" -> {
                        DermProcedureCatalog c = (DermProcedureCatalog) args[0];
                        savedCatalog.add(c);
                        yield c;
                    }
                    case "findFiltered" -> savedCatalog;
                    default -> null;
                });

        DermVisitRepository visitRepo = repoProxy(DermVisitRepository.class, (proxy, method, args) ->
                switch (method.getName()) {
                    case "countByVisitDate" -> 2L;
                    case "findById" -> {
                        Long idArg = (Long) args[0];
                        if (Long.valueOf(77L).equals(idArg)) yield Optional.of(visitStub);
                        if (Long.valueOf(78L).equals(idArg)) yield Optional.of(walkInVisitStub);
                        yield Optional.empty();
                    }
                    case "save" -> args[0];
                    default -> null;
                });

        DermProcedureSessionRepository sessionRepo = repoProxy(DermProcedureSessionRepository.class, (proxy, method, args) ->
                switch (method.getName()) {
                    case "countByScheduledDate" -> 0L;
                    case "findById" -> Optional.of(sessionStub);
                    case "findMaxSessionIndexByPackageCode" -> maxPkgIndex.get();
                    case "save" -> args[0];
                    default -> null;
                });

        PatientRepository patientRepo = repoProxy(PatientRepository.class, (proxy, method, args) ->
                "findById".equals(method.getName()) ? Optional.of(patient) : null);

        AtomicInteger invoiceSeq = new AtomicInteger(500);
        InvoiceService invoiceServiceStub = new InvoiceService(null, null, null, null, null, null, null, null, null, null, null) {
            @Override
            public Invoice createAndIssueDepartmentInvoice(Patient p, String sourceModule, String sourceReference,
                                                           List<Invoice.LineInput> lines, DiscountType discountType,
                                                           BigDecimal discountValue, BigDecimal taxRate,
                                                           String buyerPan, String notes,
                                                           BigDecimal alreadyPaidAmount, PaymentMethod paymentMethod,
                                                           Long encounterId) {
                int seq = invoiceSeq.incrementAndGet();
                Invoice inv = Invoice.openForDepartment(p, "2082/83", sourceModule, sourceReference, lines);
                inv.setEncounterId(encounterId);
                BigDecimal sub = lines.stream().map(l -> l.unitPrice().multiply(BigDecimal.valueOf(l.quantity()))
                        .subtract(l.lineDiscount() == null ? BigDecimal.ZERO : l.lineDiscount()))
                        .reduce(BigDecimal.ZERO, BigDecimal::add);
                inv.applyPricing(DiscountType.NONE, BigDecimal.ZERO, BigDecimal.ZERO, sub, BigDecimal.ZERO, sub, BigDecimal.ZERO, sub);
                inv.issue("tester", "INV-2082/83-000" + seq, "2082/83");
                ReflectionTestUtils.setField(inv, "id", (long) seq);
                return inv;
            }
        };

        PatientFollowUpService followUpStub = new PatientFollowUpService(null, null, null) {
            @Override
            public CommunicationDtos.FollowUpResponse create(CommunicationDtos.FollowUpRequest request) {
                scheduledFollowUps.add(request);
                return new CommunicationDtos.FollowUpResponse(
                        1L, request.patientId(), "Sita Rai", request.dueDate(), request.reason(),
                        FollowUpStatus.PENDING, null, java.time.Instant.now());
            }
        };

        InventoryItemService inventoryStub = new InventoryItemService(null, null, null, null, null, null, null) {
            @Override
            public InventoryDtos.ItemDetail issueStock(Long itemId, InventoryDtos.IssueStockRequest request) {
                deductedStocks.add(itemId + ":" + request.quantity() + ":" + request.reference());
                return null;
            }
        };


        // Deterministic per-tenant numbering, standing in for the sequence table: every pattern
        // gets the next counter value, so visit/session/package numbers are predictable.
        AtomicInteger sequenceCounter = new AtomicInteger();
        SequenceService sequenceStub = new SequenceService(null) {
            @Override
            public String nextOrCreateFormatted(String sequenceName, String pattern) {
                return String.format(pattern, sequenceCounter.incrementAndGet());
            }
        };
        AuditService auditStub = new AuditService(null, null) {
            @Override
            public void record(String module, String action, String entityType, Object entityId,
                               String summary, Object before, Object after) {
                // audit rows are not under test here
            }
        };

        AtomicInteger encounterSeq = new AtomicInteger(900);
        EncounterService encounterStub = new EncounterService(null, null) {
            @Override
            public Encounter openUnchecked(EncounterType type, Long patientId, java.time.Instant startedAt,
                                           Long attendingDoctorId, Long departmentId, Long branchId) {
                int id = encounterSeq.incrementAndGet();
                Encounter e = Encounter.open("EDRM-2026-" + id, type, patientId, startedAt, attendingDoctorId, departmentId, branchId);
                ReflectionTestUtils.setField(e, "id", (long) id);
                return e;
            }

            @Override
            public void closeIfPresent(Long encounterId, java.time.Instant endedAt) {
            }

            @Override
            public void cancelIfPresent(Long encounterId) {
            }
        };

        service = new DermatologyService(
                catalogRepo,
                visitRepo,
                sessionRepo,
                repoProxy(DermClinicalPhotoRepository.class, (p, m, a) -> null),
                repoProxy(DermPrescriptionLinkRepository.class, (p, m, a) -> null),
                patientRepo,
                repoProxy(DoctorRepository.class, (p, m, a) -> null),
                null,
                null,
                invoiceServiceStub,
                new DermPhotoStorageService(new DermPhotoStorageProperties()),
                new DermPhotoRecordStore(null),
                followUpStub,
                inventoryStub,
                encounterStub,
                sequenceStub,
                auditStub,
                new AppClock("Asia/Kathmandu")
        );
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void createVisit_generatesCollisionSafeNumberAndPaymentStatus() {
        CreateVisitRequest req = new CreateVisitRequest(
                null, "Aarav Shrestha", null, "9841000000", "29Y / MALE",
                null, "Dr. Sunita Gurung", "CONSULTATION", "TYPE_IV", "Melasma",
                new BigDecimal("800.00"), true, "CASH"
        );

        VisitResponse res = service.createVisit(req);
        // Numbers are sequence-backed per calendar year now (DERM-<yyyy>-NNNNN), not date-stamped with a random tag.
        assertTrue(res.visitNumber().matches("DERM-\\d{4}-\\d{5}"), res.visitNumber());
        assertEquals("PAID", res.paymentStatus());
        assertEquals(new BigDecimal("800.00"), res.paidAmount());
        assertEquals("TYPE_IV", res.fitzpatrickType());
    }

    @Test
    void createSessionWithPackage_assignsPackageCodeAndPackagePrice() {
        CreateSessionRequest req = new CreateSessionRequest(
                null, 10L, 5L, null, null, LocalDate.of(2026, 12, 5),
                "Dr. Bista", "Full Face", null, null, 6, null, BigDecimal.ZERO, true, "CASH", true, null
        );

        SessionResponse res = service.createSession(req);
        assertNotNull(res.packageCode());
        assertTrue(res.packageCode().matches("PKG-\\d{4}-\\d{5}"), res.packageCode());
        assertEquals(1, res.sessionIndex());
        assertEquals(6, res.totalSessions());
        assertEquals(new BigDecimal("22000.00"), res.feeAmount());
        assertEquals("PAID", res.paymentStatus());
    }

    @Test
    void bookNextPackageSession_incrementsIndexAndRejectsWhenComplete() {
        maxPkgIndex.set(1);
        SessionResponse next = service.bookNextPackageSession(
                99L, new BookNextPackageSessionRequest(LocalDate.of(2026, 12, 26), "Full Face", "Dr. Bista"));
        assertEquals(2, next.sessionIndex());
        assertEquals(2, next.totalSessions());
        assertEquals("PACKAGE", next.paymentMethod());
        assertEquals("PAID", next.paymentStatus());
        assertEquals(BigDecimal.ZERO, next.feeAmount());

        maxPkgIndex.set(2);
        assertThrows(ApiException.class, () -> service.bookNextPackageSession(99L, null));
    }

    @Test
    void seedStarterProtocols_skipsExistingAndInsertsMissing() {
        List<CatalogResponse> result = service.seedStarterProtocols();
        assertEquals(7, savedCatalog.size());
        assertEquals(7, result.size());
    }

    @Test
    void issueVisitInvoice_createsAndLinksIrdInvoice_andRejectsWalkInOrDuplicate() {
        assertThrows(ApiException.class, () -> service.issueVisitInvoice(78L, null));

        VisitResponse res = service.issueVisitInvoice(77L, new IssueDermInvoiceRequest(null, "600123456", "Consult bill"));
        assertNotNull(res.invoiceId());
        assertEquals("INV-2082/83-000501", res.invoiceNumber());

        assertThrows(ApiException.class, () -> service.issueVisitInvoice(77L, null));
    }

    @Test
    void issueSessionInvoice_createsAndLinksIrdInvoice() {
        SessionResponse res = service.issueSessionInvoice(99L, null);
        assertNotNull(res.invoiceId());
        assertEquals("INV-2082/83-000501", res.invoiceNumber());

        assertThrows(ApiException.class, () -> service.issueSessionInvoice(99L, null));
    }

    @Test
    void signConsent_storesPngSignatureAndAdvancesStatus() {
        assertThrows(ApiException.class, () -> service.signConsent(99L, new SignConsentRequest("not-a-png", "Sita")));

        SessionResponse signed = service.signConsent(99L, new SignConsentRequest("data:image/png;base64,iVBORw0KGgo=", "Sita Rai"));
        assertTrue(signed.consentSigned());
        assertEquals("Sita Rai", signed.consentSignedBy());
        assertNotNull(signed.consentSignedAt());
        assertEquals("CONSENT_SIGNED", signed.status());
    }

    @Test
    void saveEmr_withFutureFollowUpDate_schedulesAutoSmsReminder() {
        LocalDate followUp = LocalDate.now().plusDays(14);
        service.saveEmr(77L, new UpdateEmrRequest(
                "TYPE_IV", "COMBINATION", null, null, null, null, null,
                "Melasma", null, null, null, followUp, "COMPLETED"));
        assertEquals(1, scheduledFollowUps.size());
        assertEquals(10L, scheduledFollowUps.get(0).patientId());
        assertEquals(followUp, scheduledFollowUps.get(0).dueDate());
        assertTrue(scheduledFollowUps.get(0).reason().contains("Melasma"));
    }

    @Test
    void updateSession_completeDeductsConsumableOnce_andPersistsInjectionMapAndSafetyChecklist() {
        String mapJson = "[{\"id\":\"1\",\"x\":50,\"y\":40,\"zone\":\"Glabella\",\"units\":\"12U\"}]";
        String safetyJson = "{\"noIsotretinoin\":true,\"notPregnant\":true,\"eyeShields\":true,\"noInfection\":true}";
        SessionResponse completed = service.updateSession(99L, new UpdateSessionRequest(
                "COMPLETED", "Upper Face", "30G Syringe", null, null, null, null, null, null,
                true, true, "Dr. Bista", "No rubbing for 4h", null,
                42L, new BigDecimal("1.00"), mapJson, safetyJson
        ));

        assertTrue(completed.consumableDeducted());
        assertEquals(mapJson, completed.injectionMapJson());
        assertEquals(safetyJson, completed.safetyChecklistJson());
        assertEquals(1, deductedStocks.size());
        assertEquals("42:1.00:PROC-20261205-001-ABCD", deductedStocks.get(0));

        // Second save must not double-deduct
        service.updateSession(99L, new UpdateSessionRequest(
                "COMPLETED", "Upper Face", "30G Syringe", null, null, null, null, null, null,
                true, true, "Dr. Bista", "Updated notes", null,
                42L, new BigDecimal("1.00"), mapJson, safetyJson
        ));
        assertEquals(1, deductedStocks.size());
    }
}
