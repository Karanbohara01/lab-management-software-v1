package np.com.lims.encounter.service;

import np.com.lims.billing.InvoiceRepository;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.InvoiceStatus;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.dental.entity.DentalVisit;
import np.com.lims.dental.repository.DentalVisitRepository;
import np.com.lims.dermatology.entity.DermVisit;
import np.com.lims.dermatology.repository.DermVisitRepository;
import np.com.lims.encounter.dto.EncounterDtos.*;
import np.com.lims.encounter.entity.Encounter;
import np.com.lims.encounter.repository.EncounterRepository;
import np.com.lims.ipd.entity.IpdAdmission;
import np.com.lims.ipd.entity.IpdCharge;
import np.com.lims.ipd.entity.IpdDeposit;
import np.com.lims.ipd.repository.IpdAdmissionRepository;
import np.com.lims.ipd.repository.IpdChargeRepository;
import np.com.lims.ipd.repository.IpdDepositRepository;
import np.com.lims.opd.entity.OpdConsultation;
import np.com.lims.opd.entity.OpdVisit;
import np.com.lims.opd.repository.OpdConsultationRepository;
import np.com.lims.opd.repository.OpdVisitRepository;
import np.com.lims.order.LabOrderRepository;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.order.entity.LabOrderItem;
import np.com.lims.order.entity.OrderStatus;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import np.com.lims.pharmacy.entity.PharmacyPrescription;
import np.com.lims.pharmacy.entity.PharmacySale;
import np.com.lims.pharmacy.repository.PharmacyPrescriptionRepository;
import np.com.lims.pharmacy.repository.PharmacySaleRepository;
import np.com.lims.radiology.entity.RadiologyOrder;
import np.com.lims.radiology.entity.RadiologyOrderItem;
import np.com.lims.radiology.repository.RadiologyOrderRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * Assembles cross-department clinical timelines and consolidated hospital bills per encounter.
 *
 * <p>Deliberately avoids double-counting:
 * <ul>
 *   <li>Lab/Radiology/Pharmacy items billed to an IPD folio ({@code ipdAdmissionId != null} or
 *       {@code BILLED_TO_IPD}) appear in the clinical lists for full visibility, while their
 *       charges are counted once through the IPD folio ({@code ipd_charge}).</li>
 *   <li>When a LabOrder or Dental/Dermatology visit has an issued {@link Invoice}, the invoice's
 *       net payable/paid amounts are counted rather than also counting the raw order/visit fee.</li>
 * </ul>
 */
@Service
@Transactional(readOnly = true)
public class EncounterRollupService {

    private final EncounterRepository encounterRepository;
    private final EncounterService encounterService;
    private final PatientRepository patientRepository;
    private final IpdAdmissionRepository ipdAdmissionRepository;
    private final IpdChargeRepository ipdChargeRepository;
    private final IpdDepositRepository ipdDepositRepository;
    private final OpdVisitRepository opdVisitRepository;
    private final OpdConsultationRepository opdConsultationRepository;
    private final DentalVisitRepository dentalVisitRepository;
    private final DermVisitRepository dermVisitRepository;
    private final LabOrderRepository labOrderRepository;
    private final RadiologyOrderRepository radiologyOrderRepository;
    private final PharmacyPrescriptionRepository prescriptionRepository;
    private final PharmacySaleRepository pharmacySaleRepository;
    private final InvoiceRepository invoiceRepository;

