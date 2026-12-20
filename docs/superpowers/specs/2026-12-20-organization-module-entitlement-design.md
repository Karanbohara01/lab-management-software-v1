# Organization-level module entitlement

**Status:** design, awaiting approval
**Date:** 2026-12-20
**Author:** Karan Bohara (with Claude)

## Intent and the why

LabOS is sold as hospital management software, but it is bought by several different kinds of
business: a pathology lab (GM Diagnostic), a full hospital, a polyclinic somewhere between. What a
given clinic can reach today is decided *entirely* by which role its users hold, and roles are
global rows shared by every tenant. There is nothing on `organization` that says what kind of
business it is.

That has three consequences:

1. **The platform operator has no lever.** Onboarding a pathology lab and onboarding a hospital
   differ only by remembering to assign `PATHOLOGY_ADMIN` instead of `LAB_ADMINISTRATOR`. Nothing
   records the intent and nothing enforces it afterwards.
2. **The restriction is one mistake deep.** A pathology tenant whose admin is given
   `LAB_ADMINISTRATOR` — by a later edit, a support action, or a seeding script — silently gains
   pharmacy, radiology, OPD, IPD, dental and dermatology. The clinic's *type* was never written
   down, so nothing can detect that this is wrong.
3. **Role names carry the product meaning, badly.** `LAB_ADMINISTRATOR` is in fact the
   full-hospital administrator (94 permissions, all six clinical modules). `PATHOLOGY_ADMIN` is the
   restricted one (69 permissions, none of the six). The names invert the intuition, and today they
   are the only expression of the distinction.

We want the super admin to choose what kind of clinic they are onboarding, have the system preset
the right modules, let them adjust individual modules for that one clinic, and have all of it
enforced server-side rather than by remembering which role to pick.

## Goals

- The super admin picks an **organization type** at onboarding; the type presets a module set.
- The super admin can **tick or untick individual modules** for a single clinic afterwards, without
  inventing a new type.
- Enforcement is **server-side and automatic** for every existing `@PreAuthorize` — no endpoint
  needs to opt in, and no endpoint can be forgotten.
- Existing tenants keep working **exactly as they do today**, with no behavioural change on deploy.
- The RBAC model is untouched: roles stay global, permissions stay global, no role changes meaning.

## Non-goals

- **Per-tenant role customisation.** Roles remain global reference data (see Approaches, option 3).
- **Tying entitlement to subscription plans.** Commercially attractive and probably a later layer,
  but it cannot express "this one hospital does not want dental" without a plan per clinic, which is
  precisely what was asked for (see Approaches, option 2).
- **Data retention or deletion.** Switching a module off removes *access*. It does not delete,
  archive or hide the rows already captured. Switching it back on restores the previous view.
- **Changing what any existing role contains.** `LAB_ADMINISTRATOR` keeps its 94 permissions.

## Anti-goals

Things that would make this a failure even if it technically works:

- **A live clinic silently losing a module it was using**, because the backfill guessed wrong.
- **Platform operators locking themselves out of their own console** by being filtered like tenants.
- **A second place where authorities are assembled**, so the two drift apart. The single assembly
  point is the property that makes this safe; the design must not spend it.
- **A new permission added in a later migration that no module claims**, silently becoming
  unreachable for every tenant. This is the same class of mistake as the non-retroactive role grant
  already recorded in project memory, and it must be caught by a test rather than in production.

## Constraints

- `role` and `permission` are global reference data. Migrations grant permissions to roles, and that
  grant is a point-in-time snapshot, not a standing rule.
- Effective `GrantedAuthority` values are assembled in exactly one class, `AppUserDetails`
  (`backend/src/main/java/np/com/lims/security/AppUserDetails.java:33-38`), constructed from exactly
  two call sites, both in `AppUserDetailsService`.
- **There is a second, independent permission assembly for the SPA.**
  `CurrentUserResponse.from(User)` (`auth/dto/CurrentUserResponse.java`) reads
  `role.getPermissions()` directly and never touches `AppUserDetails`. It is returned by
  `AuthService.currentUser` (`GET /auth/me`) and by `AuthService.issueTokens` on **login and
  refresh**. `Sidebar.tsx`, `CommandSearch.tsx` and `useModuleAccess` all read that array. An
  earlier draft of this document claimed a single assembly point and was wrong; both paths must be
  filtered or the nav will advertise modules whose every click 403s.
- `JwtAuthenticationFilter` resolves the caller per request via `loadUserById`, so authorities are
  rebuilt on every request. A module change therefore takes effect on the caller's next request;
  there are no stale JWT claims to invalidate and no sessions to revoke.
- There are **96 permissions across 34 name prefixes** today.
- The new table is tenant-owned: `DATETIME(6)` BaseEntity columns, `NOT NULL`, and an FK to
  `organization`, per the conventions the earlier audits established.

