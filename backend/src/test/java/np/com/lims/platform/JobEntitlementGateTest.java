package np.com.lims.platform;

import jakarta.persistence.EntityManager;
import np.com.lims.common.audit.AuditService;
import np.com.lims.communication.SmsAutomationRuleRepository;
import np.com.lims.communication.SmsCampaignRecipientRepository;
import np.com.lims.communication.SmsCampaignRepository;
import np.com.lims.communication.SmsCampaignWorker;
import np.com.lims.communication.SmsMessageService;
import np.com.lims.communication.SmsReminderSweep;
import np.com.lims.communication.entity.SmsCampaign;
import np.com.lims.communication.entity.SmsCampaignStatus;
import np.com.lims.common.scheduling.SchedulerLock;
import np.com.lims.ipd.dto.IpdDtos.DailyBillingRunResponse;
import np.com.lims.ipd.repository.IpdAdmissionRepository;
import np.com.lims.ipd.service.IpdService;
import np.com.lims.platform.entity.ModuleName;
import org.hibernate.Session;
import org.junit.jupiter.api.Test;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * The three scheduled jobs that <strong>spend the clinic's money</strong>, and the only three
 * background jobs module entitlement reaches: {@code SmsReminderSweep} and
 * {@code SmsCampaignWorker} (every message sent is a message the clinic is billed for) and
 * {@code IpdService}'s midnight bed-charge run (every night it runs accrues a day's bed tariff).
 * A scheduled job authenticates nobody and builds no {@code AppUserDetails}, so the
 * {@code @PreAuthorize} gate never sees it — each of these needs its own explicit guard, which is
 * what this test pins.
 *
 * <p>Pure unit test — no Spring context, no database (plan ruling P-4). Each job is constructed
 * directly with {@code null} for every collaborator the guard and the loop around it do not
 * touch; that is deliberate, not laziness, because a {@code null} that is dereferenced fails the
 * test loudly instead of a mock quietly returning {@code null} and the assertion still passing.
 *
 * <p>Three shapes are asserted per job. The predicate (`shouldRunFor` /
 * `shouldPostBedChargesFor`) is the decision itself. The skip tests are the half that matters
 * operationally: one un-entitled clinic must be <em>skipped</em>, never allowed to abort the run
 * for every other clinic behind it in the list. The third shape covers the guard <em>failing</em>
 * rather than returning false — {@code resolve} queries {@code organization_module} on a cache
 * miss, so it can throw, and that must be contained per clinic exactly like any other failure.
 */
class JobEntitlementGateTest {

    private static final AtomicLong ORG_IDS = new AtomicLong(1_000L);

    private final ModuleEntitlementService entitlements = mock(ModuleEntitlementService.class);
    private final AuditService audits = mock(AuditService.class);

    // ------------------------------------------------------------- SmsReminderSweep

    @Test
    void skipsAClinicWhoseCommunicationModuleIsOff() {
        assertThat(sweep().shouldRunFor(orgWithout(ModuleName.COMMUNICATION))).isFalse();
    }

    @Test
    void sweepsAClinicWhoseCommunicationModuleIsOn() {
        assertThat(sweep().shouldRunFor(orgWith(ModuleName.COMMUNICATION))).isTrue();
    }

    @Test
    void anUnentitledClinicDoesNotStopTheReminderSweepReachingTheNextClinic() {
        Long off = orgWithout(ModuleName.COMMUNICATION);
        Long on = orgWith(ModuleName.COMMUNICATION);

        SmsReminderSweep self = runSweepOver(off, on);

        verify(self, never()).sweepAppointmentRemindersForOrg(off);
        verify(self, never()).sweepFollowUpsForOrg(off);
        verify(self).sweepAppointmentRemindersForOrg(on);
        verify(self).sweepFollowUpsForOrg(on);
    }