    public EncounterRollupService(
            EncounterRepository encounterRepository,
            EncounterService encounterService,
            PatientRepository patientRepository,
            IpdAdmissionRepository ipdAdmissionRepository,
            IpdChargeRepository ipdChargeRepository,
            IpdDepositRepository ipdDepositRepository,
            OpdVisitRepository opdVisitRepository,
            OpdConsultationRepository opdConsultationRepository,
            DentalVisitRepository dentalVisitRepository,
            DermVisitRepository dermVisitRepository,
            LabOrderRepository labOrderRepository,
            RadiologyOrderRepository radiologyOrderRepository,
            PharmacyPrescriptionRepository prescriptionRepository,
            PharmacySaleRepository pharmacySaleRepository,
            InvoiceRepository invoiceRepository) {
        this.encounterRepository = encounterRepository;
        this.encounterService = encounterService;
        this.patientRepository = patientRepository;
        this.ipdAdmissionRepository = ipdAdmissionRepository;
        this.ipdChargeRepository = ipdChargeRepository;
        this.ipdDepositRepository = ipdDepositRepository;
        this.opdVisitRepository = opdVisitRepository;
        this.opdConsultationRepository = opdConsultationRepository;
        this.dentalVisitRepository = dentalVisitRepository;
        this.dermVisitRepository = dermVisitRepository;
        this.labOrderRepository = labOrderRepository;
        this.radiologyOrderRepository = radiologyOrderRepository;
        this.prescriptionRepository = prescriptionRepository;
        this.pharmacySaleRepository = pharmacySaleRepository;
        this.invoiceRepository = invoiceRepository;
    }

