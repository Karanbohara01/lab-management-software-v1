package np.com.lims.encounter.service;

import np.com.lims.billing.InvoiceRepository;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.dental.repository.DentalVisitRepository;
import np.com.lims.dermatology.repository.DermVisitRepository;
import np.com.lims.encounter.dto.EncounterDtos.EncounterSummaryResponse;
import np.com.lims.encounter.entity.Encounter;
import np.com.lims.encounter.entity.EncounterType;
import np.com.lims.encounter.repository.EncounterRepository;
import np.com.lims.ipd.entity.IpdAdmission;
import np.com.lims.ipd.entity.IpdCharge;
import np.com.lims.ipd.entity.IpdDeposit;
import np.com.lims.ipd.repository.IpdAdmissionRepository;
import np.com.lims.ipd.repository.IpdChargeRepository;
import np.com.lims.ipd.repository.IpdDepositRepository;
import np.com.lims.opd.entity.OpdVisit;
import np.com.lims.opd.repository.OpdConsultationRepository;
import np.com.lims.opd.repository.OpdVisitRepository;
import np.com.lims.order.LabOrderRepository;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import np.com.lims.pharmacy.entity.PharmacySale;
import np.com.lims.pharmacy.repository.PharmacyPrescriptionRepository;
import np.com.lims.pharmacy.repository.PharmacySaleRepository;
import np.com.lims.radiology.entity.RadiologyOrder;
import np.com.lims.radiology.repository.RadiologyOrderRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class EncounterRollupServiceTest {

    private EncounterRepository encounterRepository;
    private EncounterService encounterService;
    private PatientRepository patientRepository;
    private IpdAdmissionRepository ipdAdmissionRepository;
    private IpdChargeRepository ipdChargeRepository;
    private IpdDepositRepository ipdDepositRepository;
    private OpdVisitRepository opdVisitRepository;
    private OpdConsultationRepository opdConsultationRepository;
    private DentalVisitRepository dentalVisitRepository;
    private DermVisitRepository dermVisitRepository;
    private LabOrderRepository labOrderRepository;
    private RadiologyOrderRepository radiologyOrderRepository;
    private PharmacyPrescriptionRepository prescriptionRepository;
    private PharmacySaleRepository pharmacySaleRepository;
    private InvoiceRepository invoiceRepository;
    private EncounterRollupService service;

    @BeforeEach
    void setUp() {
        TenantContext.set(7L);
        encounterRepository = mock(EncounterRepository.class);
        encounterService = mock(EncounterService.class);
        patientRepository = mock(PatientRepository.class);
        ipdAdmissionRepository = mock(IpdAdmissionRepository.class);
        ipdChargeRepository = mock(IpdChargeRepository.class);
        ipdDepositRepository = mock(IpdDepositRepository.class);
        opdVisitRepository = mock(OpdVisitRepository.class);
        opdConsultationRepository = mock(OpdConsultationRepository.class);
        dentalVisitRepository = mock(DentalVisitRepository.class);
        dermVisitRepository = mock(DermVisitRepository.class);
        labOrderRepository = mock(LabOrderRepository.class);
        radiologyOrderRepository = mock(RadiologyOrderRepository.class);
        prescriptionRepository = mock(PharmacyPrescriptionRepository.class);
        pharmacySaleRepository = mock(PharmacySaleRepository.class);
        invoiceRepository = mock(InvoiceRepository.class);

        service = new EncounterRollupService(
                encounterRepository, encounterService, patientRepository,
                ipdAdmissionRepository, ipdChargeRepository, ipdDepositRepository,
                opdVisitRepository, opdConsultationRepository,
                dentalVisitRepository, dermVisitRepository,
                labOrderRepository, radiologyOrderRepository,
                prescriptionRepository, pharmacySaleRepository, invoiceRepository);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void ipdRollupDoesNotDoubleCountCrossDepartmentChargesAlreadyOnFolio() {
        Encounter enc = Encounter.open("EIPD-2026-00001", EncounterType.IPD, 42L,
                Instant.now(), 5L, 2L, null);
        ReflectionTestUtils.setField(enc, "id", 100L);
        when(encounterService.require(100L)).thenReturn(enc);

        IpdAdmission adm = new IpdAdmission();
        ReflectionTestUtils.setField(adm, "id", 10L);
        adm.setAdmissionNumber("ADM-2026-00010");
        adm.setStatus("ADMITTED");
        adm.setAttendingDoctorName("Dr. Sita");
        adm.setDepartmentName("Internal Medicine");
        adm.setAdmittingDiagnosis("Community-acquired pneumonia");
        when(ipdAdmissionRepository.findFirstByEncounterId(100L)).thenReturn(Optional.of(adm));

        IpdCharge bed = new IpdCharge();
        ReflectionTestUtils.setField(bed, "id", 1L);
        bed.setChargeType("BED_CHARGE");
        bed.setDescription("General Ward Bed");
        bed.setTotalAmount(new BigDecimal("3000.00"));

        IpdCharge labLine = new IpdCharge();
        ReflectionTestUtils.setField(labLine, "id", 2L);
        labLine.setChargeType("LAB_TEST");
        labLine.setDescription("Lab Order ORD000100: CBC");
        labLine.setTotalAmount(new BigDecimal("500.00"));

        IpdCharge voided = new IpdCharge();
        ReflectionTestUtils.setField(voided, "id", 3L);
        voided.setChargeType("PROCEDURE_EQUIPMENT");
        voided.setDescription("Cancelled charge");
        voided.setTotalAmount(new BigDecimal("999.00"));
        voided.setIsVoided(true);

        when(ipdChargeRepository.findByAdmissionIdOrderByChargeDateDesc(10L))
                .thenReturn(List.of(bed, labLine, voided));

        IpdDeposit dep = new IpdDeposit();
        ReflectionTestUtils.setField(dep, "id", 1L);
        dep.setReceiptNumber("DEP-001");
        dep.setAmount(new BigDecimal("2000.00"));
        dep.setPaymentMethod("CASH");
        dep.setReceivedBy("cashier");
        when(ipdDepositRepository.findByAdmissionIdOrderByReceivedAtDesc(10L))
                .thenReturn(List.of(dep));

        // Lab order billed to IPD folio: visible in clinical list, NOT double-counted in totalBilled
        Patient patient = mock(Patient.class);
        LabOrder ipdLab = LabOrder.open("ORD000100", patient, null, null, null);
        ReflectionTestUtils.setField(ipdLab, "id", 55L);
        ReflectionTestUtils.setField(ipdLab, "totalAmount", new BigDecimal("500.00"));
        ipdLab.setIpdAdmissionId(10L);
        when(labOrderRepository.findByEncounterIdOrderByOrderedAtDesc(100L)).thenReturn(List.of(ipdLab));

        // Pharmacy sale billed to IPD folio: also not double-counted
        PharmacySale ipdSale = new PharmacySale();
        ReflectionTestUtils.setField(ipdSale, "id", 77L);
        ipdSale.setInvoiceNumber("PH-001");
        ipdSale.setStatus("BILLED_TO_IPD");
        ipdSale.setIpdAdmissionId(10L);
        ipdSale.setNetTotal(new BigDecimal("800.00"));
        when(pharmacySaleRepository.findByEncounterIdOrderByCreatedAtDesc(100L)).thenReturn(List.of(ipdSale));

        // Direct cash radiology order NOT billed to IPD: SHOULD be added to consolidated total
        RadiologyOrder cashRad = new RadiologyOrder();
        ReflectionTestUtils.setField(cashRad, "id", 88L);
        cashRad.setOrderNumber("RAD-2026-0001");
        cashRad.setStatus("COMPLETED");
        cashRad.setPaymentStatus("PAID");
        cashRad.setTotalAmount(new BigDecimal("1200.00"));
        cashRad.setPaidAmount(new BigDecimal("1200.00"));
        when(radiologyOrderRepository.findByEncounterIdOrderByCreatedAtDesc(100L)).thenReturn(List.of(cashRad));

        when(prescriptionRepository.findByEncounterIdOrderByCreatedAtDesc(100L)).thenReturn(List.of());
        when(invoiceRepository.findByEncounterIdOrderByCreatedAtDesc(100L)).thenReturn(List.of());
        when(invoiceRepository.findByOrderIdIn(List.of(55L))).thenReturn(List.of());

        EncounterSummaryResponse summary = service.getSummary(100L);

        assertThat(summary.labOrders()).hasSize(1);
        assertThat(summary.labOrders().get(0).billedToIpd()).isTrue();
        assertThat(summary.ipdCharges()).hasSize(2); // voided excluded
        // 3000 + 500 (IPD folio) + 1200 (cash radiology) = 4700
        assertThat(summary.totalBilled()).isEqualByComparingTo("4700.00");
        // 2000 (IPD deposit) + 1200 (cash radiology paid) = 3200
        assertThat(summary.totalPaid()).isEqualByComparingTo("3200.00");
        assertThat(summary.balanceDue()).isEqualByComparingTo("1500.00");
    }

    @Test
    void opdRollupCombinesConsultationAndUninvoicedLabAndRadiology() {
        Encounter enc = Encounter.open("EOPD-2026-00001", EncounterType.OPD, 42L,
                Instant.now(), 5L, null, null);
        ReflectionTestUtils.setField(enc, "id", 200L);
        when(encounterService.require(200L)).thenReturn(enc);

        OpdVisit visit = new OpdVisit();
        ReflectionTestUtils.setField(visit, "id", 20L);
        visit.setVisitNumber("OPD-2026-000020");
        visit.setStatus("COMPLETED");
        visit.setDoctorName("Dr. Hari");
        visit.setDepartmentName("General Medicine");
        visit.setChiefComplaint("Fever for 3 days");
        visit.setNetFee(new BigDecimal("500.00"));
        visit.setPaidAmount(new BigDecimal("500.00"));
        when(opdVisitRepository.findFirstByEncounterId(200L)).thenReturn(Optional.of(visit));
        when(opdConsultationRepository.findByVisitId(20L)).thenReturn(Optional.empty());

        Patient patient = mock(Patient.class);
        LabOrder lab = LabOrder.open("ORD000200", patient, null, null, null);
        ReflectionTestUtils.setField(lab, "id", 60L);
        ReflectionTestUtils.setField(lab, "totalAmount", new BigDecimal("950.00"));
        when(labOrderRepository.findByEncounterIdOrderByOrderedAtDesc(200L)).thenReturn(List.of(lab));

        Invoice labInv = Invoice.openFor(lab, "2083/84");
        ReflectionTestUtils.setField(labInv, "id", 90L);
        ReflectionTestUtils.setField(labInv, "totalAmount", new BigDecimal("950.00"));
        ReflectionTestUtils.setField(labInv, "amountPaid", new BigDecimal("500.00"));
        when(invoiceRepository.findByEncounterIdOrderByCreatedAtDesc(200L)).thenReturn(List.of());
        when(invoiceRepository.findByOrderIdIn(List.of(60L))).thenReturn(List.of(labInv));

        when(radiologyOrderRepository.findByEncounterIdOrderByCreatedAtDesc(200L)).thenReturn(List.of());
        when(prescriptionRepository.findByEncounterIdOrderByCreatedAtDesc(200L)).thenReturn(List.of());
        when(pharmacySaleRepository.findByEncounterIdOrderByCreatedAtDesc(200L)).thenReturn(List.of());

        EncounterSummaryResponse summary = service.getSummary(200L);

        // 500 (OPD fee) + 950 (Lab invoice; raw lab order deduplicated!) = 1450
        assertThat(summary.totalBilled()).isEqualByComparingTo("1450.00");
        // 500 (OPD paid) + 500 (Lab invoice paid) = 1000
        assertThat(summary.totalPaid()).isEqualByComparingTo("1000.00");
        assertThat(summary.balanceDue()).isEqualByComparingTo("450.00");
        assertThat(summary.departmentBreakdown()).hasSize(2);
    }
}
