# Organization Module Entitlement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the platform super admin decide, per clinic, which product modules that clinic is entitled to — preset by an organization type, adjustable per clinic, and enforced server-side.

**Architecture:** A `ModuleName` enum groups every `PermissionName` into one core tier plus 15 optional modules. An `organization_module` table stores the enabled flag per clinic; `OrganizationType` is only a preset over it. `ModuleEntitlementService` resolves and caches a clinic's entitlement, and the effective permission set becomes *role permissions ∩ enabled modules* in the two places permissions are assembled: `AppUserDetails` (authorities) and `CurrentUserResponse` (SPA payload).

**Tech Stack:** Java 21 / Spring Boot 3.4.1, Spring Security, Spring Data JPA, Flyway, MySQL 8.4; React 18 + TypeScript + Tailwind, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-20-organization-module-entitlement-design.md`

## Global Constraints

- Migration version is **V161**; migrations are immutable once committed — never edit, add V162.
- New DDL: `DATETIME(6)` BaseEntity columns, `NOT NULL`, FK to `organization`, per existing conventions.
- `organization_module` must **not** carry the Hibernate `tenantFilter`; scope every query explicitly by `organization_id`.
- Any migration adding a permission must grant it to roles explicitly — the V2 blanket grant is a snapshot, not a standing rule.
- Enforcement must not create a third permission-assembly site; both existing sites call one shared filter.
- `PLATFORM_MANAGE` holders bypass entitlement entirely.
- Roles and their permission sets are unchanged by this work.
- Backend tests that need no DB must not use `@SpringBootTest` (keeps them runnable without the dev database).

## Review Focus

1. **A `PLATFORM_MANAGE` holder inside a restricted clinic** — must keep every permission, or the platform console locks its own operator out. *(Task 5)*
2. **An organization with zero `organization_module` rows** — must fail open to all modules with a WARN, never brick a live clinic. *(Task 4)*
3. **`CUSTOM` type with nothing ticked** — must mean "no optional modules", not "all of them"; the `enabled` flag is what distinguishes it from unprovisioned. *(Task 4)*
4. **A `POST /public/signup` body carrying `modules` or `organizationType`** — must not be able to entitle an anonymously-created clinic. *(Task 8)*
5. **A `CORE` permission** — must be unreachable by any preset or API call that tries to disable it. *(Task 7)*

---

### Task 1: Module catalogue and permission mapping

**Files:**
- Create: `backend/src/main/java/np/com/lims/platform/entity/ModuleName.java`
- Test: `backend/src/test/java/np/com/lims/platform/ModuleNameTest.java`

**Interfaces:**
- Produces: `enum ModuleName { CORE, PATHOLOGY, PHARMACY, RADIOLOGY, OPD, IPD, DENTAL, DERMATOLOGY, BILLING, ACCOUNTING, INVENTORY, HR, COMMISSION, COMMUNICATION, APPOINTMENTS }`; `static ModuleName of(PermissionName)`; `boolean isCore()`; `static Set<ModuleName> optional()`.

- [ ] **Step 1: Write the failing tests**

```java
class ModuleNameTest {
    @Test void everyPermissionMapsToExactlyOneModule() {
        for (PermissionName p : PermissionName.values()) assertThat(ModuleName.of(p)).as(p.name()).isNotNull();
    }
    @Test void mapsClinicalPrefixesToTheirModule() {
        assertThat(ModuleName.of(PermissionName.PHARMACY_DISPENSE)).isEqualTo(ModuleName.PHARMACY);
        assertThat(ModuleName.of(PermissionName.IPD_ADMIT)).isEqualTo(ModuleName.IPD);
    }
    @Test void keepsReportAndReportingApart() {   // REPORT_* is PATHOLOGY; REPORTING_READ is CORE
        assertThat(ModuleName.of(PermissionName.REPORT_GENERATE)).isEqualTo(ModuleName.PATHOLOGY);
        assertThat(ModuleName.of(PermissionName.REPORTING_READ)).isEqualTo(ModuleName.CORE);
    }
    @Test void platformManageIsCore() {
        assertThat(ModuleName.of(PermissionName.PLATFORM_MANAGE)).isEqualTo(ModuleName.CORE);
    }
    @Test void optionalExcludesCore() { assertThat(ModuleName.optional()).doesNotContain(ModuleName.CORE); }
}
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd backend && ./mvnw -o test -Dtest=ModuleNameTest`
Expected: FAIL — `ModuleName` does not exist.

- [ ] **Step 3: Implement `ModuleName`**

Map by exhaustive `switch` over `PermissionName`, not by string prefix — a `switch` without a `default` makes the compiler reject a future enum constant that no case claims, which is the earliest possible failure. Assignment per the spec's module catalogue table.

- [ ] **Step 4: Run to verify it passes**

Run: `cd backend && ./mvnw -o test -Dtest=ModuleNameTest`
Expected: PASS (5 tests)

- [ ] **Step 5: Commit**

```bash
git add backend/src/main/java/np/com/lims/platform/entity/ModuleName.java backend/src/test/java/np/com/lims/platform/ModuleNameTest.java
git commit -m "feat(platform): group every permission into a product module"
```

---

### Task 2: Organization types and their presets

**Files:**
- Create: `backend/src/main/java/np/com/lims/platform/entity/OrganizationType.java`
- Test: `backend/src/test/java/np/com/lims/platform/OrganizationTypeTest.java`

**Interfaces:**
- Consumes: `ModuleName` (Task 1).
- Produces: `enum OrganizationType { PATHOLOGY_LAB, HOSPITAL, POLYCLINIC, CUSTOM }`; `Set<ModuleName> presetModules()`; `static OrganizationType SELF_SIGNUP_DEFAULT`.

- [ ] **Step 1: Write the failing tests**

```java
@Test void hospitalEnablesEveryOptionalModule() {
    assertThat(OrganizationType.HOSPITAL.presetModules()).isEqualTo(ModuleName.optional());
}
@Test void pathologyLabExcludesTheSixClinicalHospitalModules() {
    assertThat(OrganizationType.PATHOLOGY_LAB.presetModules())
        .doesNotContain(ModuleName.PHARMACY, ModuleName.RADIOLOGY, ModuleName.OPD,
                        ModuleName.IPD, ModuleName.DENTAL, ModuleName.DERMATOLOGY)
        .contains(ModuleName.PATHOLOGY, ModuleName.BILLING);
}
@Test void customPresetsNothing() { assertThat(OrganizationType.CUSTOM.presetModules()).isEmpty(); }
@Test void noPresetEverContainsCore() {
    for (OrganizationType t : OrganizationType.values()) assertThat(t.presetModules()).doesNotContain(ModuleName.CORE);
}
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd backend && ./mvnw -o test -Dtest=OrganizationTypeTest` → FAIL

- [ ] **Step 3: Implement `OrganizationType`** with the preset sets from the spec's type table; `SELF_SIGNUP_DEFAULT = PATHOLOGY_LAB`.

- [ ] **Step 4: Run to verify it passes** → PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(platform): organization types as module presets"
```

