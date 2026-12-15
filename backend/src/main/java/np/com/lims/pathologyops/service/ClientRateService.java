package np.com.lims.pathologyops.service;

import np.com.lims.catalog.LabTestRepository;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.order.entity.DiscountType;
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
 * <p>Each B2B test has two distinct figures:
 * <ul>
 *   <li><b>Contract price</b> ({@code custom_price} on the client's rate card, or the catalogue
 *       price if unset) — the rate billed/collected from the patient.</li>
 *   <li><b>Per-test B2B discount</b> — determines the <b>net ledger price</b> our lab actually
 *       charges the institutional client on their ledger and receivable account.</li>
 * </ul>
 *
 * <p>Discount resolution order, most specific first:
 * <ol>
 *   <li>per-client, per-test discount on {@code lab_b2b_partner_rate} (including explicit {@code NONE});</li>
 *   <li>test-catalog default B2B discount on {@code lab_test};</li>
 *   <li>the client's flat {@code discount_percent};</li>
 *   <li>zero discount.</li>
 * </ol>
 */
@Service
public class ClientRateService {

    public static final String SOURCE_CLIENT_TEST = "CLIENT_TEST";
    public static final String SOURCE_CATALOG_TEST = "CATALOG_TEST";
    public static final String SOURCE_CLIENT_DEFAULT = "CLIENT_DEFAULT";
    public static final String SOURCE_NONE = "NONE";

    private static final int MONEY_SCALE = 2;
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    /** Full B2B pricing breakdown for one test and one client. */
    public record ResolvedRate(
            BigDecimal catalogPrice,
            BigDecimal contractPrice,
            BigDecimal discountAmount,
            BigDecimal netPrice,
            boolean customRate,
            DiscountType appliedDiscountType,
            BigDecimal appliedDiscountValue,
            String discountSource
    ) {}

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
     * Full breakdown (contract price, B2B discount, net ledger price) per test, keyed by test id.
     * A null client yields self-pay catalogue prices with zero B2B discount.
     */
    @Transactional(readOnly = true)
    public Map<Long, ResolvedRate> resolveRates(LabB2bPartner client, Collection<LabTest> tests) {
        Map<Long, ResolvedRate> resolved = new HashMap<>();
        if (client == null) {
            for (LabTest test : tests) {
                BigDecimal cat = scale(catalogPrice(test));
                resolved.put(test.getId(), new ResolvedRate(
                        cat, cat, scale(BigDecimal.ZERO), cat, false, DiscountType.NONE, scale(BigDecimal.ZERO), SOURCE_NONE));
            }
            return resolved;
        }
        Map<Long, LabB2bPartnerRate> rateCard = rateCardFor(client.getId());
        for (LabTest test : tests) {
            resolved.put(test.getId(), resolve(test, rateCard.get(test.getId()), client.getDiscountPercent()));
        }
        return resolved;
    }

    /**
     * Net ledger price {@code client} pays per test, keyed by test id. A null client yields
     * catalogue prices, so callers never have to branch on self-pay.
     */
    @Transactional(readOnly = true)
    public Map<Long, BigDecimal> priceTests(LabB2bPartner client, Collection<LabTest> tests) {
        Map<Long, BigDecimal> prices = new HashMap<>();
        resolveRates(client, tests).forEach((id, r) -> prices.put(id, r.netPrice()));
        return prices;
    }

    /** Single-test convenience for callers pricing one line at a time. */
    @Transactional(readOnly = true)
    public BigDecimal priceTest(LabB2bPartner client, LabTest test) {
        if (client == null) {
            return scale(catalogPrice(test));
        }
        return resolve(test, rateCardFor(client.getId()).get(test.getId()), client.getDiscountPercent()).netPrice();
    }

    /**
     * The whole active catalogue priced for one client: what the order builder shows in the test
     * picker, so the price staff click is the price the client is billed & charged.
     */
    @Transactional(readOnly = true)
    public List<PathologyOpsDtos.PartnerCatalogItem> priceCatalogueFor(Long clientId) {
        LabB2bPartner client = requireBillableClient(clientId);
        Map<Long, LabB2bPartnerRate> rateCard = rateCardFor(client.getId());
        return labTestRepository.findAllByOrderByNameAsc().stream()
                .filter(LabTest::isActive)
                .map(test -> {
                    ResolvedRate r = resolve(test, rateCard.get(test.getId()), client.getDiscountPercent());
                    return new PathologyOpsDtos.PartnerCatalogItem(
                            test.getId(), test.getCode(), test.getName(),
                            test.getDepartment() != null ? test.getDepartment().getName() : "General",
                            test.getSpecimenType() != null ? test.getSpecimenType().name() : "BLOOD_SERUM",
                            r.catalogPrice(),
                            r.contractPrice(),
                            r.discountAmount(),
                            r.netPrice(),
                            r.customRate(),
                            r.discountSource(),
                            test.getTurnaroundHours());
                })
                .toList();
    }

