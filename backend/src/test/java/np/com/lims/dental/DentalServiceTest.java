package np.com.lims.dental;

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
import np.com.lims.dental.dto.DentalDtos.*;
import np.com.lims.dental.entity.DentalProcedureCatalog;
import np.com.lims.dental.entity.DentalTreatmentSession;
import np.com.lims.dental.entity.DentalVisit;
import np.com.lims.dental.repository.DentalPrescriptionLinkRepository;
import np.com.lims.dental.repository.DentalProcedureCatalogRepository;
import np.com.lims.dental.repository.DentalTreatmentSessionRepository;
import np.com.lims.dental.repository.DentalVisitRepository;
import np.com.lims.dental.service.DentalService;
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

class DentalServiceTest {

    private List<DentalProcedureCatalog> savedCatalog;
    private List<CommunicationDtos.FollowUpRequest> scheduledFollowUps;
    private List<String> deductedStocks;
    private AtomicInteger maxPkgIndex;
    private DentalVisit visitStub;
    private DentalVisit walkInVisitStub;
    private DentalTreatmentSession treatmentStub;
    private DentalService service;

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

        DentalProcedureCatalog implantCatalog = new DentalProcedureCatalog();
        implantCatalog.setCode("IMP-TITAN");
        implantCatalog.setName("Titanium Dental Implant");
        implantCatalog.setCategory("IMPLANT");
        implantCatalog.setDefaultSessions(3);
        implantCatalog.setUnitPrice(new BigDecimal("25000.00"));
        implantCatalog.setPackagePrice(new BigDecimal("65000.00"));
        implantCatalog.setToothRequired(true);
        implantCatalog.setConsumableItemId(401L);
        implantCatalog.setConsumableQty(new BigDecimal("1.00"));
        ReflectionTestUtils.setField(implantCatalog, "id", 5L);
        ReflectionTestUtils.setField(implantCatalog, "organizationId", 1L);

        Patient patient = Patient.register("MRN-2001", "Ramesh Thapa", Gender.MALE);
        ReflectionTestUtils.setField(patient, "id", 10L);
        ReflectionTestUtils.setField(patient, "organizationId", 1L);

        treatmentStub = new DentalTreatmentSession();
        treatmentStub.setSessionNumber("DENT-TX-20261205-001-ABCD");
        treatmentStub.setPatientId(10L);
        treatmentStub.setPatientName("Ramesh Thapa");
        treatmentStub.setPatientMrn("MRN-2001");
        treatmentStub.setProcedureName("Titanium Dental Implant");
        treatmentStub.setCategory("IMPLANT");
        treatmentStub.setToothNumbers("36");
        treatmentStub.setFeeAmount(new BigDecimal("25000.00"));
        treatmentStub.setPackageCode("DPKG-20261205-ABCD");
        treatmentStub.setSessionIndex(1);
        treatmentStub.setTotalSessions(2);
        treatmentStub.setConsumableItemId(401L);
        treatmentStub.setConsumableQty(new BigDecimal("1.00"));
        ReflectionTestUtils.setField(treatmentStub, "id", 99L);
        ReflectionTestUtils.setField(treatmentStub, "organizationId", 1L);

        visitStub = new DentalVisit();
        visitStub.setVisitNumber("DENT-20261205-001-WXYZ");
        visitStub.setVisitDate(LocalDate.of(2026, 12, 5));
        visitStub.setPatientId(10L);
        visitStub.setPatientName("Ramesh Thapa");
        visitStub.setPatientMrn("MRN-2001");
        visitStub.setDoctorName("Dr. Bikash Adhikari");
        visitStub.setConsultationFee(new BigDecimal("800.00"));
        visitStub.setPaidAmount(new BigDecimal("800.00"));
        visitStub.setPaymentStatus("PAID");
        visitStub.setPaymentMethod("CASH");
        ReflectionTestUtils.setField(visitStub, "id", 77L);
        ReflectionTestUtils.setField(visitStub, "organizationId", 1L);

        walkInVisitStub = new DentalVisit();
        walkInVisitStub.setVisitNumber("DENT-20261205-002-WALK");
        walkInVisitStub.setVisitDate(LocalDate.of(2026, 12, 5));
        walkInVisitStub.setPatientId(null);
        walkInVisitStub.setPatientName("Walk-In Patient");
        walkInVisitStub.setDoctorName("Dr. Bikash Adhikari");
        walkInVisitStub.setConsultationFee(new BigDecimal("600.00"));
        ReflectionTestUtils.setField(walkInVisitStub, "id", 78L);
        ReflectionTestUtils.setField(walkInVisitStub, "organizationId", 1L);