---

### Task 3: Schema, entity and repository

**Files:**
- Create: `backend/src/main/resources/db/migration/V161__organization_module_entitlement.sql`
- Create: `backend/src/main/java/np/com/lims/platform/entity/OrganizationModule.java`
- Create: `backend/src/main/java/np/com/lims/platform/OrganizationModuleRepository.java`
- Modify: `backend/src/main/java/np/com/lims/platform/entity/Organization.java` (add `organizationType`)

**Interfaces:**
- Produces: `OrganizationModule` with `getOrganizationId()`, `getModule()`, `isEnabled()`, `setEnabled(boolean)`, `static OrganizationModule of(Long organizationId, ModuleName module, boolean enabled)`; `OrganizationModuleRepository.findByOrganizationId(Long)`, `deleteByOrganizationId(Long)`; `Organization.getOrganizationType()` / `setOrganizationType(OrganizationType)`.

- [ ] **Step 1: Write the migration**

`ALTER TABLE organization ADD COLUMN organization_type VARCHAR(32) NOT NULL DEFAULT 'HOSPITAL';` then `CREATE TABLE organization_module` exactly as in the spec's Schema section (including `enabled BOOLEAN NOT NULL DEFAULT TRUE`, `uq_organization_module UNIQUE (organization_id, module)`, FK to `organization`). Then the backfill: one `enabled = TRUE` row per optional module for every existing organization, via a cross join against a literal module list. Header comment must state why the backfill grants everything (it is a no-op: the intersection still leaves each user's role as the gate).