    public List<EncounterListItem> listForPatient(Long patientId) {
        TenantGuard.owned(patientRepository.findById(patientId), Patient::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Patient", patientId));

        List<Encounter> encounters = encounterRepository
                .findByPatientIdOrderByStartedAtDesc(patientId, PageRequest.of(0, 100))
                .getContent();

        return encounters.stream()
                .map(this::buildListItem)
                .toList();
    }

    public EncounterSummaryResponse getSummary(Long encounterId) {
        Encounter encounter = encounterService.require(encounterId);
        return buildSummary(encounter);
    }

    private EncounterListItem buildListItem(Encounter encounter) {
        EncounterSummaryResponse summary = buildSummary(encounter);
        String clinicalSummary = firstNonBlank(summary.diagnosis(), summary.chiefComplaint());
        return new EncounterListItem(
                summary.id(),
                summary.encounterNumber(),
                summary.type(),
                summary.status(),
                summary.startedAt(),
                summary.endedAt(),
                summary.originReference(),
                summary.originStatus(),
                summary.departmentName(),
                summary.doctorName(),
                summary.wardBed(),
                clinicalSummary,
                summary.labOrders().size(),
                summary.radiologyOrders().size(),
                summary.prescriptions().size(),
                summary.pharmacySales().size(),
                summary.invoices().size(),
                summary.totalBilled(),
                summary.totalPaid(),
                summary.balanceDue()
        );
    }

    private EncounterSummaryResponse buildSummary(Encounter encounter) {
        Long encId = encounter.getId();

        IpdAdmission ipd = ipdAdmissionRepository.findFirstByEncounterId(encId).orElse(null);
        OpdVisit opd = opdVisitRepository.findFirstByEncounterId(encId).orElse(null);
        DentalVisit dental = dentalVisitRepository.findFirstByEncounterId(encId).orElse(null);
        DermVisit derm = dermVisitRepository.findFirstByEncounterId(encId).orElse(null);

        String originRef = null;
        String originStatus = null;
        String departmentName = null;
        String doctorName = null;
        String wardBed = null;
        String chiefComplaint = null;
        String diagnosis = null;

        List<IpdCharge> ipdCharges = List.of();
        List<IpdDeposit> ipdDeposits = List.of();

        if (ipd != null) {
            originRef = ipd.getAdmissionNumber();
            originStatus = ipd.getStatus();
            departmentName = ipd.getDepartmentName();
            doctorName = ipd.getAttendingDoctorName();
            if (ipd.getWard() != null || ipd.getBed() != null) {
                String w = ipd.getWard() != null ? ipd.getWard().getName() : "";
                String b = ipd.getBed() != null ? ipd.getBed().getBedNumber() : "";
                wardBed = (w + (w.isEmpty() || b.isEmpty() ? "" : " · Bed ") + b).trim();
            }
            diagnosis = ipd.getAdmittingDiagnosis();
            ipdCharges = ipdChargeRepository.findByAdmissionIdOrderByChargeDateDesc(ipd.getId()).stream()
                    .filter(c -> !Boolean.TRUE.equals(c.getIsVoided()))
                    .toList();
            ipdDeposits = ipdDepositRepository.findByAdmissionIdOrderByReceivedAtDesc(ipd.getId());
        } else if (opd != null) {
            originRef = opd.getVisitNumber();
            originStatus = opd.getStatus();
            departmentName = opd.getDepartmentName();
            doctorName = opd.getDoctorName();
            chiefComplaint = opd.getChiefComplaint();
            OpdConsultation consult = opdConsultationRepository.findByVisitId(opd.getId()).orElse(null);
            if (consult != null) {
                diagnosis = firstNonBlank(consult.getFinalDiagnosis(), consult.getProvisionalDiagnosis());
                chiefComplaint = firstNonBlank(consult.getChiefComplaint(), chiefComplaint);
            }
        } else if (dental != null) {
            originRef = dental.getVisitNumber();
            originStatus = dental.getStatus();
            departmentName = "Dental & Oral Surgery";
            doctorName = dental.getDoctorName();
            chiefComplaint = dental.getChiefComplaint();
            diagnosis = dental.getDiagnosis();
        } else if (derm != null) {
            originRef = derm.getVisitNumber();
            originStatus = derm.getStatus();
            departmentName = "Dermatology & Laser";
            doctorName = derm.getDoctorName();
            chiefComplaint = derm.getChiefComplaint();
            diagnosis = derm.getDiagnosis();
        }

        List<LabOrder> labOrders = labOrderRepository.findByEncounterIdOrderByOrderedAtDesc(encId);
        List<RadiologyOrder> radOrders = radiologyOrderRepository.findByEncounterIdOrderByCreatedAtDesc(encId);
        List<PharmacyPrescription> prescriptions = prescriptionRepository.findByEncounterIdOrderByCreatedAtDesc(encId);
        List<PharmacySale> pharmacySales = pharmacySaleRepository.findByEncounterIdOrderByCreatedAtDesc(encId);

        // Invoices explicitly linked to this encounter OR linked to any lab order of this encounter.
        Map<Long, Invoice> invoiceMap = new LinkedHashMap<>();
        for (Invoice inv : invoiceRepository.findByEncounterIdOrderByCreatedAtDesc(encId)) {
            invoiceMap.put(inv.getId(), inv);
        }
        List<Long> labOrderIds = labOrders.stream().map(LabOrder::getId).filter(Objects::nonNull).toList();
        if (!labOrderIds.isEmpty()) {
            for (Invoice inv : invoiceRepository.findByOrderIdIn(labOrderIds)) {
                invoiceMap.putIfAbsent(inv.getId(), inv);
            }
        }
        List<Invoice> invoices = new ArrayList<>(invoiceMap.values());

        // ---- Consolidated Financial Rollup (deduplicated) ----------------
        Map<String, Bucket> buckets = new LinkedHashMap<>();
        Set<Long> invoicedLabOrderIds = new HashSet<>();
        Set<String> invoicedSourceRefs = new HashSet<>();

        for (Invoice inv : invoices) {
            if (inv.getStatus() == InvoiceStatus.CANCELLED) {
                continue;
            }
            if (inv.getOrder() != null && inv.getOrder().getId() != null) {
                invoicedLabOrderIds.add(inv.getOrder().getId());
            }
            if (inv.getSourceReference() != null) {
                invoicedSourceRefs.add(inv.getSourceReference());
            }
            BigDecimal billed = safe(inv.payableAmount());
            BigDecimal netPaid = safe(inv.getAmountPaid()).subtract(safe(inv.getAmountRefunded())).max(BigDecimal.ZERO);
            addBucket(buckets, labelForInvoiceModule(inv.getSourceModule()), billed, netPaid);
        }

        // IPD Folio Charges + Deposits
        if (ipd != null) {
            BigDecimal ipdTotal = ipdCharges.stream()
                    .map(c -> safe(c.getTotalAmount()))
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal depositTotal = ipdDeposits.stream()
                    .map(d -> safe(d.getAmount()))
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            if (ipdTotal.signum() != 0 || depositTotal.signum() != 0) {
                Bucket b = buckets.computeIfAbsent("Inpatient (IPD Folio)", k -> new Bucket());
                b.count += ipdCharges.size();
                b.billed = b.billed.add(ipdTotal);
                b.paid = b.paid.add(depositTotal);
            }
        }

        // OPD consultation fee (when not cancelled and not separately invoiced)
        if (opd != null && !"CANCELLED".equals(opd.getStatus()) && !invoicedSourceRefs.contains(opd.getVisitNumber())) {
            addBucket(buckets, "Outpatient (OPD)", safe(opd.getNetFee()), safe(opd.getPaidAmount()));
        }

        // Dental visit fee (when not cancelled and no IRD invoice issued for the visit)
        if (dental != null && !"CANCELLED".equals(dental.getStatus())
                && dental.getInvoiceId() == null && !invoicedSourceRefs.contains(dental.getVisitNumber())) {
            addBucket(buckets, "Dental", safe(dental.getConsultationFee()), safe(dental.getPaidAmount()));
        }

        // Dermatology visit fee (when not cancelled and no IRD invoice issued for the visit)
        if (derm != null && !"CANCELLED".equals(derm.getStatus())
                && derm.getInvoiceId() == null && !invoicedSourceRefs.contains(derm.getVisitNumber())) {
            addBucket(buckets, "Dermatology", safe(derm.getConsultationFee()), safe(derm.getPaidAmount()));
        }

        // Lab orders not yet invoiced and not already billed to IPD folio
        for (LabOrder lo : labOrders) {
            if (lo.getStatus() == OrderStatus.CANCELLED) continue;
            if (lo.getIpdAdmissionId() != null) continue;
            if (invoicedLabOrderIds.contains(lo.getId())) continue;
            addBucket(buckets, "Laboratory", safe(lo.getTotalAmount()), BigDecimal.ZERO);
        }

        // Radiology orders not cancelled and not billed to IPD folio
        for (RadiologyOrder ro : radOrders) {
            if ("CANCELLED".equalsIgnoreCase(ro.getStatus())) continue;
            if ("BILLED_TO_IPD".equalsIgnoreCase(ro.getPaymentStatus()) || ro.getIpdAdmissionId() != null) continue;
            addBucket(buckets, "Radiology", safe(ro.getTotalAmount()), safe(ro.getPaidAmount()));
        }

        // Pharmacy sales not billed to IPD folio and not cancelled
        for (PharmacySale sale : pharmacySales) {
            if ("CANCELLED".equalsIgnoreCase(sale.getStatus())) continue;
            if ("BILLED_TO_IPD".equalsIgnoreCase(sale.getStatus()) || sale.getIpdAdmissionId() != null) continue;
            BigDecimal net = safe(sale.getNetTotal()).subtract(safe(sale.getReturnedAmount())).max(BigDecimal.ZERO);
            BigDecimal paid = safe(sale.getPaidAmount()).min(net);
            addBucket(buckets, "Pharmacy", net, paid);
        }

        List<DepartmentChargeBreakdown> breakdown = new ArrayList<>();
        BigDecimal totalBilled = BigDecimal.ZERO;
        BigDecimal totalPaid = BigDecimal.ZERO;
        for (Map.Entry<String, Bucket> entry : buckets.entrySet()) {
            Bucket b = entry.getValue();
            BigDecimal bal = b.billed.subtract(b.paid).max(BigDecimal.ZERO);
            breakdown.add(new DepartmentChargeBreakdown(entry.getKey(), b.count, b.billed, b.paid, bal));
            totalBilled = totalBilled.add(b.billed);
            totalPaid = totalPaid.add(b.paid);
        }
        BigDecimal balanceDue = totalBilled.subtract(totalPaid).max(BigDecimal.ZERO);

        List<LinkedLabOrder> labDtos = labOrders.stream()
                .map(lo -> new LinkedLabOrder(
                        lo.getId(),
                        lo.getOrderNumber(),
                        lo.getStatus().name(),
                        lo.getOrderedAt(),
                        safe(lo.getTotalAmount()),
                        lo.getIpdAdmissionId() != null,
                        lo.getItems().stream().map(LabOrderItem::getTestName).toList()
                ))
                .toList();

        List<LinkedRadiologyOrder> radDtos = radOrders.stream()
                .map(ro -> new LinkedRadiologyOrder(
                        ro.getId(),
                        ro.getOrderNumber(),
                        ro.getStatus(),
                        ro.getPaymentStatus(),
                        ro.getCreatedAt(),
                        safe(ro.getTotalAmount()),
                        safe(ro.getPaidAmount()),
                        ro.getItems().stream().map(RadiologyOrderItem::getProcedureName).toList()
                ))
                .toList();

        List<LinkedPrescription> rxDtos = prescriptions.stream()
                .map(rx -> new LinkedPrescription(
                        rx.getId(),
                        rx.getPrescriptionNumber(),
                        rx.getStatus(),
                        rx.getDoctorName(),
                        rx.getDiagnosis(),
                        rx.getCreatedAt(),
                        rx.getItems().size()
                ))
                .toList();

        List<LinkedPharmacySale> saleDtos = pharmacySales.stream()
                .map(s -> new LinkedPharmacySale(
                        s.getId(),
                        s.getInvoiceNumber(),
                        s.getStatus(),
                        s.getPaymentMethod(),
                        s.getCreatedAt(),
                        safe(s.getNetTotal()),
                        safe(s.getPaidAmount())
                ))
                .toList();

        List<LinkedInvoice> invDtos = invoices.stream()
                .map(inv -> new LinkedInvoice(
                        inv.getId(),
                        inv.getInvoiceNumber(),
                        inv.getSourceModule(),
                        inv.getSourceReference(),
                        inv.getStatus().name(),
                        inv.getIssuedAt(),
                        safe(inv.payableAmount()),
                        safe(inv.getAmountPaid()),
                        safe(inv.balance())
                ))
                .toList();

        List<LinkedIpdCharge> chargeDtos = ipdCharges.stream()
                .map(c -> new LinkedIpdCharge(
                        c.getId(),
                        c.getChargeType(),
                        c.getDescription(),
                        safe(c.getQuantity()),
                        safe(c.getUnitPrice()),
                        safe(c.getTotalAmount()),
                        c.getChargeDate()
                ))
                .toList();

        List<LinkedIpdDeposit> depositDtos = ipdDeposits.stream()
                .map(d -> new LinkedIpdDeposit(
                        d.getId(),
                        d.getReceiptNumber(),
                        safe(d.getAmount()),
                        d.getPaymentMethod(),
                        d.getReceivedBy(),
                        d.getReceivedAt()
                ))
                .toList();

        return new EncounterSummaryResponse(
                encounter.getId(),
                encounter.getEncounterNumber(),
                encounter.getType(),
                encounter.getStatus(),
                encounter.getStartedAt(),
                encounter.getEndedAt(),
                encounter.getPatientId(),
                originRef,
                originStatus,
                departmentName,
                doctorName,
                wardBed,
                chiefComplaint,
                diagnosis,
                labDtos,
                radDtos,
                rxDtos,
                saleDtos,
                invDtos,
                chargeDtos,
                depositDtos,
                breakdown,
                totalBilled,
                totalPaid,
                balanceDue
        );
    }

    private static void addBucket(Map<String, Bucket> buckets, String label, BigDecimal billed, BigDecimal paid) {
        if (billed.signum() == 0 && paid.signum() == 0) {
            return;
        }
        Bucket b = buckets.computeIfAbsent(label, k -> new Bucket());
        b.count += 1;
        b.billed = b.billed.add(billed);
        b.paid = b.paid.add(paid);
    }

    private static String labelForInvoiceModule(String sourceModule) {
        if (sourceModule == null) return "Laboratory";
        return switch (sourceModule.toUpperCase()) {
            case "LAB" -> "Laboratory";
            case "OPD" -> "Outpatient (OPD)";
            case "IPD" -> "Inpatient (IPD)";
            case "DENTAL" -> "Dental";
            case "DERMATOLOGY" -> "Dermatology";
            case "RADIOLOGY" -> "Radiology";
            case "PHARMACY" -> "Pharmacy";
            default -> sourceModule;
        };
    }

    private static BigDecimal safe(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    private static String firstNonBlank(String a, String b) {
        if (a != null && !a.isBlank()) return a;
        if (b != null && !b.isBlank()) return b;
        return null;
    }

    private static final class Bucket {
        int count = 0;
        BigDecimal billed = BigDecimal.ZERO;
        BigDecimal paid = BigDecimal.ZERO;
    }
}