    /**
     * The guard sits inside the per-clinic {@code try}, so a {@code resolve} that throws (a cache
     * miss hitting a database that is down) is this clinic's failure and not the whole run's.
     */
    @Test
    void anEntitlementLookupThatThrowsDoesNotStopTheReminderSweepReachingTheNextClinic() {
        Long broken = brokenEntitlementLookup();
        Long on = orgWith(ModuleName.COMMUNICATION);

        SmsReminderSweep self = runSweepOver(broken, on);

        verify(self, never()).sweepAppointmentRemindersForOrg(broken);
        verify(self).sweepAppointmentRemindersForOrg(on);
        verify(self).sweepFollowUpsForOrg(on);
    }

    // ------------------------------------------------------------ SmsCampaignWorker

    @Test
    void skipsACampaignBelongingToAClinicWhoseCommunicationModuleIsOff() {
        assertThat(campaignWorker(null, null).shouldRunFor(orgWithout(ModuleName.COMMUNICATION))).isFalse();
    }

    @Test
    void sendsACampaignForAClinicWhoseCommunicationModuleIsOn() {
        assertThat(campaignWorker(null, null).shouldRunFor(orgWith(ModuleName.COMMUNICATION))).isTrue();
    }

    @Test
    void doesNotEvenClaimTheCampaignOfAClinicWithoutCommunication() {
        SmsCampaign blocked = queuedCampaign(orgWithout(ModuleName.COMMUNICATION), false);
        SmsCampaign allowed = queuedCampaign(orgWith(ModuleName.COMMUNICATION), false);

        SmsCampaignRepository campaigns = mock(SmsCampaignRepository.class);
        when(campaigns.findClaimableIds(any(), any())).thenReturn(List.of(7L, 8L));
        when(campaigns.findById(7L)).thenReturn(Optional.of(blocked));
        when(campaigns.findById(8L)).thenReturn(Optional.of(allowed));
        when(campaigns.saveAndFlush(allowed)).thenReturn(allowed);
        SmsMessageService messages = mock(SmsMessageService.class);

        campaignWorker(campaigns, messages).pump();

        // Left QUEUED and unclaimed: nothing was saved, and no message was sent or billed.
        verify(campaigns, never()).saveAndFlush(blocked);
        verify(blocked, never()).claim(anyString());
        // And the claim loop carried on to the next candidate rather than giving up on the tick.
        verify(campaigns).saveAndFlush(allowed);
        verify(allowed).claim(anyString());
        verify(messages, never()).send(any());
    }

    /**
     * The campaign worker's own version of the containment the sweep and the bed-charge run have:
     * {@code shouldRunFor} sits inside {@code tryClaim}, whose catch was
     * {@code OptimisticLockingFailureException | TransactionException} only — so a
     * {@code DataAccessException} from {@code resolve}'s cache-miss query was neither, escaped
     * {@code tryClaim}, escaped {@code claimNext} and escaped {@code pump}, abandoning every
     * remaining candidate on that tick. One clinic's database hiccup must cost that clinic's
     * campaign, not every other clinic's.
     */
    @Test
    void anEntitlementLookupThatThrowsDoesNotStopTheWorkerReachingTheNextCandidate() {
        SmsCampaign unreadable = queuedCampaign(brokenEntitlementLookup(), false);
        SmsCampaign allowed = queuedCampaign(orgWith(ModuleName.COMMUNICATION), false);

        SmsCampaignRepository campaigns = mock(SmsCampaignRepository.class);
        when(campaigns.findClaimableIds(any(), any())).thenReturn(List.of(11L, 12L));
        when(campaigns.findById(11L)).thenReturn(Optional.of(unreadable));
        when(campaigns.findById(12L)).thenReturn(Optional.of(allowed));
        when(campaigns.saveAndFlush(allowed)).thenReturn(allowed);
        SmsMessageService messages = mock(SmsMessageService.class);

        campaignWorker(campaigns, messages).pump();

        verify(campaigns, never()).saveAndFlush(unreadable);
        // The point of the test: the candidate behind the broken one was still reached and claimed.
        verify(campaigns).saveAndFlush(allowed);
        verify(allowed).claim(anyString());
    }