- [ ] **Step 2: Implement `OrganizationModule` and the repository**

`OrganizationModule extends BaseEntity`, `@Table(name = "organization_module")`, `@Enumerated(EnumType.STRING)` on `module`. **No `@Filter(tenantFilter)`** — add a class javadoc giving the reason from the spec (the interceptor runs after `loadUserById`; `/platform/**` skips it).

- [ ] **Step 3: Verify the schema applies**

Run: `cd backend && ./mvnw -o -DskipTests spring-boot:run` against the local database, confirm Flyway logs `Migrating schema \`lims\` to version 161`, then stop it.
Expected: boot succeeds; `organization_module` has one row per optional module per organization.

- [ ] **Step 4: Commit**

```bash
git add backend/src/main/resources/db/migration/V161__organization_module_entitlement.sql backend/src/main/java/np/com/lims/platform/
git commit -m "feat(platform): organization_module entitlement schema"
```

---

### Task 4: Entitlement resolution and caching

**Files:**
- Create: `backend/src/main/java/np/com/lims/platform/ModuleEntitlement.java`
- Create: `backend/src/main/java/np/com/lims/platform/ModuleEntitlementService.java`
- Test: `backend/src/test/java/np/com/lims/platform/ModuleEntitlementTest.java`

**Interfaces:**
- Consumes: `ModuleName` (1), `OrganizationModuleRepository` (3).
- Produces: `record ModuleEntitlement(Set<ModuleName> enabled)` with `boolean allows(PermissionName)` and `static ModuleEntitlement ALL`; `ModuleEntitlementService.resolve(Long organizationId) -> ModuleEntitlement`, `replace(Long organizationId, Set<ModuleName> enabled)`, `applyPreset(Long organizationId, OrganizationType type)`, `evict(Long organizationId)`.

- [ ] **Step 1: Write the failing tests** (pure unit tests on `ModuleEntitlement`, no Spring context)

```java
@Test void coreIsAlwaysAllowedEvenWhenNothingIsEnabled() {
    assertThat(new ModuleEntitlement(Set.of()).allows(PermissionName.PATIENT_READ)).isTrue();
}
@Test void anOptionalPermissionIsRefusedWhenItsModuleIsOff() {
    assertThat(new ModuleEntitlement(Set.of(ModuleName.PATHOLOGY)).allows(PermissionName.PHARMACY_READ)).isFalse();
}
@Test void anOptionalPermissionIsAllowedWhenItsModuleIsOn() {
    assertThat(new ModuleEntitlement(Set.of(ModuleName.PHARMACY)).allows(PermissionName.PHARMACY_READ)).isTrue();
}
@Test void allAllowsEverything() {
    for (PermissionName p : PermissionName.values()) assertThat(ModuleEntitlement.ALL.allows(p)).isTrue();
}
```

And two on `ModuleEntitlementService.resolve`, with the repository mocked — these are the pair that
Review Focus #2 and #3 turn on, and they are the whole reason the `enabled` flag exists:

