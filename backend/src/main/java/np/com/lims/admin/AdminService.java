package np.com.lims.admin;

import np.com.lims.admin.dto.AdminDtos.AuditDetail;
import np.com.lims.admin.dto.AdminDtos.AuditListItem;
import np.com.lims.admin.dto.AdminDtos.CreateUserRequest;
import np.com.lims.admin.dto.AdminDtos.IntegrationStatus;
import np.com.lims.admin.dto.AdminDtos.ResetPasswordRequest;
import np.com.lims.admin.dto.AdminDtos.RoleResponse;
import np.com.lims.admin.dto.AdminDtos.SystemStatusResponse;
import np.com.lims.admin.dto.AdminDtos.UpdateUserRequest;
import np.com.lims.admin.dto.AdminDtos.UserDetail;
import np.com.lims.admin.dto.AdminDtos.UserListItem;
import np.com.lims.auth.RefreshTokenDenylist;
import np.com.lims.backup.BackupRunRepository;
import np.com.lims.backup.entity.BackupRun;
import np.com.lims.catalog.LabTestRepository;
import np.com.lims.common.audit.AuditLog;
import np.com.lims.common.audit.AuditLogRepository;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.department.DepartmentRepository;
import np.com.lims.doctor.DoctorRepository;
import np.com.lims.doctor.entity.Doctor;
import np.com.lims.ird.IrdSubmissionService;
import np.com.lims.messaging.gateway.SmsGateway;
import np.com.lims.messaging.gateway.WhatsAppGateway;
import np.com.lims.payment.OnlinePaymentService;
import np.com.lims.platform.PlanLimitService;
import np.com.lims.rbac.entity.Role;
import np.com.lims.rbac.entity.RoleName;
import np.com.lims.rbac.repository.RoleRepository;
import np.com.lims.settings.LaboratoryProfileService;
import np.com.lims.user.entity.User;
import np.com.lims.user.repository.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class AdminService {

    private static final String MODULE = "ADMIN";
    private static final int EXPORT_LIMIT = 10_000;

    private final AuditLogRepository auditLogRepository;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final np.com.lims.branch.BranchRepository branchRepository;
    private final DoctorRepository doctorRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;
    private final DepartmentRepository departmentRepository;
    private final LabTestRepository labTestRepository;
    private final BackupRunRepository backupRunRepository;
    private final LaboratoryProfileService laboratoryProfileService;
    private final IrdSubmissionService irdSubmissionService;
    private final OnlinePaymentService onlinePaymentService;
    private final SmsGateway smsGateway;
    private final WhatsAppGateway whatsAppGateway;
    private final PlanLimitService planLimitService;
    private final RefreshTokenDenylist refreshTokenDenylist;

    public AdminService(AuditLogRepository auditLogRepository,
                        UserRepository userRepository,
                        RoleRepository roleRepository,
                        np.com.lims.branch.BranchRepository branchRepository,
                        DoctorRepository doctorRepository,
                        PasswordEncoder passwordEncoder,
                        AuditService auditService,
                        DepartmentRepository departmentRepository,
                        LabTestRepository labTestRepository,
                        BackupRunRepository backupRunRepository,
                        LaboratoryProfileService laboratoryProfileService,
                        IrdSubmissionService irdSubmissionService,
                        OnlinePaymentService onlinePaymentService,
                        SmsGateway smsGateway,
                        WhatsAppGateway whatsAppGateway,
                        PlanLimitService planLimitService,
                        RefreshTokenDenylist refreshTokenDenylist) {
        this.auditLogRepository = auditLogRepository;
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.branchRepository = branchRepository;
        this.doctorRepository = doctorRepository;
        this.passwordEncoder = passwordEncoder;
        this.auditService = auditService;
        this.departmentRepository = departmentRepository;
        this.labTestRepository = labTestRepository;
        this.backupRunRepository = backupRunRepository;
        this.laboratoryProfileService = laboratoryProfileService;
        this.irdSubmissionService = irdSubmissionService;
        this.onlinePaymentService = onlinePaymentService;
        this.smsGateway = smsGateway;
        this.whatsAppGateway = whatsAppGateway;
        this.planLimitService = planLimitService;
        this.refreshTokenDenylist = refreshTokenDenylist;
    }

    // ===== super-admin control center ===========================

    @Transactional(readOnly = true)
    public SystemStatusResponse systemStatus() {
        var lab = laboratoryProfileService.require();
        var irdConfig = irdSubmissionService.config();
        List<IntegrationStatus> paymentProviders = onlinePaymentService.providerStatuses().stream()
                .map(s -> new IntegrationStatus(s.provider().name(), s.configured()))
                .toList();
        Page<BackupRun> lastBackup = backupRunRepository.findAllByOrderByStartedAtDesc(PageRequest.of(0, 1));
        BackupRun latest = lastBackup.isEmpty() ? null : lastBackup.getContent().get(0);

        return new SystemStatusResponse(
                lab.getName(), np.com.lims.common.calendar.BikramSambatCalendar.currentFiscalYear(java.time.Instant.now()),
                userRepository.count(), userRepository.countByEnabledTrue(),
                branchRepository.findAllByOrderByNameAsc().size(), branchRepository.findAllByActiveTrueOrderByNameAsc().size(),
                departmentRepository.findAllByOrderByNameAsc().size(), labTestRepository.countByActiveTrue(),
                irdConfig.enabled(), irdConfig.environment(),
                paymentProviders,
                smsGateway.isConfigured(), smsGateway.provider(),
                whatsAppGateway.isConfigured(),
                latest == null ? null : latest.getStartedAt(),
                latest == null ? null : latest.getStatus().name());
    }

    // ===== audit ================================================

    @Transactional(readOnly = true)
    public Page<AuditListItem> searchAudit(String module, String actor, String entityType, String entityId,
                                           Instant from, Instant to, String search, Pageable pageable) {
        Long effectiveBranchId = np.com.lims.common.web.BranchScope.effective(null);
        return auditLogRepository.search(
                trimToNull(module), trimToNull(actor), trimToNull(entityType), trimToNull(entityId),
                from, to, trimToNull(search), effectiveBranchId, pageable).map(AuditListItem::from);
    }

    /**
     * Every audit entry matching the current filters (up to {@link #EXPORT_LIMIT}), for CSV/XML
     * export — the web layer's {@code spring.data.web.pageable.max-page-size} (100) would
     * otherwise silently truncate a naive "just ask for a huge page size" export to 100 rows.
     * Not truly unbounded: a fully unpaged sort over this table can exhaust MySQL's sort buffer
     * on a large audit log (hit live during testing) — narrow the filters if a report needs more
     * than {@link #EXPORT_LIMIT} rows.
     */
    @Transactional(readOnly = true)
    public java.util.List<AuditListItem> exportAudit(String module, String actor, String entityType, String entityId,
                                                      Instant from, Instant to, String search) {
        // The underlying query already hardcodes ORDER BY createdAt DESC — adding a Sort here
        // duplicated that clause (visible in the failing query's SQL log: "...desc,...desc").
        org.springframework.data.domain.Pageable page =
                org.springframework.data.domain.PageRequest.of(0, EXPORT_LIMIT);
        Long effectiveBranchId = np.com.lims.common.web.BranchScope.effective(null);
        return auditLogRepository.search(
                trimToNull(module), trimToNull(actor), trimToNull(entityType), trimToNull(entityId),
                from, to, trimToNull(search), effectiveBranchId, page)
                .map(AuditListItem::from).getContent();
    }

    @Transactional(readOnly = true)
    public AuditDetail auditDetail(Long id) {
        AuditLog entry = TenantGuard.owned(auditLogRepository.findById(id), AuditLog::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Audit entry", id));
        Long restrictedBranchId = CurrentUser.branchId();
        if (restrictedBranchId != null) {
            boolean sameBranchActor = userRepository.findByUsernameIgnoreCaseAndOrganizationId(
                            entry.getActor(), entry.getOrganizationId())
                    .map(u -> u.getHomeBranch() != null && restrictedBranchId.equals(u.getHomeBranch().getId()))
                    .orElse(false);
            if (!sameBranchActor) {
                throw ApiException.notFound("Audit entry", id);
            }
        }
        return AuditDetail.from(entry);
    }

    @Transactional(readOnly = true)
    public List<String> auditModules() {
        return auditLogRepository.distinctModules();
    }

    // ===== roles ===============================================

    @Transactional(readOnly = true)
    public List<RoleResponse> roles() {
        return roleRepository.findAllByOrderByNameAsc().stream()
                .filter(role -> canAssignRole(role.getName()))
                .map(RoleResponse::from)
                .toList();
    }

    // ===== users ==============================================

    @Transactional(readOnly = true)
    public Page<UserListItem> searchUsers(String query, boolean enabledOnly, Pageable pageable) {
        return userRepository.search(trimToNull(query), enabledOnly, CurrentUser.branchId(), pageable)
                .map(UserListItem::from);
    }

    @Transactional(readOnly = true)
    public UserDetail getUser(Long id) {
        return UserDetail.from(loadUser(id));
    }

    @Transactional
    public UserDetail createUser(CreateUserRequest request) {
        planLimitService.requireUserCapacity(userRepository.count());
        String username = request.username().trim();
        Long orgId = TenantContext.require();
        // Org-scoped, not global — usernames/emails are only unique WITHIN an organization by
        // design (every clinic can have its own "admin"); the plain existsByUsernameIgnoreCase/
        // existsByEmailIgnoreCase overloads are NOT tenant-filtered (confirmed live: they were
        // wrongly blocking a clinic from using a username/email another, unrelated clinic already
        // had) — see UserRepository's javadoc.
        if (userRepository.existsByUsernameIgnoreCaseAndOrganizationId(username, orgId)) {
            throw ApiException.conflict("Username " + username + " is already taken");
        }
        if (userRepository.existsByEmailIgnoreCaseAndOrganizationId(request.email().trim(), orgId)) {
            throw ApiException.conflict("Email " + request.email() + " is already in use");
        }
        User user = User.create(username, request.email().trim().toLowerCase(),
                passwordEncoder.encode(request.password()), request.fullName().trim(),
                trimToNull(request.phone()));
        Set<Role> roles = resolveRoles(request.roleNames());
        roles.forEach(user::addRole);
        user.setHomeBranch(resolveBranch(request.homeBranchId()));
        user.setDoctor(resolveDoctorLink(roles, request.doctorId()));
        User saved = userRepository.save(user);
        auditService.record(MODULE, "USER_CREATE", "User", saved.getId(),
                "Created user " + username + " with roles " + request.roleNames(), null, UserDetail.from(saved));
        return UserDetail.from(saved);
    }

    @Transactional
    public UserDetail updateUser(Long id, UpdateUserRequest request) {
        User user = loadUser(id);
        assertCanManageUser(user);
        UserDetail before = UserDetail.from(user);
        user.updateProfile(request.fullName().trim(), request.email().trim().toLowerCase(),
                trimToNull(request.phone()));
        Set<Role> newRoles = resolveRoles(request.roleNames());
        user.getRoles().clear();
        newRoles.forEach(user::addRole);
        user.setHomeBranch(resolveBranch(request.homeBranchId()));
        user.setDoctor(resolveDoctorLink(newRoles, request.doctorId()));
        auditService.record(MODULE, "USER_UPDATE", "User", id,
                "Updated user " + user.getUsername(), before, UserDetail.from(user));
        return UserDetail.from(user);
    }

    @Transactional
    public UserDetail setUserEnabled(Long id, boolean enabled) {
        User user = loadUser(id);
        assertCanManageUser(user);
        if (!enabled && user.getUsername().equalsIgnoreCase(CurrentUser.username())) {
            throw ApiException.conflict("You cannot deactivate your own account");
        }
        user.setEnabled(enabled);
        auditService.record(MODULE, enabled ? "USER_ENABLE" : "USER_DISABLE", "User", id,
                (enabled ? "Enabled" : "Disabled") + " user " + user.getUsername(), null, null);
        return UserDetail.from(user);
    }

    /**
     * Sets a new password on someone else's account and <b>revokes every refresh token that account
     * already holds</b>. An admin resetting a password is usually doing it <em>because</em> the
     * account is suspected compromised or the person has left, so leaving the existing sessions
     * rotatable for another seven days defeated the action; {@code setUserEnabled(false)} was the
     * only control that actually took effect immediately.
     *
     * <p>The new password must satisfy the same {@code @StrongPassword} policy as a self-serve
     * reset — see {@code AdminDtos.ResetPasswordRequest}.
     */
    @Transactional
    public void resetPassword(Long id, ResetPasswordRequest request) {
        User user = loadUser(id);
        assertCanManageUser(user);
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        refreshTokenDenylist.revokeAllForUser(user.getId());
        auditService.record(MODULE, "USER_PASSWORD_RESET", "User", id,
                "Reset password for user " + user.getUsername(), null, null);
    }

    private Set<Role> resolveRoles(List<String> roleNames) {
        Set<RoleName> wanted = roleNames.stream().map(name -> {
            try {
                return RoleName.valueOf(name);
            } catch (IllegalArgumentException e) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED, "Unknown role: " + name);
            }
        }).collect(Collectors.toSet());
        for (RoleName roleName : wanted) {
            if (!canAssignRole(roleName)) {
                throw ApiException.forbidden("You do not have permission to assign the " + roleName.name() + " role");
            }
        }
        List<Role> found = roleRepository.findByNameIn(wanted);
        if (found.size() != wanted.size()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "One or more roles were not recognised");
        }
        return Set.copyOf(found);
    }

    /**
     * Enforces strict privilege ceiling so clinic/branch admins can never escalate to higher roles.
     * - PLATFORM_ADMIN is never assignable through tenant user management.
     * - SUPER_ADMIN is only assignable by SUPER_ADMIN or PLATFORM_ADMIN.
     * - PATHOLOGY_ADMIN is only assignable by SUPER_ADMIN, PLATFORM_ADMIN, or PATHOLOGY_ADMIN.
     */
    private boolean canAssignRole(RoleName roleName) {
        if (roleName == RoleName.PLATFORM_ADMIN) {
            return false;
        }
        boolean isSuperOrPlatform = CurrentUser.hasAuthority(RoleName.SUPER_ADMIN.authority())
                || CurrentUser.hasAuthority(RoleName.PLATFORM_ADMIN.authority());
        if (roleName == RoleName.SUPER_ADMIN) {
            return isSuperOrPlatform;
        }
        if (roleName == RoleName.PATHOLOGY_ADMIN) {
            return isSuperOrPlatform || CurrentUser.hasAuthority(RoleName.PATHOLOGY_ADMIN.authority());
        }
        return true;
    }

    private void assertCanManageUser(User target) {
        for (Role role : target.getRoles()) {
            if (!canAssignRole(role.getName())) {
                throw ApiException.forbidden("You do not have permission to modify a user with the "
                        + role.getName().name() + " role");
            }
        }
    }

    private User loadUser(Long id) {
        User user = TenantGuard.owned(userRepository.findWithRolesById(id), User::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("User", id));
        Long restrictedBranchId = CurrentUser.branchId();
        if (restrictedBranchId != null) {
            Long targetBranchId = user.getHomeBranch() == null ? null : user.getHomeBranch().getId();
            if (!restrictedBranchId.equals(targetBranchId)) {
                throw ApiException.notFound("User", id);
            }
        }
        return user;
    }

    /**
     * Null = the user gets access to every branch (HQ / roaming staff).
     * A branch-restricted admin can only assign users to their own branch — never null (all branches)
     * and never another branch.
     */
    private np.com.lims.branch.entity.Branch resolveBranch(Long branchId) {
        Long restrictedBranchId = CurrentUser.branchId();
        if (restrictedBranchId != null) {
            if (branchId != null && !restrictedBranchId.equals(branchId)) {
                throw ApiException.forbidden("You can only assign users to your own branch");
            }
            return TenantGuard.owned(branchRepository.findById(restrictedBranchId), np.com.lims.branch.entity.Branch::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Branch", restrictedBranchId));
        }
        if (branchId == null) {
            return null;
        }
        return TenantGuard.owned(branchRepository.findById(branchId), np.com.lims.branch.entity.Branch::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Branch", branchId));
    }

    /**
     * The doctor-portal RBAC scoping (see CurrentUser.doctorId()) only works if a DOCTOR-role
     * login is actually tied to a Doctor record, so that link is required — not optional — for
     * that role, and ignored (forced null) for every other role so a stale/irrelevant link can't
     * survive a role change away from DOCTOR.
     */
    private Doctor resolveDoctorLink(Set<Role> roles, Long doctorId) {
        boolean isDoctorRole = roles.stream().anyMatch(r -> r.getName() == RoleName.DOCTOR);
        if (!isDoctorRole) {
            return null;
        }
        if (doctorId == null) {
            throw ApiException.conflict("A DOCTOR-role user must be linked to a referring doctor record");
        }
        return TenantGuard.owned(doctorRepository.findById(doctorId), Doctor::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Doctor", doctorId));
    }

    private static String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }
}
