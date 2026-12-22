import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Circle, Eye, LogOut, Receipt, ShieldCheck } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Alert } from '@/components/ui/Alert';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { useQuery } from '@/hooks/useQuery';
import { useT, getLocale, LOCALE_TAG } from '@/i18n';
import { supportSession } from '@/features/auth/supportSession';
import { platformApi } from './api';
import { ModulePicker } from './ModulePicker';
import {
  MODULE_LABEL,
  ORG_STATUS_LABEL,
  ORG_STATUS_TONE,
  ORGANIZATION_TYPE_LABEL,
  SUBSCRIPTION_STATUS_LABEL,
  SUBSCRIPTION_STATUS_TONE,
  type ModuleName,
  type OrganizationStatus,
  type OrganizationType,
  type Plan,
  type SubscriptionStatus,
} from './types';

function dt(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString(LOCALE_TAG[getLocale()], { dateStyle: 'medium' }) : '—';
}

const ORG_STATUSES: OrganizationStatus[] = ['TRIAL', 'ACTIVE', 'SUSPENDED', 'CANCELLED'];
const SUB_STATUSES: SubscriptionStatus[] = ['TRIALING', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED'];

/** Catalogue order, so a module list reads the same here as on the checkboxes above it. `CORE` is
 * filtered out the way `ModulePicker` does it: core is never a toggle and never part of a module
 * list an operator reads, so it cannot appear here by construction rather than only because
 * `enabled` happens never to contain it. */
const MODULE_ORDER = (Object.keys(MODULE_LABEL) as ModuleName[]).filter((module) => module !== 'CORE');

/** Set equality — neither side ever holds duplicates (the server returns a set; `ModulePicker`
 * only ever adds a module it had just shown unticked). */
function sameModules(a: ModuleName[], b: ModuleName[]): boolean {
  return a.length === b.length && a.every((module) => b.includes(module));
}

export function OrganizationDetailModal({
  open,
  onClose,
  organizationId,
  plans,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  organizationId: number | null;
  plans: Plan[];
  onChanged: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [planCode, setPlanCode] = useState('');
  const [subStatus, setSubStatus] = useState<SubscriptionStatus>('ACTIVE');
  const [periodEnd, setPeriodEnd] = useState('');
  const [note, setNote] = useState('');

  const [draftType, setDraftType] = useState<OrganizationType>('PATHOLOGY_LAB');
  const [draftModules, setDraftModules] = useState<ModuleName[]>([]);
  /**
   * Open for either destructive save: a type change (its preset overwrites the current ticks) or a
   * module save that leaves nothing ticked. The second used to write straight through, even though
   * it lands on exactly the same end state — core access only — that reaching it via type → Custom
   * goes through this dialog for.
   */
  const [confirmSave, setConfirmSave] = useState(false);
  const [supportDialogOpen, setSupportDialogOpen] = useState(false);
  /** Held across the whole save INCLUDING the refetch that follows it — see `saveEntitlement`. */
  const [savingEntitlement, setSavingEntitlement] = useState(false);

  const { data: org, loading, error, refetch } = useQuery(
    () => (organizationId ? platformApi.organization(organizationId) : Promise.resolve(null)),
    [organizationId],
  );

  const {
    data: healthProfile,
    refetch: refetchHealth,
  } = useQuery(
    () =>
      organizationId && typeof platformApi.tenantHealth === 'function'
        ? platformApi.tenantHealth(organizationId).catch(() => null)
        : Promise.resolve(null),
    [organizationId],
  );

  const {
    data: entitlement,
    loading: entitlementLoading,
    error: entitlementError,
    refetch: refetchEntitlement,
  } = useQuery(
    () => (organizationId ? platformApi.modules(organizationId) : Promise.resolve(null)),
    [organizationId],
  );

  const current = org?.subscriptionHistory[0] ?? null;

  // Keep the "Change subscription" fields in sync with the clinic's ACTUAL current plan/status
  // whenever the modal opens (or the org data loads) — previously these only had a *display*
  // fallback (`planCode || current?.plan.code`) while the underlying state stayed empty/wrong
  // until the user touched each dropdown, so clicking Apply after only editing the period-end
  // date or note silently did nothing (empty planCode short-circuited the whole submit) or, for
  // status, could have silently forced the subscription to ACTIVE even for a Trialing clinic.
  useEffect(() => {
    if (!current) return;
    setPlanCode(current.plan.code);
    setSubStatus(current.status);
    setPeriodEnd('');
    setNote('');
  }, [organizationId, current?.plan.code, current?.status]);

  // Seed the picker from the clinic's committed entitlement, and re-seed after a save (the save
  // refetches, which lands here) so the checkboxes always show what the server actually holds
  // rather than a draft that may have been clamped.
  useEffect(() => {
    if (!entitlement) return;
    setDraftType(entitlement.type);
    setDraftModules([...entitlement.enabled]);
  }, [entitlement]);

  // Release the save gate only once that refetch has SETTLED — resolved or failed. `useQuery` keeps
  // serving the previous data while it reloads, so anything that clears the gate earlier (a
  // `finally`, say) hands the operator a live Save button over a stale baseline. A failed refetch
  // clears it too, or the section would be left permanently dead.
  useEffect(() => {
    if (!entitlementLoading) setSavingEntitlement(false);
  }, [entitlementLoading]);

  const typeChanged = !!entitlement && draftType !== entitlement.type;
  const modulesChanged = !!entitlement && !sameModules(draftModules, entitlement.enabled);
  const entitlementDirty = typeChanged || modulesChanged;
  /**
   * Unticking everything strips the clinic to core access — the identical end state a type change
   * to Custom produces — so it earns the identical confirmation. Without this the module path is
   * the quiet way to do the loud thing.
   */
  const clearsEveryModule = entitlementDirty && draftModules.length === 0;
  const needsConfirmation = typeChanged || clearsEveryModule;
  const moduleNames = (modules: ModuleName[]) =>
    MODULE_ORDER.filter((module) => modules.includes(module))
      .map((module) => t(MODULE_LABEL[module]))
      .join(', ');

  /**
   * What the operator is about to do, spelled out rather than softened. A type change re-applies
   * that type's preset *over* the current module set, so the honest description is the set the
   * clinic is left with — which for Custom (whose preset is empty), untouched, means every
   * optional module switched off, not merely "the preset re-applied".
   */
  const typeChangeMessage = entitlement
    ? [
        t(
          "Changing this clinic from {from} to {to} re-applies {to}'s module preset over the modules it has now — the preset replaces them, it is not added to them.",
          { from: t(ORGANIZATION_TYPE_LABEL[entitlement.type]), to: t(ORGANIZATION_TYPE_LABEL[draftType]) },
        ),
        draftModules.length === 0
          ? t(
              'Nothing is left ticked, so every optional module will be switched off and this clinic keeps core access only until you tick modules back on and save again.',
            )
          : t('It will be left with: {kept}.', { kept: moduleNames(draftModules) }),
        draftModules.length > 0 && entitlement.enabled.some((module) => !draftModules.includes(module))
          ? t('It loses: {lost}.', {
              lost: moduleNames(entitlement.enabled.filter((module) => !draftModules.includes(module))),
            })
          : '',
        t(
          'Everyone at this clinic loses or gains the matching screens, whatever their role — those already signed in within a minute, as each server picks the change up.',
        ),
      ]
        .filter(Boolean)
        .join(' ')
    : '';

  /**
   * The same warning for the module-only route to core-access-only. The type is untouched here, so
   * the message cannot talk about presets — but the consequence is word for word the one above.
   */
  const clearModulesMessage = entitlement
    ? [
        t(
          'Unticking every module leaves this clinic with core access only — patients, users and settings. Every clinical, billing and reporting screen goes away for every user here, whatever their role.',
        ),
        entitlement.enabled.length > 0
          ? t('It loses: {lost}.', { lost: moduleNames(entitlement.enabled) })
          : '',
        t(
          'Nothing already captured is deleted — ticking a module back on restores the previous view. Those already signed in lose the screens within a minute, as each server picks the change up.',
        ),
      ]
        .filter(Boolean)
        .join(' ')
    : '';

  /**
   * Writes the draft back in the one order these two endpoints allow: the type PUT re-applies that
   * type's preset over the module set, so sending the modules first would have the preset overwrite
   * the operator's ticks. Each PUT answers with the clinic's committed entitlement, and the module
   * PUT is skipped when that answer already matches the draft — so this never depends on the
   * frontend's copy of the preset agreeing with the backend's, and never writes a second audit
   * entry for a no-op.
   *
   * The two writes are separate transactions: between them a clinic whose ticks diverge from the
   * new type's preset is briefly on that bare preset. Harmless for an entitlement read (worst case
   * a user is refused a screen for a moment and has it back within the minute), but it is why the
   * type is never sent on its own when the operator has diverged. A retry after the type landed but
   * the modules failed re-sends the type PUT too, since `committed` still holds the pre-change
   * entitlement — a second identical type change and audit entry, converging on the same state.
   *
   * `savingEntitlement` is deliberately NOT cleared in a `finally`: the refetch below is
   * fire-and-forget and `useQuery` serves the previous entitlement until it lands, so clearing the
   * gate here would re-enable Save for one round trip over a stale baseline — a second click would
   * then re-PUT a type change that had already happened and duplicate its audit entry. The effect
   * above clears it when the refetch settles.
   *
   * Rethrows after the toast so {@link ConfirmDialog} stays open instead of closing as though it
   * had worked — the same contract `LisAnalyzerPanel`'s key rotation uses.
   */
  const saveEntitlement = async () => {
    if (!organizationId || !entitlement) return;
    setBusy(true);
    setSavingEntitlement(true);
    try {
      let committed = entitlement;
      if (draftType !== committed.type) {
        committed = await platformApi.setOrganizationType(organizationId, draftType);
      }
      if (!sameModules(draftModules, committed.enabled)) {
        await platformApi.setModules(organizationId, draftModules);
      }
      toast.success(t('Modules saved — every server picks the change up within a minute'));
      refetchEntitlement();
      refetch();
      onChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Action failed'));
      setSavingEntitlement(false);
      throw err;
    } finally {
      setBusy(false);
    }
  };

  /** The no-confirmation path. The rejection is already reported above; swallowed here only so a
   * module-only save does not leave an unhandled rejection behind. */
  const saveEntitlementDirectly = () => {
    void saveEntitlement().catch(() => undefined);
  };

  const resetEntitlementDraft = () => {
    if (!entitlement) return;
    setDraftType(entitlement.type);
    setDraftModules([...entitlement.enabled]);
  };

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(msg);
      refetch();
      onChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Action failed'));
    } finally {
      setBusy(false);
    }
  };

  const applySubscriptionChange = () => {
    if (!organizationId || !planCode) return;
    act(
      () =>
        platformApi.changeSubscription(organizationId, {
          planCode,
          status: subStatus,
          currentPeriodEnd: periodEnd ? new Date(periodEnd).toISOString() : undefined,
          note: note || undefined,
        }),
      t('Subscription updated'),
    );
  };

  const startBillingToday = () => {
    if (!organizationId || !current) return;
    act(
      () =>
        platformApi.changeSubscription(organizationId, {
          planCode: current.plan.code,
          status: 'ACTIVE',
          currentPeriodEnd: new Date().toISOString(),
          note: 'Billing period started by platform admin',
        }),
      t('Billing period started — the next sweep will issue an invoice'),
    );
  };

  return (
    <>
      <Modal open={open} onClose={onClose} title={org?.name ?? t('Clinic')} description={org ? `/${org.slug}` : undefined} size="lg">
        {loading && !org ? (
          <LoadingState label={t('Loading clinic…')} />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : org ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={ORG_STATUS_TONE[org.status]}>{ORG_STATUS_LABEL[org.status]}</Badge>
                {current && (
                  <Badge tone={SUBSCRIPTION_STATUS_TONE[current.status]}>
                    {current.plan.name} · {SUBSCRIPTION_STATUS_LABEL[current.status]}
                  </Badge>
                )}
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  onClose();
                  navigate(`/app/platform/billing?orgId=${org.id}`);
                }}
              >
                <Receipt className="h-3.5 w-3.5" aria-hidden />
                {t('View billing')}
              </Button>
            </div>

            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <Row label={t('Contact')} value={org.contactName} />
              <Row label={t('Email')} value={org.contactEmail} />
              <Row label={t('Phone')} value={org.contactPhone} />
              <Row label={t('City')} value={org.city} />
              <Row label={t('PAN')} value={org.pan} />
              <Row label={t('Onboarded')} value={dt(org.createdAt)} />
            </div>
            {org.notes && <p className="rounded-md bg-surface-muted p-3 text-sm text-muted">{org.notes}</p>}

            {current && !current.currentPeriodEnd && (
              <Alert tone="warning">
                {t(
                  "This clinic's billing period has never been started — no subscription invoice will ever be issued until one is. Onboarding via the admin dashboard deliberately leaves this open-ended (for negotiated/sales-assisted signups); set a period end below, or use the quick action.",
                )}
                <div className="mt-2">
                  <Button size="sm" disabled={busy} onClick={startBillingToday}>
                    {t('Start billing today')}
                  </Button>
                </div>
              </Alert>
            )}

            <div className="flex flex-wrap gap-2 border-t border-border pt-4">
              <span className="w-full text-label uppercase text-muted">{t('Clinic status')}</span>
              {ORG_STATUSES.map((s) => (
                <Button
                  key={s}
                  size="sm"
                  variant={s === org.status ? 'primary' : 'secondary'}
                  disabled={busy || s === org.status}
                  onClick={() => act(() => platformApi.changeStatus(org.id, s), t('Clinic marked {status}', { status: t(ORG_STATUS_LABEL[s]) }))}
                >
                  {t(ORG_STATUS_LABEL[s])}
                </Button>
              ))}
            </div>

            <div className="space-y-3 border-t border-border pt-4">
              <span className="text-label uppercase text-muted">{t('Clinic type & modules')}</span>
              {entitlementError ? (
                <ErrorState message={entitlementError} onRetry={refetchEntitlement} />
              ) : !entitlement ? (
                <LoadingState label={t('Loading modules…')} />
              ) : (
                <>
                  <ModulePicker
                    type={draftType}
                    value={draftModules}
                    onTypeChange={setDraftType}
                    onChange={setDraftModules}
                  />
                  <p className="text-xs text-muted">
                    {t(
                      'Switching a module off takes that part of the app away from every user at this clinic, whatever their role — a role still granting its permissions stops working there. Anyone already signed in keeps their current access for up to a minute while each server picks the change up. Their menu keeps listing the module until their session renews its token or they reload the page, but by then every click on it is already refused.',
                    )}
                  </p>
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="secondary"
                      disabled={busy || savingEntitlement || !entitlementDirty}
                      onClick={resetEntitlementDraft}
                    >
                      {t('Reset')}
                    </Button>
                    <Button
                      disabled={busy || savingEntitlement || !entitlementDirty}
                      onClick={() => (needsConfirmation ? setConfirmSave(true) : saveEntitlementDirectly())}
                    >
                      {t('Save modules')}
                    </Button>
                  </div>
                </>
              )}
            </div>

            <div className="space-y-3 border-t border-border pt-4">
              <span className="text-label uppercase text-muted">{t('Change subscription')}</span>
              <div className="grid gap-3 sm:grid-cols-2">
                <Select
                  label={t('Plan')}
                  value={planCode || current?.plan.code || ''}
                  onChange={(e) => setPlanCode(e.target.value)}
                  options={plans.map((p) => ({ value: p.code, label: `${p.name} — NPR ${p.priceMonthly}/mo` }))}
                />
                <Select
                  label={t('Status')}
                  value={subStatus}
                  onChange={(e) => setSubStatus(e.target.value as SubscriptionStatus)}
                  options={SUB_STATUSES.map((s) => ({ value: s, label: t(SUBSCRIPTION_STATUS_LABEL[s]) }))}
                />
                <Input
                  label={t('Current billing period ends')}
                  type="date"
                  value={periodEnd}
                  onChange={(e) => setPeriodEnd(e.target.value)}
                />
              </div>
              <p className="text-xs text-muted">
                {current?.currentPeriodEnd
                  ? t('Currently billed through {date}. Leave blank to keep it unchanged.', { date: dt(current.currentPeriodEnd) })
                  : t('No billing period is set — this clinic will never be auto-invoiced until one is.')}
              </p>
              <Textarea label={t('Note')} value={note} onChange={(e) => setNote(e.target.value)} />
              <div className="flex justify-end gap-2">
                <Button
                  variant="danger"
                  disabled={busy || !current}
                  onClick={() => act(() => platformApi.cancelSubscription(org.id, note || 'Cancelled by platform admin'), t('Subscription cancelled'))}
                >
                  {t('Cancel subscription')}
                </Button>
                <Button disabled={busy} onClick={applySubscriptionChange}>
                  {t('Apply')}
                </Button>
              </div>
            </div>

            {org.subscriptionHistory.length > 0 && (
              <div className="border-t border-border pt-4">
                <span className="text-label uppercase text-muted">{t('History')}</span>
                <ul className="mt-2 divide-y divide-border text-sm">
                  {org.subscriptionHistory.map((s) => (
                    <li key={s.id} className="flex items-center justify-between py-2">
                      <span>
                        {s.plan.name} · {dt(s.startedAt)}
                        {s.currentPeriodEnd ? ` → ${dt(s.currentPeriodEnd)}` : ''}
                      </span>
                      <Badge tone={SUBSCRIPTION_STATUS_TONE[s.status]}>{t(SUBSCRIPTION_STATUS_LABEL[s.status])}</Badge>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {healthProfile && (
              <div className="space-y-4 border-t border-border pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-label uppercase text-muted">
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden />
                    Tenant Health, Quotas & Support Access
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => setSupportDialogOpen(true)}
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden />
                    Open Read-Only Support Session
                  </Button>
                </div>

                {/* Quota Utilization */}
                <div className="grid gap-2.5 sm:grid-cols-4 text-xs">
                  <div className="rounded-md border border-border bg-surface-muted/40 p-2.5">
                    <div className="text-muted">Active Users</div>
                    <div className="mt-0.5 font-semibold tabular-nums text-foreground">
                      {healthProfile.activeUsers}
                      {healthProfile.maxUsers != null ? ` / ${healthProfile.maxUsers}` : ''}
                    </div>
                  </div>
                  <div className="rounded-md border border-border bg-surface-muted/40 p-2.5">
                    <div className="text-muted">Branches</div>
                    <div className="mt-0.5 font-semibold tabular-nums text-foreground">
                      {healthProfile.activeBranches}
                      {healthProfile.maxBranches != null ? ` / ${healthProfile.maxBranches}` : ''}
                    </div>
                  </div>
                  <div className="rounded-md border border-border bg-surface-muted/40 p-2.5">
                    <div className="text-muted">Orders (30d)</div>
                    <div className="mt-0.5 font-semibold tabular-nums text-foreground">
                      {healthProfile.ordersLast30Days.toLocaleString()}
                    </div>
                  </div>
                  <div className="rounded-md border border-border bg-surface-muted/40 p-2.5">
                    <div className="text-muted">Onboarding</div>
                    <div className="mt-0.5 font-semibold tabular-nums text-foreground">
                      {healthProfile.onboardingCompleted}/{healthProfile.onboardingTotal} checks
                    </div>
                  </div>
                </div>

                {/* Onboarding Readiness Checklist */}
                <ul className="grid gap-1.5 sm:grid-cols-2 text-xs">
                  {healthProfile.onboardingChecklist.map((item) => (
                    <li key={item.key} className="flex items-start gap-2 rounded border border-border/70 bg-surface px-2.5 py-1.5">
                      {item.completed ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden />
                      ) : (
                        <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
                      )}
                      <div>
                        <div className="font-medium text-foreground">{item.label}</div>
                        <div className="text-[11px] text-muted">{item.detail}</div>
                      </div>
                    </li>
                  ))}
                </ul>

                {/* Users & Emergency Session Revocation */}
                {healthProfile.users.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-muted">
                      Clinic Accounts ({healthProfile.users.length})
                    </div>
                    <div className="max-h-44 overflow-y-auto rounded-md border border-border">
                      <table className="w-full text-left text-xs">
                        <tbody className="divide-y divide-border/60">
                          {healthProfile.users.map((u) => (
                            <tr key={u.id}>
                              <td className="px-3 py-1.5">
                                <div className="font-medium text-foreground">{u.fullName || u.username}</div>
                                <div className="font-mono text-[10px] text-muted">{u.username}</div>
                              </td>
                              <td className="px-3 py-1.5 text-[11px] text-muted">
                                {u.roles.join(', ') || 'No role'}
                              </td>
                              <td className="px-3 py-1.5 text-right">
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={busy || !u.active}
                                  onClick={() =>
                                    act(async () => {
                                      await platformApi.revokeUserSessions(org.id, u.id);
                                      refetchHealth();
                                    }, `Revoked all active sessions for ${u.username}`)
                                  }
                                >
                                  <LogOut className="h-3 w-3" aria-hidden />
                                  Revoke sessions
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={supportDialogOpen}
        onClose={() => setSupportDialogOpen(false)}
        onConfirm={async (reason) => {
          if (!org || !reason?.trim()) return;
          const res = await platformApi.startSupportSession(org.id, reason.trim());
          supportSession.enter(res);
        }}
        title="Open Read-Only Support Session?"
        message="You will view this clinic's workspace for up to 20 minutes with all write actions blocked at the API level. This access and your reason are permanently recorded in the audit log."
        reason="required"
        confirmLabel="Start Support Session"
        tone="primary"
      />

      {/* A sibling, not a child: two stacked Modals fight over the same focus trap (see Modal's
          `confirmClose` note), and this is how the rest of the app nests a confirmation inside a
          modal flow. */}
      <ConfirmDialog
        open={confirmSave}
        onClose={() => setConfirmSave(false)}
        onConfirm={saveEntitlement}
        title={typeChanged ? t('Change clinic type?') : t('Switch every module off?')}
        message={typeChanged ? typeChangeMessage : clearModulesMessage}
        confirmLabel={typeChanged ? t('Change type & save') : t('Switch everything off')}
        tone="danger"
      />
    </>
  );
}

function Row({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex justify-between gap-2">
      <span className="text-muted">{label}</span>
      <span className="text-foreground">{value ?? '—'}</span>
    </div>
  );
}