```java
@Test void anOrganizationWithNoRowsAtAllFailsOpen() {              // Review Focus #2
    when(repository.findByOrganizationId(7L)).thenReturn(List.of());
    assertThat(service.resolve(7L).allows(PermissionName.PHARMACY_READ)).isTrue();
}
@Test void anOrganizationWithEveryRowDisabledIsHonoured() {        // Review Focus #3
    when(repository.findByOrganizationId(7L))
        .thenReturn(ModuleName.optional().stream().map(m -> OrganizationModule.of(7L, m, false)).toList());
    assertThat(service.resolve(7L).allows(PermissionName.PHARMACY_READ)).isFalse();
    assertThat(service.resolve(7L).allows(PermissionName.PATIENT_READ)).isTrue();   // CORE survives
}
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd backend && ./mvnw -o test -Dtest=ModuleEntitlementTest` → FAIL

- [ ] **Step 3: Implement `ModuleEntitlement`**

`allows` returns true when `ModuleName.of(permission).isCore()`, else membership in `enabled`.

- [ ] **Step 4: Implement `ModuleEntitlementService`**

`resolve` reads rows for the organization and keeps those with `enabled = true`. **An organization with no rows at all returns `ModuleEntitlement.ALL` and logs WARN naming the organization id** — the Review Focus #2/#3 distinction: rows that are all `enabled = false` yield an empty set, which is honoured. Cache: `ConcurrentHashMap<Long, CachedEntitlement>` where the entry carries a timestamp; entries older than 60s are re-read (the multi-instance backstop from the spec). `replace` and `applyPreset` write rows for every optional module with the right flag, then `evict`.

- [ ] **Step 5: Run to verify it passes** → PASS (6 tests)

- [ ] **Step 6: Commit**

```bash
git commit -am "feat(platform): resolve and cache a clinic's module entitlement"
```

---

### Task 5: Enforce on authorities

**Files:**
- Modify: `backend/src/main/java/np/com/lims/security/AppUserDetails.java:33-38`
- Modify: `backend/src/main/java/np/com/lims/security/AppUserDetailsService.java`
- Test: `backend/src/test/java/np/com/lims/security/AppUserDetailsEntitlementTest.java`

**Interfaces:**
- Consumes: `ModuleEntitlement` (4).
- Produces: `new AppUserDetails(User, ModuleEntitlement)` — the single constructor; the old one-arg form is removed so no caller can skip entitlement.

- [ ] **Step 1: Write the failing tests** (no Spring context; build `User` with roles via existing test helpers)

```java
@Test void dropsAPermissionWhoseModuleIsDisabled() {
    var details = new AppUserDetails(userWith(PermissionName.PHARMACY_READ, PermissionName.PATIENT_READ),
                                     new ModuleEntitlement(Set.of()));
    assertThat(authorities(details)).contains("PERM_PATIENT_READ").doesNotContain("PERM_PHARMACY_READ");
}
@Test void keepsEverythingForAPlatformOperator() {   // Review Focus #1
    var details = new AppUserDetails(userWith(PermissionName.PLATFORM_MANAGE, PermissionName.PHARMACY_READ),
                                     new ModuleEntitlement(Set.of()));
    assertThat(authorities(details)).contains("PERM_PHARMACY_READ");
}
@Test void neverFiltersRoleAuthorities() {
    var details = new AppUserDetails(userWithRole(RoleName.LAB_ADMINISTRATOR), new ModuleEntitlement(Set.of()));
    assertThat(authorities(details)).contains("ROLE_LAB_ADMINISTRATOR");
}
```

- [ ] **Step 2: Run to verify it fails** → FAIL (constructor arity)

- [ ] **Step 3: Implement the intersection**

In the constructor, compute `boolean platformOperator` from the user's own role permissions containing `PLATFORM_MANAGE`; when true use `ModuleEntitlement.ALL`. Filter only the permission stream; leave the role-authority stream untouched.

- [ ] **Step 4: Wire `AppUserDetailsService`**

Both `loadUserByUsername` and `loadUserById` call `moduleEntitlementService.resolve(user.getOrganizationId())` and pass it to the constructor.

