package np.com.lims.hr.service;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.hr.dto.HrDtos.*;
import np.com.lims.hr.entity.*;
import np.com.lims.hr.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class HrService {

    private static final String MODULE = "HR";
    private static final List<HrSalaryAdvance.Status> ACTIVE_ADVANCE_STATUSES =
            List.of(HrSalaryAdvance.Status.DISBURSED, HrSalaryAdvance.Status.RECOVERING);

    private final HrEmployeeRepository employeeRepository;
    private final HrAttendanceRepository attendanceRepository;
    private final HrLeaveRequestRepository leaveRequestRepository;
    private final HrLeaveBalanceRepository leaveBalanceRepository;
    private final HrSalaryAdvanceRepository salaryAdvanceRepository;
    private final HrSalaryRevisionRepository salaryRevisionRepository;
    private final HrPayrollRunRepository payrollRunRepository;
    private final HrPayrollItemRepository payrollItemRepository;
    private final NepalPayrollCalculator calculator;
    private final AccountingBridgeService accountingBridgeService;
    private final SequenceService sequenceService;
    private final AuditService auditService;

    public HrService(
            HrEmployeeRepository employeeRepository,
            HrAttendanceRepository attendanceRepository,
            HrLeaveRequestRepository leaveRequestRepository,
            HrLeaveBalanceRepository leaveBalanceRepository,
            HrSalaryAdvanceRepository salaryAdvanceRepository,
            HrSalaryRevisionRepository salaryRevisionRepository,
            HrPayrollRunRepository payrollRunRepository,
            HrPayrollItemRepository payrollItemRepository,
            NepalPayrollCalculator calculator,
            AccountingBridgeService accountingBridgeService,
            SequenceService sequenceService,
            AuditService auditService) {
        this.employeeRepository = employeeRepository;
        this.attendanceRepository = attendanceRepository;
        this.leaveRequestRepository = leaveRequestRepository;
        this.leaveBalanceRepository = leaveBalanceRepository;
        this.salaryAdvanceRepository = salaryAdvanceRepository;
        this.salaryRevisionRepository = salaryRevisionRepository;
        this.payrollRunRepository = payrollRunRepository;
        this.payrollItemRepository = payrollItemRepository;
        this.calculator = calculator;
        this.accountingBridgeService = accountingBridgeService;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public HrOverview overview() {
        List<HrEmployee> active = employeeRepository.findByStatusOrderByFullNameAsc(HrEmployee.Status.ACTIVE);
        long presentToday = attendanceRepository.countByAttendanceDateAndStatusIn(
                LocalDate.now(), List.of(HrAttendance.Status.PRESENT, HrAttendance.Status.LATE, HrAttendance.Status.HALF_DAY));
        long pendingLeaves = leaveRequestRepository.countByStatus(HrLeaveRequest.Status.PENDING);
        long alertCount = getComplianceAlerts().size();
        BigDecimal outstandingAdvances = salaryAdvanceRepository.findByStatusInOrderByAdvanceDateAscIdAsc(ACTIVE_ADVANCE_STATUSES)
                .stream()
                .map(HrSalaryAdvance::getRemainingAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal monthlyCommit = active.stream()
                .map(e -> e.getBasicSalary().add(e.getAllowances()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        PayrollRunSummary latest = payrollRunRepository.findAllByOrderByPayYearDescPayMonthDesc().stream()
                .findFirst().map(PayrollRunSummary::from).orElse(null);
        return new HrOverview(active.size(), presentToday, pendingLeaves, alertCount, outstandingAdvances, monthlyCommit, latest);
    }

    // --- Employees & Compliance Alerts ---

    @Transactional(readOnly = true)
    public List<EmployeeResponse> listEmployees(HrEmployee.Status status) {
        List<HrEmployee> list = status != null
                ? employeeRepository.findByStatusOrderByFullNameAsc(status)
                : employeeRepository.findAllByOrderByFullNameAsc();
        return list.stream().map(EmployeeResponse::from).toList();
    }

    @Transactional
    public EmployeeResponse createEmployee(EmployeeRequest req) {
        Long orgId = TenantContext.require();
        String code;
        if (StringUtils.hasText(req.employeeCode())) {
            code = req.employeeCode().trim();
            if (employeeRepository.existsByOrganizationIdAndEmployeeCode(orgId, code)) {
                throw ApiException.conflict("Employee code already exists: " + code);
            }
        } else {
            do {
                code = "EMP-%04d".formatted(sequenceService.nextOrCreate("HR_EMP"));
            } while (employeeRepository.existsByOrganizationIdAndEmployeeCode(orgId, code));
        }
        HrEmployee e = new HrEmployee();
        e.setEmployeeCode(code);
        applyEmployee(e, req);
        HrEmployee saved = employeeRepository.save(e);
        ensureLeaveBalancesForEmployee(saved, LocalDate.now().getYear());
        auditService.record(MODULE, "EMPLOYEE_CREATE", "HrEmployee", saved.getId(),
                "Onboarded employee " + code + " — " + saved.getFullName(), null, EmployeeResponse.from(saved));
        return EmployeeResponse.from(saved);
    }

    @Transactional
    public EmployeeResponse updateEmployee(Long id, EmployeeRequest req) {
        HrEmployee e = TenantGuard.owned(employeeRepository.findById(id), HrEmployee::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Employee", id));

        BigDecimal oldBasic = e.getBasicSalary();
        BigDecimal oldAllow = e.getAllowances();
        String oldDesig = e.getDesignation();

        applyEmployee(e, req);

        boolean salaryOrRoleChanged =
                oldBasic.compareTo(e.getBasicSalary()) != 0
                        || oldAllow.compareTo(e.getAllowances()) != 0
                        || !Objects.equals(oldDesig, e.getDesignation());
        if (salaryOrRoleChanged) {
            HrSalaryRevision rev = new HrSalaryRevision();
            rev.setEmployee(e);
            rev.setEffectiveDate(LocalDate.now());
            rev.setOldBasic(oldBasic);
            rev.setNewBasic(e.getBasicSalary());
            rev.setOldAllowances(oldAllow);
            rev.setNewAllowances(e.getAllowances());
            rev.setOldDesignation(oldDesig);
            rev.setNewDesignation(e.getDesignation());
            rev.setReason(trimToNull(req.revisionReason()) != null ? trimToNull(req.revisionReason()) : "Profile / compensation update");
            salaryRevisionRepository.save(rev);
        }

        auditService.record(MODULE, "EMPLOYEE_UPDATE", "HrEmployee", id,
                "Updated employee " + e.getEmployeeCode(), null, EmployeeResponse.from(e));
        return EmployeeResponse.from(e);
    }

    @Transactional(readOnly = true)
    public List<SalaryRevisionResponse> listSalaryRevisions(Long employeeId) {
        if (!employeeRepository.existsById(employeeId)) {
            throw ApiException.notFound("Employee", employeeId);
        }
        return salaryRevisionRepository.findByEmployeeIdOrderByEffectiveDateDescIdDesc(employeeId)
                .stream().map(SalaryRevisionResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public List<HrComplianceAlert> getComplianceAlerts() {
        LocalDate today = LocalDate.now();
        List<HrEmployee> staff = employeeRepository.findAllByOrderByFullNameAsc();
        List<HrComplianceAlert> alerts = new ArrayList<>();

        for (HrEmployee e : staff) {
            if (e.getStatus() == HrEmployee.Status.RESIGNED || e.getStatus() == HrEmployee.Status.TERMINATED) {
                continue;
            }
            if (e.getLicenseExpiryDate() != null) {
                long days = ChronoUnit.DAYS.between(today, e.getLicenseExpiryDate());
                if (days < 0) {
                    String council = e.getLicenseCouncil() != null ? e.getLicenseCouncil() : "Medical";
                    alerts.add(new HrComplianceAlert(e.getId(), e.getEmployeeCode(), e.getFullName(), e.getDesignation(),
                            "LICENSE_EXPIRED", "CRITICAL",
                            council + " license " + nvlStr(e.getLicenseNumber()) + " expired " + Math.abs(days) + "d ago",
                            e.getLicenseExpiryDate(), days));
                } else if (days <= 60) {
                    String council = e.getLicenseCouncil() != null ? e.getLicenseCouncil() : "Medical";
                    alerts.add(new HrComplianceAlert(e.getId(), e.getEmployeeCode(), e.getFullName(), e.getDesignation(),
                            "LICENSE_EXPIRING", days <= 15 ? "CRITICAL" : "WARNING",
                            council + " license " + nvlStr(e.getLicenseNumber()) + " expires in " + days + "d",
                            e.getLicenseExpiryDate(), days));
                }
            }
            if (e.getProbationEndDate() != null) {
                long days = ChronoUnit.DAYS.between(today, e.getProbationEndDate());
                if (days >= 0 && days <= 30) {
                    alerts.add(new HrComplianceAlert(e.getId(), e.getEmployeeCode(), e.getFullName(), e.getDesignation(),
                            "PROBATION_ENDING", "WARNING",
                            "Probation review due in " + days + "d",
                            e.getProbationEndDate(), days));
                }
            }
            if (e.getContractEndDate() != null) {
                long days = ChronoUnit.DAYS.between(today, e.getContractEndDate());
                if (days <= 30) {
                    alerts.add(new HrComplianceAlert(e.getId(), e.getEmployeeCode(), e.getFullName(), e.getDesignation(),
                            "CONTRACT_EXPIRING", days <= 7 ? "CRITICAL" : "WARNING",
                            days < 0 ? "Contract expired " + Math.abs(days) + "d ago" : "Contract expires in " + days + "d",
                            e.getContractEndDate(), days));
                }
            }
        }
        alerts.sort(Comparator.comparingLong(HrComplianceAlert::daysRemaining));
        return alerts;
    }

    private void applyEmployee(HrEmployee e, EmployeeRequest req) {
        e.setFullName(req.fullName().trim());
        e.setGender(req.gender() != null ? req.gender() : HrEmployee.Gender.MALE);
        e.setEmail(trimToNull(req.email()));
        e.setPhone(trimToNull(req.phone()));
        e.setDepartmentName(trimToNull(req.departmentName()));
        e.setDepartmentCode(resolveDepartmentCode(req.departmentCode(), req.departmentName()));
        e.setDesignation(req.designation().trim());
        e.setEmploymentType(req.employmentType() != null ? req.employmentType() : HrEmployee.EmploymentType.FULL_TIME);
        e.setStatus(req.status() != null ? req.status() : HrEmployee.Status.ACTIVE);
        e.setJoinDate(req.joinDate());
        e.setExitDate(req.exitDate());
        e.setProbationEndDate(req.probationEndDate());
        e.setContractEndDate(req.contractEndDate());
        e.setMaritalStatus(req.maritalStatus() != null ? req.maritalStatus() : HrEmployee.MaritalStatus.SINGLE);
        e.setPanNumber(trimToNull(req.panNumber()));
        e.setCitizenshipNumber(trimToNull(req.citizenshipNumber()));
        e.setSsfNumber(trimToNull(req.ssfNumber()));
        e.setLicenseCouncil(trimToNull(req.licenseCouncil()));
        e.setLicenseNumber(trimToNull(req.licenseNumber()));
        e.setLicenseExpiryDate(req.licenseExpiryDate());
        e.setBankName(trimToNull(req.bankName()));
        e.setBankBranch(trimToNull(req.bankBranch()));
        e.setBankAccountNumber(trimToNull(req.bankAccountNumber()));
        e.setBasicSalary(req.basicSalary());
        e.setAllowances(req.allowances() != null ? req.allowances() : BigDecimal.ZERO);
        e.setSsfEnrolled(req.ssfEnrolled());
        e.setPfEnrolled(!req.ssfEnrolled() && req.pfEnrolled());
        e.setCitMonthly(req.citMonthly() != null ? req.citMonthly() : BigDecimal.ZERO);
        e.setLifeInsuranceAnnual(req.lifeInsuranceAnnual() != null ? req.lifeInsuranceAnnual() : BigDecimal.ZERO);
        e.setMedicalInsuranceAnnual(req.medicalInsuranceAnnual() != null ? req.medicalInsuranceAnnual() : BigDecimal.ZERO);
        e.setRemoteAreaAllowance(req.remoteAreaAllowance() != null ? req.remoteAreaAllowance() : BigDecimal.ZERO);
        e.setDisabledExemption(req.disabledExemption());
        e.setConsultantTdsRate(req.consultantTdsRate() != null && req.consultantTdsRate().signum() > 0
                ? req.consultantTdsRate() : new BigDecimal("15.00"));
        e.setNightShiftAllowanceRate(req.nightShiftAllowanceRate() != null ? req.nightShiftAllowanceRate() : BigDecimal.ZERO);
        e.setDefaultShift(req.defaultShift() != null ? req.defaultShift() : HrEmployee.ShiftCode.DAY);
        e.setUserId(req.userId());
        e.setDoctorId(req.doctorId());
    }

    // --- Attendance, Shifts & Biometric Import ---

    @Transactional(readOnly = true)
    public List<AttendanceResponse> listAttendance(LocalDate date) {
        LocalDate target = date != null ? date : LocalDate.now();
        return attendanceRepository.findByAttendanceDateOrderByEmployeeFullNameAsc(target)
                .stream().map(AttendanceResponse::from).toList();
    }

    @Transactional
    public AttendanceResponse markAttendance(AttendanceMarkRequest req) {
        HrEmployee emp = TenantGuard.owned(employeeRepository.findById(req.employeeId()), HrEmployee::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Employee", req.employeeId()));
        HrAttendance att = attendanceRepository
                .findByEmployeeIdAndAttendanceDate(emp.getId(), req.attendanceDate())
                .orElseGet(() -> {
                    HrAttendance n = new HrAttendance();
                    n.setEmployee(emp);
                    n.setAttendanceDate(req.attendanceDate());
                    return n;
                });
        HrEmployee.ShiftCode shift = req.shiftCode() != null
                ? req.shiftCode()
                : (emp.getDefaultShift() != null ? emp.getDefaultShift() : HrEmployee.ShiftCode.DAY);
        boolean isNight = shift == HrEmployee.ShiftCode.NIGHT || Boolean.TRUE.equals(req.nightShift());
        att.setStatus(req.status());
        att.setShiftCode(shift);
        att.setNightShift(isNight);
        att.setCheckInTime(trimToNull(req.checkInTime()));
        att.setCheckOutTime(trimToNull(req.checkOutTime()));
        att.setOvertimeHours(req.overtimeHours() != null ? req.overtimeHours() : BigDecimal.ZERO);
        att.setSource(HrAttendance.Source.MANUAL);
        att.setRemarks(trimToNull(req.remarks()));
        HrAttendance saved = attendanceRepository.save(att);
        auditService.record(MODULE, "ATTENDANCE_MARK", "HrAttendance", saved.getId(),
                "Marked " + emp.getFullName() + " " + req.status() + " on " + req.attendanceDate(), null, null);
        return AttendanceResponse.from(saved);
    }

    @Transactional
    public List<AttendanceResponse> markBulkAttendance(BulkAttendanceRequest req) {
        List<HrEmployee> targets = (req.employeeIds() != null && !req.employeeIds().isEmpty())
                ? employeeRepository.findAllById(req.employeeIds())
                : employeeRepository.findByStatusOrderByFullNameAsc(HrEmployee.Status.ACTIVE);

        List<HrAttendance> existingList = attendanceRepository.findByAttendanceDateOrderByEmployeeFullNameAsc(req.attendanceDate());
        Map<Long, HrAttendance> existingByEmp = existingList.stream()
                .collect(Collectors.toMap(a -> a.getEmployee().getId(), a -> a, (a, b) -> a));

        List<AttendanceResponse> out = new ArrayList<>();
        for (HrEmployee emp : targets) {
            HrAttendance existing = existingByEmp.get(emp.getId());
            if (existing != null && !req.overwriteExisting()) {
                out.add(AttendanceResponse.from(existing));
                continue;
            }
            HrAttendance att = existing != null ? existing : new HrAttendance();
            att.setEmployee(emp);
            att.setAttendanceDate(req.attendanceDate());
            HrEmployee.ShiftCode shift = req.shiftCode() != null
                    ? req.shiftCode()
                    : (emp.getDefaultShift() != null ? emp.getDefaultShift() : HrEmployee.ShiftCode.DAY);
            att.setStatus(req.status());
            att.setShiftCode(shift);
            att.setNightShift(shift == HrEmployee.ShiftCode.NIGHT);
            att.setCheckInTime(trimToNull(req.checkInTime()) != null
                    ? trimToNull(req.checkInTime())
                    : (req.status() == HrAttendance.Status.PRESENT ? defaultCheckInForShift(shift) : null));
            att.setCheckOutTime(trimToNull(req.checkOutTime()));
            if (att.getOvertimeHours() == null) att.setOvertimeHours(BigDecimal.ZERO);
            att.setSource(HrAttendance.Source.MANUAL);
            out.add(AttendanceResponse.from(attendanceRepository.save(att)));
        }
        auditService.record(MODULE, "ATTENDANCE_BULK_MARK", "HrAttendance", null,
                "Bulk-marked " + out.size() + " employee(s) " + req.status() + " on " + req.attendanceDate(), null, null);
        return out;
    }

    @Transactional
    public BiometricImportResult importBiometricAttendance(BiometricImportRequest req) {
        if (req.rows() == null || req.rows().isEmpty()) {
            throw ApiException.badRequest("No biometric punch rows supplied");
        }
        Map<String, HrEmployee> empByCode = employeeRepository.findAllByOrderByFullNameAsc().stream()
                .collect(Collectors.toMap(e -> e.getEmployeeCode().trim().toUpperCase(), e -> e, (a, b) -> a));

        int imported = 0;
        int skipped = 0;
        List<String> errors = new ArrayList<>();
        int rowNum = 0;
        for (BiometricPunchRow row : req.rows()) {
            rowNum++;
            if (row == null || !StringUtils.hasText(row.employeeCode()) || row.attendanceDate() == null) {
                skipped++;
                errors.add("Row " + rowNum + ": missing employeeCode or attendanceDate");
                continue;
            }
            HrEmployee emp = empByCode.get(row.employeeCode().trim().toUpperCase());
            if (emp == null) {
                skipped++;
                errors.add("Row " + rowNum + ": unknown employee code '" + row.employeeCode() + "'");
                continue;
            }
            HrAttendance att = attendanceRepository.findByEmployeeIdAndAttendanceDate(emp.getId(), row.attendanceDate())
                    .orElseGet(() -> {
                        HrAttendance n = new HrAttendance();
                        n.setEmployee(emp);
                        n.setAttendanceDate(row.attendanceDate());
                        return n;
                    });
            HrEmployee.ShiftCode shift = row.shiftCode() != null
                    ? row.shiftCode()
                    : (emp.getDefaultShift() != null ? emp.getDefaultShift() : HrEmployee.ShiftCode.DAY);
            att.setStatus(row.status() != null ? row.status() : HrAttendance.Status.PRESENT);
            att.setShiftCode(shift);
            att.setNightShift(shift == HrEmployee.ShiftCode.NIGHT);
            att.setCheckInTime(trimToNull(row.checkInTime()));
            att.setCheckOutTime(trimToNull(row.checkOutTime()));
            att.setOvertimeHours(row.overtimeHours() != null ? row.overtimeHours() : BigDecimal.ZERO);
            att.setSource(HrAttendance.Source.BIOMETRIC_CSV);
            att.setRemarks(trimToNull(row.remarks()) != null ? trimToNull(row.remarks()) : "Imported from biometric log");
            attendanceRepository.save(att);
            imported++;
        }
        auditService.record(MODULE, "ATTENDANCE_BIOMETRIC_IMPORT", "HrAttendance", null,
                "Imported " + imported + " biometric attendance punches (" + skipped + " skipped)", null, null);
        return new BiometricImportResult(imported, skipped, errors);
    }

    @Transactional(readOnly = true)
    public List<MonthlyAttendanceSummaryRow> monthlyAttendanceSummary(int year, int month) {
        YearMonth ym = YearMonth.of(year, month);
        int workingDays = ym.lengthOfMonth();
        List<HrEmployee> employees = employeeRepository.findAllByOrderByFullNameAsc().stream()
                .filter(e -> e.getStatus() == HrEmployee.Status.ACTIVE || e.getStatus() == HrEmployee.Status.ON_LEAVE)
                .toList();
        Map<Long, List<HrAttendance>> byEmp = attendanceRepository.findByAttendanceDateBetween(ym.atDay(1), ym.atEndOfMonth())
                .stream().collect(Collectors.groupingBy(a -> a.getEmployee().getId()));

        List<MonthlyAttendanceSummaryRow> rows = new ArrayList<>();
        for (HrEmployee e : employees) {
            int present = 0, late = 0, half = 0, absent = 0, leave = 0, holiday = 0, nights = 0;
            BigDecimal ot = BigDecimal.ZERO;
            for (HrAttendance a : byEmp.getOrDefault(e.getId(), List.of())) {
                switch (a.getStatus()) {
                    case PRESENT -> present++;
                    case LATE -> late++;
                    case HALF_DAY -> half++;
                    case ABSENT -> absent++;
                    case ON_LEAVE -> leave++;
                    case HOLIDAY -> holiday++;
                }
                if (a.isNightShift() && (a.getStatus() == HrAttendance.Status.PRESENT || a.getStatus() == HrAttendance.Status.LATE)) {
                    nights++;
                }
                if (a.getOvertimeHours() != null) ot = ot.add(a.getOvertimeHours());
            }
            rows.add(new MonthlyAttendanceSummaryRow(
                    e.getId(), e.getEmployeeCode(), e.getFullName(), e.getDesignation(), e.getDepartmentName(),
                    workingDays, present, late, half, absent, leave, holiday, nights, ot
            ));
        }
        return rows;
    }

    // --- Leave Balances & Leave Requests (Nepal Labor Act 2074) ---

    @Transactional
    public List<LeaveBalanceResponse> listLeaveBalances(Integer year, Long employeeId) {
        int yr = year != null ? year : LocalDate.now().getYear();
        if (employeeId != null) {
            HrEmployee emp = TenantGuard.owned(employeeRepository.findById(employeeId), HrEmployee::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Employee", employeeId));
            ensureLeaveBalancesForEmployee(emp, yr);
            return leaveBalanceRepository.findByEmployeeIdAndLeaveYearOrderByLeaveTypeAsc(employeeId, yr)
                    .stream().map(LeaveBalanceResponse::from).toList();
        }
        List<HrEmployee> active = employeeRepository.findByStatusOrderByFullNameAsc(HrEmployee.Status.ACTIVE);
        for (HrEmployee emp : active) {
            ensureLeaveBalancesForEmployee(emp, yr);
        }
        return leaveBalanceRepository.findByLeaveYearOrderByEmployeeFullNameAscLeaveTypeAsc(yr)
                .stream().map(LeaveBalanceResponse::from).toList();
    }

    @Transactional
    public LeaveBalanceResponse updateLeaveBalance(Long id, LeaveBalanceUpdateRequest req) {
        HrLeaveBalance b = TenantGuard.owned(leaveBalanceRepository.findById(id), HrLeaveBalance::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("LeaveBalance", id));
        if (req.allocatedDays() == null || req.allocatedDays().signum() < 0
                || req.carriedForwardDays() == null || req.carriedForwardDays().signum() < 0) {
            throw ApiException.badRequest("Allocated and carried-forward days cannot be negative");
        }
        BigDecimal oldAllocated = b.getAllocatedDays();
        BigDecimal oldCarried = b.getCarriedForwardDays();
        b.setAllocatedDays(req.allocatedDays());
        b.setCarriedForwardDays(req.carriedForwardDays());
        HrLeaveBalance saved = leaveBalanceRepository.save(b);
        auditService.record(MODULE, "LEAVE_BALANCE_UPDATE", "HrLeaveBalance", id,
                "Adjusted " + saved.getLeaveType() + " balance for employee #" + saved.getEmployee().getId()
                        + ": allocated " + oldAllocated + " -> " + saved.getAllocatedDays()
                        + ", carried forward " + oldCarried + " -> " + saved.getCarriedForwardDays(),
                null, null);
        return LeaveBalanceResponse.from(saved);
    }

    private void ensureLeaveBalancesForEmployee(HrEmployee emp, int year) {
        List<HrLeaveBalance> existing = leaveBalanceRepository.findByEmployeeIdAndLeaveYearOrderByLeaveTypeAsc(emp.getId(), year);
        Set<HrLeaveRequest.LeaveType> have = existing.stream().map(HrLeaveBalance::getLeaveType).collect(Collectors.toSet());

        Map<HrLeaveRequest.LeaveType, BigDecimal> defaults = new LinkedHashMap<>();
        defaults.put(HrLeaveRequest.LeaveType.ANNUAL, new BigDecimal("18.0"));
        defaults.put(HrLeaveRequest.LeaveType.SICK, new BigDecimal("12.0"));
        defaults.put(HrLeaveRequest.LeaveType.CASUAL, new BigDecimal("6.0"));
        defaults.put(HrLeaveRequest.LeaveType.MATERNITY, emp.getGender() == HrEmployee.Gender.FEMALE ? new BigDecimal("98.0") : BigDecimal.ZERO);
        defaults.put(HrLeaveRequest.LeaveType.PATERNITY, emp.getGender() == HrEmployee.Gender.MALE ? new BigDecimal("15.0") : BigDecimal.ZERO);
        defaults.put(HrLeaveRequest.LeaveType.MOURNING, new BigDecimal("13.0"));

        for (var entry : defaults.entrySet()) {
            if (!have.contains(entry.getKey())) {
                HrLeaveBalance lb = new HrLeaveBalance();
                lb.setEmployee(emp);
                lb.setLeaveYear(year);
                lb.setLeaveType(entry.getKey());
                lb.setAllocatedDays(entry.getValue());
                lb.setCarriedForwardDays(BigDecimal.ZERO);
                lb.setUsedDays(BigDecimal.ZERO);
                leaveBalanceRepository.save(lb);
            }
        }
    }

    @Transactional(readOnly = true)
    public List<LeaveResponse> listLeaves(HrLeaveRequest.Status status) {
        List<HrLeaveRequest> list = status != null
                ? leaveRequestRepository.findByStatusOrderByCreatedAtDesc(status)
                : leaveRequestRepository.findAllByOrderByCreatedAtDesc();
        return list.stream().map(LeaveResponse::from).toList();
    }

    @Transactional
    public LeaveResponse createLeave(LeaveCreateRequest req) {
        if (req.endDate().isBefore(req.startDate())) {
            throw ApiException.badRequest("Leave end date must be on or after start date");
        }
        HrEmployee emp = TenantGuard.owned(employeeRepository.findById(req.employeeId()), HrEmployee::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Employee", req.employeeId()));

        long overlaps = leaveRequestRepository.countOverlappingForEmployee(
                emp.getId(),
                List.of(HrLeaveRequest.Status.PENDING, HrLeaveRequest.Status.APPROVED),
                req.startDate(), req.endDate(), null);
        if (overlaps > 0) {
            throw ApiException.conflict("Employee already has a pending or approved leave overlapping these dates");
        }

        long calendarDays = ChronoUnit.DAYS.between(req.startDate(), req.endDate()) + 1;
        BigDecimal days = req.daysCount() != null ? req.daysCount() : BigDecimal.valueOf(calendarDays);

        if (req.leaveType() != HrLeaveRequest.LeaveType.UNPAID) {
            int yr = req.startDate().getYear();
            ensureLeaveBalancesForEmployee(emp, yr);
            HrLeaveBalance bal = leaveBalanceRepository
                    .findByEmployeeIdAndLeaveYearAndLeaveType(emp.getId(), yr, req.leaveType())
                    .orElse(null);
            if (bal != null && bal.getRemainingDays().compareTo(days) < 0) {
                throw ApiException.badRequest("Insufficient " + req.leaveType() + " leave balance ("
                        + bal.getRemainingDays() + "d remaining, requested " + days + "d). Use UNPAID leave instead.");
            }
        }

        HrLeaveRequest leave = new HrLeaveRequest();
        leave.setEmployee(emp);
        leave.setLeaveType(req.leaveType());
        leave.setStartDate(req.startDate());
        leave.setEndDate(req.endDate());
        leave.setDaysCount(days);
        leave.setReason(trimToNull(req.reason()));
        leave.setStatus(HrLeaveRequest.Status.PENDING);
        return LeaveResponse.from(leaveRequestRepository.save(leave));
    }

    @Transactional
    public LeaveResponse reviewLeave(Long id, LeaveReviewRequest req) {
        HrLeaveRequest leave = leaveRequestRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("LeaveRequest", id));
        if (leave.getStatus() != HrLeaveRequest.Status.PENDING) {
            throw ApiException.invalidTransition("Only PENDING leave requests can be reviewed");
        }
        if (req.status() == HrLeaveRequest.Status.APPROVED) {
            HrEmployee emp = leave.getEmployee();
            long overlaps = leaveRequestRepository.countOverlappingForEmployee(
                    emp.getId(), List.of(HrLeaveRequest.Status.APPROVED),
                    leave.getStartDate(), leave.getEndDate(), leave.getId());
            if (overlaps > 0) {
                throw ApiException.conflict("Overlaps with an already approved leave for this employee");
            }
            if (leave.getLeaveType() != HrLeaveRequest.LeaveType.UNPAID) {
                int yr = leave.getStartDate().getYear();
                ensureLeaveBalancesForEmployee(emp, yr);
                HrLeaveBalance bal = leaveBalanceRepository
                        .findByEmployeeIdAndLeaveYearAndLeaveType(emp.getId(), yr, leave.getLeaveType())
                        .orElseThrow(() -> ApiException.badRequest("Leave balance record not found"));
                if (bal.getRemainingDays().compareTo(leave.getDaysCount()) < 0) {
                    throw ApiException.badRequest("Insufficient " + leave.getLeaveType() + " leave balance ("
                            + bal.getRemainingDays() + "d remaining)");
                }
                bal.setUsedDays(bal.getUsedDays().add(leave.getDaysCount()));
                leaveBalanceRepository.save(bal);
            }
            // Auto-sync attendance rows so Payroll automatically reflects paid leaves vs UNPAID LOP!
            LocalDate d = leave.getStartDate();
            while (!d.isAfter(leave.getEndDate())) {
                final LocalDate day = d;
                HrAttendance att = attendanceRepository.findByEmployeeIdAndAttendanceDate(emp.getId(), day)
                        .orElseGet(() -> {
                            HrAttendance n = new HrAttendance();
                            n.setEmployee(emp);
                            n.setAttendanceDate(day);
                            return n;
                        });
                att.setStatus(leave.getLeaveType() == HrLeaveRequest.LeaveType.UNPAID
                        ? HrAttendance.Status.ABSENT
                        : HrAttendance.Status.ON_LEAVE);
                att.setShiftCode(emp.getDefaultShift() != null ? emp.getDefaultShift() : HrEmployee.ShiftCode.DAY);
                att.setNightShift(false);
                att.setOvertimeHours(BigDecimal.ZERO);
                att.setSource(HrAttendance.Source.LEAVE_SYNC);
                att.setRemarks("Approved " + leave.getLeaveType() + " leave (#" + leave.getId() + ")");
                attendanceRepository.save(att);
                d = d.plusDays(1);
            }
        }
        leave.setStatus(req.status());
        leave.setReviewedBy(CurrentUser.username());
        leave.setReviewedAt(Instant.now());
        leave.setReviewNote(trimToNull(req.reviewNote()));
        return LeaveResponse.from(leave);
    }

    @Transactional
    public LeaveResponse cancelLeave(Long id) {
        HrLeaveRequest leave = leaveRequestRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("LeaveRequest", id));
        if (leave.getStatus() != HrLeaveRequest.Status.PENDING && leave.getStatus() != HrLeaveRequest.Status.APPROVED) {
            throw ApiException.invalidTransition("Only PENDING or APPROVED leaves can be cancelled");
        }
        if (leave.getStatus() == HrLeaveRequest.Status.APPROVED) {
            HrEmployee emp = leave.getEmployee();
            if (leave.getLeaveType() != HrLeaveRequest.LeaveType.UNPAID) {
                leaveBalanceRepository.findByEmployeeIdAndLeaveYearAndLeaveType(
                        emp.getId(), leave.getStartDate().getYear(), leave.getLeaveType()
                ).ifPresent(bal -> {
                    bal.setUsedDays(bal.getUsedDays().subtract(leave.getDaysCount()).max(BigDecimal.ZERO));
                    leaveBalanceRepository.save(bal);
                });
            }
            // Remove auto-synced attendance rows created for this leave
            LocalDate d = leave.getStartDate();
            while (!d.isAfter(leave.getEndDate())) {
                attendanceRepository.findByEmployeeIdAndAttendanceDate(emp.getId(), d).ifPresent(att -> {
                    if (att.getSource() == HrAttendance.Source.LEAVE_SYNC) {
                        attendanceRepository.delete(att);
                    }
                });
                d = d.plusDays(1);
            }
        }
        leave.setStatus(HrLeaveRequest.Status.CANCELLED);
        leave.setReviewedBy(CurrentUser.username());
        leave.setReviewedAt(Instant.now());
        return LeaveResponse.from(leave);
    }

    // --- Staff Salary Advances & Loans ---

    @Transactional(readOnly = true)
    public List<SalaryAdvanceResponse> listAdvances() {
        return salaryAdvanceRepository.findAllByOrderByAdvanceDateDescIdDesc()
                .stream().map(SalaryAdvanceResponse::from).toList();
    }

    @Transactional
    public SalaryAdvanceResponse createAdvance(SalaryAdvanceCreateRequest req) {
        HrEmployee emp = TenantGuard.owned(employeeRepository.findById(req.employeeId()), HrEmployee::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Employee", req.employeeId()));
        if (req.monthlyEmi().compareTo(req.principalAmount()) > 0) {
            throw ApiException.badRequest("Monthly EMI cannot exceed principal amount");
        }
        LocalDate advDate = req.advanceDate() != null ? req.advanceDate() : LocalDate.now();
        long seq = sequenceService.nextOrCreate("HR_ADV:" + advDate.getYear());
        HrSalaryAdvance adv = new HrSalaryAdvance();
        adv.setAdvanceNumber("ADV-%d-%04d".formatted(advDate.getYear(), seq));
        adv.setEmployee(emp);
        adv.setAdvanceDate(advDate);
        adv.setPrincipalAmount(req.principalAmount());
        adv.setMonthlyEmi(req.monthlyEmi());
        adv.setRecoveredAmount(BigDecimal.ZERO);
        adv.setRemainingAmount(req.principalAmount());
        adv.setStatus(HrSalaryAdvance.Status.PENDING);
        adv.setReason(trimToNull(req.reason()));
        HrSalaryAdvance saved = salaryAdvanceRepository.save(adv);
        auditService.record(MODULE, "ADVANCE_CREATE", "HrSalaryAdvance", saved.getId(),
                "Created salary advance " + saved.getAdvanceNumber() + " for " + emp.getFullName(), null, null);
        return SalaryAdvanceResponse.from(saved);
    }

    @Transactional
    public SalaryAdvanceResponse disburseAdvance(Long id, SalaryAdvanceDisburseRequest req) {
        HrSalaryAdvance adv = salaryAdvanceRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("SalaryAdvance", id));
        if (adv.getStatus() != HrSalaryAdvance.Status.PENDING) {
            throw ApiException.invalidTransition("Only PENDING salary advances can be disbursed");
        }
        Long payAccId = req != null ? req.paymentAccountId() : null;
        adv.setStatus(HrSalaryAdvance.Status.DISBURSED);
        adv.setPaymentAccountId(payAccId);
        adv.setDisbursedBy(CurrentUser.username());
        adv.setDisbursedAt(Instant.now());
        Long jeId = accountingBridgeService.onSalaryAdvanceDisbursed(
                adv.getId(), adv.getAdvanceNumber(), adv.getEmployee().getFullName(),
                adv.getPrincipalAmount(), payAccId);
        adv.setJournalEntryId(jeId);
        auditService.record(MODULE, "ADVANCE_DISBURSE", "HrSalaryAdvance", id,
                "Disbursed salary advance " + adv.getAdvanceNumber() + " (" + adv.getPrincipalAmount() + ", JE #" + jeId + ")",
                null, null);
        return SalaryAdvanceResponse.from(adv);
    }

    @Transactional
    public SalaryAdvanceResponse cancelAdvance(Long id) {
        HrSalaryAdvance adv = salaryAdvanceRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("SalaryAdvance", id));
        if (adv.getStatus() != HrSalaryAdvance.Status.PENDING) {
            throw ApiException.invalidTransition("Only PENDING advances can be cancelled");
        }
        adv.setStatus(HrSalaryAdvance.Status.CANCELLED);
        auditService.record(MODULE, "ADVANCE_CANCEL", "HrSalaryAdvance", id,
                "Cancelled salary advance " + adv.getAdvanceNumber() + " for " + adv.getEmployee().getFullName(),
                null, null);
        return SalaryAdvanceResponse.from(adv);
    }

    // --- Employee Self-Service Portal (ESS) ---

    @Transactional
    public EmployeeSelfPortalResponse myPortal() {
        Long userId = CurrentUser.userId();
        if (userId == null) {
            return new EmployeeSelfPortalResponse(false, null, List.of(), List.of(), List.of());
        }
        Optional<HrEmployee> opt = employeeRepository.findFirstByUserId(userId);
        if (opt.isEmpty()) {
            return new EmployeeSelfPortalResponse(false, null, List.of(), List.of(), List.of());
        }
        HrEmployee emp = opt.get();
        int yr = LocalDate.now().getYear();
        ensureLeaveBalancesForEmployee(emp, yr);

        List<LeaveBalanceResponse> balances = leaveBalanceRepository
                .findByEmployeeIdAndLeaveYearOrderByLeaveTypeAsc(emp.getId(), yr)
                .stream().map(LeaveBalanceResponse::from).toList();
        List<LeaveResponse> leaves = leaveRequestRepository.findByEmployeeIdOrderByCreatedAtDesc(emp.getId())
                .stream().map(LeaveResponse::from).toList();
        List<MyPayslipEntry> payslips = payrollItemRepository
                .findByEmployeeIdAndPayrollRunStatusInOrderByPayrollRunPayYearDescPayrollRunPayMonthDesc(
                        emp.getId(), List.of(HrPayrollRun.Status.APPROVED, HrPayrollRun.Status.PAID))
                .stream()
                .map(i -> new MyPayslipEntry(PayrollRunSummary.from(i.getPayrollRun()), PayrollItemResponse.from(i)))
                .toList();

        return new EmployeeSelfPortalResponse(true, EmployeeResponse.from(emp), balances, leaves, payslips);
    }

    @Transactional
    public LeaveResponse createMyLeave(SelfLeaveCreateRequest req) {
        Long userId = CurrentUser.userId();
        HrEmployee emp = employeeRepository.findFirstByUserId(userId)
                .orElseThrow(() -> ApiException.badRequest("Your user login is not linked to an HR Employee profile yet"));
        return createLeave(new LeaveCreateRequest(
                emp.getId(), req.leaveType(), req.startDate(), req.endDate(), req.daysCount(), req.reason()
        ));
    }

    // --- Enterprise Payroll Engine ---

    @Transactional(readOnly = true)
    public List<PayrollRunSummary> listPayrollRuns() {
        return payrollRunRepository.findAllByOrderByPayYearDescPayMonthDesc()
                .stream().map(PayrollRunSummary::from).toList();
    }

    @Transactional(readOnly = true)
    public PayrollRunDetail getPayrollRun(Long id) {
        HrPayrollRun run = payrollRunRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("PayrollRun", id));
        return PayrollRunDetail.from(run);
    }

    @Transactional
    public PayrollRunDetail generatePayroll(PayrollGenerateRequest req) {
        if (payrollRunRepository.findByPayYearAndPayMonth(req.payYear(), req.payMonth()).isPresent()) {
            throw ApiException.conflict("Payroll run already exists for " + req.payYear() + "-" + String.format("%02d", req.payMonth()));
        }
        YearMonth ym = YearMonth.of(req.payYear(), req.payMonth());
        long seq = sequenceService.nextOrCreate("HR_PAY:" + req.payYear());

        HrPayrollRun run = new HrPayrollRun();
        run.setRunNumber("PAY-%d-%02d-%03d".formatted(req.payYear(), req.payMonth(), seq));
        run.setPayYear(req.payYear());
        run.setPayMonth(req.payMonth());
        run.setPeriodLabel(StringUtils.hasText(req.periodLabel())
                ? req.periodLabel().trim()
                : ym.getMonth().name() + " " + req.payYear());
        run.setFestivalRun(req.includeFestivalBonus());
        run.setNotes(trimToNull(req.notes()));
        run.setStatus(HrPayrollRun.Status.DRAFT);

        populatePayrollRunItems(run, ym, req.includeFestivalBonus());

        HrPayrollRun saved = payrollRunRepository.save(run);
        auditService.record(MODULE, "PAYROLL_GENERATE", "HrPayrollRun", saved.getId(),
                "Generated payroll " + saved.getRunNumber() + " for " + saved.getEmployeeCount() + " staff", null, null);
        return PayrollRunDetail.from(saved);
    }

    @Transactional
    public PayrollRunDetail recalculatePayroll(Long id) {
        HrPayrollRun run = payrollRunRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("PayrollRun", id));
        if (run.getStatus() != HrPayrollRun.Status.DRAFT) {
            throw ApiException.invalidTransition("Only DRAFT payroll runs can be recalculated");
        }
        YearMonth ym = YearMonth.of(run.getPayYear(), run.getPayMonth());
        run.getItems().clear();
        payrollRunRepository.flush();
        populatePayrollRunItems(run, ym, run.isFestivalRun());
        HrPayrollRun saved = payrollRunRepository.save(run);
        auditService.record(MODULE, "PAYROLL_RECALCULATE", "HrPayrollRun", saved.getId(),
                "Recalculated draft payroll " + saved.getRunNumber(), null, null);
        return PayrollRunDetail.from(saved);
    }

    @Transactional
    public void deleteDraftPayroll(Long id) {
        HrPayrollRun run = payrollRunRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("PayrollRun", id));
        if (run.getStatus() != HrPayrollRun.Status.DRAFT) {
            throw ApiException.invalidTransition("Only DRAFT payroll runs can be deleted");
        }
        String runNumber = run.getRunNumber();
        payrollRunRepository.delete(run);
        auditService.record(MODULE, "PAYROLL_DELETE", "HrPayrollRun", id,
                "Deleted draft payroll run " + runNumber, null, null);
    }

    @Transactional
    public PayrollRunDetail applyFestivalBonus(Long id) {
        HrPayrollRun run = payrollRunRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("PayrollRun", id));
        if (run.getStatus() != HrPayrollRun.Status.DRAFT) {
            throw ApiException.invalidTransition("Festival bonus can only be applied to DRAFT payroll runs");
        }
        run.setFestivalRun(true);
        for (HrPayrollItem item : run.getItems()) {
            HrEmployee emp = item.getEmployee();
            if (emp.getEmploymentType() == HrEmployee.EmploymentType.CONSULTANT) continue;
            item.setFestivalBonus(emp.getBasicSalary());
            recalculateSingleItem(item, emp, item.isManualTdsOverride() ? item.getTdsTax() : null);
        }
        run.recomputeTotals();
        auditService.record(MODULE, "PAYROLL_FESTIVAL_BONUS", "HrPayrollRun", id,
                "Applied Dashain/Festival allowance to " + run.getRunNumber(), null, null);
        return PayrollRunDetail.from(payrollRunRepository.save(run));
    }

    @Transactional
    public PayrollRunDetail updatePayrollItem(Long runId, Long itemId, PayrollItemUpdateRequest req) {
        HrPayrollRun run = payrollRunRepository.findDetailedById(runId)
                .orElseThrow(() -> ApiException.notFound("PayrollRun", runId));
        if (run.getStatus() != HrPayrollRun.Status.DRAFT) {
            throw ApiException.invalidTransition("Only DRAFT payroll items can be edited");
        }
        HrPayrollItem item = run.getItems().stream()
                .filter(i -> i.getId().equals(itemId))
                .findFirst()
                .orElseThrow(() -> ApiException.notFound("PayrollItem", itemId));
        HrEmployee emp = item.getEmployee();

        if (req.overtimeHours() != null) item.setOvertimeHours(req.overtimeHours().max(BigDecimal.ZERO));
        if (req.nightShiftAllowance() != null) item.setNightShiftAllowance(req.nightShiftAllowance().max(BigDecimal.ZERO));
        if (req.bonus() != null) item.setBonus(req.bonus().max(BigDecimal.ZERO));
        if (req.festivalBonus() != null) item.setFestivalBonus(req.festivalBonus().max(BigDecimal.ZERO));
        if (req.advanceRecovery() != null) item.setAdvanceRecovery(req.advanceRecovery().max(BigDecimal.ZERO));
        if (req.otherDeductions() != null) item.setOtherDeductions(req.otherDeductions().max(BigDecimal.ZERO));
        if (req.adjustmentRemarks() != null) item.setAdjustmentRemarks(trimToNull(req.adjustmentRemarks()));

        BigDecimal manualTds = null;
        if (req.clearManualTds()) {
            item.setManualTdsOverride(false);
        } else if (req.manualTdsTax() != null) {
            item.setManualTdsOverride(true);
            manualTds = req.manualTdsTax().max(BigDecimal.ZERO);
        } else if (item.isManualTdsOverride()) {
            manualTds = item.getTdsTax();
        }

        recalculateSingleItem(item, emp, manualTds);
        run.recomputeTotals();
        HrPayrollRun saved = payrollRunRepository.save(run);
        auditService.record(MODULE, "PAYROLL_ITEM_EDIT", "HrPayrollItem", itemId,
                "Edited draft payroll line for " + item.getEmployeeCode() + " in " + run.getRunNumber(), null, null);
        return PayrollRunDetail.from(saved);
    }

    private void populatePayrollRunItems(HrPayrollRun run, YearMonth ym, boolean includeFestivalBonus) {
        LocalDate monthStart = ym.atDay(1);
        LocalDate monthEnd = ym.atEndOfMonth();
        int workingDays = ym.lengthOfMonth();

        // Include ACTIVE/ON_LEAVE staff joined <= monthEnd AND RESIGNED/TERMINATED staff exiting during this month!
        List<HrEmployee> eligible = employeeRepository.findAllByOrderByFullNameAsc().stream()
                .filter(e -> !e.getJoinDate().isAfter(monthEnd))
                .filter(e -> {
                    if (e.getStatus() == HrEmployee.Status.ACTIVE || e.getStatus() == HrEmployee.Status.ON_LEAVE) {
                        return e.getExitDate() == null || !e.getExitDate().isBefore(monthStart);
                    }
                    return e.getExitDate() != null && !e.getExitDate().isBefore(monthStart) && !e.getExitDate().isAfter(monthEnd);
                })
                .toList();

        if (eligible.isEmpty()) {
            throw ApiException.badRequest("No eligible employees found for " + ym);
        }

        Map<Long, List<HrAttendance>> attByEmp = attendanceRepository.findByAttendanceDateBetween(monthStart, monthEnd)
                .stream().collect(Collectors.groupingBy(a -> a.getEmployee().getId()));
        Map<Long, List<HrLeaveRequest>> approvedLeavesByEmp = leaveRequestRepository
                .findOverlappingByStatus(HrLeaveRequest.Status.APPROVED, monthStart, monthEnd)
                .stream().collect(Collectors.groupingBy(l -> l.getEmployee().getId()));
        Map<Long, List<HrSalaryAdvance>> advancesByEmp = salaryAdvanceRepository
                .findByStatusInOrderByAdvanceDateAscIdAsc(ACTIVE_ADVANCE_STATUSES)
                .stream().collect(Collectors.groupingBy(a -> a.getEmployee().getId()));

        for (HrEmployee emp : eligible) {
            LocalDate effStart = emp.getJoinDate().isAfter(monthStart) ? emp.getJoinDate() : monthStart;
            LocalDate effEnd = (emp.getExitDate() != null && emp.getExitDate().isBefore(monthEnd))
                    ? emp.getExitDate() : monthEnd;
            long employedDays = Math.max(0, ChronoUnit.DAYS.between(effStart, effEnd) + 1);
            BigDecimal nonEmployedDays = BigDecimal.valueOf(workingDays - employedDays).max(BigDecimal.ZERO);

            // Build date-indexed attendance inside [effStart, effEnd]
            Map<LocalDate, HrAttendance> attByDate = new HashMap<>();
            for (HrAttendance a : attByEmp.getOrDefault(emp.getId(), List.of())) {
                if (!a.getAttendanceDate().isBefore(effStart) && !a.getAttendanceDate().isAfter(effEnd)) {
                    attByDate.put(a.getAttendanceDate(), a);
                }
            }

            // Collect approved UNPAID leave dates inside [effStart, effEnd] (double-safety even if unsynced!)
            Set<LocalDate> unpaidLeaveDates = new HashSet<>();
            Set<LocalDate> paidLeaveDates = new HashSet<>();
            for (HrLeaveRequest lv : approvedLeavesByEmp.getOrDefault(emp.getId(), List.of())) {
                LocalDate d = lv.getStartDate().isBefore(effStart) ? effStart : lv.getStartDate();
                LocalDate end = lv.getEndDate().isAfter(effEnd) ? effEnd : lv.getEndDate();
                while (!d.isAfter(end)) {
                    if (lv.getLeaveType() == HrLeaveRequest.LeaveType.UNPAID) unpaidLeaveDates.add(d);
                    else paidLeaveDates.add(d);
                    d = d.plusDays(1);
                }
            }

            BigDecimal absentDays = nonEmployedDays;
            BigDecimal unpaidLeaveDays = BigDecimal.ZERO;
            BigDecimal paidLeaveDays = BigDecimal.ZERO;
            BigDecimal otHours = BigDecimal.ZERO;
            int nightShifts = 0;

            LocalDate cursor = effStart;
            while (!cursor.isAfter(effEnd)) {
                HrAttendance a = attByDate.get(cursor);
                if (unpaidLeaveDates.contains(cursor)) {
                    absentDays = absentDays.add(BigDecimal.ONE);
                    unpaidLeaveDays = unpaidLeaveDays.add(BigDecimal.ONE);
                } else if (a != null) {
                    if (a.getStatus() == HrAttendance.Status.ABSENT) {
                        absentDays = absentDays.add(BigDecimal.ONE);
                    } else if (a.getStatus() == HrAttendance.Status.HALF_DAY) {
                        absentDays = absentDays.add(new BigDecimal("0.5"));
                    } else if (a.getStatus() == HrAttendance.Status.ON_LEAVE) {
                        paidLeaveDays = paidLeaveDays.add(BigDecimal.ONE);
                    }
                    if (a.isNightShift() && (a.getStatus() == HrAttendance.Status.PRESENT || a.getStatus() == HrAttendance.Status.LATE)) {
                        nightShifts++;
                    }
                    if (a.getOvertimeHours() != null) {
                        otHours = otHours.add(a.getOvertimeHours());
                    }
                } else if (paidLeaveDates.contains(cursor)) {
                    paidLeaveDays = paidLeaveDays.add(BigDecimal.ONE);
                }
                cursor = cursor.plusDays(1);
            }

            BigDecimal presentDays = BigDecimal.valueOf(workingDays)
                    .subtract(absentDays).subtract(paidLeaveDays).max(BigDecimal.ZERO);
            BigDecimal nightAllow = emp.getNightShiftAllowanceRate()
                    .multiply(BigDecimal.valueOf(nightShifts));
            BigDecimal festBonus = (includeFestivalBonus && emp.getEmploymentType() != HrEmployee.EmploymentType.CONSULTANT)
                    ? emp.getBasicSalary()
                    : BigDecimal.ZERO;

            // Automatic monthly EMI recovery from active staff salary advances
            BigDecimal advRecovery = BigDecimal.ZERO;
            for (HrSalaryAdvance adv : advancesByEmp.getOrDefault(emp.getId(), List.of())) {
                advRecovery = advRecovery.add(adv.getMonthlyEmi().min(adv.getRemainingAmount()));
            }

            HrPayrollItem item = new HrPayrollItem();
            item.setEmployee(emp);
            item.setEmployeeCode(emp.getEmployeeCode());
            item.setEmployeeName(emp.getFullName());
            item.setDesignation(emp.getDesignation());
            item.setDepartmentName(emp.getDepartmentName());
            item.setDepartmentCode(resolveDepartmentCode(emp.getDepartmentCode(), emp.getDepartmentName()));
            item.setPanNumber(emp.getPanNumber());
            item.setSsfNumber(emp.getSsfNumber());
            item.setWorkingDays(workingDays);
            item.setPresentDays(presentDays);
            item.setAbsentDays(absentDays);
            item.setLeaveDays(paidLeaveDays);
            item.setUnpaidLeaveDays(unpaidLeaveDays);
            item.setOvertimeHours(otHours);
            item.setNightShiftsCount(nightShifts);
            item.setNightShiftAllowance(nightAllow);
            item.setBonus(BigDecimal.ZERO);
            item.setFestivalBonus(festBonus);
            item.setAdvanceRecovery(advRecovery);
            item.setOtherDeductions(BigDecimal.ZERO);
            item.setManualTdsOverride(false);
            item.setBankName(emp.getBankName());
            item.setBankAccountNumber(emp.getBankAccountNumber());

            recalculateSingleItem(item, emp, null);
            run.addItem(item);
        }

        run.recomputeTotals();
    }

    private void recalculateSingleItem(HrPayrollItem item, HrEmployee emp, BigDecimal manualTdsOverride) {
        var calc = calculator.calculate(new NepalPayrollCalculator.CalcInput(
                emp.getBasicSalary(),
                emp.getAllowances(),
                emp.getEmploymentType(),
                emp.getMaritalStatus(),
                emp.getGender(),
                emp.isSsfEnrolled(),
                emp.isPfEnrolled(),
                emp.getCitMonthly(),
                emp.getLifeInsuranceAnnual(),
                emp.getMedicalInsuranceAnnual(),
                emp.getRemoteAreaAllowance(),
                emp.isDisabledExemption(),
                emp.getConsultantTdsRate(),
                item.getWorkingDays(),
                item.getAbsentDays(),
                item.getOvertimeHours(),
                item.getNightShiftAllowance(),
                item.getBonus(),
                item.getFestivalBonus(),
                item.getAdvanceRecovery(),
                item.getOtherDeductions(),
                manualTdsOverride
        ));

        item.setBasicSalary(calc.proratedBasic());
        item.setAllowances(calc.proratedAllowances());
        item.setOvertimePay(calc.overtimePay());
        item.setNightShiftAllowance(calc.nightShiftAllowance());
        item.setBonus(calc.bonus());
        item.setFestivalBonus(calc.festivalBonus());
        item.setGrossSalary(calc.grossSalary());
        item.setSsfEmployee(calc.ssfEmployee());
        item.setSsfEmployer(calc.ssfEmployer());
        item.setPfEmployee(calc.pfEmployee());
        item.setPfEmployer(calc.pfEmployer());
        item.setCitDeduction(calc.citDeduction());
        item.setSstTax(calc.sstTax());
        item.setIncomeTaxTds(calc.incomeTaxTds());
        item.setTdsTax(calc.monthlyTds());
        item.setFemaleTaxRebate(calc.femaleTaxRebate());
        item.setAnnualTaxableIncome(calc.annualTaxableIncome());
        item.setAdvanceRecovery(calc.advanceRecovery());
        item.setOtherDeductions(calc.otherDeductions());
        item.setNetSalary(calc.netSalary());
    }

    @Transactional
    public PayrollRunDetail approvePayroll(Long id) {
        HrPayrollRun run = payrollRunRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("PayrollRun", id));
        if (run.getStatus() != HrPayrollRun.Status.DRAFT) {
            throw ApiException.invalidTransition("Only DRAFT payroll runs can be approved");
        }
        run.recomputeTotals();
        run.setStatus(HrPayrollRun.Status.APPROVED);
        run.setApprovedBy(CurrentUser.username());
        run.setApprovedAt(Instant.now());

        // Apply advance EMI recoveries FIFO on each employee's active advances
        Map<String, BigDecimal> expenseByDept = new LinkedHashMap<>();
        for (HrPayrollItem item : run.getItems()) {
            String dept = resolveDepartmentCode(item.getDepartmentCode(), item.getDepartmentName());
            BigDecimal itemCost = item.getGrossSalary()
                    .add(item.getSsfEmployer())
                    .add(item.getPfEmployer());
            expenseByDept.merge(dept, itemCost, BigDecimal::add);

            if (item.getAdvanceRecovery() != null && item.getAdvanceRecovery().signum() > 0) {
                BigDecimal toRecover = item.getAdvanceRecovery();
                List<HrSalaryAdvance> empAdvances = salaryAdvanceRepository
                        .findByEmployeeIdAndStatusInOrderByAdvanceDateAscIdAsc(
                                item.getEmployee().getId(), ACTIVE_ADVANCE_STATUSES);
                for (HrSalaryAdvance adv : empAdvances) {
                    if (toRecover.signum() <= 0) break;
                    BigDecimal apply = toRecover.min(adv.getRemainingAmount());
                    adv.setRecoveredAmount(adv.getRecoveredAmount().add(apply));
                    adv.setRemainingAmount(adv.getRemainingAmount().subtract(apply));
                    adv.setStatus(adv.getRemainingAmount().signum() <= 0
                            ? HrSalaryAdvance.Status.SETTLED
                            : HrSalaryAdvance.Status.RECOVERING);
                    salaryAdvanceRepository.save(adv);
                    toRecover = toRecover.subtract(apply);
                }
            }
        }

        Long jeId = accountingBridgeService.onPayrollApproved(
                run.getId(), run.getRunNumber(), run.getPeriodLabel(),
                expenseByDept,
                run.getTotalGross(),
                run.getTotalSsfEmployee(), run.getTotalSsfEmployer(),
                run.getTotalPfEmployee(), run.getTotalPfEmployer(),
                run.getTotalCit(), run.getTotalTds(),
                run.getTotalAdvanceRecovery(), run.getTotalDeductions(),
                run.getTotalNetPay()
        );
        run.setJournalEntryId(jeId);
        auditService.record(MODULE, "PAYROLL_APPROVE", "HrPayrollRun", id,
                "Approved payroll " + run.getRunNumber() + " (JE #" + jeId + ")", null, null);
        return PayrollRunDetail.from(run);
    }

    @Transactional
    public PayrollRunDetail markPayrollPaid(Long id, PayrollPayRequest req) {
        HrPayrollRun run = payrollRunRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("PayrollRun", id));
        if (run.getStatus() != HrPayrollRun.Status.APPROVED) {
            throw ApiException.invalidTransition("Payroll must be APPROVED before disbursement");
        }
        Long payAccId = req != null ? req.paymentAccountId() : null;
        run.setStatus(HrPayrollRun.Status.PAID);
        run.setPaidBy(CurrentUser.username());
        run.setPaidAt(Instant.now());
        run.setPaymentAccountId(payAccId);

        Long payJeId = accountingBridgeService.onPayrollPaid(
                run.getId(), run.getRunNumber(), run.getPeriodLabel(),
                run.getTotalNetPay(), payAccId
        );
        run.setPaymentJournalEntryId(payJeId);
        auditService.record(MODULE, "PAYROLL_PAY", "HrPayrollRun", id,
                "Disbursed payroll " + run.getRunNumber() + " (" + run.getTotalNetPay() + ", JE #" + payJeId + ")", null, null);
        return PayrollRunDetail.from(run);
    }

    @Transactional
    public PayrollRunDetail remitSsf(Long id, StatutoryRemitRequest req) {
        HrPayrollRun run = payrollRunRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("PayrollRun", id));
        if (run.getStatus() != HrPayrollRun.Status.APPROVED && run.getStatus() != HrPayrollRun.Status.PAID) {
            throw ApiException.invalidTransition("Payroll must be APPROVED or PAID to remit SSF / PF / CIT");
        }
        if (run.isSsfRemitted()) {
            throw ApiException.conflict("SSF / PF / CIT has already been remitted for " + run.getRunNumber());
        }
        BigDecimal totalStatutory = run.getTotalSsfEmployee().add(run.getTotalSsfEmployer())
                .add(run.getTotalPfEmployee()).add(run.getTotalPfEmployer())
                .add(run.getTotalCit());
        if (totalStatutory.signum() <= 0) {
            throw ApiException.badRequest("No SSF / PF / CIT amount payable for this payroll run");
        }
        Long jeId = accountingBridgeService.onPayrollSsfRemitted(
                run.getId(), run.getRunNumber(), run.getPeriodLabel(),
                totalStatutory, req.paymentAccountId(), req.voucherRef().trim());
        run.setSsfRemitted(true);
        run.setSsfRemittedBy(CurrentUser.username());
        run.setSsfRemittedAt(Instant.now());
        run.setSsfVoucherRef(req.voucherRef().trim());
        run.setSsfJournalEntryId(jeId);
        auditService.record(MODULE, "PAYROLL_SSF_REMIT", "HrPayrollRun", id,
                "Remitted SSF/PF/CIT " + totalStatutory + " for " + run.getRunNumber() + " [Ref: " + req.voucherRef() + "]", null, null);
        return PayrollRunDetail.from(run);
    }

    @Transactional
    public PayrollRunDetail remitTds(Long id, StatutoryRemitRequest req) {
        HrPayrollRun run = payrollRunRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("PayrollRun", id));
        if (run.getStatus() != HrPayrollRun.Status.APPROVED && run.getStatus() != HrPayrollRun.Status.PAID) {
            throw ApiException.invalidTransition("Payroll must be APPROVED or PAID to deposit IRD e-TDS");
        }
        if (run.isTdsRemitted()) {
            throw ApiException.conflict("IRD e-TDS has already been deposited for " + run.getRunNumber());
        }
        if (run.getTotalTds().signum() <= 0) {
            throw ApiException.badRequest("No TDS / SST amount payable for this payroll run");
        }
        Long jeId = accountingBridgeService.onPayrollTdsRemitted(
                run.getId(), run.getRunNumber(), run.getPeriodLabel(),
                run.getTotalTds(), req.paymentAccountId(), req.voucherRef().trim());
        run.setTdsRemitted(true);
        run.setTdsRemittedBy(CurrentUser.username());
        run.setTdsRemittedAt(Instant.now());
        run.setTdsVoucherRef(req.voucherRef().trim());
        run.setTdsJournalEntryId(jeId);
        auditService.record(MODULE, "PAYROLL_TDS_REMIT", "HrPayrollRun", id,
                "Deposited IRD e-TDS " + run.getTotalTds() + " for " + run.getRunNumber() + " [Ref: " + req.voucherRef() + "]", null, null);
        return PayrollRunDetail.from(run);
    }

    private static String resolveDepartmentCode(String explicitCode, String deptName) {
        if (StringUtils.hasText(explicitCode)) return explicitCode.trim().toUpperCase();
        if (!StringUtils.hasText(deptName)) return "HR";
        String n = deptName.trim().toLowerCase();
        if (n.contains("lab") || n.contains("path") || n.contains("micro") || n.contains("biochem") || n.contains("hemat")) return "LAB";
        if (n.contains("opd") || n.contains("outpatient") || n.contains("consult")) return "OPD";
        if (n.contains("ipd") || n.contains("ward") || n.contains("nurs") || n.contains("icu") || n.contains("inpatient")) return "IPD";
        if (n.contains("pharm") || n.contains("dispens")) return "PHARMACY";
        if (n.contains("radio") || n.contains("xray") || n.contains("x-ray") || n.contains("usg") || n.contains("imag")) return "RADIOLOGY";
        if (n.contains("derm") || n.contains("skin")) return "DERMATOLOGY";
        if (n.contains("dent")) return "DENTAL";
        if (n.contains("admin") || n.contains("account") || n.contains("front") || n.contains("recept")) return "ADMIN";
        return "HR";
    }

    private static String defaultCheckInForShift(HrEmployee.ShiftCode shift) {
        return switch (shift) {
            case MORNING -> "07:00";
            case EVENING -> "14:00";
            case NIGHT -> "20:00";
            default -> "09:00";
        };
    }

    private static String trimToNull(String s) {
        return StringUtils.hasText(s) ? s.trim() : null;
    }

    private static String nvlStr(String s) {
        return s != null ? s : "";
    }
}
