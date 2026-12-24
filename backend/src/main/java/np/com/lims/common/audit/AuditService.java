package np.com.lims.common.audit;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fasterxml.jackson.databind.node.TextNode;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.util.Iterator;
import java.util.Locale;
import java.util.Map;

/**
 * Central entry point for writing audit trail entries. Callers pass domain objects; this service
 * resolves the current actor and request metadata and serializes before/after snapshots.
 *
 * <p>Embedded binary/base64 data URIs (such as {@code labLogoDataUri}, letterheads, signatures, or
 * inline PDFs) are replaced with a compact size marker before persisting so routine invoice,
 * payment, and print events never bloat {@code audit_log} or nightly database backups.
 */
@Service
public class AuditService {

    private static final Logger log = LoggerFactory.getLogger(AuditService.class);
    private static final int DATA_URI_THRESHOLD = 256;

    private final AuditLogRepository repository;
    private final ObjectMapper objectMapper;

    public AuditService(AuditLogRepository repository, ObjectMapper objectMapper) {
        this.repository = repository;
        this.objectMapper = objectMapper;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(String module, String action, String entityType, Object entityId,
                       String summary, Object before, Object after) {
        AuditLog entry = new AuditLog(
                currentActor(), action, module, entityType,
                entityId == null ? null : String.valueOf(entityId),
                summary, toJson(before), toJson(after),
                requestAttr(true), requestAttr(false));
        repository.save(entry);
    }

    private String currentActor() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth == null || auth.getName() == null ? "system" : auth.getName();
    }

    private String requestAttr(boolean ip) {
        if (!(RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs)) {
            return null;
        }
        HttpServletRequest req = attrs.getRequest();
        return ip ? req.getRemoteAddr() : truncate(req.getHeader("User-Agent"), 255);
    }

    String toJson(Object value) {
        if (value == null) {
            return null;
        }
        try {
            JsonNode tree = objectMapper.valueToTree(value);
            JsonNode sanitized = stripLargeBlobs(null, tree);
            return objectMapper.writeValueAsString(sanitized);
        } catch (IllegalArgumentException | JsonProcessingException e) {
            log.warn("Failed to serialize audit snapshot: {}", e.getMessage());
            return null;
        }
    }

    private static JsonNode stripLargeBlobs(String fieldName, JsonNode node) {
        if (node == null || node.isNull()) {
            return node;
        }
        if (node.isTextual()) {
            String text = node.asText();
            if (isOversizedBinaryText(fieldName, text)) {
                return TextNode.valueOf("[omitted binary payload: " + text.length() + " chars]");
            }
            return node;
        }
        if (node.isObject()) {
            ObjectNode obj = (ObjectNode) node;
            Iterator<Map.Entry<String, JsonNode>> fields = obj.fields();
            while (fields.hasNext()) {
                Map.Entry<String, JsonNode> entry = fields.next();
                JsonNode cleaned = stripLargeBlobs(entry.getKey(), entry.getValue());
                if (cleaned != entry.getValue()) {
                    entry.setValue(cleaned);
                }
            }
            return obj;
        }
        if (node.isArray()) {
            ArrayNode arr = (ArrayNode) node;
            for (int i = 0; i < arr.size(); i++) {
                JsonNode elem = arr.get(i);
                JsonNode cleaned = stripLargeBlobs(fieldName, elem);
                if (cleaned != elem) {
                    arr.set(i, cleaned);
                }
            }
            return arr;
        }
        return node;
    }

    private static boolean isOversizedBinaryText(String fieldName, String text) {
        if (text == null || text.length() <= DATA_URI_THRESHOLD) {
            return false;
        }
        String lower = text.substring(0, Math.min(text.length(), 40)).toLowerCase(Locale.ROOT);
        if (lower.startsWith("data:") && lower.contains(";base64,")) {
            return true;
        }
        if (fieldName != null) {
            String key = fieldName.toLowerCase(Locale.ROOT);
            if (key.endsWith("datauri") || key.endsWith("base64") || key.endsWith("imagedata") || key.endsWith("pdfdata")) {
                return true;
            }
        }
        return false;
    }

    private static String truncate(String value, int max) {
        if (value == null) {
            return null;
        }
        return value.length() <= max ? value : value.substring(0, max);
    }
}
