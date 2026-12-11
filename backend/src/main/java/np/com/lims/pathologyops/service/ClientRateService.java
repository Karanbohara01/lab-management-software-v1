package np.com.lims.pathologyops.service;

import np.com.lims.catalog.LabTestRepository;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.pathologyops.dto.PathologyOpsDtos;
import np.com.lims.pathologyops.entity.LabB2bPartner;
import np.com.lims.pathologyops.entity.LabB2bPartnerRate;
import np.com.lims.pathologyops.repository.LabB2bPartnerRateRepository;
import np.com.lims.pathologyops.repository.LabB2bPartnerRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Prices tests against an institutional client's negotiated rate card.
 *
 * <p>Extracted so the order pipeline and the partner portal answer "what does this client pay for
 * this test" through one implementation. The portal had this logic inline since V130 while a normal
 * lab order ignored it entirely and always charged the catalogue price — which meant a client's
 * negotiated rate reached their credit ledger but never the order or invoice.
 *
 * <p>Resolution order, most specific first:
 * <ol>
 *   <li>a per-test {@code custom_price} on the client's rate card;</li>
 *   <li>the client's flat {@code discount_percent} off the catalogue price;</li>
 *   <li>the catalogue price.</li>
 * </ol>
 */
@Service
public class ClientRateService {

    private static final int MONEY_SCALE = 2;
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private final LabB2bPartnerRepository partnerRepository;
    private final LabB2bPartnerRateRepository rateRepository;
    private final LabTestRepository labTestRepository;

    public ClientRateService(LabB2bPartnerRepository partnerRepository,
                             LabB2bPartnerRateRepository rateRepository,
                             LabTestRepository labTestRepository) {
        this.partnerRepository = partnerRepository;
        this.rateRepository = rateRepository;
        this.labTestRepository = labTestRepository;
    }

    /**
     * Loads a client that may be billed right now. An inactive client is treated as absent rather
     * than an error for the derived case (a referrer still pointing at a retired client), so
     * callers that need a hard failure should check the result themselves.
     */
    @Transactional(readOnly = true)
    public Optional<LabB2bPartner> findBillableClient(Long clientId) {
        if (clientId == null) {
            return Optional.empty();
        }
        return TenantGuard.owned(partnerRepository.findById(clientId), LabB2bPartner::getOrganizationId)
                .filter(LabB2bPartner::isActive);
    }

    /** As {@link #findBillableClient}, but a missing or retired client is a 404 for the caller. */
    @Transactional(readOnly = true)
    public LabB2bPartner requireBillableClient(Long clientId) {
        return findBillableClient(clientId)
                .orElseThrow(() -> ApiException.notFound("Client", clientId));
    }

    /**
     * What {@code client} pays per test, keyed by test id. A null client yields catalogue prices,
     * so callers never have to branch on self-pay.
     */
    @Transactional(readOnly = true)
    public Map<Long, BigDecimal> priceTests(LabB2bPartner client, Collection<LabTest> tests) {
        Map<Long, BigDecimal> prices = new HashMap<>();
        if (client == null) {
            for (LabTest test : tests) {
                prices.put(test.getId(), scale(catalogPrice(test)));
            }
            return prices;
        }
        Map<Long, BigDecimal> rateCard = rateCardFor(client.getId());
        for (LabTest test : tests) {
            prices.put(test.getId(), priceFor(test, rateCard, client.getDiscountPercent()));
        }
        return prices;
    }

    /** Single-test convenience for callers pricing one line at a time. */
    @Transactional(readOnly = true)
    public BigDecimal priceTest(LabB2bPartner client, LabTest test) {
        if (client == null) {
            return scale(catalogPrice(test));
        }
        return priceFor(test, rateCardFor(client.getId()), client.getDiscountPercent());
    }

    /**
     * The whole active catalogue priced for one client: what the order builder shows in the test
     * picker, so the price staff click is the price the client is charged.
     *
     * <p>Without it the picker can only show catalogue prices while the lines below charge contract
     * rates — the same test at two prices on one screen, and no way to see the real one without
     * adding the test first.
     */
    @Transactional(readOnly = true)
    public List<PathologyOpsDtos.PartnerCatalogItem> priceCatalogueFor(Long clientId) {
        LabB2bPartner client = requireBillableClient(clientId);
        Map<Long, BigDecimal> rateCard = rateCardFor(client.getId());
        return labTestRepository.findAllByOrderByNameAsc().stream()
                .filter(LabTest::isActive)
                .map(test -> new PathologyOpsDtos.PartnerCatalogItem(
                        test.getId(), test.getCode(), test.getName(),
                        test.getDepartment() != null ? test.getDepartment().getName() : "General",
                        test.getSpecimenType() != null ? test.getSpecimenType().name() : "BLOOD_SERUM",
                        scale(catalogPrice(test)),
                        priceFor(test, rateCard, client.getDiscountPercent()),
                        rateCard.containsKey(test.getId()),
                        test.getTurnaroundHours()))
                .toList();
    }

    private BigDecimal priceFor(LabTest test, Map<Long, BigDecimal> rateCard, BigDecimal discountPercent) {
        return effectivePrice(catalogPrice(test), rateCard.get(test.getId()), discountPercent);
    }

    /**
     * The rate-card formula itself, free of entities so it can be exercised directly: a per-test
     * override wins outright, otherwise the client's flat discount comes off the catalogue price.
     *
     * @param rateCardOverride the client's agreed price for this test, or null if they have none
     */
    static BigDecimal effectivePrice(BigDecimal catalogPrice, BigDecimal rateCardOverride,
                                     BigDecimal discountPercent) {
        if (rateCardOverride != null) {
            return scale(rateCardOverride);
        }
        BigDecimal percent = discountPercent == null ? BigDecimal.ZERO : discountPercent;
        BigDecimal multiplier = BigDecimal.ONE.subtract(percent.divide(HUNDRED, 6, RoundingMode.HALF_UP));
        return scale(nullToZero(catalogPrice).multiply(multiplier));
    }

    private Map<Long, BigDecimal> rateCardFor(Long clientId) {
        Map<Long, BigDecimal> map = new HashMap<>();
        for (LabB2bPartnerRate rate : rateRepository.findByPartnerIdOrderByIdAsc(clientId)) {
            map.put(rate.getLabTestId(), rate.getCustomPrice());
        }
        return map;
    }

    private static BigDecimal catalogPrice(LabTest test) {
        return nullToZero(test.getPrice());
    }

    private static BigDecimal nullToZero(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    private static BigDecimal scale(BigDecimal value) {
        return value.max(BigDecimal.ZERO).setScale(MONEY_SCALE, RoundingMode.HALF_UP);
    }
}
