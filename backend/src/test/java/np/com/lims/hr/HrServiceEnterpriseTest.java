package np.com.lims.hr;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.hr.dto.HrDtos.*;
import np.com.lims.hr.entity.*;
import np.com.lims.hr.repository.*;
import np.com.lims.hr.service.HrService;
import np.com.lims.hr.service.NepalPayrollCalculator;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class HrServiceEnterpriseTest {

    @Mock private HrEmployeeRepository employeeRepository;
    @Mock private HrAttendanceRepository attendanceRepository;
    @Mock private HrLeaveRequestRepository leaveRequestRepository;
    @Mock private HrLeaveBalanceRepository leaveBalanceRepository;
    @Mock private HrSalaryAdvanceRepository salaryAdvanceRepository;
    @Mock private HrSalaryRevisionRepository salaryRevisionRepository;
    @Mock private HrPayrollRunRepository payrollRunRepository;
    @Mock private HrPayrollItemRepository payrollItemRepository;
    @Mock private AccountingBridgeService accountingBridgeService;
    @Mock private SequenceService sequenceService;
    @Mock private AuditService auditService;

    private HrService service;

    @BeforeEach
    void setUp() {
        service = new HrService(
                employeeRepository, attendanceRepository, leaveRequestRepository,
                leaveBalanceRepository, salaryAdvanceRepository, salaryRevisionRepository,
                payrollRunRepository, payrollItemRepository,
                new NepalPayrollCalculator(), accountingBridgeService, sequenceService, auditService
        );
    }

    private HrEmployee makeEmployee(Long id, String code, String name, String deptCode, LocalDate joinDate, LocalDate exitDate) {
        HrEmployee e = new HrEmployee();
        ReflectionTestUtils.setField(e, "id", id);
        e.setEmployeeCode(code);
        e.setFullName(name);
        e.setDesignation("Lab Technologist");
        e.setDepartmentName(deptCode);
        e.setDepartmentCode(deptCode);
        e.setJoinDate(joinDate);
        e.setExitDate(exitDate);
        e.setStatus(exitDate != null ? HrEmployee.Status.RESIGNED : HrEmployee.Status.ACTIVE);
        e.setBasicSalary(new BigDecimal("30000.00"));
        e.setAllowances(new BigDecimal("0.00"));
        e.setSsfEnrolled(true);
        e.setNightShiftAllowanceRate(new BigDecimal("500.00"));
        return e;
    }

    @Test
    void generatePayroll_proratesMidMonthJoiner_deductsApprovedUnpaidLeave_addsNightShiftAndAdvanceEmi() {
        // June 2026 has 30 days.
        // Emp1 joins on June 16 (15 employed days -> 15 non-employed days), has 1 approved UNPAID leave on June 20 -> 16 absent days -> 14 payable days!
        // Also worked 2 night shifts -> 1,000 night allowance, and has an active advance with 3,000 EMI.
        HrEmployee emp1 = makeEmployee(1L, "EMP-0001", "Sita Sharma", "LAB", LocalDate.of(2026, 6, 16), null);

        HrLeaveRequest unpaidLeave = new HrLeaveRequest();
        ReflectionTestUtils.setField(unpaidLeave, "id", 10L);
        unpaidLeave.setEmployee(emp1);
        unpaidLeave.setLeaveType(HrLeaveRequest.LeaveType.UNPAID);
        unpaidLeave.setStartDate(LocalDate.of(2026, 6, 20));
        unpaidLeave.setEndDate(LocalDate.of(2026, 6, 20));
        unpaidLeave.setStatus(HrLeaveRequest.Status.APPROVED);

        HrAttendance n1 = new HrAttendance();
        n1.setEmployee(emp1);
        n1.setAttendanceDate(LocalDate.of(2026, 6, 17));
        n1.setStatus(HrAttendance.Status.PRESENT);
        n1.setNightShift(true);

        HrAttendance n2 = new HrAttendance();
        n2.setEmployee(emp1);
        n2.setAttendanceDate(LocalDate.of(2026, 6, 18));
        n2.setStatus(HrAttendance.Status.PRESENT);
        n2.setNightShift(true);

        HrSalaryAdvance adv = new HrSalaryAdvance();
        ReflectionTestUtils.setField(adv, "id", 20L);
        adv.setEmployee(emp1);
        adv.setAdvanceNumber("ADV-2026-0001");
        adv.setPrincipalAmount(new BigDecimal("10000.00"));
        adv.setMonthlyEmi(new BigDecimal("3000.00"));
        adv.setRemainingAmount(new BigDecimal("10000.00"));
        adv.setStatus(HrSalaryAdvance.Status.DISBURSED);

        when(payrollRunRepository.findByPayYearAndPayMonth(2026, 6)).thenReturn(Optional.empty());
        when(sequenceService.nextOrCreate("HR_PAY:2026")).thenReturn(1L);
        when(employeeRepository.findAllByOrderByFullNameAsc()).thenReturn(List.of(emp1));
        when(attendanceRepository.findByAttendanceDateBetween(LocalDate.of(2026, 6, 1), LocalDate.of(2026, 6, 30)))
                .thenReturn(List.of(n1, n2));
        when(leaveRequestRepository.findOverlappingByStatus(
                HrLeaveRequest.Status.APPROVED, LocalDate.of(2026, 6, 1), LocalDate.of(2026, 6, 30)))
                .thenReturn(List.of(unpaidLeave));
        when(salaryAdvanceRepository.findByStatusInOrderByAdvanceDateAscIdAsc(anyCollection()))
                .thenReturn(List.of(adv));
        when(payrollRunRepository.save(any(HrPayrollRun.class))).thenAnswer(inv -> inv.getArgument(0));

        PayrollRunDetail detail = service.generatePayroll(new PayrollGenerateRequest(2026, 6, "June 2026", false, null));

        assertEquals(1, detail.items().size());
        PayrollItemResponse item = detail.items().get(0);
        // 15 non-employed + 1 unpaid leave = 16 absent days -> 14/30 of 30,000 = 14,000.00
        assertEquals(new BigDecimal("16"), item.absentDays());
        assertEquals(new BigDecimal("1"), item.unpaidLeaveDays());
        assertEquals(new BigDecimal("14000.00"), item.basicSalary());
        assertEquals(2, item.nightShiftsCount());
        assertEquals(new BigDecimal("1000.00"), item.nightShiftAllowance());
        assertEquals(new BigDecimal("15000.00"), item.grossSalary());
        assertEquals(new BigDecimal("3000.00"), item.advanceRecovery());
        // SSF 11% of 14,000 = 1,540; TDS = 0 -> net = 15,000 - 1,540 - 3,000 = 10,460.00
        assertEquals(new BigDecimal("10460.00"), item.netSalary());
    }

    @Test
    @SuppressWarnings("unchecked")
    void approvePayroll_postsDepartmentWiseGlAndSettlesAdvanceEmi() {
        HrEmployee labEmp = makeEmployee(1L, "EMP-0001", "Lab Tech", "LAB", LocalDate.of(2025, 1, 1), null);
        HrEmployee opdEmp = makeEmployee(2L, "EMP-0002", "OPD Nurse", "OPD", LocalDate.of(2025, 1, 1), null);

        HrPayrollRun run = new HrPayrollRun();
        ReflectionTestUtils.setField(run, "id", 100L);
        run.setRunNumber("PAY-2026-06-001");
        run.setPeriodLabel("June 2026");
        run.setStatus(HrPayrollRun.Status.DRAFT);

        HrPayrollItem i1 = new HrPayrollItem();
        i1.setEmployee(labEmp);
        i1.setEmployeeCode("EMP-0001");
        i1.setEmployeeName("Lab Tech");
        i1.setDepartmentCode("LAB");
        i1.setGrossSalary(new BigDecimal("30000.00"));
        i1.setSsfEmployee(new BigDecimal("3300.00"));
        i1.setSsfEmployer(new BigDecimal("6000.00"));
        i1.setAdvanceRecovery(new BigDecimal("2000.00"));
        i1.setNetSalary(new BigDecimal("24700.00"));
        run.addItem(i1);

        HrPayrollItem i2 = new HrPayrollItem();
        i2.setEmployee(opdEmp);
        i2.setEmployeeCode("EMP-0002");
        i2.setEmployeeName("OPD Nurse");
        i2.setDepartmentCode("OPD");
        i2.setGrossSalary(new BigDecimal("40000.00"));
        i2.setSsfEmployee(new BigDecimal("4400.00"));
        i2.setSsfEmployer(new BigDecimal("8000.00"));
        i2.setNetSalary(new BigDecimal("35600.00"));
        run.addItem(i2);

        HrSalaryAdvance adv = new HrSalaryAdvance();
        adv.setEmployee(labEmp);
        adv.setPrincipalAmount(new BigDecimal("2000.00"));
        adv.setMonthlyEmi(new BigDecimal("2000.00"));
        adv.setRecoveredAmount(BigDecimal.ZERO);
        adv.setRemainingAmount(new BigDecimal("2000.00"));
        adv.setStatus(HrSalaryAdvance.Status.DISBURSED);

        when(payrollRunRepository.findDetailedById(100L)).thenReturn(Optional.of(run));
        when(salaryAdvanceRepository.findByEmployeeIdAndStatusInOrderByAdvanceDateAscIdAsc(eq(1L), anyCollection()))
                .thenReturn(List.of(adv));
        when(accountingBridgeService.onPayrollApproved(
                eq(100L), anyString(), anyString(), anyMap(),
                any(), any(), any(), any(), any(), any(), any(), any(), any(), any()))
                .thenReturn(555L);

        PayrollRunDetail result = service.approvePayroll(100L);

        assertEquals(HrPayrollRun.Status.APPROVED, result.summary().status());
        assertEquals(555L, result.summary().journalEntryId());
        // Advance should now be SETTLED!
        assertEquals(HrSalaryAdvance.Status.SETTLED, adv.getStatus());
        assertEquals(0, adv.getRemainingAmount().compareTo(BigDecimal.ZERO));

        ArgumentCaptor<Map<String, BigDecimal>> deptCaptor = ArgumentCaptor.forClass(Map.class);
        verify(accountingBridgeService).onPayrollApproved(
                eq(100L), anyString(), anyString(), deptCaptor.capture(),
                any(), any(), any(), any(), any(), any(), any(), any(), any(), any());
        assertEquals(new BigDecimal("36000.00"), deptCaptor.getValue().get("LAB"));
        assertEquals(new BigDecimal("48000.00"), deptCaptor.getValue().get("OPD"));
    }

    @Test
    void complianceAlerts_detectsExpiredMedicalLicense() {
        HrEmployee doc = makeEmployee(3L, "EMP-0003", "Dr. Ram", "LAB", LocalDate.of(2024, 1, 1), null);
        doc.setLicenseCouncil("NMC");
        doc.setLicenseNumber("NMC-12345");
        doc.setLicenseExpiryDate(LocalDate.now().minusDays(5));

        when(employeeRepository.findAllByOrderByFullNameAsc()).thenReturn(List.of(doc));

        var alerts = service.getComplianceAlerts();
        assertEquals(1, alerts.size());
        assertEquals("LICENSE_EXPIRED", alerts.get(0).alertType());
        assertEquals("CRITICAL", alerts.get(0).severity());
    }
}