- [ ] **Step 5: Run to verify it passes** → PASS (3 tests)

- [ ] **Step 6: Commit**

```bash
git commit -am "feat(security): intersect permissions with the clinic's module entitlement"
```

---

### Task 6: Enforce on the SPA permission payload

**Files:**
- Modify: `backend/src/main/java/np/com/lims/auth/dto/CurrentUserResponse.java`
- Modify: `backend/src/main/java/np/com/lims/auth/AuthService.java:245,341-345`
- Test: `backend/src/test/java/np/com/lims/auth/CurrentUserResponseEntitlementTest.java`

**Interfaces:**
- Consumes: `ModuleEntitlement` (4).
- Produces: `CurrentUserResponse.from(User, ModuleEntitlement)` — replaces the one-arg form.

- [ ] **Step 1: Write the failing test**

```java
@Test void omitsPermissionsWhoseModuleIsDisabled() {
    var res = CurrentUserResponse.from(userWith(PermissionName.PHARMACY_READ, PermissionName.PATIENT_READ),
                                       new ModuleEntitlement(Set.of()));
    assertThat(res.permissions()).contains("PATIENT_READ").doesNotContain("PHARMACY_READ");
}
@Test void stillListsEveryRole() {
    assertThat(CurrentUserResponse.from(userWithRole(RoleName.LAB_ADMINISTRATOR), new ModuleEntitlement(Set.of()))
        .roles()).contains("LAB_ADMINISTRATOR");
}
```

- [ ] **Step 2: Run to verify it fails** → FAIL

- [ ] **Step 3: Implement the filter and update both call sites**

Reuse `ModuleEntitlement.allows`; do not re-derive the rule. `AuthService.currentUser` and `AuthService.issueTokens` both resolve the entitlement for the user's organization and pass it in. Add a javadoc on `CurrentUserResponse.from` saying this is the second of exactly two permission-assembly sites and must stay in step with `AppUserDetails`.

- [ ] **Step 4: Run to verify it passes** → PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git commit -am "fix(auth): filter the SPA permission payload by module entitlement"
```

---

### Task 7: Platform API for type and modules

**Files:**
- Modify: `backend/src/main/java/np/com/lims/platform/web/PlatformController.java`
- Modify: `backend/src/main/java/np/com/lims/platform/dto/PlatformDtos.java`
- Modify: `backend/src/main/java/np/com/lims/platform/PlatformService.java`
- Test: `backend/src/test/java/np/com/lims/platform/ModuleEntitlementApiTest.java`

**Interfaces:**
- Consumes: `ModuleEntitlementService.replace/applyPreset/evict` (4).
- Produces: `GET /platform/organizations/{id}/modules` → `record OrganizationModulesDto(OrganizationType type, Set<ModuleName> enabled, Set<ModuleName> catalogue)`; `PUT .../modules` body `record SetModulesRequest(@NotNull Set<ModuleName> modules)`; `PUT .../type` body `record SetOrganizationTypeRequest(@NotNull OrganizationType type)`.
- Produces: `PlatformService.modules(Long) -> OrganizationModulesDto`, `PlatformService.setModules(Long, Set<ModuleName>)`, `PlatformService.setOrganizationType(Long, OrganizationType)` — these are the names the tests below use; they delegate to `ModuleEntitlementService.replace` and `applyPreset` respectively.

- [ ] **Step 1: Write the failing tests**

```java
@Test void refusesToDisableACoreModule() {           // Review Focus #5
    assertThatThrownBy(() -> service.setModules(orgId, Set.of(ModuleName.CORE)))
        .isInstanceOf(ApiException.class);
}
@Test void settingTheTypeReappliesItsPreset() {
    service.setOrganizationType(orgId, OrganizationType.PATHOLOGY_LAB);
    assertThat(service.modules(orgId).enabled()).doesNotContain(ModuleName.PHARMACY);
}
@Test void settingModulesLeavesTheTypeAlone() {
    service.setOrganizationType(orgId, OrganizationType.HOSPITAL);
    service.setModules(orgId, Set.of(ModuleName.PATHOLOGY));
    assertThat(service.modules(orgId).type()).isEqualTo(OrganizationType.HOSPITAL);
}
```

- [ ] **Step 2: Run to verify it fails** → FAIL

- [ ] **Step 3: Implement the three endpoints and their service methods**

Endpoints sit under the existing class-level `@PreAuthorize("hasAuthority('PERM_PLATFORM_MANAGE')")`. `setModules` rejects any `CORE` entry with `ApiException.conflict`. Both mutators call `AuditService.record` with before/after and then `moduleEntitlementService.evict(organizationId)`.

- [ ] **Step 4: Run to verify it passes** → PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(platform): API to read and set a clinic's type and modules"
```

