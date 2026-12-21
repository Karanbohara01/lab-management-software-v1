package np.com.lims.communication;

import jakarta.persistence.EntityManager;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantFilterSession;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.communication.entity.SmsCampaign;
import np.com.lims.communication.entity.SmsCampaignRecipient;
import np.com.lims.communication.entity.SmsCampaignStatus;
import np.com.lims.communication.entity.SmsMessage;
import np.com.lims.communication.entity.SmsMessageStatus;
import np.com.lims.communication.entity.SmsRecipientStatus;
import np.com.lims.platform.ModuleEntitlementService;
import np.com.lims.platform.entity.ModuleName;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionException;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Supplier;

/**
 * The background worker that actually sends campaign SMS, in batches, across every organization.
 * Built on the exact same lease/claim-and-poll shape {@code PatientImportWorker} uses, for the
 * same reason: sending to thousands of recipients cannot happen inside one HTTP request, and a
 * server restarted mid-campaign must resume it, not lose or duplicate it.
 *
 * <p>Rate limiting: Samaya SMS documents no bulk-send endpoint (see {@code SamayaSmsGateway}'s
 * javadoc), so one message means one real HTTP request to the provider; {@code sendDelayMs} is a
 * small deliberate pause between requests within a batch so a large campaign doesn't hammer the
 * gateway in a tight loop.
 *
 * <p>Tenant handling: the claim step necessarily runs with no tenant (it is choosing WHICH
 * organization's campaign to work on, via a native cross-organization query), but everything
 * after it runs with {@link TenantContext} set to the claimed campaign's organization and the
 * Hibernate tenant filter enabled on each of its short transactions ({@link TenantFilterSession})
 * — so the gateway resolves to that clinic's credentials, {@code SmsMessage} rows and audit
 * entries are stamped with that clinic, and the opt-out check only sees that clinic's list. The
 * primary-key loads after the claim are additionally guarded with {@link TenantGuard}, since a
 * {@code findById} bypasses the filter.
 */
@Component
public class SmsCampaignWorker {

    private static final Logger log = LoggerFactory.getLogger(SmsCampaignWorker.class);
    private static final String MODULE = "COMMUNICATION";

    private final SmsCampaignRepository campaignRepository;
    private final SmsCampaignRecipientRepository recipientRepository;
    private final SmsMessageService messageService;
    private final AuditService auditService;
    private final EntityManager entityManager;
    private final ModuleEntitlementService moduleEntitlementService;
    private final int batchSize;
    private final long sendDelayMs;
    private final Duration staleLeaseTimeout;
    private final String workerId;
    private final TransactionTemplate transaction;

