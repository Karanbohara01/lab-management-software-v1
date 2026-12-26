package np.com.lims.admin.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import np.com.lims.common.audit.AuditLog;
import np.com.lims.common.audit.AuditLogSummary;
import np.com.lims.security.StrongPassword;
import np.com.lims.rbac.entity.Permission;
import np.com.lims.rbac.entity.Role;
import np.com.lims.user.entity.User;

import java.time.Instant;
import java.util.List;

public final class AdminDtos {

    private AdminDtos() {
    }

    // ===== audit =================================================

    public record AuditListItem(Long id, String actor, String action, String module, String entityType,
                                String entityId, String summary, String ipAddress, Instant createdAt) {
        public static AuditListItem from(AuditLog a) {
            return new AuditListItem(a.getId(), a.getActor(), a.getAction(), a.getModule(), a.getEntityType(),
                    a.getEntityId(), a.getSummary(), a.getIpAddress(), a.getCreatedAt());
        }

        public static AuditListItem from(AuditLogSummary s) {
            return new AuditListItem(s.id(), s.actor(), s.action(), s.module(), s.entityType(),
                    s.entityId(), s.summary(), s.ipAddress(), s.createdAt());
        }
    }

    public record AuditDetail(Long id, String actor, String action, String module, String entityType,
                              String entityId, String summary, String ipAddress, Instant createdAt,
                              String beforeState, String afterState) {
        public static AuditDetail from(AuditLog a) {
            return new AuditDetail(a.getId(), a.getActor(), a.getAction(), a.getModule(), a.getEntityType(),
                    a.getEntityId(), a.getSummary(), a.getIpAddress(), a.getCreatedAt(),
                    a.getBeforeState(), a.getAfterState());
        }
    }

    // ===== roles ================================================

    public record RoleResponse(Long id, String name, String description, List<String> permissions) {
        public static RoleResponse from(Role r) {
            return new RoleResponse(r.getId(), r.getName().name(), r.getDescription(),
                    r.getPermissions().stream().map(Permission::getName).map(Enum::name).sorted().toList());
        }
    }

    // ===== users ===============================================

    public record CreateUserRequest(
            @NotBlank @Size(min = 3, max = 64) String username,
            @NotBlank @Email @Size(max = 160) String email,
            @NotBlank @Size(max = 160) String fullName,
            @Size(max = 32) String phone,
            @NotEmpty List<String> roleNames,
            /** Null = access to every branch (HQ / roaming staff). */
            Long homeBranchId,
            /** Required (and enforced) when roleNames includes DOCTOR — the referring physician this login represents. */
            Long doctorId,
            /**
             * The one password policy, same as self-serve signup and the reset-link flow — see
             * {@link StrongPassword}. Staff accounts are created only through this endpoint and
             * {@code POST /platform/organizations}, so until this annotation replaced a bare
             * {@code @Size(min = 8)} most real passwords in the system were governed by the weaker
             * rule and {@code "aaaaaaaa"} was accepted.
             */
            @StrongPassword String password
    ) {
    }

    public record UpdateUserRequest(
            @NotBlank @Email @Size(max = 160) String email,
            @NotBlank @Size(max = 160) String fullName,
            @Size(max = 32) String phone,
            @NotEmpty List<String> roleNames,
            Long homeBranchId,
            Long doctorId
    ) {
    }

    /** An admin resetting someone else's password answers to the same {@link StrongPassword} policy the user's own reset link does. */
    public record ResetPasswordRequest(@StrongPassword String newPassword) {
    }

    public record UserListItem(Long id, String username, String fullName, String email, List<String> roles,
                               Long homeBranchId, String homeBranchName, Long doctorId, String doctorName,
                               boolean enabled, Instant lastLoginAt) {
        public static UserListItem from(User u) {
            return new UserListItem(u.getId(), u.getUsername(), u.getFullName(), u.getEmail(),
                    u.getRoles().stream().map(r -> r.getName().name()).sorted().toList(),
                    u.getHomeBranch() == null ? null : u.getHomeBranch().getId(),
                    u.getHomeBranch() == null ? null : u.getHomeBranch().getName(),
                    u.getDoctor() == null ? null : u.getDoctor().getId(),
                    u.getDoctor() == null ? null : u.getDoctor().getFullName(),
                    u.isEnabled(), u.getLastLoginAt());
        }
    }

    public record UserDetail(Long id, String username, String fullName, String email, String phone,
                             List<String> roles, Long homeBranchId, String homeBranchName,
                             Long doctorId, String doctorName, boolean enabled,
                             Instant lastLoginAt, Instant createdAt) {
        public static UserDetail from(User u) {
            return new UserDetail(u.getId(), u.getUsername(), u.getFullName(), u.getEmail(), u.getPhone(),
                    u.getRoles().stream().map(r -> r.getName().name()).sorted().toList(),
                    u.getHomeBranch() == null ? null : u.getHomeBranch().getId(),
                    u.getHomeBranch() == null ? null : u.getHomeBranch().getName(),
                    u.getDoctor() == null ? null : u.getDoctor().getId(),
                    u.getDoctor() == null ? null : u.getDoctor().getFullName(),
                    u.isEnabled(), u.getLastLoginAt(), u.getCreatedAt());
        }
    }

    // ----- super-admin control center --------------------------------

    /**
     * One consolidated read for the super-admin control center — organization counts plus every
     * external integration's honest configured/not-configured status, so the whole system's
     * operational posture is visible without clicking through half a dozen separate screens.
     * Every integration field here mirrors what its own dedicated endpoint
     * ({@code GET /ird/config}, {@code GET /payment-gateways}) already reports — nothing new is
     * computed, just gathered in one place.
     */
    public record SystemStatusResponse(
            String labName, String fiscalYear,
            long totalUsers, long activeUsers, long totalBranches, long activeBranches,
            long totalDepartments, long activeTests,
            boolean irdConfigured, String irdEnvironment,
            List<IntegrationStatus> paymentProviders,
            boolean smsConfigured, String smsProvider,
            boolean whatsappConfigured,
            Instant lastBackupAt, String lastBackupStatus
    ) {
    }

    public record IntegrationStatus(String name, boolean configured) {
    }
}