---

### Task 8: Provisioning and public-signup safety

**Files:**
- Modify: `backend/src/main/java/np/com/lims/platform/dto/PlatformDtos.java`
- Modify: `backend/src/main/java/np/com/lims/platform/PlatformService.java:289,312,342-381`
- Modify: `backend/src/main/java/np/com/lims/platform/web/PublicSignupController.java`
- Test: `backend/src/test/java/np/com/lims/platform/PublicSignupEntitlementTest.java`

**Interfaces:**
- Produces: `CreateOrganizationRequest` gains `@NotNull OrganizationType organizationType` and optional `Set<ModuleName> modules`; new `record PublicSignupRequest(...)` carrying **neither**; `PlatformService.selfSignup(PublicSignupRequest)`.

- [ ] **Step 1: Write the failing tests**

```java
@Test void publicSignupCannotChooseItsOwnModules() {    // Review Focus #4
    // PublicSignupRequest has no modules/organizationType component at all
    assertThat(PublicSignupRequest.class.getRecordComponents())
        .extracting(RecordComponent::getName)
        .doesNotContain("modules", "organizationType");
}
@Test void publicSignupGetsTheSelfServeDefaultType() {
    var org = service.selfSignup(validPublicSignup());
    assertThat(org.organizationType()).isEqualTo(OrganizationType.SELF_SIGNUP_DEFAULT);
}
@Test void onboardingWritesThePresetModules() {
    var org = service.create(createRequest(OrganizationType.PATHOLOGY_LAB));
    assertThat(entitlement.resolve(org.id()).enabled()).doesNotContain(ModuleName.RADIOLOGY);
}
```

- [ ] **Step 2: Run to verify it fails** → FAIL

- [ ] **Step 3: Split the request and extend `provision`**

`provision` gains a `Set<ModuleName>` parameter and writes the rows inside the creating transaction. `create` passes `request.modules()` when present, else the type's preset. `selfSignup` always passes `SELF_SIGNUP_DEFAULT.presetModules()`. `PublicSignupController` binds `PublicSignupRequest`.

- [ ] **Step 4: Run to verify it passes** → PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(platform): provision module entitlement, and keep it off the public signup path"
```

---

### Task 9: Gate the jobs that spend the clinic's money

**Files:**
- Modify: `backend/src/main/java/np/com/lims/communication/SmsReminderSweep.java`
- Modify: `backend/src/main/java/np/com/lims/communication/SmsCampaignWorker.java`
- Modify: `backend/src/main/java/np/com/lims/ipd/service/IpdService.java` (`postBedChargesForAllOrganizations`)
- Test: `backend/src/test/java/np/com/lims/platform/JobEntitlementGateTest.java`

**Interfaces:**
- Consumes: `ModuleEntitlementService.resolve` (4).

- [ ] **Step 1: Write the failing tests**

```java
@Test void skipsAClinicWhoseCommunicationModuleIsOff() {
    assertThat(sweep.shouldRunFor(orgWithout(ModuleName.COMMUNICATION))).isFalse();
}
@Test void skipsBedChargesForAClinicWithoutIpd() {
    assertThat(ipdService.shouldPostBedChargesFor(orgWithout(ModuleName.IPD))).isFalse();
}
```

- [ ] **Step 2: Run to verify it fails** → FAIL

- [ ] **Step 3: Add the guard in each job's per-organization loop**

One `shouldRunFor(Long organizationId)` style check per job, consulting `resolve(...).enabled()`. Each guard carries a one-line comment saying why *these* jobs are gated and the portals are not: they spend the clinic's money.

- [ ] **Step 4: Run to verify it passes** → PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(platform): stop billing a clinic for a module it has switched off"
```