## Approaches considered

| # | Approach | Verdict |
|---|----------|---------|
| 1 | Org-level module entitlement, intersected where authorities are assembled | **Chosen** |
| 2 | Entitlement attached to the subscription plan | Deferred — good later ceiling |
| 3 | Per-tenant role clones (`role` becomes tenant-scoped) | Rejected |
| 4 | Frontend-only gating via `useModuleAccess` | Rejected outright |

**Why 1.** It is the only option enforced server-side at a single point. One change binds every
`@PreAuthorize` in the system at once, and it holds regardless of which role a user is mistakenly
given — which is the actual hole. Existing RBAC is untouched. "Fixed types" versus "custom modules"
stops being a fork: the type is a preset button over the module list.

**Why not 2.** Modules would belong to Starter/Professional/Enterprise rather than the clinic.
Tidy commercially and it ties to billing that already exists, but a per-clinic exception requires a
bespoke plan per clinic. Worth layering on later as a *ceiling* — plan sets the maximum, the clinic's
module set picks within it.

**Why not 3.** Most flexible and most expensive. `role` is global today and referenced throughout;
the platform Roles & RBAC screen changes meaning; and it multiplies the grant-drift problem the
Dec-11 audit already found, since every future permission migration would have to reach N copies
instead of one.

**Why not 4.** `useModuleAccess` is display logic. The API would stay open and the restriction would
be a menu that is not there rather than a door that is locked. It fails any security review.

## The design

### Vocabulary

- **Module** — the unit the super admin toggles. A named group of permissions.
- **Organization type** — a named preset over modules. Records intent; is *not* the enforcement
  source.
- **Entitlement** — the set of modules actually enabled for one organization. This *is* the
  enforcement source.

Type is deliberately not authoritative. If it were, "Hospital minus dental" would need a new type.

### Enforcement

In `AppUserDetails`, effective authorities become:

```
role authorities        (ROLE_*)            — never filtered
permission authorities  (PERM_*)            — intersected with the organization's enabled modules
```

Role authorities are not filtered: a user keeps their role identity for the `hasRole` checks and the
dashboard dispatch, and only their *reach* narrows.

```java
// AppUserDetails — the single assembly point, now taking the org's entitlement
this.authorities = Stream.concat(
        user.getRoles().stream().map(r -> r.getName().authority()),
        user.getRoles().stream()
                .flatMap(r -> r.getPermissions().stream())
                .map(Permission::getName)
                .filter(p -> entitlement.allows(p))      // <- the only new line of logic
                .map(PermissionName::authority)
).distinct().map(SimpleGrantedAuthority::new).collect(Collectors.toUnmodifiableSet());
```

`AppUserDetailsService` loads the entitlement and passes it in, so both call sites go through one
constructor.

**The SPA payload is filtered the same way.** `CurrentUserResponse.from` takes the entitlement as a
parameter and applies the identical intersection, so `GET /auth/me`, login and refresh all report
the permissions the server will actually honour. The two paths share one `ModuleEntitlementService`
and one filter method; neither computes its own rule.

**Platform-operator bypass.** If the user's role permissions include `PLATFORM_MANAGE`, the
intersection is skipped entirely. Platform operators administer *other people's* clinics; filtering
them by their own organization's modules would lock them out of the console. This is a deliberate,
documented exception and the only one.

### Module catalogue

Two tiers. **Core** modules are always on and are not presented as toggles — switching off patients,
users or settings would brick the clinic rather than configure it. **Optional** modules are what the
super admin picks.

| Tier | Module | Permission prefixes |
|------|--------|---------------------|
| Core | `CORE` | `PATIENT_`, `USER_`, `ROLE_`, `SETTINGS_`, `AUDIT_`, `NOTIFICATION_`, `BRANCH_`, `DEPARTMENT_`, `BACKUP_`, `INQUIRY_`, `REPORTING_`, `DOCTOR_`, `PLATFORM_MANAGE` |
| Optional | `PATHOLOGY` | `LAB_ORDER_`, `SAMPLE_`, `RESULT_`, `REPORT_`, `TEST_CATALOG_` |
| Optional | `PHARMACY` | `PHARMACY_` |
| Optional | `RADIOLOGY` | `RADIOLOGY_` |
| Optional | `OPD` | `OPD_` |
| Optional | `IPD` | `IPD_` |
| Optional | `DENTAL` | `DENTAL_` |
| Optional | `DERMATOLOGY` | `DERMATOLOGY_` |
| Optional | `BILLING` | `INVOICE_`, `PAYMENT_`, `REFUND_`, `IRD_` |
| Optional | `ACCOUNTING` | `ACCOUNTING_` |
| Optional | `INVENTORY` | `INVENTORY_` |
| Optional | `HR` | `HR_` |
| Optional | `COMMISSION` | `COMMISSION_` |
| Optional | `COMMUNICATION` | `COMMUNICATION_` |
| Optional | `APPOINTMENTS` | `APPOINTMENT_` |

