package np.com.lims.hr.service;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.hr.dto.HrDtos.*;
import np.com.lims.hr.entity.*;
import np.com.lims.hr.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Enterprise Hospital HR extensions: 24/7 Duty Roster Planner, Nepal Public Holiday Calendar,
 * Full & Final (F&F) Exit Settlement with Leave Encashment & Gratuity, Employee Self Clock-In/Out,
 * HR/Payroll Analytics, and Annual IRD Salary & Tax Withheld Certificate.
 */
@Service
@Transactional
public class HrEnterpriseService {

    private static final String MODULE = "HR";
    private static final BigDecimal GRATUITY_RATE = new BigDecimal("0.0833");
    private static final BigDecimal THIRTY = BigDecimal.valueOf(30);
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");
    private static final List<HrSalaryAdvance.Status> ACTIVE_ADV_STATUSES =
            List.of(HrSalaryAdvance.Status.DISBURSED, HrSalaryAdvance.Status.RECOVERING);

    private final HrEmployeeRepository employeeRepository;
    private final HrAttendanceRepository attendanceRepository;
    private final HrLeaveBalanceRepository leaveBalanceRepository;
    private final HrSalaryAdvanceRepository advanceRepository;
    private final HrPayrollRunRepository payrollRunRepository;
    private final HrPayrollItemRepository payrollItemRepository;
    private final HrDutyRosterRepository rosterRepository;
    private final HrHolidayRepository holidayRepository;
    private final HrExitSettlementRepository exitSettlementRepository;
    private final AccountingBridgeService accountingBridgeService;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final AppClock appClock;

    public HrEnterpriseService(
            HrEmployeeRepository employeeRepository,
            HrAttendanceRepository attendanceRepository,
            HrLeaveBalanceRepository leaveBalanceRepository,
            HrSalaryAdvanceRepository advanceRepository,
            HrPayrollRunRepository payrollRunRepository,
            HrPayrollItemRepository payrollItemRepository,
            HrDutyRosterRepository rosterRepository,
            HrHolidayRepository holidayRepository,
            HrExitSettlementRepository exitSettlementRepository,
            AccountingBridgeService accountingBridgeService,
            SequenceService sequenceService,
            AuditService auditService,
            AppClock appClock) {
        this.employeeRepository = employeeRepository;
        this.attendanceRepository = attendanceRepository;
        this.leaveBalanceRepository = leaveBalanceRepository;
        this.advanceRepository = advanceRepository;
        this.payrollRunRepository = payrollRunRepository;
        this.payrollItemRepository = payrollItemRepository;
        this.rosterRepository = rosterRepository;
        this.holidayRepository = holidayRepository;
        this.exitSettlementRepository = exitSettlementRepository;
        this.accountingBridgeService = accountingBridgeService;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.appClock = appClock;
    }

    // ==================== 24/7 DUTY ROSTER PLANNER ====================

    @Transactional(readOnly = true)
    public List<DutyRosterResponse> listRoster(LocalDate fromDate, LocalDate toDate) {
        LocalDate from = fromDate != null ? fromDate : appClock.today().with(DayOfWeek.SUNDAY);
        LocalDate to = toDate != null ? toDate : from.plusDays(6);
        Map<Long, HrEmployee> empMap = new HashMap<>();
        for (HrEmployee e : employeeRepository.findAll()) empMap.put(e.getId(), e);

        return rosterRepository.findByRosterDateBetweenOrderByRosterDateAscEmployeeIdAsc(from, to).stream()
                .map(r -> toRosterResponse(r, empMap.get(r.getEmployeeId())))
                .toList();
    }