---

### Task 10: Frontend types and API client

**Files:**
- Modify: `frontend/src/features/platform/types.ts`
- Modify: `frontend/src/features/platform/api.ts`

**Interfaces:**
- Produces: `type ModuleName`, `type OrganizationType`, `interface OrganizationModules { type: OrganizationType; enabled: ModuleName[]; catalogue: ModuleName[] }`, `MODULE_LABEL: Record<ModuleName, string>`, `ORGANIZATION_TYPE_LABEL: Record<OrganizationType, string>`; `platformApi.modules(id)`, `platformApi.setModules(id, modules)`, `platformApi.setOrganizationType(id, type)`.

- [ ] **Step 1: Add the types and the three client methods** mirroring the Task 7 DTOs exactly.

- [ ] **Step 2: Verify**

Run: `cd frontend && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git commit -am "feat(platform): frontend types and client for module entitlement"
```

---

### Task 11: Type and module picker on onboarding

**Files:**
- Create: `frontend/src/features/platform/ModulePicker.tsx`
- Modify: `frontend/src/features/platform/OrganizationFormModal.tsx`
- Test: `frontend/src/features/platform/ModulePicker.test.tsx`

**Interfaces:**
- Consumes: Task 10's types.
- Produces: `<ModulePicker type value onTypeChange onChange />` — a type `<Select>` plus a checkbox per optional module; changing the type replaces the selection with that type's preset.

- [ ] **Step 1: Write the failing tests**

```tsx
it('replaces the selection with the preset when the type changes', ...)
it('keeps the type as CUSTOM when a single module is unticked', ...)
it('never offers CORE as a checkbox', ...)
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd frontend && npx vitest run src/features/platform/ModulePicker.test.tsx` → FAIL

- [ ] **Step 3: Implement `ModulePicker` and mount it in `OrganizationFormModal`**

Presets live in the frontend only as the *initial* selection after a type change; the server re-derives on save, so the two cannot disagree. Follow the existing modal's field and spacing conventions.

- [ ] **Step 4: Run to verify they pass** → PASS

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(platform): choose a clinic's type and modules when onboarding"
```

---

### Task 12: Edit type and modules on an existing clinic

**Files:**
- Modify: `frontend/src/features/platform/OrganizationDetailModal.tsx`

**Interfaces:**
- Consumes: `ModulePicker` (11), `platformApi.modules/setModules/setOrganizationType` (10).

- [ ] **Step 1: Add a Modules section** loading via `platformApi.modules(id)`, rendering `ModulePicker`, saving via `setModules` / `setOrganizationType`.

- [ ] **Step 2: Confirm before a type change**

A type change overwrites the module selection, so route it through `ConfirmDialog` naming what will be replaced — the pattern already used for destructive edits elsewhere in this app.

- [ ] **Step 3: Verify**

Run: `cd frontend && npx tsc --noEmit && npx vitest run && npx eslint src/features/platform`
Expected: clean.

- [ ] **Step 4: Verify end to end against the running stack**

Set the local `chitwan-sajha-hospital` clinic to `PATHOLOGY_LAB`, log in as its admin, confirm `GET /auth/me` no longer lists `PHARMACY_READ` and the Pharmacy nav entry is gone. Set it back to `HOSPITAL` and confirm both return.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(platform): edit a clinic's type and modules after onboarding"
```