    /**
     * A cancel already requested is claimed even with the module off: acknowledging it sends
     * nothing and bills nothing, and refusing the claim would strand the campaign in
     * {@code PROCESSING} forever, because {@code SmsCampaignController} is itself
     * {@code COMMUNICATION}-gated and the clinic could not clear it by hand.
     */
    @Test
    void acknowledgesACancelRequestEvenWhenCommunicationIsOff() {
        SmsCampaign cancelling = queuedCampaign(orgWithout(ModuleName.COMMUNICATION), true);

        SmsCampaignRepository campaigns = mock(SmsCampaignRepository.class);
        when(campaigns.findClaimableIds(any(), any())).thenReturn(List.of(9L));
        when(campaigns.findById(9L)).thenReturn(Optional.of(cancelling));
        when(campaigns.saveAndFlush(cancelling)).thenReturn(cancelling);
        SmsMessageService messages = mock(SmsMessageService.class);

        campaignWorker(campaigns, messages).pump();

        verify(cancelling).acknowledgeCancelled();
        verify(campaigns).saveAndFlush(cancelling);
        verify(messages, never()).send(any());
    }

    // -------------------------------------------------------------------- IpdService

    @Test
    void skipsBedChargesForAClinicWithoutIpd() {
        assertThat(ipdService(null, null).shouldPostBedChargesFor(orgWithout(ModuleName.IPD))).isFalse();
    }

    @Test
    void postsBedChargesForAClinicWithIpdOn() {
        assertThat(ipdService(null, null).shouldPostBedChargesFor(orgWith(ModuleName.IPD))).isTrue();
    }

    @Test
    void anUnentitledClinicDoesNotStopTheBedChargeRunReachingTheNextClinic() {
        Long off = orgWithout(ModuleName.IPD);
        Long on = orgWith(ModuleName.IPD);

        IpdService self = runBedChargesOver(off, on);

        verify(self, never()).postDailyBedChargesForOrganization(off);
        verify(self).postDailyBedChargesForOrganization(on);
    }

    /** Same containment as the sweep: a failed lookup costs one clinic its run, not every clinic. */
    @Test
    void anEntitlementLookupThatThrowsDoesNotStopTheBedChargeRunReachingTheNextClinic() {
        Long broken = brokenEntitlementLookup();
        Long on = orgWith(ModuleName.IPD);

        IpdService self = runBedChargesOver(broken, on);

        verify(self, never()).postDailyBedChargesForOrganization(broken);
        verify(self).postDailyBedChargesForOrganization(on);
    }

    // ------------------------------------------------------------------- job drivers

    /** Runs the real {@code sweep()} over {@code orgIds}, returning the self-proxy it called into. */
    private SmsReminderSweep runSweepOver(Long... orgIds) {
        SmsAutomationRuleRepository rules = mock(SmsAutomationRuleRepository.class);
        when(rules.findEnabledOrganizationIds(anyString())).thenReturn(List.of(orgIds));
        SmsReminderSweep self = mock(SmsReminderSweep.class);

        new SmsReminderSweep(rules, null, null, null, null, runTaskImmediately(), null, null, entitlements, self)
                .sweep();

        return self;
    }

    /**
     * Runs the real {@code scheduledMidnightBedCharges()} over {@code orgIds}, returning the
     * self-proxy it called into.
     */
    private IpdService runBedChargesOver(Long... orgIds) {
        IpdAdmissionRepository admissions = mock(IpdAdmissionRepository.class);
        when(admissions.findDistinctOrganizationIdsByStatus(anyString())).thenReturn(List.of(orgIds));
        IpdService self = mock(IpdService.class);
        when(self.postDailyBedChargesForOrganization(anyLong()))
                .thenReturn(new DailyBillingRunResponse(1, BigDecimal.TEN, LocalDate.of(2026, 12, 21)));

        ipdService(admissions, self).scheduledMidnightBedCharges();

        return self;
    }

