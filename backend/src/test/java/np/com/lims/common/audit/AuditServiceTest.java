package np.com.lims.common.audit;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class AuditServiceTest {

    private final ObjectMapper mapper = new ObjectMapper();
    private final AuditService service = new AuditService(Mockito.mock(AuditLogRepository.class), mapper);

    @Test
    void stripsOversizedBase64DataUrisWhilePreservingAuditFields() throws Exception {
        String hugeLogo = "data:image/png;base64," + "A".repeat(240_000);
        Map<String, Object> snapshot = Map.of(
                "invoiceNumber", "INV-2083-0042",
                "totalAmount", 2500,
                "labLogoDataUri", hugeLogo,
                "nested", Map.of("signatureDataUri", "data:image/jpeg;base64," + "B".repeat(5000)),
                "attachments", List.of("data:application/pdf;base64," + "C".repeat(4000), "https://example.com/ok.png")
        );

        String json = service.toJson(snapshot);
        assertThat(json).isNotNull();
        assertThat(json.length()).isLessThan(1000);

        JsonNode root = mapper.readTree(json);
        assertThat(root.get("invoiceNumber").asText()).isEqualTo("INV-2083-0042");
        assertThat(root.get("totalAmount").asInt()).isEqualTo(2500);
        assertThat(root.get("labLogoDataUri").asText()).startsWith("[omitted binary payload:");
        assertThat(root.get("nested").get("signatureDataUri").asText()).startsWith("[omitted binary payload:");
        assertThat(root.get("attachments").get(0).asText()).startsWith("[omitted binary payload:");
        assertThat(root.get("attachments").get(1).asText()).isEqualTo("https://example.com/ok.png");
    }

    @Test
    void preservesShortValuesAndNulls() {
        assertThat(service.toJson(null)).isNull();
        String json = service.toJson(Map.of("summary", "Invoice issued", "labLogoDataUri", "short"));
        assertThat(json).contains("Invoice issued").contains("short");
    }
}