    public List<DutyRosterResponse> assignRosterBatch(DutyRosterBatchRequest req) {
        if (req.entries() == null || req.entries().isEmpty()) {
            throw ApiException.badRequest("At least one roster entry is required");
        }
        Map<Long, HrEmployee> empMap = new HashMap<>();
        List<DutyRosterResponse> saved = new ArrayList<>();
        for (DutyRosterAssignItem item : req.entries()) {
            HrEmployee emp = empMap.computeIfAbsent(item.employeeId(), id ->
                    TenantGuard.owned(employeeRepository.findById(id), HrEmployee::getOrganizationId)
                            .orElseThrow(() -> ApiException.notFound("Employee", id)));
            String shift = item.shiftCode().trim().toUpperCase();
            HrDutyRoster row = rosterRepository.findByEmployeeIdAndRosterDate(emp.getId(), item.rosterDate())
                    .orElseGet(HrDutyRoster::new);
            row.setEmployeeId(emp.getId());
            row.setRosterDate(item.rosterDate());
            row.setShiftCode(shift);
            row.setWardOrStation(item.wardOrStation() != null && !item.wardOrStation().isBlank()
                    ? item.wardOrStation().trim() : emp.getDepartmentName());
            row.setNotes(item.notes());
            saved.add(toRosterResponse(rosterRepository.save(row), emp));
        }
        auditService.record(MODULE, "ROSTER_ASSIGN", "HrDutyRoster", null,
                "Updated " + saved.size() + " duty roster shift assignment(s)", null, null);
        return saved;
    }

    public List<DutyRosterResponse> copyPreviousWeekRoster(LocalDate targetWeekStart) {
        LocalDate start = targetWeekStart != null ? targetWeekStart : appClock.today();
        LocalDate prevStart = start.minusDays(7);
        LocalDate prevEnd = start.minusDays(1);
        List<HrDutyRoster> prev = rosterRepository.findByRosterDateBetweenOrderByRosterDateAscEmployeeIdAsc(prevStart, prevEnd);
        if (prev.isEmpty()) {
            throw ApiException.badRequest("No roster assignments found in the previous week (" + prevStart + " to " + prevEnd + ").");
        }
        List<DutyRosterAssignItem> items = prev.stream()
                .map(r -> new DutyRosterAssignItem(
                        r.getEmployeeId(),
                        r.getRosterDate().plusDays(7),
                        r.getShiftCode(),
                        r.getWardOrStation(),
                        r.getNotes()))
                .toList();
        return assignRosterBatch(new DutyRosterBatchRequest(items));
    }

    public RosterSyncResult syncRosterToAttendance(LocalDate date) {
        LocalDate target = date != null ? date : appClock.today();
        List<HrDutyRoster> dayRoster = rosterRepository.findByRosterDateBetweenOrderByRosterDateAscEmployeeIdAsc(target, target);
        int synced = 0;
        int skipped = 0;
        for (HrDutyRoster r : dayRoster) {
            if (attendanceRepository.findByEmployeeIdAndAttendanceDate(r.getEmployeeId(), target).isPresent()) {
                skipped++;
                continue;
            }
            HrEmployee emp = TenantGuard.owned(employeeRepository.findById(r.getEmployeeId()), HrEmployee::getOrganizationId)
                    .orElse(null);
            if (emp == null) continue;
            HrAttendance att = new HrAttendance();
            att.setEmployee(emp);
            att.setAttendanceDate(target);
            att.setSource(HrAttendance.Source.MANUAL);
            if ("WEEK_OFF".equalsIgnoreCase(r.getShiftCode())) {
                att.setStatus(HrAttendance.Status.HOLIDAY);
                att.setShiftCode(emp.getDefaultShift());
                att.setNightShift(false);
                att.setRemarks("Scheduled Week-Off from Duty Roster");
            } else {
                att.setStatus(HrAttendance.Status.PRESENT);
                HrEmployee.ShiftCode sc = parseShiftCode(r.getShiftCode(), emp.getDefaultShift());
                att.setShiftCode(sc);
                att.setNightShift(sc == HrEmployee.ShiftCode.NIGHT);
                att.setRemarks("Synced from Duty Roster (" + r.getShiftCode()
                        + (r.getWardOrStation() != null ? " · " + r.getWardOrStation() : "") + ")");
            }
            attendanceRepository.save(att);
            synced++;
        }
        auditService.record(MODULE, "ROSTER_SYNC_ATTENDANCE", "HrDutyRoster", null,
                "Synced " + synced + " roster shift(s) into attendance for " + target + " (skipped " + skipped + " existing)",
                null, null);
        return new RosterSyncResult(target, synced, skipped);
    }

    // ==================== NEPAL PUBLIC HOLIDAY CALENDAR ====================