    /** Entity-backed helper shared by {@link ClientRateService} and {@link PathologyOpsService}. */
    public static ResolvedRate resolve(LabTest test, LabB2bPartnerRate rate, BigDecimal clientDefaultDiscountPercent) {
        return resolve(
                test != null ? test.getPrice() : BigDecimal.ZERO,
                rate != null ? rate.getCustomPrice() : null,
                rate != null ? rate.getDiscountType() : null,
                rate != null ? rate.getDiscountValue() : null,
                test != null ? test.getB2bDiscountType() : null,
                test != null ? test.getB2bDiscountValue() : null,
                clientDefaultDiscountPercent);
    }

    /**
     * Pure, entity-free B2B pricing formula so unit tests can exercise every precedence branch directly.
     */
    public static ResolvedRate resolve(BigDecimal catalogPrice,
                                       BigDecimal contractOverride,
                                       DiscountType clientTestDiscountType,
                                       BigDecimal clientTestDiscountValue,
                                       DiscountType catalogDiscountType,
                                       BigDecimal catalogDiscountValue,
                                       BigDecimal clientDefaultDiscountPercent) {
        BigDecimal catalog = scale(nullToZero(catalogPrice));
        boolean hasOverride = contractOverride != null;
        BigDecimal contract = hasOverride ? scale(contractOverride) : catalog;

        DiscountType appliedType = DiscountType.NONE;
        BigDecimal appliedValue = scale(BigDecimal.ZERO);
        String source = SOURCE_NONE;

        if (clientTestDiscountType != null) {
            if (clientTestDiscountType == DiscountType.NONE) {
                appliedType = DiscountType.NONE;
                appliedValue = scale(BigDecimal.ZERO);
                source = SOURCE_NONE;
            } else {
                appliedType = clientTestDiscountType;
                appliedValue = scale(nullToZero(clientTestDiscountValue));
                source = SOURCE_CLIENT_TEST;
            }
        } else if (catalogDiscountType != null) {
            if (catalogDiscountType == DiscountType.NONE) {
                appliedType = DiscountType.NONE;
                appliedValue = scale(BigDecimal.ZERO);
                source = SOURCE_NONE;
            } else {
                appliedType = catalogDiscountType;
                appliedValue = scale(nullToZero(catalogDiscountValue));
                source = SOURCE_CATALOG_TEST;
            }
        } else if (clientDefaultDiscountPercent != null && clientDefaultDiscountPercent.signum() > 0) {
            appliedType = DiscountType.PERCENT;
            appliedValue = scale(clientDefaultDiscountPercent);
            source = SOURCE_CLIENT_DEFAULT;
        }

        BigDecimal discountAmount = computeDiscount(contract, appliedType, appliedValue);
        BigDecimal netPrice = scale(contract.subtract(discountAmount));
        return new ResolvedRate(catalog, contract, discountAmount, netPrice, hasOverride,
                appliedType, appliedValue, source);
    }

    /**
     * Back-compatible 3-arg formula: an explicit per-test contract override with no separate
     * discount acts as an exact fixed price (matching legacy behavior); otherwise the client's flat
     * discount comes off the catalogue price.
     */
    static BigDecimal effectivePrice(BigDecimal catalogPrice, BigDecimal rateCardOverride,
                                     BigDecimal discountPercent) {
        DiscountType overrideDiscountType = rateCardOverride != null ? DiscountType.NONE : null;
        return resolve(catalogPrice, rateCardOverride, overrideDiscountType, BigDecimal.ZERO,
                null, null, discountPercent).netPrice();
    }

    private static BigDecimal computeDiscount(BigDecimal base, DiscountType type, BigDecimal value) {
        if (base.signum() <= 0 || type == null || type == DiscountType.NONE || value == null || value.signum() <= 0) {
            return scale(BigDecimal.ZERO);
        }
        return switch (type) {
            case NONE -> scale(BigDecimal.ZERO);
            case PERCENT -> {
                BigDecimal cappedPct = value.min(HUNDRED);
                yield scale(base.multiply(cappedPct).divide(HUNDRED, 6, RoundingMode.HALF_UP));
            }
            case AMOUNT -> scale(value.min(base));
        };
    }

    private Map<Long, LabB2bPartnerRate> rateCardFor(Long clientId) {
        Map<Long, LabB2bPartnerRate> map = new HashMap<>();
        for (LabB2bPartnerRate rate : rateRepository.findByPartnerIdOrderByIdAsc(clientId)) {
            map.put(rate.getLabTestId(), rate);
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
