package np.com.lims.platform;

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
import org.junit.jupiter.api.Test;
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
 * <p>Two shapes are asserted per job. The predicate (`shouldRunFor` / `shouldPostBedChargesFor`)
 * is the decision itself. The loop tests are the half that matters operationally: one
 * un-entitled clinic must be <em>skipped</em>, never allowed to abort the run for every other
 * clinic behind it in the list.
 */
class JobEntitlementGateTest {

    private static final AtomicLong ORG_IDS = new AtomicLong(1_000L);

    private final ModuleEntitlementService entitlements = mock(ModuleEntitlementService.class);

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

        SmsAutomationRuleRepository rules = mock(SmsAutomationRuleRepository.class);
        when(rules.findEnabledOrganizationIds(anyString())).thenReturn(List.of(off, on));
        SchedulerLock lock = runTaskImmediately();
        SmsReminderSweep self = mock(SmsReminderSweep.class);

        new SmsReminderSweep(rules, null, null, null, null, lock, null, null, entitlements, self).sweep();

        verify(self, never()).sweepAppointmentRemindersForOrg(off);
        verify(self, never()).sweepFollowUpsForOrg(off);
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
        Long off = orgWithout(ModuleName.COMMUNICATION);
        SmsCampaign campaign = mock(SmsCampaign.class);
        when(campaign.getOrganizationId()).thenReturn(off);
        when(campaign.getStatus()).thenReturn(SmsCampaignStatus.QUEUED);

        SmsCampaignRepository campaigns = mock(SmsCampaignRepository.class);
        when(campaigns.findClaimableIds(any(), any())).thenReturn(List.of(7L));
        when(campaigns.findById(7L)).thenReturn(Optional.of(campaign));
        SmsMessageService messages = mock(SmsMessageService.class);

        campaignWorker(campaigns, messages).pump();

        // Left QUEUED and unclaimed: nothing was saved, and no message was sent or billed.
        verify(campaigns, never()).saveAndFlush(any());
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

        IpdAdmissionRepository admissions = mock(IpdAdmissionRepository.class);
        when(admissions.findDistinctOrganizationIdsByStatus(anyString())).thenReturn(List.of(off, on));
        IpdService self = mock(IpdService.class);
        when(self.postDailyBedChargesForOrganization(anyLong()))
                .thenReturn(new DailyBillingRunResponse(1, BigDecimal.TEN, LocalDate.of(2026, 12, 21)));

        ipdService(admissions, self).scheduledMidnightBedCharges();

        verify(self, never()).postDailyBedChargesForOrganization(off);
        verify(self).postDailyBedChargesForOrganization(on);
    }

    // ------------------------------------------------------------------------ setup

    private SmsReminderSweep sweep() {
        return new SmsReminderSweep(null, null, null, null, null, null, null, null, entitlements, null);
    }

    private SmsCampaignWorker campaignWorker(SmsCampaignRepository campaigns, SmsMessageService messages) {
        PlatformTransactionManager transactionManager = mock(PlatformTransactionManager.class);
        when(transactionManager.getTransaction(any())).thenReturn(mock(TransactionStatus.class));
        return new SmsCampaignWorker(campaigns, mock(SmsCampaignRecipientRepository.class), messages, null, null,
                entitlements, transactionManager, 50, 0L, Duration.ofMinutes(5));
    }

    private IpdService ipdService(IpdAdmissionRepository admissions, IpdService self) {
        return new IpdService(null, null, admissions, null, null, null, null, null, null, null, null, null, null,
                null, runTaskImmediately(), null, entitlements, self);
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

    private Long stub(Set<ModuleName> enabled) {
        Long organizationId = ORG_IDS.incrementAndGet();
        when(entitlements.resolve(eq(organizationId))).thenReturn(new ModuleEntitlement(enabled));
        return organizationId;
    }
}