    // ------------------------------------------------------------------------ setup

    private SmsReminderSweep sweep() {
        return new SmsReminderSweep(null, null, null, null, null, null, null, null, entitlements, null);
    }

    private SmsCampaignWorker campaignWorker(SmsCampaignRepository campaigns, SmsMessageService messages) {
        PlatformTransactionManager transactionManager = mock(PlatformTransactionManager.class);
        when(transactionManager.getTransaction(any())).thenReturn(mock(TransactionStatus.class));
        return new SmsCampaignWorker(campaigns, mock(SmsCampaignRecipientRepository.class), messages, audits,
                tenantFilterableEntityManager(), entitlements, transactionManager, 50, 0L, Duration.ofMinutes(5));
    }

    private IpdService ipdService(IpdAdmissionRepository admissions, IpdService self) {
        // One null per collaborator, positionally. encounterService (12th, after sequenceService)
        // is among them: the bed-charge job this test drives never admits or discharges, so it is
        // never dereferenced.
        return new IpdService(null, null, admissions, null, null, null, null, null, null, null, null, null, null,
                null, null, runTaskImmediately(), null, entitlements, self);
    }

    /**
     * An {@link EntityManager} whose session can have a filter enabled on it: every post-claim step
     * of the worker goes through {@code TenantFilterSession.enable}, which unwraps a Hibernate
     * {@link Session} and enables the tenant filter. {@code unwrap} is generic, so a deep stub on
     * the EntityManager itself cannot fill it in — the session has to be handed over explicitly.
     */
    private static EntityManager tenantFilterableEntityManager() {
        EntityManager entityManager = mock(EntityManager.class);
        when(entityManager.unwrap(Session.class)).thenReturn(mock(Session.class, RETURNS_DEEP_STUBS));
        return entityManager;
    }

    /** A {@link SchedulerLock} that always wins the lock and runs the task inline. */
    private static SchedulerLock runTaskImmediately() {
        SchedulerLock lock = mock(SchedulerLock.class);
        doAnswer(invocation -> {
            invocation.getArgument(2, Runnable.class).run();
            return true;
        }).when(lock).runExclusive(anyString(), any(Duration.class), any(Runnable.class));
        return lock;
    }

    /** A claimable, not-yet-claimed campaign belonging to {@code organizationId}. */
    private static SmsCampaign queuedCampaign(Long organizationId, boolean cancelRequested) {
        SmsCampaign campaign = mock(SmsCampaign.class);
        when(campaign.getOrganizationId()).thenReturn(organizationId);
        when(campaign.getStatus()).thenReturn(SmsCampaignStatus.QUEUED);
        when(campaign.isCancelRequested()).thenReturn(cancelRequested);
        return campaign;
    }

    /** A fresh organization id whose entitlement has {@code module} switched off. */
    private Long orgWithout(ModuleName module) {
        Set<ModuleName> enabled = EnumSet.copyOf(ModuleName.optional());
        enabled.remove(module);
        return stub(enabled);
    }

    /** A fresh organization id whose entitlement has {@code module} — and nothing else — on. */
    private Long orgWith(ModuleName module) {
        return stub(EnumSet.of(module));
    }

    /** A fresh organization id whose entitlement cannot be read at all — {@code resolve} throws. */
    private Long brokenEntitlementLookup() {
        Long organizationId = ORG_IDS.incrementAndGet();
        when(entitlements.resolve(eq(organizationId)))
                .thenThrow(new QueryTimeoutException("organization_module is unavailable"));
        return organizationId;
    }

    private Long stub(Set<ModuleName> enabled) {
        Long organizationId = ORG_IDS.incrementAndGet();
        when(entitlements.resolve(eq(organizationId))).thenReturn(new ModuleEntitlement(enabled));
        return organizationId;
    }
}