        DentalProcedureCatalogRepository catalogRepo = repoProxy(DentalProcedureCatalogRepository.class, (proxy, method, args) ->
                switch (method.getName()) {
                    case "findById" -> Optional.of(implantCatalog);
                    case "existsByCodeIgnoreCase" -> "IMP-TITAN".equalsIgnoreCase(String.valueOf(args[0]));
                    case "save" -> {
                        DentalProcedureCatalog c = (DentalProcedureCatalog) args[0];
                        savedCatalog.add(c);
                        yield c;
                    }
                    case "findFiltered" -> savedCatalog;
                    default -> null;
                });

        DentalVisitRepository visitRepo = repoProxy(DentalVisitRepository.class, (proxy, method, args) ->
                switch (method.getName()) {
                    case "countByVisitDate" -> 3L;
                    case "findById" -> {
                        Long idArg = (Long) args[0];
                        if (Long.valueOf(77L).equals(idArg)) yield Optional.of(visitStub);
                        if (Long.valueOf(78L).equals(idArg)) yield Optional.of(walkInVisitStub);
                        yield Optional.empty();
                    }
                    case "findByPatientIdOrderByVisitDateDescIdDesc" -> List.of(visitStub);
                    case "save" -> args[0];
                    default -> null;
                });

        DentalTreatmentSessionRepository sessionRepo = repoProxy(DentalTreatmentSessionRepository.class, (proxy, method, args) ->
                switch (method.getName()) {
                    case "countByScheduledDate" -> 0L;
                    case "findById" -> Optional.of(treatmentStub);
                    case "findMaxSessionIndexByPackageCode" -> maxPkgIndex.get();
                    case "save" -> args[0];
                    default -> null;
                });

        PatientRepository patientRepo = repoProxy(PatientRepository.class, (proxy, method, args) ->
                "findById".equals(method.getName()) ? Optional.of(patient) : null);

        AtomicInteger invoiceSeq = new AtomicInteger(700);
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
                        1L, request.patientId(), "Ramesh Thapa", request.dueDate(), request.reason(),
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
                Encounter e = Encounter.open("EDEN-2026-" + id, type, patientId, startedAt, attendingDoctorId, departmentId, branchId);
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

