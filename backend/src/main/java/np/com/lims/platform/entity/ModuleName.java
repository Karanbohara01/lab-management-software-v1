package np.com.lims.platform.entity;

import np.com.lims.rbac.entity.PermissionName;

import java.util.EnumSet;
import java.util.Set;

/**
 * Product modules a clinic can be entitled to. {@code CORE} is always on and is never offered as
 * a toggle; every other value is optional and is picked per clinic by a platform super admin.
 *
 * <p>{@link #of(PermissionName)} assigns every {@link PermissionName} to exactly one module, so
 * that a later task can intersect a user's role permissions with their clinic's enabled modules.
 */
public enum ModuleName {
    CORE, PATHOLOGY, PHARMACY, RADIOLOGY, OPD, IPD, DENTAL, DERMATOLOGY, PHYSIOTHERAPY, IVF, BILLING, ACCOUNTING,
    INVENTORY, HR, COMMISSION, COMMUNICATION, APPOINTMENTS;

    /**
     * Maps a permission to its module, per the module catalogue table. This is an exhaustive
     * {@code switch} with no {@code default} branch on purpose: adding a {@link PermissionName}
     * constant without extending this switch is then a compile error, which is the earliest
     * possible point to catch a permission that would otherwise be silently unreachable through
     * module entitlement. Do not add a {@code default} case.
     */
    public static ModuleName of(PermissionName permission) {
        return switch (permission) {
            case PATIENT_READ, PATIENT_WRITE, PATIENT_CONFIDENTIAL, PATIENT_MERGE, PATIENT_IMPORT,
                    USER_READ, USER_WRITE,
                    ROLE_READ, ROLE_WRITE,
                    SETTINGS_READ, SETTINGS_WRITE,
                    AUDIT_READ,
                    NOTIFICATION_READ,
                    BRANCH_READ, BRANCH_WRITE,
                    DEPARTMENT_READ, DEPARTMENT_WRITE,
                    BACKUP_READ, BACKUP_MANAGE,
                    INQUIRY_READ, INQUIRY_MANAGE,
                    REPORTING_READ,
                    DOCTOR_READ, DOCTOR_WRITE,
                    PLATFORM_MANAGE -> CORE;

            case LAB_ORDER_READ, LAB_ORDER_WRITE,
                    SAMPLE_READ, SAMPLE_COLLECT, SAMPLE_RECEIVE, SAMPLE_REJECT,
                    RESULT_READ, RESULT_ENTER, RESULT_VERIFY, RESULT_APPROVE, RESULT_AMEND,
                    REPORT_READ, REPORT_GENERATE, REPORT_DELIVER, REPORT_TEMPLATE_MANAGE,
                    TEST_CATALOG_READ, TEST_CATALOG_WRITE -> PATHOLOGY;

            case PHARMACY_READ, PHARMACY_DISPENSE, PHARMACY_MANAGE,
                    PHARMACY_PURCHASE, PHARMACY_CATALOG, PHARMACY_NARCOTICS,
                    PHARMACY_WARD_INDENT -> PHARMACY;

            case RADIOLOGY_READ, RADIOLOGY_WRITE, RADIOLOGY_ACQUIRE, RADIOLOGY_REPORT,
                    RADIOLOGY_VERIFY -> RADIOLOGY;

            case OPD_READ, OPD_WRITE, OPD_TRIAGE, OPD_CONSULT -> OPD;

            case IPD_READ, IPD_WRITE, IPD_ADMIT, IPD_CLINICAL, IPD_DISCHARGE, IPD_BILLING -> IPD;

            case DENTAL_READ, DENTAL_WRITE, DENTAL_CLINICAL, DENTAL_BILLING -> DENTAL;

            case DERMATOLOGY_READ, DERMATOLOGY_WRITE, DERMATOLOGY_CLINICAL,
                    DERMATOLOGY_BILLING -> DERMATOLOGY;

            case PHYSIO_READ, PHYSIO_WRITE, PHYSIO_CLINICAL,
                    PHYSIO_BILLING -> PHYSIOTHERAPY;

            case IVF_READ, IVF_WRITE, IVF_CLINICAL,
                    IVF_BILLING -> IVF;

            case INVOICE_READ, INVOICE_WRITE, INVOICE_CANCEL,
                    PAYMENT_READ, PAYMENT_WRITE,
                    REFUND_REQUEST, REFUND_APPROVE,
                    IRD_SUBMISSION_READ, IRD_SUBMISSION_MANAGE -> BILLING;

            case ACCOUNTING_READ, ACCOUNTING_WRITE, ACCOUNTING_POST, ACCOUNTING_ADMIN -> ACCOUNTING;

            case INVENTORY_READ, INVENTORY_WRITE -> INVENTORY;

            case HR_READ, HR_WRITE, HR_PAYROLL_MANAGE -> HR;

            case COMMISSION_READ, COMMISSION_MANAGE -> COMMISSION;

            case COMMUNICATION_READ, COMMUNICATION_SEND, COMMUNICATION_CAMPAIGN_MANAGE,
                    COMMUNICATION_TEMPLATE_MANAGE, COMMUNICATION_AUTOMATION_MANAGE,
                    COMMUNICATION_CONFIG_MANAGE -> COMMUNICATION;

            case APPOINTMENT_READ, APPOINTMENT_WRITE -> APPOINTMENTS;
        };
    }

    /** Whether this module is the always-on core tier, never presented as a toggle. */
    public boolean isCore() {
        return this == CORE;
    }

    /** Every module a super admin can switch on or off for a clinic, i.e. every value but {@code CORE}. */
    public static Set<ModuleName> optional() {
        return EnumSet.complementOf(EnumSet.of(CORE));
    }
}