    @Transactional(readOnly = true)
    public List<HolidayResponse> listHolidays(Integer year) {
        List<HrHoliday> list = (year != null)
                ? holidayRepository.findByHolidayDateBetweenOrderByHolidayDateAsc(
                        LocalDate.of(year, 1, 1), LocalDate.of(year, 12, 31))
                : holidayRepository.findAllByOrderByHolidayDateAsc();
        return list.stream().map(HolidayResponse::from).toList();
    }

    public HolidayResponse saveHoliday(HolidayRequest req) {
        HrHoliday h = holidayRepository.findByHolidayDate(req.holidayDate()).orElseGet(HrHoliday::new);
        h.setHolidayDate(req.holidayDate());
        h.setName(req.name().trim());
        h.setHolidayType(req.holidayType() != null && !req.holidayType().isBlank()
                ? req.holidayType().trim().toUpperCase() : "NATIONAL");
        h.setPaidHoliday(req.paidHoliday() == null || req.paidHoliday());
        h.setNotes(req.notes());
        HrHoliday saved = holidayRepository.save(h);
        auditService.record(MODULE, "HOLIDAY_SAVE", "HrHoliday", saved.getId(),
                "Saved holiday " + saved.getName() + " (" + saved.getHolidayDate() + ")", null, saved);
        return HolidayResponse.from(saved);
    }

    public List<HolidayResponse> seedNepalHolidays(Integer year) {
        int y = year != null ? year : appClock.today().getYear();
        record SeedDef(int month, int day, String name, String type) {}
        List<SeedDef> defaults = List.of(
                new SeedDef(1, 15, "Maghe Sankranti", "FESTIVAL"),
                new SeedDef(2, 19, "Prajatantra Diwas (Democracy Day)", "NATIONAL"),
                new SeedDef(3, 8, "International Women's Day", "NATIONAL"),
                new SeedDef(4, 14, "Nepali New Year (Baisakh 1)", "NATIONAL"),
                new SeedDef(5, 1, "International Labour Day", "NATIONAL"),
                new SeedDef(5, 29, "Ganatantra Diwas (Republic Day)", "NATIONAL"),
                new SeedDef(9, 19, "Sambidhan Diwas (Constitution Day)", "NATIONAL"),
                new SeedDef(10, 18, "Fulpati (Dashain)", "FESTIVAL"),
                new SeedDef(10, 19, "Maha Ashtami (Dashain)", "FESTIVAL"),
                new SeedDef(10, 20, "Maha Navami (Dashain)", "FESTIVAL"),
                new SeedDef(10, 21, "Vijaya Dashami (Dashain Tika)", "FESTIVAL"),
                new SeedDef(11, 8, "Laxmi Puja (Tihar)", "FESTIVAL"),
                new SeedDef(11, 10, "Bhai Tika (Tihar)", "FESTIVAL")
        );
        for (SeedDef d : defaults) {
            LocalDate dt = LocalDate.of(y, d.month(), d.day());
            if (holidayRepository.findByHolidayDate(dt).isEmpty()) {
                HrHoliday h = new HrHoliday();
                h.setHolidayDate(dt);
                h.setName(d.name());
                h.setHolidayType(d.type());
                h.setPaidHoliday(true);
                holidayRepository.save(h);
            }
        }
        return listHolidays(y);
    }