    public SmsCampaignWorker(SmsCampaignRepository campaignRepository, SmsCampaignRecipientRepository recipientRepository,
                             SmsMessageService messageService, AuditService auditService, EntityManager entityManager,
                             ModuleEntitlementService moduleEntitlementService,
                             PlatformTransactionManager transactionManager,
                             @Value("${lims.sms.campaign.batch-size:50}") int batchSize,
                             @Value("${lims.sms.campaign.send-delay-ms:200}") long sendDelayMs,
                             @Value("${lims.sms.campaign.stale-lease-timeout:PT5M}") Duration staleLeaseTimeout) {
        this.campaignRepository = campaignRepository;
        this.recipientRepository = recipientRepository;
        this.messageService = messageService;
        this.auditService = auditService;
        this.entityManager = entityManager;
        this.moduleEntitlementService = moduleEntitlementService;
        this.batchSize = Math.max(1, batchSize);
        this.sendDelayMs = Math.max(0, sendDelayMs);
        this.staleLeaseTimeout = staleLeaseTimeout;
        this.workerId = workerName();
        this.transaction = new TransactionTemplate(transactionManager);
        this.transaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    private static String workerName() {
        try {
            return java.net.InetAddress.getLocalHost().getHostName() + ":" + ProcessHandle.current().pid();
        } catch (Exception e) {
            return "worker:" + ProcessHandle.current().pid();
        }
    }

    /**
     * What {@link #tryClaim} handed back: the campaign itself plus which transition the claim
     * made, so {@link #pump} can audit a genuine start (QUEUED/SCHEDULED to PROCESSING) exactly
     * once rather than on every batch-sized re-claim, and can skip straight to the audit when the
     * claim found a cancellation already requested.
     */
    private record Claim(SmsCampaign campaign, boolean started, boolean cancelled) {
    }

    @Scheduled(cron = "${lims.sms.campaign.worker-cron:*/5 * * * * *}", zone = "${lims.app.time-zone:Asia/Kathmandu}")
    public void pump() {
        Claim claim = claimNext();
        if (claim == null) {
            return;
        }
        SmsCampaign campaign = claim.campaign();
        TenantContext.set(campaign.getOrganizationId());
        try {
            if (claim.cancelled()) {
                auditService.record(MODULE, "CANCEL_CAMPAIGN_ACKNOWLEDGED", "SmsCampaign", campaign.getId(),
                        "Worker " + workerId + " stopped SMS campaign " + campaign.getCampaignNumber()
                                + " before sending — cancellation had been requested", null, null);
                return;
            }
            if (claim.started()) {
                auditService.record(MODULE, "START_CAMPAIGN", "SmsCampaign", campaign.getId(),
                        "Started sending SMS campaign " + campaign.getCampaignNumber() + " to "
                                + campaign.getTotalRecipients() + " recipient(s) on worker " + workerId, null, null);
            }
            processBatch(campaign.getId());
        } catch (Exception e) {
            log.error("SMS campaign {} failed", campaign.getId(), e);
            String message = "The campaign stopped unexpectedly. Recipients not yet sent were left pending.";
            inTenantTransaction(() -> {
                loadCampaign(campaign.getId()).ifPresent(c -> {
                    c.fail(message);
                    campaignRepository.save(c);
                    auditService.record(MODULE, "FAIL_CAMPAIGN", "SmsCampaign", c.getId(),
                            "SMS campaign " + c.getCampaignNumber() + " stopped unexpectedly after " + c.getSentCount()
                                    + " sent / " + c.getFailedCount() + " failed: " + e.getMessage(), null, null);
                });
                return null;
            });
        } finally {
            TenantContext.clear();
        }
    }

    /**
     * Whether this clinic is still entitled to {@link ModuleName#COMMUNICATION} — asked in
     * {@link #tryClaim} before the campaign is claimed, so an un-entitled clinic's campaign is
     * left exactly as it was found rather than parked in {@code PROCESSING} under this worker.
     *
     * <p><strong>Why a scheduled job needs its own guard.</strong> This worker authenticates
     * nobody and builds no {@code AppUserDetails}, so no {@code @PreAuthorize} and no permission
     * intersection ever sees it; without this check a clinic that switched COMMUNICATION off
     * keeps having its campaigns sent and keeps being billed by the gateway for every recipient.
     * That — spending the clinic's money — is the whole reason this job is gated while the
     * token-authenticated portals and the LIS bridge deliberately are not: entitlement governs
     * access, not retention, so a patient holding an SMS report link must not start failing
     * because of an admin toggle, and no retained access depends on this worker sending more.
     *
     * <p>A clinic that fails this check is <em>skipped quietly</em>: {@link #claimNext} simply
     * moves to the next candidate campaign — the next clinic's campaign still goes out on this
     * same tick — and nothing is logged as a failure, because this is not one. Entitlement is
     * cached per organization inside {@link ModuleEntitlementService}, so the check costs nothing
     * per claim attempt.
     *
     * <p>The same holds when this check <em>fails</em> rather than answering false: {@code resolve}
     * queries {@code organization_module} on a cache miss, so it can throw, and {@link #tryClaim}
     * catches {@code DataAccessException} for exactly that reason — one candidate is given up on,
     * not the whole tick. That is {@code SmsReminderSweep}'s and {@code IpdService}'s "guard inside
     * the per-clinic try" at this worker's own unit of containment.
     *
     * <p><strong>One exception, in {@link #tryClaim} rather than here:</strong> a campaign whose
     * cancellation has already been requested is claimed even with the module off. The only work
     * on that path is {@code acknowledgeCancelled()} plus the claim release — it sends no message
     * and bills nothing — so blocking it would buy no protection and would instead strand the
     * campaign in {@code PROCESSING} for good, since {@code SmsCampaignController} is itself
     * {@code COMMUNICATION}-gated and the clinic could not clear it by hand. What a disabled
     * module should do to work already in flight stays the open question the spec defers for the
     * portals and the LIS bridge; this only avoids manufacturing a stuck row.
     */
    public boolean shouldRunFor(Long organizationId) {
        return moduleEntitlementService.resolve(organizationId).enabled().contains(ModuleName.COMMUNICATION);
    }

    private Claim claimNext() {
        List<Long> candidateIds = campaignRepository.findClaimableIds(Instant.now(), Instant.now().minus(staleLeaseTimeout));
        for (Long id : candidateIds) {
            Claim claimed = tryClaim(id);
            if (claimed != null) {
                return claimed;
            }
        }
        return null;
    }

    /**
     * The claim itself. Deliberately NOT tenant-guarded or tenant-filtered: there is no tenant yet
     * — the candidate ids come from a native query across every organization, and the campaign
     * row is what tells us which organization to become. The optimistic-lock catch is what makes
     * two workers racing for the same id safe.
     */
    private Claim tryClaim(Long id) {
        Instant staleBefore = Instant.now().minus(staleLeaseTimeout);
        try {
            return transaction.execute(status -> campaignRepository.findById(id)
                    .filter(c -> !c.getStatus().isTerminal())
                    // Gated where the token portals deliberately are not: this worker spends the clinic's money.
                    // A cancel already requested is let through regardless: acknowledging it sends nothing
                    // and bills nothing, and refusing the claim would strand the row in PROCESSING forever
                    // (the cancel endpoint is itself COMMUNICATION-gated, so nobody could clear it).
                    .filter(c -> c.isCancelRequested() || shouldRunFor(c.getOrganizationId()))
                    .filter(c -> c.getClaimedBy() == null || workerId.equals(c.getClaimedBy())
                            || c.getHeartbeatAt() == null || c.getHeartbeatAt().isBefore(staleBefore))
                    .map(c -> {
                        if (c.isCancelRequested()) {
                            c.acknowledgeCancelled();
                            return new Claim(campaignRepository.saveAndFlush(c), false, true);
                        }
                        boolean starting = c.getStatus() == SmsCampaignStatus.QUEUED
                                || c.getStatus() == SmsCampaignStatus.SCHEDULED;
                        c.claim(workerId);
                        return new Claim(campaignRepository.saveAndFlush(c), starting, false);
                    })
                    .orElse(null));
        } catch (OptimisticLockingFailureException | TransactionException e) {
            return null;
        } catch (DataAccessException e) {
            // The containment SmsReminderSweep and IpdService get from keeping their guard inside
            // the per-clinic try, applied here at this worker's own unit of containment — one
            // candidate campaign. shouldRunFor's resolve() queries organization_module on a cache
            // miss or after its TTL, and a DataAccessException from that query is neither an
            // OptimisticLockingFailureException nor a TransactionException: without this it escapes
            // tryClaim, escapes claimNext, escapes pump, and abandons every remaining candidate on
            // this tick — one clinic's database hiccup stopping every other clinic's campaign. The
            // claim's own reads can land here too, which is the same answer they already got from
            // the optimistic-lock catch above: leave this campaign for the next tick. Logged,
            // unlike a lost race, because a failure to read is not a normal outcome.
            log.warn("Could not claim SMS campaign {} on this tick: {}", id, e.toString());
            return null;
        }
    }

    /** One batch, in its own transaction per recipient so a single gateway hiccup never rolls back the whole batch. */
    private void processBatch(Long campaignId) {
        List<SmsCampaignRecipient> batch = inTenantTransaction(() -> recipientRepository
                .findByCampaignIdAndStatusOrderBySequenceNoAsc(campaignId, SmsRecipientStatus.PENDING,
                        PageRequest.of(0, batchSize)));
        if (batch == null || batch.isEmpty()) {
            finishIfDone(campaignId);
            return;
        }

        int sent = 0;
        int failed = 0;
        for (SmsCampaignRecipient recipient : batch) {
            if (isCancelRequested(campaignId)) {
                break;
            }
            boolean ok = sendOne(campaignId, recipient.getId());
            if (ok) {
                sent++;
            } else {
                failed++;
            }
            if (sendDelayMs > 0) {
                try {
                    Thread.sleep(sendDelayMs);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    break;
                }
            }
        }

        int finalSent = sent;
        int finalFailed = failed;
        inTenantTransaction(() -> {
            loadCampaign(campaignId).ifPresent(c -> {
                c.recordBatch(finalSent, finalFailed);
                campaignRepository.save(c);
            });
            return null;
        });
        finishIfDone(campaignId);
    }

    private boolean sendOne(Long campaignId, Long recipientId) {
        return Boolean.TRUE.equals(inTenantTransaction(() -> {
            SmsCampaignRecipient recipient = TenantGuard.owned(recipientRepository.findById(recipientId),
                    SmsCampaignRecipient::getOrganizationId).orElse(null);
            SmsCampaign campaign = loadCampaign(campaignId).orElse(null);
            if (recipient == null || campaign == null) {
                return false;
            }
            String body = SmsPlaceholderResolver.resolve(campaign.getMessageBody(),
                    Map.of("patientName", recipient.getName() == null ? "" : recipient.getName()));
            SmsMessage message = messageService.send(SmsMessageService.SendCommand.campaign(
                    recipient.getPatientId(), recipient.getPhone(), recipient.getName(), campaign.getCategory(),
                    body, campaign));
            boolean ok = message.getStatus() == SmsMessageStatus.SENT || message.getStatus() == SmsMessageStatus.DELIVERED;
            if (ok) {
                recipient.markSent(message.getId());
            } else {
                recipient.markFailed(message.getId(), message.getErrorMessage());
            }
            recipientRepository.save(recipient);
            return ok;
        }));
    }

    private boolean isCancelRequested(Long campaignId) {
        return Boolean.TRUE.equals(inTenantTransaction(() ->
                loadCampaign(campaignId).map(SmsCampaign::isCancelRequested).orElse(true)));
    }

    private void finishIfDone(Long campaignId) {
        inTenantTransaction(() -> {
            loadCampaign(campaignId).ifPresent(c -> {
                if (c.isCancelRequested()) {
                    if (c.getStatus() == SmsCampaignStatus.CANCELLED) {
                        return;
                    }
                    c.acknowledgeCancelled();
                    campaignRepository.save(c);
                    auditService.record(MODULE, "CANCEL_CAMPAIGN_ACKNOWLEDGED", "SmsCampaign", c.getId(),
                            "Worker " + workerId + " stopped SMS campaign " + c.getCampaignNumber() + " after "
                                    + c.getSentCount() + " sent / " + c.getFailedCount() + " failed — cancellation had been requested",
                            null, null);
                    return;
                }
                long remaining = recipientRepository.countByCampaignIdAndStatus(campaignId, SmsRecipientStatus.PENDING);
                if (remaining == 0) {
                    c.complete();
                    campaignRepository.save(c);
                    auditService.record(MODULE, "COMPLETE_CAMPAIGN", "SmsCampaign", c.getId(),
                            "SMS campaign " + c.getCampaignNumber() + " finished as " + c.getStatus() + ": "
                                    + c.getSentCount() + " sent, " + c.getFailedCount() + " failed of "
                                    + c.getTotalRecipients(), null, null);
                }
            });
            return null;
        });
    }

    /** Tenant-guarded primary-key load — a bare {@code findById} ignores the tenant filter (see {@link TenantGuard}). */
    private Optional<SmsCampaign> loadCampaign(Long campaignId) {
        return TenantGuard.owned(campaignRepository.findById(campaignId), SmsCampaign::getOrganizationId);
    }

    /**
     * One short {@code REQUIRES_NEW} transaction with the Hibernate tenant filter enabled for the
     * claimed campaign's organization. Every post-claim step goes through here so its derived
     * queries (and {@code SmsMessageService#send}'s opt-out check) see only that clinic's rows.
     */
    private <T> T inTenantTransaction(Supplier<T> work) {
        return transaction.execute(status -> {
            TenantFilterSession.enable(entityManager);
            return work.get();
        });
    }
}