        service = new DentalService(
                catalogRepo,
                visitRepo,
                sessionRepo,
                repoProxy(DentalPrescriptionLinkRepository.class, (p, m, a) -> null),
                patientRepo,
                repoProxy(DoctorRepository.class, (p, m, a) -> Optional.empty()),
                null,
                null,
                invoiceServiceStub,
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
    void createVisitGeneratesDentalNumberAndCollectsFee() {
        visitStub.setOdontogramJson("{\"36\":{\"status\":\"CROWN\",\"notes\":\"Zirconia\"}}");
        VisitResponse resp = service.createVisit(new CreateVisitRequest(
                10L, null, null, null, null,
                null, "Dr. Bikash Adhikari", "CONSULTATION", "Severe molar pain", "Penicillin allergy",
                new BigDecimal("800.00"), true, "CARD", "Chair 2", "10:30"));

        assertTrue(resp.visitNumber().startsWith("DENT-"));
        assertEquals("Ramesh Thapa", resp.patientName());
        assertEquals("PAID", resp.paymentStatus());
        assertEquals("CARD", resp.paymentMethod());
        assertEquals("Chair 2", resp.chairName());
        assertEquals("10:30", resp.scheduledTime());
        // Sprint 1: Paid registered visit auto-issues department IRD invoice for GL/Revenue sync
        assertNotNull(resp.invoiceId());
        assertTrue(resp.invoiceNumber().startsWith("INV-2082/83-"));
        // Sprint 1: Returning patient carries forward latest odontogram automatically
        assertEquals("{\"36\":{\"status\":\"CROWN\",\"notes\":\"Zirconia\"}}", resp.odontogramJson());
    }

    @Test
    void saveEmrPersistsOdontogramAndSchedulesSmsFollowUp() {
        LocalDate followUp = LocalDate.now().plusDays(14);
        String odontogram = "{\"36\":{\"status\":\"CROWN\",\"notes\":\"PFM Crown\"},\"46\":{\"status\":\"CARIES\"}}";

        VisitResponse resp = service.saveEmr(77L, new UpdateEmrRequest(
                "Lower left molar pain",
                "Controlled hypertension",
                "FAIR",
                "Mild localized gingivitis",
                "CLASS_I",
                "Irreversible pulpitis #36",
                "RCT + Crown #36",
                odontogram,
                "Warm saline rinse",
                followUp,
                "COMPLETED"));

        assertEquals("COMPLETED", resp.status());
        assertEquals(odontogram, resp.odontogramJson());
        assertEquals(1, scheduledFollowUps.size());
        assertEquals(10L, scheduledFollowUps.get(0).patientId());
        assertEquals(followUp, scheduledFollowUps.get(0).dueDate());
        assertTrue(scheduledFollowUps.get(0).reason().contains("Dental follow-up (Irreversible pulpitis #36)"));
    }

    @Test
    void createTreatmentAndBookNextPackageSessionProgressesIndex() {
        maxPkgIndex.set(1);
        TreatmentResponse s1 = service.createTreatment(new CreateTreatmentRequest(
                77L, 10L, 5L, null, null, LocalDate.of(2026, 12, 5),
                "Dr. Bikash Adhikari", "36", "O", "LOWER_LEFT", 3,
                null, BigDecimal.ZERO, true, "CASH", true, null));

        assertTrue(s1.packageCode().startsWith("DPKG-"));
        assertEquals(1, s1.sessionIndex());
        assertEquals(3, s1.totalSessions());
        assertEquals(new BigDecimal("65000.00"), s1.feeAmount());

        TreatmentResponse s2 = service.bookNextPackageSession(99L,
                new BookNextPackageSessionRequest(LocalDate.of(2026, 12, 20), "36", "Dr. Bikash Adhikari"));

        assertEquals("DPKG-20261205-ABCD", s2.packageCode());
        assertEquals(2, s2.sessionIndex());
        assertEquals(2, s2.totalSessions());
        assertEquals(BigDecimal.ZERO, s2.feeAmount());

        maxPkgIndex.set(2);
        assertThrows(ApiException.class, () -> service.bookNextPackageSession(99L,
                new BookNextPackageSessionRequest(LocalDate.of(2027, 1, 5), "36", "Dr. Bikash Adhikari")));
    }

    @Test
    void signConsentValidatesPngAndTransitionsStatus() {
        assertThrows(ApiException.class, () ->
                service.signConsent(99L, new SignConsentRequest("not-a-png", "Ramesh Thapa")));

        TreatmentResponse signed = service.signConsent(99L,
                new SignConsentRequest("data:image/png;base64,iVBORw0KGgo=", "Ramesh Thapa"));

        assertTrue(signed.consentSigned());
        assertEquals("CONSENT_SIGNED", signed.status());
        assertEquals("Ramesh Thapa", signed.consentSignedBy());
        assertNotNull(signed.consentSignedAt());
    }

    @Test
    void updateTreatmentDeductsFefoConsumableOnceOnCompletion() {
        TreatmentResponse completed = service.updateTreatment(99L, new UpdateTreatmentRequest(
                "COMPLETED", "36", "O", "LOWER_LEFT", "2% Lidocaine + Epi",
                "Implant fixture placed", "Soft diet for 48h", null, true,
                "Dr. Bikash Adhikari", 401L, new BigDecimal("1.00")));

        assertEquals("COMPLETED", completed.status());
        assertTrue(completed.consumableDeducted());
        assertEquals(1, deductedStocks.size());
        assertEquals("401:1.00:DENT-TX-20261205-001-ABCD", deductedStocks.get(0));

        service.updateTreatment(99L, new UpdateTreatmentRequest(
                "COMPLETED", "36", "O", "LOWER_LEFT", "2% Lidocaine + Epi",
                "Updated post-op notes", "Soft diet for 48h", null, true,
                "Dr. Bikash Adhikari", 401L, new BigDecimal("1.00")));

        assertEquals(1, deductedStocks.size());
    }

    @Test
    void issueVisitAndTreatmentInvoicesCreateIrdBillsAndRejectWalkIns() {
        VisitResponse invoicedVisit = service.issueVisitInvoice(77L, new IssueDentalInvoiceRequest(null, null, null));
        assertNotNull(invoicedVisit.invoiceId());
        assertTrue(invoicedVisit.invoiceNumber().startsWith("INV-2082/83-"));

        assertThrows(ApiException.class, () ->
                service.issueVisitInvoice(77L, new IssueDentalInvoiceRequest(null, null, null)));

        assertThrows(ApiException.class, () ->
                service.issueVisitInvoice(78L, new IssueDentalInvoiceRequest(null, null, null)));

        TreatmentResponse invoicedTx = service.issueTreatmentInvoice(99L, new IssueDentalInvoiceRequest(null, null, null));
        assertNotNull(invoicedTx.invoiceId());
        assertTrue(invoicedTx.invoiceNumber().startsWith("INV-2082/83-"));
    }
}
