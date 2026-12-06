-- ---------------------------------------------------------------------------
-- V117  Scheduler lock table; audit_log rows may belong to no organization.
--
--      scheduler_lock backs np.com.lims.common.scheduling.SchedulerLock. The
--      backend has eleven @Scheduled jobs and, until now, nine of them had no lock at
--      all — safe only because exactly one container has ever run. A second
--      instance (a rolling deploy, a scale-out, a jar started by hand against
--      production) would issue every subscription invoice twice, text every
--      reminder twice and file every IRD submission twice. One row per job
--      name; a node takes the row with a single INSERT ... ON DUPLICATE KEY
--      UPDATE when it is free or expired, and releases it by setting
--      locked_until back to NOW(6). All comparisons are against the database
--      clock, so node clock drift cannot grant two nodes the same lock.
--      locked_by is hostname:pid, the same identity SmsCampaignWorker and
--      PatientImportWorker already write into their claimed_by columns. No
--      created_at/updated_at here on purpose: the row is a mutex, not a record.
--
--      audit_log.organization_id was made NOT NULL in V36 and AuditLog's
--      @PrePersist papered over the cases with no tenant by stamping
--      organization 1. Those cases are real — platform-admin actions under
--      /platform/**, and every state change made by a scheduled job before it
--      sets a TenantContext — and attributing them to whichever clinic happens
--      to be id 1 is a tenant leak in the one table whose whole point is
--      accountability (that clinic's admins see, in their own audit screen,
--      rows about actions they never took). NULL is the honest value for a
--      system-scope row. The tenantFilter condition (organization_id = :tenantId)
--      already excludes NULL rows from every per-clinic read, and TenantGuard
--      rejects a NULL-owned row on a by-id read, so nothing new leaks the other
--      way. Existing rows are left as they are: there is no way to tell which
--      of organization 1's entries were genuinely its own.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS scheduler_lock (
    name         VARCHAR(100) NOT NULL,
    locked_until DATETIME(6)  NOT NULL,
    locked_by    VARCHAR(160) NOT NULL,
    PRIMARY KEY (name)
) ENGINE = InnoDB;

-- fk_audit_log_org (V36) and idx_audit_log_org stay; a FOREIGN KEY accepts NULL.
ALTER TABLE audit_log MODIFY organization_id BIGINT NULL;