    public void deleteHoliday(Long id) {
        HrHoliday h = TenantGuard.owned(holidayRepository.findById(id), HrHoliday::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Holiday", id));
        holidayRepository.delete(h);
    }

    // ==================== FULL & FINAL (F&F) EXIT SETTLEMENT ====================

    @Transactional(readOnly = true)
    public List<ExitSettlementResponse> listExitSettlements() {
        Map<Long, HrEmployee> empMap = new HashMap<>();
        for (HrEmployee e : employeeRepository.findAll()) empMap.put(e.getId(), e);
        return exitSettlementRepository.findAllByOrderByExitDateDescIdDesc().stream()
                .map(s -> toExitResponse(s, empMap.get(s.getEmployeeId())))
                .toList();
    }

    @Transactional(readOnly = true)
    public ExitSettlementPreview previewExitSettlement(Long employeeId, LocalDate exitDate) {
        HrEmployee emp = TenantGuard.owned(employeeRepository.findById(employeeId), HrEmployee::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Employee", employeeId));
        LocalDate exit = exitDate != null ? exitDate : appClock.today();

        // 1. Final month prorated salary
        int daysInMonth = YearMonth.from(exit).lengthOfMonth();
        int workedDays = Math.min(daysInMonth, Math.max(1, exit.getDayOfMonth()));
        BigDecimal monthlyGross = emp.getBasicSalary().add(emp.getAllowances());
        BigDecimal finalMonthSalary = monthlyGross.multiply(BigDecimal.valueOf(workedDays))
                .divide(BigDecimal.valueOf(daysInMonth), 2, RoundingMode.HALF_UP);

        // 2. Unused Paid Leave Encashment (Annual + Sick remaining days * basic / 30)
        List<HrLeaveBalance> balances = leaveBalanceRepository
                .findByEmployeeIdAndLeaveYearOrderByLeaveTypeAsc(emp.getId(), exit.getYear());
        BigDecimal unusedDays = balances.stream()
                .filter(b -> b.getLeaveType() == HrLeaveRequest.LeaveType.ANNUAL
                        || b.getLeaveType() == HrLeaveRequest.LeaveType.SICK)
                .map(HrLeaveBalance::getRemainingDays)
                .filter(d -> d.signum() > 0)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal dailyBasic = emp.getBasicSalary().divide(THIRTY, 4, RoundingMode.HALF_UP);
        BigDecimal leaveEncashment = dailyBasic.multiply(unusedDays).setScale(2, RoundingMode.HALF_UP);

        // 3. Nepal Labor Act 2074 Section 53 Gratuity (8.33% of basic per completed month for non-SSF staff)
        long completedMonths = emp.getJoinDate() != null && !exit.isBefore(emp.getJoinDate())
                ? ChronoUnit.MONTHS.between(emp.getJoinDate(), exit)
                : 0;
        BigDecimal gratuity = (!emp.isSsfEnrolled() && completedMonths > 0)
                ? emp.getBasicSalary().multiply(GRATUITY_RATE)
                        .multiply(BigDecimal.valueOf(completedMonths))
                        .setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        // 4. Outstanding salary advances
        BigDecimal outstandingAdv = advanceRepository
                .findByEmployeeIdAndStatusInOrderByAdvanceDateAscIdAsc(emp.getId(), ACTIVE_ADV_STATUSES)
                .stream()
                .map(HrSalaryAdvance::getRemainingAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        // 5. Suggested TDS (5% retirement/encashment flat estimate — HR can adjust before settling)
        BigDecimal suggestedTds = leaveEncashment.add(gratuity)
                .multiply(new BigDecimal("0.05")).setScale(2, RoundingMode.HALF_UP);

        BigDecimal net = finalMonthSalary.add(leaveEncashment).add(gratuity)
                .subtract(outstandingAdv).subtract(suggestedTds).max(BigDecimal.ZERO);

        return new ExitSettlementPreview(
                emp.getId(), emp.getEmployeeCode(), emp.getFullName(), emp.getDesignation(),
                emp.getJoinDate(), exit, completedMonths, emp.isSsfEnrolled(),
                finalMonthSalary, unusedDays, leaveEncashment, gratuity,
                outstandingAdv, suggestedTds, net
        );
    }

    public ExitSettlementResponse createExitSettlement(ExitSettlementRequest req) {
        HrEmployee emp = TenantGuard.owned(employeeRepository.findById(req.employeeId()), HrEmployee::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Employee", req.employeeId()));
        int year = req.exitDate().getYear();
        String num = sequenceService.nextOrCreateFormatted("HR_FNF_" + year, "FNF-" + year + "-%04d");

        BigDecimal finalSal = nz(req.finalMonthSalary());
        BigDecimal leaveDays = nz(req.unusedLeaveDays());
        BigDecimal leaveEnc = nz(req.leaveEncashmentAmount());
        BigDecimal gratuity = nz(req.gratuityAmount());
        BigDecimal otherDues = nz(req.otherDues());
        BigDecimal advDed = nz(req.advanceDeduction());
        BigDecimal tdsDed = nz(req.tdsDeduction());
        BigDecimal otherDed = nz(req.otherDeductions());
        BigDecimal net = finalSal.add(leaveEnc).add(gratuity).add(otherDues)
                .subtract(advDed).subtract(tdsDed).subtract(otherDed).max(BigDecimal.ZERO);

        HrExitSettlement s = new HrExitSettlement();
        s.setSettlementNumber(num);
        s.setEmployeeId(emp.getId());
        s.setExitDate(req.exitDate());
        s.setExitType(req.exitType() != null && !req.exitType().isBlank()
                ? req.exitType().trim().toUpperCase() : "RESIGNATION");
        s.setFinalMonthSalary(finalSal);
        s.setUnusedLeaveDays(leaveDays);
        s.setLeaveEncashmentAmount(leaveEnc);
        s.setGratuityAmount(gratuity);
        s.setOtherDues(otherDues);
        s.setAdvanceDeduction(advDed);
        s.setTdsDeduction(tdsDed);
        s.setOtherDeductions(otherDed);
        s.setNetPayable(net);
        s.setPaymentMethod(req.paymentMethod() != null && !req.paymentMethod().isBlank()
                ? req.paymentMethod().trim().toUpperCase() : "BANK_TRANSFER");
        s.setStatus("DRAFT");
        s.setNotes(req.notes());

        HrExitSettlement saved = exitSettlementRepository.save(s);
        if (Boolean.TRUE.equals(req.settleImmediately())) {
            return settleExitSettlement(saved.getId(), saved.getPaymentMethod());
        }
        return toExitResponse(saved, emp);
    }

    public ExitSettlementResponse settleExitSettlement(Long id, String paymentMethod) {
        HrExitSettlement s = TenantGuard.owned(exitSettlementRepository.findById(id), HrExitSettlement::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("ExitSettlement", id));
        if ("SETTLED".equals(s.getStatus())) {
            throw ApiException.conflict("Settlement " + s.getSettlementNumber() + " is already settled.");
        }
        HrEmployee emp = TenantGuard.owned(employeeRepository.findById(s.getEmployeeId()), HrEmployee::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Employee", s.getEmployeeId()));

        if (paymentMethod != null && !paymentMethod.isBlank()) {
            s.setPaymentMethod(paymentMethod.trim().toUpperCase());
        }

        // 1. Update employee exit status
        emp.setExitDate(s.getExitDate());
        emp.setStatus("TERMINATION".equalsIgnoreCase(s.getExitType())
                ? HrEmployee.Status.TERMINATED : HrEmployee.Status.RESIGNED);
        employeeRepository.save(emp);

        // 2. Recover active salary advances up to advanceDeduction
        BigDecimal toRecover = s.getAdvanceDeduction();
        if (toRecover.signum() > 0) {
            List<HrSalaryAdvance> activeAdvances = advanceRepository
                    .findByEmployeeIdAndStatusInOrderByAdvanceDateAscIdAsc(emp.getId(), ACTIVE_ADV_STATUSES);
            for (HrSalaryAdvance adv : activeAdvances) {
                if (toRecover.signum() <= 0) break;
                BigDecimal take = adv.getRemainingAmount().min(toRecover);
                adv.setRecoveredAmount(adv.getRecoveredAmount().add(take));
                adv.setRemainingAmount(adv.getRemainingAmount().subtract(take));
                if (adv.getRemainingAmount().signum() <= 0) {
                    adv.setStatus(HrSalaryAdvance.Status.SETTLED);
                } else {
                    adv.setStatus(HrSalaryAdvance.Status.RECOVERING);
                }
                advanceRepository.save(adv);
                toRecover = toRecover.subtract(take);
            }
        }

        // 3. Post balanced GL voucher via AccountingBridgeService
        BigDecimal grossExpense = s.getNetPayable().add(s.getAdvanceDeduction()).add(s.getTdsDeduction());
        if (accountingBridgeService != null && grossExpense.signum() > 0) {
            Long jeId = accountingBridgeService.onExitSettlementPaid(
                    s.getId(), s.getSettlementNumber(), emp.getFullName(),
                    emp.getDepartmentCode() != null ? emp.getDepartmentCode() : "HR",
                    grossExpense, s.getAdvanceDeduction(), s.getTdsDeduction(),
                    s.getNetPayable(), s.getPaymentMethod(), s.getExitDate());
            s.setJournalEntryId(jeId);
        }

        s.setStatus("SETTLED");
        s.setSettledAt(Instant.now());
        s.setSettledBy(CurrentUser.username());
        HrExitSettlement saved = exitSettlementRepository.save(s);

        auditService.record(MODULE, "EXIT_FNF_SETTLE", "HrExitSettlement", saved.getId(),
                "Settled F&F " + saved.getSettlementNumber() + " for " + emp.getFullName()
                        + ": net payable " + saved.getNetPayable(), null, saved);
        return toExitResponse(saved, emp);
    }

    // ==================== SELF-SERVICE CLOCK-IN / CLOCK-OUT ====================

    public AttendanceResponse selfClock(SelfClockRequest req) {
        Long userId = CurrentUser.userId();
        if (userId == null) {
            throw ApiException.badRequest("No authenticated user session found.");
        }
        HrEmployee emp = employeeRepository.findFirstByUserId(userId)
                .orElseThrow(() -> ApiException.badRequest(
                        "Your login account is not yet linked to an HR Employee profile. Ask HR to link your user in Staff Directory."));
        LocalDate today = appClock.today();
        String nowTime = appClock.instant().atZone(appClock.zone()).toLocalTime().format(HH_MM);
        String action = req.action().trim().toUpperCase();

        HrAttendance att = attendanceRepository.findByEmployeeIdAndAttendanceDate(emp.getId(), today)
                .orElseGet(() -> {
                    HrAttendance a = new HrAttendance();
                    a.setEmployee(emp);
                    a.setAttendanceDate(today);
                    a.setStatus(HrAttendance.Status.PRESENT);
                    a.setShiftCode(emp.getDefaultShift());
                    a.setNightShift(emp.getDefaultShift() == HrEmployee.ShiftCode.NIGHT);
                    a.setSource(HrAttendance.Source.MANUAL);
                    return a;
                });

        if ("IN".equals(action)) {
            if (att.getCheckInTime() == null || att.getCheckInTime().isBlank()) {
                att.setCheckInTime(nowTime);
            }
            att.setStatus(HrAttendance.Status.PRESENT);
        } else if ("OUT".equals(action)) {
            att.setCheckOutTime(nowTime);
            if (att.getCheckInTime() != null && !att.getCheckInTime().isBlank()) {
                try {
                    LocalTime inT = LocalTime.parse(att.getCheckInTime(), HH_MM);
                    LocalTime outT = LocalTime.parse(nowTime, HH_MM);
                    long mins = ChronoUnit.MINUTES.between(inT, outT);
                    if (mins < 0) mins += 24 * 60; // overnight shift
                    if (mins > 8 * 60) {
                        BigDecimal ot = BigDecimal.valueOf(mins - 480)
                                .divide(BigDecimal.valueOf(60), 2, RoundingMode.HALF_UP);
                        att.setOvertimeHours(ot);
                    }
                } catch (Exception ignored) {
                    // ignore non-HH:mm legacy values
                }
            }
        } else {
            throw ApiException.badRequest("Clock action must be IN or OUT.");
        }
        if (req.remarks() != null && !req.remarks().isBlank()) {
            att.setRemarks(req.remarks().trim());
        }
        HrAttendance saved = attendanceRepository.save(att);
        auditService.record(MODULE, "SELF_CLOCK_" + action, "HrAttendance", saved.getId(),
                emp.getFullName() + " clocked " + action + " at " + nowTime, null, null);
        return AttendanceResponse.from(saved);
    }

    // ==================== HR & PAYROLL ANALYTICS ====================

    @Transactional(readOnly = true)
    public HrAnalyticsResponse getAnalytics() {
        List<HrEmployee> all = employeeRepository.findAll();
        List<HrEmployee> active = all.stream().filter(e -> e.getStatus() == HrEmployee.Status.ACTIVE).toList();

        BigDecimal totalBasic = active.stream().map(HrEmployee::getBasicSalary).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalAllow = active.stream().map(HrEmployee::getAllowances).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalCommit = totalBasic.add(totalAllow);
        BigDecimal avgSalary = active.isEmpty()
                ? BigDecimal.ZERO
                : totalCommit.divide(BigDecimal.valueOf(active.size()), 2, RoundingMode.HALF_UP);

        Map<String, List<HrEmployee>> byDept = new LinkedHashMap<>();
        for (HrEmployee e : active) {
            String d = (e.getDepartmentName() != null && !e.getDepartmentName().isBlank())
                    ? e.getDepartmentName() : (e.getDepartmentCode() != null ? e.getDepartmentCode() : "General");
            byDept.computeIfAbsent(d, k -> new ArrayList<>()).add(e);
        }
        List<HrDepartmentCostPoint> deptPoints = byDept.entrySet().stream()
                .map(en -> {
                    BigDecimal sum = en.getValue().stream()
                            .map(e -> e.getBasicSalary().add(e.getAllowances()))
                            .reduce(BigDecimal.ZERO, BigDecimal::add);
                    BigDecimal pct = totalCommit.signum() > 0
                            ? sum.multiply(HUNDRED).divide(totalCommit, 1, RoundingMode.HALF_UP)
                            : BigDecimal.ZERO;
                    return new HrDepartmentCostPoint(en.getKey(), en.getValue().size(), sum, pct);
                })
                .sorted((a, b) -> b.monthlyPayroll().compareTo(a.monthlyPayroll()))
                .toList();

        Map<String, Integer> mixMap = new LinkedHashMap<>();
        for (HrEmployee e : active) {
            mixMap.merge(e.getEmploymentType().name(), 1, Integer::sum);
        }
        List<HrEmploymentMixPoint> mix = mixMap.entrySet().stream()
                .map(en -> new HrEmploymentMixPoint(en.getKey(), en.getValue()))
                .toList();

        List<HrPayrollRun> runs = payrollRunRepository.findAllByOrderByPayYearDescPayMonthDesc().stream()
                .filter(r -> r.getStatus() != HrPayrollRun.Status.CANCELLED)
                .limit(6)
                .toList();
        List<HrPayrollTrendPoint> trend = new ArrayList<>();
        for (int i = runs.size() - 1; i >= 0; i--) {
            HrPayrollRun r = runs.get(i);
            BigDecimal emprStat = r.getTotalSsfEmployer().add(r.getTotalPfEmployer());
            BigDecimal totalCost = r.getTotalGross().add(emprStat);
            trend.add(new HrPayrollTrendPoint(
                    r.getPeriodLabel(), r.getEmployeeCount(),
                    r.getTotalGross(), r.getTotalNetPay(), emprStat, totalCost
            ));
        }

        return new HrAnalyticsResponse(
                active.size(), all.size(), totalBasic, totalAllow, avgSalary,
                deptPoints, trend, mix
        );
    }

    // ==================== ANNUAL IRD TAX CERTIFICATE ====================

    @Transactional(readOnly = true)
    public AnnualTaxCertificateResponse getAnnualTaxCertificate(Long employeeId, Integer year) {
        int y = year != null ? year : appClock.today().getYear();
        HrEmployee emp = TenantGuard.owned(employeeRepository.findById(employeeId), HrEmployee::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Employee", employeeId));

        List<HrPayrollItem> items = payrollItemRepository
                .findByEmployeeIdAndPayrollRunStatusInOrderByPayrollRunPayYearDescPayrollRunPayMonthDesc(
                        emp.getId(), List.of(HrPayrollRun.Status.APPROVED, HrPayrollRun.Status.PAID))
                .stream()
                .filter(i -> i.getPayrollRun() != null && i.getPayrollRun().getPayYear() == y)
                .sorted(Comparator.comparingInt(i -> i.getPayrollRun().getPayMonth()))
                .toList();

        BigDecimal tBasic = BigDecimal.ZERO, tAllow = BigDecimal.ZERO, tBonusOt = BigDecimal.ZERO;
        BigDecimal tGross = BigDecimal.ZERO, tSsfEmp = BigDecimal.ZERO, tSsfEmpr = BigDecimal.ZERO;
        BigDecimal tPfEmp = BigDecimal.ZERO, tCit = BigDecimal.ZERO, tSst = BigDecimal.ZERO;
        BigDecimal tIncTax = BigDecimal.ZERO, tTds = BigDecimal.ZERO, tNet = BigDecimal.ZERO;

        List<AnnualTaxCertificateMonthRow> rows = new ArrayList<>();
        for (HrPayrollItem i : items) {
            tBasic = tBasic.add(nz(i.getBasicSalary()));
            tAllow = tAllow.add(nz(i.getAllowances()));
            tBonusOt = tBonusOt.add(nz(i.getOvertimePay())).add(nz(i.getNightShiftAllowance()))
                    .add(nz(i.getBonus())).add(nz(i.getFestivalBonus()));
            tGross = tGross.add(nz(i.getGrossSalary()));
            tSsfEmp = tSsfEmp.add(nz(i.getSsfEmployee()));
            tSsfEmpr = tSsfEmpr.add(nz(i.getSsfEmployer()));
            tPfEmp = tPfEmp.add(nz(i.getPfEmployee()));
            tCit = tCit.add(nz(i.getCitDeduction()));
            tSst = tSst.add(nz(i.getSstTax()));
            tIncTax = tIncTax.add(nz(i.getIncomeTaxTds()));
            tTds = tTds.add(nz(i.getTdsTax()));
            tNet = tNet.add(nz(i.getNetSalary()));

            rows.add(new AnnualTaxCertificateMonthRow(
                    i.getPayrollRun().getPeriodLabel(),
                    nz(i.getGrossSalary()),
                    nz(i.getSsfEmployee()).add(nz(i.getPfEmployee())),
                    nz(i.getCitDeduction()),
                    nz(i.getSstTax()),
                    nz(i.getIncomeTaxTds()),
                    nz(i.getNetSalary())
            ));
        }

        return new AnnualTaxCertificateResponse(
                y, EmployeeResponse.from(emp), items.size(),
                tBasic, tAllow, tBonusOt, tGross,
                tSsfEmp, tSsfEmpr, tPfEmp, tCit,
                tSst, tIncTax, tTds, tNet, rows
        );
    }

    // ==================== HELPERS ====================

    private static BigDecimal nz(BigDecimal v) {
        return v != null ? v : BigDecimal.ZERO;
    }

    private static HrEmployee.ShiftCode parseShiftCode(String code, HrEmployee.ShiftCode fallback) {
        try {
            return HrEmployee.ShiftCode.valueOf(code.trim().toUpperCase());
        } catch (Exception ex) {
            return fallback != null ? fallback : HrEmployee.ShiftCode.DAY;
        }
    }

    private static DutyRosterResponse toRosterResponse(HrDutyRoster r, HrEmployee emp) {
        return new DutyRosterResponse(
                r.getId(), r.getEmployeeId(),
                emp != null ? emp.getEmployeeCode() : ("EMP-" + r.getEmployeeId()),
                emp != null ? emp.getFullName() : "Employee",
                emp != null ? emp.getDesignation() : "",
                emp != null ? emp.getDepartmentName() : "",
                r.getRosterDate(), r.getShiftCode(), r.getWardOrStation(), r.getNotes()
        );
    }

    private static ExitSettlementResponse toExitResponse(HrExitSettlement s, HrEmployee emp) {
        return new ExitSettlementResponse(
                s.getId(), s.getSettlementNumber(), s.getEmployeeId(),
                emp != null ? emp.getEmployeeCode() : ("EMP-" + s.getEmployeeId()),
                emp != null ? emp.getFullName() : "Employee",
                emp != null ? emp.getDesignation() : "",
                emp != null ? emp.getDepartmentName() : "",
                s.getExitDate(), s.getExitType(),
                s.getFinalMonthSalary(), s.getUnusedLeaveDays(), s.getLeaveEncashmentAmount(),
                s.getGratuityAmount(), s.getOtherDues(), s.getAdvanceDeduction(),
                s.getTdsDeduction(), s.getOtherDeductions(), s.getNetPayable(),
                s.getPaymentMethod(), s.getStatus(), s.getSettledAt(), s.getSettledBy(),
                s.getJournalEntryId(), s.getNotes()
        );
    }
}
