-- ---------------------------------------------------------------------------
-- V118  Re-stamp ipd_charge rows that the midnight bed-tariff job attributed
--       to the wrong organization.
--
--      Cause: IpdService.scheduledMidnightBedCharges ran on a scheduler thread
--      with no TenantContext. The Hibernate tenantFilter is enabled on the
--      Session only by TenantFilterInterceptor for HTTP requests, so the job's
--      findByStatus('ADMITTED') loaded every clinic's inpatients at once, and
--      each IpdCharge it saved went through IpdCharge's @PrePersist fallback
--      `tenant != null ? tenant : 1L` — every automatically posted bed charge
--      therefore belongs to organization 1, whatever clinic the admission is
--      in. Effects: clinic 1's folio reports include other clinics' bed
--      charges; the owning clinic cannot see or void them (the filter hides
--      them), although its admission's running_charges_total did include the
--      amount, so the admission-level totals are right and need no repair.
--
--      A charge is a line on exactly one admission's folio, so the admission
--      is the source of truth for ownership: copy its organization_id back.
--      Column names are those of V103 (ipd_charge.admission_id ->
--      ipd_admission.id, both tables carry organization_id BIGINT NOT NULL).
--      Idempotent — the WHERE clause makes a second run a no-op. The code fix
--      shipped alongside (explicit organizationId from the admission, per-org
--      scheduler loop, TenantContext.require() with no fallback) stops the
--      drift recurring.
-- ---------------------------------------------------------------------------
UPDATE ipd_charge c
JOIN ipd_admission a ON a.id = c.admission_id
SET c.organization_id = a.organization_id
WHERE c.organization_id <> a.organization_id;
