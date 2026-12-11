package np.com.lims.pathologyops.service;

import np.com.lims.common.exception.ApiException;
import np.com.lims.pathologyops.entity.LabB2bPartner;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * The credit-limit gate that decides whether another invoice may be billed to a client.
 *
 * <p>Constructed with null collaborators on purpose: the method under test reads only the client
 * entity passed to it, so this stays a plain unit test with no Spring context or database (and
 * Mockito does not work on this JDK).
 */
class ClientCreditLimitTest {

    private final ClientLedgerService service = new ClientLedgerService(null, null, null, null, null);

    @Test
    void allowsAChargeThatStaysInsideTheLimit() {
        LabB2bPartner client = client("40000.00", "10000.00", true);

        assertThatCode(() -> service.assertWithinCreditLimit(client, new BigDecimal("5000.00")))
                .doesNotThrowAnyException();
    }

    @Test
    void allowsAChargeThatLandsExactlyOnTheLimit() {
        LabB2bPartner client = client("40000.00", "35000.00", true);

        assertThatCode(() -> service.assertWithinCreditLimit(client, new BigDecimal("5000.00")))
                .doesNotThrowAnyException();
    }

    @Test
    void refusesAChargeThatWouldCrossTheLimit() {
        LabB2bPartner client = client("40000.00", "38000.00", true);

        assertThatThrownBy(() -> service.assertWithinCreditLimit(client, new BigDecimal("5000.00")))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("credit limit");
    }

    @Test
    void aClientWhoseLimitIsNotEnforcedIsNeverBlocked() {
        // Labs commonly want the balance tracked for statements without policing it at the desk.
        LabB2bPartner client = client("40000.00", "90000.00", false);

        assertThatCode(() -> service.assertWithinCreditLimit(client, new BigDecimal("5000.00")))
                .doesNotThrowAnyException();
    }

    @Test
    void aZeroLimitMeansUnsetRatherThanNoCreditAtAll() {
        // Enforcement with no limit configured would otherwise block every single order.
        LabB2bPartner client = client("0.00", "50000.00", true);

        assertThatCode(() -> service.assertWithinCreditLimit(client, new BigDecimal("5000.00")))
                .doesNotThrowAnyException();
    }

    @Test
    void selfPayOrdersHaveNoClientToCheck() {
        assertThatCode(() -> service.assertWithinCreditLimit(null, new BigDecimal("5000.00")))
                .doesNotThrowAnyException();
    }

    @Test
    void theRefusalNamesTheClientAndBothFiguresSoTheDeskCanActOnIt() {
        LabB2bPartner client = client("40000.00", "38000.00", true);

        assertThatThrownBy(() -> service.assertWithinCreditLimit(client, new BigDecimal("5000.00")))
                .hasMessageContaining("City Hospital")
                .hasMessageContaining("43000.00")
                .hasMessageContaining("40000.00");
    }

    @Test
    void anUnsetBalanceCountsAsZeroRatherThanFailing() {
        LabB2bPartner client = new LabB2bPartner();
        client.setName("Fresh Client");
        client.setCreditLimit(new BigDecimal("1000.00"));
        client.setCurrentBalance(null);
        client.setEnforceCreditLimit(true);

        assertThatCode(() -> service.assertWithinCreditLimit(client, new BigDecimal("500.00")))
                .doesNotThrowAnyException();
        assertThat(client.getCurrentBalance()).isNull();
    }

    private static LabB2bPartner client(String creditLimit, String currentBalance, boolean enforce) {
        LabB2bPartner client = new LabB2bPartner();
        client.setName("City Hospital");
        client.setCode("CITYHOSP");
        client.setCreditLimit(new BigDecimal(creditLimit));
        client.setCurrentBalance(new BigDecimal(currentBalance));
        client.setEnforceCreditLimit(enforce);
        return client;
    }
}
