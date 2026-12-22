# The encounter spine

**Date:** 2026-12-22
**Status:** approved (user: "proceed with the best option as far as possible")

## Intent and the why

The system was built as a pathology LIMS and now sells as hospital management software, but its data model is still the one a lab needs. In a lab, `patient + order` is sufficient: someone walks in, leaves a sample, collects a report, and there is no episode of care to speak of. A hospital organises its entire clinical and financial record around the encounter — an OPD visit, an inpatient admission, an emergency attendance — and this codebase has no such concept.

What that absence looks like in the code today:

- **Four parallel visit-like concepts**, sharing nothing: `OpdVisit`, `IpdAdmission`, `DentalVisit`, `DermVisit`. Three of them (`opd_visit`, `dental_visit`, `derm_visit`) are near-identical tables — `visit_number`, `visit_date`, `patient_id`, `doctor_id`, `status`, `payment_status` — written out three separate times by whoever built each module.
- **Ad-hoc point-to-point cross-links** where departments needed to refer to each other: `OpdVisit.linkedIpdAdmissionId`, `RadiologyOrder.ipdAdmissionId`. A mesh that grows a new nullable column per pairing.
- **Pharmacy has no link at all.** `PharmacyPrescription` carries only `patientId`, so a drug dispensed to an inpatient cannot be attributed to the admission it was dispensed for.
- **Money still orbits pathology.** `Invoice` is `lab_order_id` (nullable) + `patient_id`. One admission's bed charges, drugs, imaging and labs have no single thing to hang off, so a consolidated hospital bill cannot be assembled structurally — only by guessing from dates and patient id.

The module entitlement work shipped on 2026-12-20 governs *what a clinic is allowed to reach*. It does not change *how the data is shaped*, which is the part that is still pathology-shaped. No further entitlement work fixes this.

## Goals

1. One row that represents an episode of care, that every department's work can point at.
2. Existing history keeps working and is backfilled, not stranded.
3. A consolidated per-encounter charge rollup becomes expressible as a query rather than a reconstruction.
4. Nothing breaks for the 143 organizations currently live.

## Non-goals

- Rewriting the four visit modules to store their state in the encounter. The three near-duplicate visit tables should eventually collapse into it, but not in this pass.
- Coded diagnosis (ICD-10). Diagnosis is currently five unrelated free-text columns (`admittingDiagnosis`, `finalDiagnosis`, two separate `diagnosis`, `provisional_diagnosis`). That is the natural next piece once the spine exists, and it hangs off the encounter — which is the reason to build the spine first.
- The role vocabulary gap (`LAB_TECHNICIAN`/`PATHOLOGIST`/`SAMPLE_COLLECTION_STAFF` with no nurse, pharmacist or radiologist; roles global so a hospital cannot define its own). Independent of this work.

## Anti-goals

What would make this a failure even if it technically worked:

- **A spine nothing uses.** An `encounter` table that exists, is backfilled, and is referenced by no query is worse than nothing: it is a second source of truth that drifts from the first.
- **A migration that has to be hand-fixed on deploy.** `check-migrations-immutable.sh` exists because a hand-edited V92 once crashed production. The backfill must be re-runnable and must not assume row counts.
- **Breaking the lab.** Pathology is the business that pays for this. A pathology-only clinic must see no behavioural change whatsoever.

## Constraints

- Live: 143 organizations, 163 migrations, production deployed from `remediation/system-audit`.
- The branch has never been through CI; `lint:ci` is already red with 596 pre-existing errors.
- No database is reachable from this environment (app MySQL on 3307 is down, Docker stopped), so the migration cannot be executed here. It must be written to be correct unexecuted, and verifiable by reading.
- Multi-tenancy is a Hibernate `@Filter`, enabled per request. A new tenant-owned entity must carry `@Filter(tenantFilter)`, and any `findById` on it needs `TenantGuard.owned`.
- Document numbers must use `SequenceService` with a matching `UNIQUE(organization_id, number)`, per the standing audit check.

## Approaches

**A. Collapse the visit tables into `encounter`.** `opd_visit`, `dental_visit` and `derm_visit` are near-duplicates, so make `encounter` the one table and keep only department-specific detail beside it; `ipd_admission` keeps its ward/bed detail and points at an encounter.

*Trades off:* the cleanest end state, and removes the triplication outright. But it rewrites four modules' services and every endpoint that reads them, against a live schema, with no database available to test the data move. That is the rewrite this explicitly is not.

**B. `encounter` as a spine above the existing tables.** New table; the four visit tables and the order/invoice tables gain a nullable `encounter_id`. Department-specific detail stays where it is.

*Trades off:* leaves the triplication in place and means two rows exist per visit for a while. But it is purely additive, backfills cleanly, breaks nothing, and is the same shape FHIR uses (an `Encounter` resource with department detail referencing it). The triplication can collapse into it later, module by module, without another schema change.

**C. Reuse `ipd_admission` as the spine**, since it is the richest of the four.

*Trades off:* no new table. But it means an OPD visit is stored as an "admission", which is wrong in the domain, confusing in every report, and carries ward/bed columns that can never apply. Rejected.

**Chosen: B.** It is the only one that satisfies the constraint of not breaking a live system with no test database, and it reaches the same destination as A without needing to arrive all at once.