The mapping is **total and exclusive**: every one of the 96 `PermissionName` values belongs to
exactly one module. A unit test asserts this over the enum, so a permission added by a future
migration without a module fails the build rather than becoming quietly unreachable.

### Organization types and their presets

| Type | Optional modules preset on |
|------|---------------------------|
| `PATHOLOGY_LAB` | PATHOLOGY, BILLING, ACCOUNTING, INVENTORY, COMMISSION, COMMUNICATION, APPOINTMENTS, HR |
| `HOSPITAL` | all optional modules |
| `POLYCLINIC` | PATHOLOGY, OPD, PHARMACY, BILLING, ACCOUNTING, INVENTORY, APPOINTMENTS, COMMUNICATION |
| `CUSTOM` | no preset — the operator ticks what they want |

Changing an existing clinic's type **re-applies that type's preset**, overwriting the current module
set, and the UI confirms before doing so. Editing individual modules does not change the type.

### Schema

```sql
-- V161__organization_module_entitlement.sql
ALTER TABLE organization
    ADD COLUMN organization_type VARCHAR(32) NOT NULL DEFAULT 'HOSPITAL';

CREATE TABLE organization_module (
    id              BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT      NOT NULL,
    module          VARCHAR(40) NOT NULL,
    enabled         BOOLEAN     NOT NULL DEFAULT TRUE,
    version         BIGINT      NOT NULL DEFAULT 0,
    created_at      DATETIME(6) NOT NULL,
    updated_at      DATETIME(6) NOT NULL,
    created_by      VARCHAR(100) NOT NULL,
    updated_by      VARCHAR(100) NOT NULL,
    CONSTRAINT uq_organization_module UNIQUE (organization_id, module),
    CONSTRAINT fk_organization_module_org FOREIGN KEY (organization_id) REFERENCES organization (id)
);
```

Every optional module gets a row per organization; `enabled` carries the state and rows are never
deleted. An earlier draft used row-presence as the signal, which made "the operator unticked
everything" byte-identical to "this clinic was never provisioned" — and since the latter fails open
(below), setting a clinic to `CUSTOM` and ticking nothing would have granted it *everything*, the
exact inversion of intent. An explicit flag keeps the two distinguishable.

`organization_module` deliberately does **not** carry the Hibernate `tenantFilter`, despite being
tenant-owned. `TenantFilterInterceptor` enables that filter in `preHandle`, after
`JwtAuthenticationFilter` has already called `loadUserById`, and `/platform/**` skips it entirely —
so a filtered entity would be read unfiltered on the authentication path and written cross-tenant on
the platform path. Access is instead scoped explicitly by `organization_id` in every query.

### Backfill — and why it is a no-op

The migration inserts **a row per optional module for every existing organization with
`enabled = TRUE`**, and sets every existing organization's type to `HOSPITAL`.

This sounds alarming and is in fact the safest possible backfill, because enforcement is an
*intersection*. GM Diagnostic's users hold `PATHOLOGY_ADMIN`, which does not carry a single
pharmacy, radiology, OPD, IPD, dental or dermatology permission. Granting GM those modules therefore
changes nothing about what GM can reach — the role still gates them. Every existing clinic keeps
precisely the access it has today, and the deploy carries no behavioural risk at all.

The super admin then sets GM's type to `PATHOLOGY_LAB` deliberately, as a decision rather than a
migration's guess. That is the correct place for that judgment.

### Behaviour when an organization has no module rows at all

Treated as **all modules enabled**, with a `WARN` log naming the organization. This is the
"never provisioned" case only — an organization whose operator has switched everything off has
rows with `enabled = false` and is honoured exactly as configured.

This is a deliberate fail-open. The fail-closed reading — no rows means no access — is the more
orthodox security default, but here it means a clinic that loses its entire system because a
migration or a provisioning path missed it. The intersection still leaves the user's role as a
second gate, so fail-open is not an unguarded door; it is a return to today's behaviour. The WARN is
what makes the condition visible instead of silent.

### Provisioning

`PlatformService.provision` gains a step: write the type's preset module rows for the new
organization, inside the same transaction that creates it.

`CreateOrganizationRequest` is **shared with `PlatformService.selfSignup`, which is reached from
`PublicSignupController` at the unauthenticated `POST /public/signup`.** An explicit `modules`
override on that shared record would let an anonymous caller self-provision a clinic entitled to the
whole product. The request is therefore split: the platform-only type carries
`organizationType` + optional `modules`; the public signup type carries neither and always takes a
fixed default type (see Open decisions).

### Caching

