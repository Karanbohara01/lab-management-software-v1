package np.com.lims.config;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Pins the endpoints that must stay reachable without a LabOS login.
 *
 * <p>Written after the histopathology QR shipped broken. The controller was added and the path was
 * never put on the permit list, so every printed case report carried a link that answered 401 — and
 * because nothing exercised it, it stayed that way. These are cheap and they fail loudly.
 *
 * <p>The assertion is deliberately "not 401", not "200": a bad token SHOULD be a 404, and that is
 * the interesting distinction. 401 means the request never reached the controller at all.
 */
@SpringBootTest
@AutoConfigureMockMvc
class PublicEndpointsSecurityTest {

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) {
        registry.add("lims.security.jwt.secret", () -> "integration-test-secret-integration-test-secret");
    }

    @Autowired MockMvc mvc;

    /** The QR printed on every finalised histopathology, IHC and molecular case report. */
    @Test
    void pathologyCaseVerificationIsReachableWithoutLogin() throws Exception {
        mvc.perform(get("/public/pathology-cases/not-a-real-token"))
                .andExpect(status().isNotFound());
    }

    /**
     * The link sent to patients by SMS and WhatsApp. Unlike the pathology one it answers 200 with
     * a "not valid" body for an unknown token rather than 404, so the assertion is simply that it
     * was not turned away at the door.
     */
    @Test
    void reportVerificationIsReachableWithoutLogin() throws Exception {
        mvc.perform(get("/reports/verify/not-a-real-token"))
                .andExpect(status().isOk());
    }

    /** Anything not on the permit list must still demand a login. */
    @Test
    void anOrdinaryEndpointStillRequiresLogin() throws Exception {
        mvc.perform(get("/inventory/items")).andExpect(status().isUnauthorized());
    }
}