## The design

### `encounter`

One row per episode of care.

- `id`, `organization_id`, `branch_id`
- `encounter_number` — from `SequenceService`, with `UNIQUE (organization_id, encounter_number)`
- `patient_id`
- `type` — `OPD`, `IPD`, `EMERGENCY`, `DAY_CARE`, `DENTAL`, `DERMATOLOGY`, `LAB_ONLY`
- `status` — `OPEN`, `CLOSED`, `CANCELLED`
- `started_at`, `ended_at`
- `attending_doctor_id`, `department_id`
- `origin_type`, `origin_id` — which existing row this encounter was created from, with `UNIQUE (organization_id, origin_type, origin_id)`

`origin_type`/`origin_id` earn their place by making the backfill **idempotent**: the migration can insert only where no encounter already exists for that source row, and the unique constraint makes a double-backfill impossible rather than merely unlikely. Given the constraint that this cannot be executed before it ships, that guarantee is worth a column.

`LAB_ONLY` is what a pathology clinic's walk-in lab order gets. It means a pathology-only clinic is describable in the same vocabulary without pretending it runs an OPD, and is why the lab sees no behavioural change.

### `encounter_id` added, nullable, to

`opd_visit`, `ipd_admission`, `dental_visit`, `derm_visit` (child points at its spine row), and `lab_order`, `radiology_order`, `pharmacy_prescription`, `invoice` (work points at the episode it belongs to).

Nullable because the column has to exist before anything populates it, and because a lab order genuinely may not belong to an encounter. Existing `linkedIpdAdmissionId` and `ipdAdmissionId` columns stay: they are what the backfill reads, and removing them is a separate change.

### Backfill

One encounter per existing `ipd_admission`, `opd_visit`, `dental_visit` and `derm_visit` row, typed accordingly, then the children linked back to their new encounter. `radiology_order.ipd_admission_id` and `opd_visit.linked_ipd_admission_id` are used to attach that work to the admission's encounter rather than creating a second one.

Encounter numbers for backfilled rows are derived from the source row's existing number rather than drawn from the sequence, so the migration does not depend on sequence state and stays re-runnable.

### Java

`EncounterType`, `EncounterStatus`, `Encounter` (with `@Filter(tenantFilter)`), `EncounterRepository`, `EncounterService` — open, close, find-for-patient, and the per-encounter charge rollup that is the first real consumer.

## What's left to the builder

- Whether `LAB_ONLY` encounters are created for existing lab orders in the backfill, or only for new ones. Proposal: only new ones — backfilling an encounter for every historical lab order would manufacture millions of rows for pathology clinics that gain nothing from them.
- Exact index set beyond the two unique constraints; `(organization_id, patient_id, started_at)` is the obvious read path.

## Status

Delivered:

- **V164** — the `encounter` table, `encounter_id` on eight tables, and the backfill, including
  adoption of all three of V106's `ipd_admission_id` links. Unexecuted: no database was reachable.
- **Java model** — `EncounterType`, `EncounterStatus`, `Encounter`, `EncounterRepository`,
  `EncounterService`. 22 tests; the Kathmandu-timezone assertion is mutation-verified, which
  mattered because this machine's default zone *is* Asia/Kathmandu and the test would otherwise
  have passed against `systemDefault()` by accident.
- **IPD wired** — admission opens an episode, `finalizeDischarge` closes it. Uses `openUnchecked`
  rather than the strict `openFor`, because V164 backfills stale `ADMITTED` rows as OPEN episodes
  and enforcing one-open-episode-per-type on day one would reject re-admission of any patient a
  clinic never formally discharged.
- **V165** — the hospital role vocabulary: `HOSPITAL_ADMINISTRATOR`, `NURSE`, `WARD_INCHARGE`,
  `PHARMACIST`, `RADIOLOGIST`, `RADIOLOGY_TECHNOLOGIST`, with money and clinical sign-off kept out
  of nursing and reporting kept out of radiography. `HospitalRoleVocabularyTest` also adds an
  enum-versus-migration drift guard that did not previously exist.

## Follow-on, in order

1. **Wire the remaining departments** — OPD, dental and dermatology open and close episodes the way
   IPD now does. Until then their backfilled encounters exist but stop being maintained, which is
   the drift this design's anti-goals warn about.
2. **`invoice.encounter_id` populated**, which is what makes a consolidated hospital bill a query.
   The column exists; nothing sets it, because `invoice` had no `ipd_admission_id` for the backfill
   to read.
3. **Coded diagnosis** hanging off the encounter, replacing five unrelated free-text columns
   (`admittingDiagnosis`, `finalDiagnosis`, two separate `diagnosis`, `provisional_diagnosis`).
   This is where ICD-10, insurance claims and HMIS reporting become possible.
4. **Per-organization custom roles.** V165 closed the vocabulary gap, but `role` is still global
   reference data with no `organization_id`, so a hospital cannot define "Ward Nurse, 3rd Floor".
5. **Foreign keys on the `encounter_id` columns**, in a maintenance window, once row counts are
   known.
6. **Collapse `opd_visit`/`dental_visit`/`derm_visit`** into the encounter, one module at a time.
7. **Count patients holding more than one open episode of a type**, clean them up, then switch the
   IPD caller from `openUnchecked` to `openFor`.