`loadUserById` runs on every authenticated request, so a naive implementation adds one query per
request. A `ModuleEntitlementService` holds a `ConcurrentHashMap<Long, Set<ModuleName>>` keyed by
organization id, populated on miss and evicted explicitly whenever that organization's modules or
type change.

Explicit eviction is reliable **within one JVM**. `common/scheduling/SchedulerLock.java` documents
that this deployment expects to run more than one instance, where an eviction on instance A leaves
instance B serving a stale entitlement. A short TTL (60s) backstops this, so the worst case is a
module toggle taking up to a minute to reach every node rather than never.

### API

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/platform/organizations/{id}/modules` | current type + enabled modules + the full catalogue |
| `PUT` | `/platform/organizations/{id}/modules` | replace the enabled set (audited) |
| `PUT` | `/platform/organizations/{id}/type` | change type, re-apply preset (audited) |

All under the existing class-level `@PreAuthorize("hasAuthority('PERM_PLATFORM_MANAGE')")` on
`PlatformController`. Every change calls `AuditService.record` with before/after, per the convention
the audits established.

### Frontend

- **Onboarding modal** (`OrganizationFormModal`) gains a type picker and a module checklist that
  prefills from the chosen type and stays editable.
- **Organization detail modal** (`OrganizationDetailModal`) gains the same pair for an existing
  clinic, with a confirm step before a type change re-applies a preset.
- **`useModuleAccess` needs no change at all.** It reads the user's permissions, and those arrive
  already filtered by the server. This is a deliberate property of the design: the frontend keeps
  working with no coordination, and the new admin UI is the only frontend work.

### Testing

- **Mapping totality** — every `PermissionName` maps to exactly one `ModuleName`. Fails the build
  when a future migration adds a permission without a module.
- **Intersection** — a user whose role carries `PHARMACY_READ` in an organization without the
  `PHARMACY` module does not receive that authority.
- **Platform bypass** — a `PLATFORM_MANAGE` holder keeps every permission regardless of entitlement.
- **Fail-open** — an organization with no module rows yields the unfiltered authority set.
- **Integration** — the same user gets 200 then 403 on a pharmacy endpoint either side of the module
  being switched off, proving the `@PreAuthorize` path honours it without the endpoint knowing.
- **Core safety** — no type preset, and no API call, can switch off a `CORE` permission.

## Decisions taken

The product owner asked for a recommendation on both open questions; these are my calls, made
explicit here so they can be reviewed rather than discovered in the code.

### A. Public self-signup takes a fixed default type

`POST /public/signup` always provisions the self-serve type (configurable; `PATHOLOGY_LAB` unless
changed), and the platform operator adjusts it when the customer is activated. A visitor should not
have to classify their own business before seeing the product, and this keeps `SignupPage.tsx` out
of scope. The explicit `modules` override is never accepted on the public path.

### B. "Module off" reaches the staff API and the jobs that spend money

**In scope**

- Every `@PreAuthorize` path, via the `AppUserDetails` intersection.
- The SPA permission payload, via `CurrentUserResponse`.
- `SmsReminderSweep` and `SmsCampaignWorker` — gated on `COMMUNICATION`.
- `IpdService.postBedChargesForAllOrganizations` — gated on `IPD`.

The two jobs are in scope because they *spend the clinic's money*: with COMMUNICATION off, reminders
keep sending and the clinic keeps being billed for the messages; with IPD off, bed charges keep
accruing at midnight. That is the version a customer disputes an invoice over, and it is two call
sites rather than fifteen.

**Deliberately out of scope**

- **Token-authenticated portals** (`PartnerPortalController`, `PatientPortalController`) and the
  **LIS bridge** (`LisMachineController`). Blocking these conflicts with this document's own
  non-goal that entitlement governs *access, not retention*: a patient holding an SMS report link,
  or an analyzer mid-run, would start failing because of an admin toggle they have no relationship
  to. These need their own decision about what a disabled module should do to work already in
  flight; defaulting them here would be guessing.
- **`/dashboard/summary` and `/dashboard/hospital-overview`.** These are
  `@PreAuthorize("isAuthenticated()")` with no permission check, so any authenticated user —
  including a sample collector — can read revenue, IPD admissions and bed occupancy. That is a
  **pre-existing authorization gap, not one this feature introduces**, and routing it through module
  entitlement would hide it rather than fix it. Raised separately as an audit finding; the correct
  fix is real permission checks on those endpoints.

## What is left to the builder

- The exact core-versus-optional split in the module catalogue above is a proposal. `DOCTOR_` and
  `APPOINTMENT_` are the two judgment calls: both are currently placed where a pathology lab still
  needs them.
- Cache implementation — a plain `ConcurrentHashMap` is specified; Caffeine or Spring Cache are
  acceptable substitutes if preferred.
- UI copy and the exact layout of the module checklist.
- Whether `POLYCLINIC` ships in the first cut or waits for a real customer.
