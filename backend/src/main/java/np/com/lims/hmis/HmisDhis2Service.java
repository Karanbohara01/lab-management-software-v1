package np.com.lims.hmis;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.crypto.CryptoService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.hmis.entity.HmisDhis2Config;
import np.com.lims.hmis.entity.HmisDhis2Submission;
import np.com.lims.hmis.repository.HmisDhis2ConfigRepository;
import np.com.lims.hmis.repository.HmisDhis2SubmissionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Direct Nepal HMIS / DHIS2 REST API client (POST /api/dataValueSets, GET /api/me, GET /api/dataSets/{uid}).
 * Credentials (password or Personal Access Token) are stored AES-256-GCM encrypted per tenant via CryptoService.
 */
@Service
public class HmisDhis2Service {

    private static final String DEFAULT_BASE_URL = "https://hmis.gov.np/hmis";

    public record ElementMappingEntry(String dataElement, String categoryOptionCombo) {
    }

    public record Dhis2ConfigResponse(
            boolean enabled,
            String dhis2BaseUrl,
            String authType,
            String username,
            boolean hasSecret,
            String orgUnitUid,
            String dataSetUid,
            String defaultAttributeOptionCombo,
            Map<String, ElementMappingEntry> elementMappings,
            Instant lastTestedAt,
            String lastTestStatus,
            String lastTestMessage
    ) {
    }

    public record SaveDhis2ConfigRequest(
            boolean enabled,
            String dhis2BaseUrl,
            String authType,
            String username,
            String secret,
            String orgUnitUid,
            String dataSetUid,
            String defaultAttributeOptionCombo,
            Map<String, ElementMappingEntry> elementMappings
    ) {
    }

    public record Dhis2TestResponse(
            boolean ok,
            int httpStatus,
            String message,
            String dhis2Username,
            String dhis2DisplayName,
            List<Map<String, String>> organisationUnits
    ) {
    }

    public record Dhis2SubmitRequest(
            String periodCode,
            LocalDate fromDate,
            LocalDate toDate,
            boolean dryRun,
            Map<String, Integer> metricValues
    ) {
    }

    public record Dhis2PayloadPreview(
            String dataSet,
            String orgUnit,
            String period,
            String completeDate,
            int mappedCount,
            int unmappedCount,
            List<String> unmappedKeys,
            Map<String, Object> payload
    ) {
    }

    public record Dhis2SubmissionRow(
            Long id,
            String periodCode,
            LocalDate fromDate,
            LocalDate toDate,
            boolean dryRun,
            String status,
            Integer httpStatus,
            int valuesSent,
            int importedCount,
            int updatedCount,
            int ignoredCount,
            int conflictCount,
            String errorMessage,
            String responseBodyJson,
            String submittedBy,
            Instant submittedAt
    ) {
        public static Dhis2SubmissionRow from(HmisDhis2Submission s) {
            return new Dhis2SubmissionRow(
                    s.getId(), s.getPeriodCode(), s.getFromDate(), s.getToDate(),
                    s.isDryRun(), s.getStatus(), s.getHttpStatus(), s.getValuesSent(),
                    s.getImportedCount(), s.getUpdatedCount(), s.getIgnoredCount(), s.getConflictCount(),
                    s.getErrorMessage(), s.getResponseBodyJson(), s.getSubmittedBy(), s.getSubmittedAt()
            );
        }
    }

    private final HmisDhis2ConfigRepository configRepository;
    private final HmisDhis2SubmissionRepository submissionRepository;
    private final CryptoService cryptoService;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public HmisDhis2Service(HmisDhis2ConfigRepository configRepository,
                            HmisDhis2SubmissionRepository submissionRepository,
                            CryptoService cryptoService,
                            AuditService auditService,
                            ObjectMapper objectMapper) {
        this.configRepository = configRepository;
        this.submissionRepository = submissionRepository;
        this.cryptoService = cryptoService;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(12))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
    }

    @Transactional(readOnly = true)
    public Dhis2ConfigResponse getConfig() {
        HmisDhis2Config cfg = configRepository.findFirstByOrderByIdAsc().orElse(null);
        if (cfg == null) {
            return new Dhis2ConfigResponse(
                    false, DEFAULT_BASE_URL, "BASIC", "", false, "", "", "",
                    Map.of(), null, null, null
            );
        }
        return toResponse(cfg);
    }

    @Transactional
    public Dhis2ConfigResponse saveConfig(SaveDhis2ConfigRequest req) {
        String url = StringUtils.hasText(req.dhis2BaseUrl()) ? req.dhis2BaseUrl().trim().replaceAll("/+$", "") : DEFAULT_BASE_URL;
        if (!url.startsWith("https://") && !url.startsWith("http://")) {
            throw ApiException.badRequest("DHIS2 Base URL must start with https:// or http://");
        }
        HmisDhis2Config cfg = configRepository.findFirstByOrderByIdAsc().orElseGet(HmisDhis2Config::new);
        cfg.setEnabled(req.enabled());
        cfg.setDhis2BaseUrl(url);
        cfg.setAuthType("PAT".equalsIgnoreCase(req.authType()) ? "PAT" : "BASIC");
        cfg.setUsername(req.username() != null ? req.username().trim() : null);
        if (StringUtils.hasText(req.secret())) {
            cfg.setSecretEncrypted(cryptoService.encrypt(req.secret().trim()));
        }
        cfg.setOrgUnitUid(req.orgUnitUid() != null ? req.orgUnitUid().trim() : null);
        cfg.setDataSetUid(req.dataSetUid() != null ? req.dataSetUid().trim() : null);
        cfg.setDefaultAttributeOptionCombo(req.defaultAttributeOptionCombo() != null ? req.defaultAttributeOptionCombo().trim() : null);
        try {
            cfg.setElementMappingJson(objectMapper.writeValueAsString(req.elementMappings() != null ? req.elementMappings() : Map.of()));
        } catch (Exception ex) {
            throw ApiException.badRequest("Invalid element mapping JSON");
        }
        HmisDhis2Config saved = configRepository.save(cfg);
        auditService.record("HMIS", "DHIS2_CONFIG_SAVE", "HmisDhis2Config", saved.getId(),
                "Updated DHIS2 HMIS API configuration (" + url + ")", null, null);
        return toResponse(saved);
    }

    @Transactional
    public Dhis2TestResponse testConnection() {
        HmisDhis2Config cfg = configRepository.findFirstByOrderByIdAsc()
                .orElseThrow(() -> ApiException.badRequest("Please save DHIS2 credentials first."));
        String authHeader = buildAuthHeader(cfg);
        String endpoint = cfg.getDhis2BaseUrl().replaceAll("/+$", "")
                + "/api/me?fields=id,username,displayName,organisationUnits[id,displayName]";
        try {
            HttpRequest httpReq = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", authHeader)
                    .header("Accept", "application/json")
                    .GET()
                    .build();
            HttpResponse<String> resp = httpClient.send(httpReq, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            int code = resp.statusCode();
            cfg.setLastTestedAt(Instant.now());
            if (code >= 200 && code < 300) {
                JsonNode root = objectMapper.readTree(resp.body());
                String u = root.path("username").asText("");
                String dn = root.path("displayName").asText(u);
                List<Map<String, String>> orgUnits = new ArrayList<>();
                if (root.has("organisationUnits") && root.get("organisationUnits").isArray()) {
                    for (JsonNode ou : root.get("organisationUnits")) {
                        orgUnits.add(Map.of(
                                "id", ou.path("id").asText(""),
                                "displayName", ou.path("displayName").asText("")
                        ));
                    }
                }
                String msg = "Connected as " + dn + " (" + orgUnits.size() + " org units)";
                cfg.setLastTestStatus("OK");
                cfg.setLastTestMessage(msg);
                configRepository.save(cfg);
                return new Dhis2TestResponse(true, code, msg, u, dn, orgUnits);
            } else {
                String msg = "DHIS2 returned HTTP " + code + " — check credentials or API access";
                cfg.setLastTestStatus("FAILED");
                cfg.setLastTestMessage(msg);
                configRepository.save(cfg);
                return new Dhis2TestResponse(false, code, msg, null, null, List.of());
            }
        } catch (Exception ex) {
            String msg = "Connection failed: " + ex.getMessage();
            cfg.setLastTestedAt(Instant.now());
            cfg.setLastTestStatus("FAILED");
            cfg.setLastTestMessage(msg.length() > 480 ? msg.substring(0, 480) : msg);
            configRepository.save(cfg);
            return new Dhis2TestResponse(false, 0, msg, null, null, List.of());
        }
    }

    @Transactional(readOnly = true)
    public Map<String, Object> fetchDatasetMetadata(String dataSetUid) {
        HmisDhis2Config cfg = configRepository.findFirstByOrderByIdAsc()
                .orElseThrow(() -> ApiException.badRequest("Please save DHIS2 credentials first."));
        String uid = StringUtils.hasText(dataSetUid) ? dataSetUid.trim() : cfg.getDataSetUid();
        if (!StringUtils.hasText(uid)) {
            throw ApiException.badRequest("DataSet UID is required to fetch DHIS2 metadata.");
        }
        String authHeader = buildAuthHeader(cfg);
        String endpoint = cfg.getDhis2BaseUrl().replaceAll("/+$", "")
                + "/api/dataSets/" + uid
                + "?fields=id,displayName,dataSetElements[dataElement[id,displayName,code,categoryCombo[categoryOptionCombos[id,displayName]]]]";
        try {
            HttpRequest httpReq = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .timeout(Duration.ofSeconds(20))
                    .header("Authorization", authHeader)
                    .header("Accept", "application/json")
                    .GET()
                    .build();
            HttpResponse<String> resp = httpClient.send(httpReq, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                throw ApiException.badRequest("DHIS2 returned HTTP " + resp.statusCode() + " while fetching dataset metadata.");
            }
            return objectMapper.readValue(resp.body(), new TypeReference<>() {});
        } catch (ApiException e) {
            throw e;
        } catch (Exception ex) {
            throw ApiException.badRequest("Failed to fetch DHIS2 dataset metadata: " + ex.getMessage());
        }
    }

    @Transactional(readOnly = true)
    public Dhis2PayloadPreview previewPayload(Dhis2SubmitRequest req) {
        HmisDhis2Config cfg = configRepository.findFirstByOrderByIdAsc().orElse(null);
        return buildPayload(cfg, req);
    }

    @Transactional
    public Dhis2SubmissionRow submit(Dhis2SubmitRequest req) {
        HmisDhis2Config cfg = configRepository.findFirstByOrderByIdAsc()
                .orElseThrow(() -> ApiException.badRequest("Please configure DHIS2 credentials & UIDs first."));
        if (!StringUtils.hasText(cfg.getOrgUnitUid()) || !StringUtils.hasText(cfg.getDataSetUid())) {
            throw ApiException.badRequest("Facility orgUnit UID and HMIS 9.4 dataSet UID must be configured before submitting.");
        }
        Dhis2PayloadPreview preview = buildPayload(cfg, req);
        if (preview.mappedCount() == 0) {
            throw ApiException.badRequest("No HMIS metrics are mapped to DHIS2 DataElement UIDs yet. Configure UID mappings first.");
        }

        String payloadJson;
        try {
            payloadJson = objectMapper.writeValueAsString(preview.payload());
        } catch (Exception ex) {
            throw ApiException.badRequest("Could not serialize DHIS2 payload");
        }

        String authHeader = buildAuthHeader(cfg);
        String endpoint = cfg.getDhis2BaseUrl().replaceAll("/+$", "")
                + "/api/dataValueSets?dryRun=" + req.dryRun() + "&importStrategy=CREATE_AND_UPDATE";

        HmisDhis2Submission sub = new HmisDhis2Submission();
        sub.setPeriodCode(preview.period());
        sub.setFromDate(req.fromDate() != null ? req.fromDate() : LocalDate.now().withDayOfMonth(1));
        sub.setToDate(req.toDate() != null ? req.toDate() : LocalDate.now());
        sub.setDryRun(req.dryRun());
        sub.setValuesSent(preview.mappedCount());
        sub.setRequestPayloadJson(payloadJson);
        sub.setSubmittedBy(CurrentUser.username());
        sub.setSubmittedAt(Instant.now());

        try {
            HttpRequest httpReq = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .timeout(Duration.ofSeconds(25))
                    .header("Authorization", authHeader)
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(payloadJson, StandardCharsets.UTF_8))
                    .build();
            HttpResponse<String> resp = httpClient.send(httpReq, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            sub.setHttpStatus(resp.statusCode());
            sub.setResponseBodyJson(resp.body());

            if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                JsonNode root = objectMapper.readTree(resp.body());
                JsonNode responseNode = root.has("response") ? root.get("response") : root;
                JsonNode counts = responseNode.path("importCount");
                sub.setImportedCount(counts.path("imported").asInt(0));
                sub.setUpdatedCount(counts.path("updated").asInt(0));
                sub.setIgnoredCount(counts.path("ignored").asInt(0));
                int conflicts = responseNode.has("conflicts") && responseNode.get("conflicts").isArray()
                        ? responseNode.get("conflicts").size() : 0;
                sub.setConflictCount(conflicts);
                if (req.dryRun()) {
                    sub.setStatus(conflicts > 0 ? "WARNING" : "DRY_RUN_OK");
                } else {
                    sub.setStatus(conflicts > 0 ? "WARNING" : "SUCCESS");
                }
            } else {
                sub.setStatus("FAILED");
                sub.setErrorMessage("DHIS2 HTTP " + resp.statusCode() + ": " + truncate(resp.body(), 450));
            }
        } catch (Exception ex) {
            sub.setHttpStatus(0);
            sub.setStatus("FAILED");
            sub.setErrorMessage(truncate(ex.getMessage(), 500));
        }

        HmisDhis2Submission saved = submissionRepository.save(sub);
        auditService.record("HMIS", req.dryRun() ? "DHIS2_DRY_RUN" : "DHIS2_SUBMIT", "HmisDhis2Submission", saved.getId(),
                (req.dryRun() ? "Dry-run" : "Submitted") + " HMIS period " + saved.getPeriodCode()
                        + " (" + saved.getValuesSent() + " values, status=" + saved.getStatus() + ")",
                null, null);
        return Dhis2SubmissionRow.from(saved);
    }

    @Transactional(readOnly = true)
    public List<Dhis2SubmissionRow> listSubmissions() {
        return submissionRepository.findTop30ByOrderBySubmittedAtDescIdDesc()
                .stream().map(Dhis2SubmissionRow::from).toList();
    }

    private Dhis2PayloadPreview buildPayload(HmisDhis2Config cfg, Dhis2SubmitRequest req) {
        String dataSet = cfg != null && StringUtils.hasText(cfg.getDataSetUid()) ? cfg.getDataSetUid() : "HMIS_9_4_DATASET_UID";
        String orgUnit = cfg != null && StringUtils.hasText(cfg.getOrgUnitUid()) ? cfg.getOrgUnitUid() : "FACILITY_ORG_UNIT_UID";
        String period = StringUtils.hasText(req.periodCode())
                ? req.periodCode().trim()
                : (req.toDate() != null
                    ? String.format("%04d%02d", req.toDate().getYear(), req.toDate().getMonthValue())
                    : String.format("%04d%02d", LocalDate.now().getYear(), LocalDate.now().getMonthValue()));
        String completeDate = LocalDate.now().toString();

        Map<String, ElementMappingEntry> mappings = parseMappings(cfg != null ? cfg.getElementMappingJson() : null);
        Map<String, Integer> metrics = req.metricValues() != null ? req.metricValues() : Map.of();

        List<Map<String, Object>> dataValues = new ArrayList<>();
        List<String> unmapped = new ArrayList<>();

        for (Map.Entry<String, Integer> entry : metrics.entrySet()) {
            String key = entry.getKey();
            Integer val = entry.getValue();
            if (val == null) continue;
            ElementMappingEntry m = mappings.get(key);
            if (m != null && StringUtils.hasText(m.dataElement())) {
                Map<String, Object> dv = new LinkedHashMap<>();
                dv.put("dataElement", m.dataElement().trim());
                if (StringUtils.hasText(m.categoryOptionCombo())) {
                    dv.put("categoryOptionCombo", m.categoryOptionCombo().trim());
                }
                dv.put("value", String.valueOf(val));
                dataValues.add(dv);
            } else if (val > 0) {
                unmapped.add(key);
            }
        }

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("dataSet", dataSet);
        payload.put("completeDate", completeDate);
        payload.put("period", period);
        payload.put("orgUnit", orgUnit);
        if (cfg != null && StringUtils.hasText(cfg.getDefaultAttributeOptionCombo())) {
            payload.put("attributeOptionCombo", cfg.getDefaultAttributeOptionCombo().trim());
        }
        payload.put("dataValues", dataValues);

        return new Dhis2PayloadPreview(dataSet, orgUnit, period, completeDate, dataValues.size(), unmapped.size(), unmapped, payload);
    }

    private String buildAuthHeader(HmisDhis2Config cfg) {
        if (!StringUtils.hasText(cfg.getSecretEncrypted())) {
            throw ApiException.badRequest("DHIS2 password or Personal Access Token is not configured.");
        }
        String secret = cryptoService.decrypt(cfg.getSecretEncrypted());
        if ("PAT".equalsIgnoreCase(cfg.getAuthType())) {
            return "ApiToken " + secret;
        }
        if (!StringUtils.hasText(cfg.getUsername())) {
            throw ApiException.badRequest("DHIS2 username is required for Basic authentication.");
        }
        String creds = cfg.getUsername() + ":" + secret;
        return "Basic " + Base64.getEncoder().encodeToString(creds.getBytes(StandardCharsets.UTF_8));
    }

    private Dhis2ConfigResponse toResponse(HmisDhis2Config cfg) {
        return new Dhis2ConfigResponse(
                cfg.isEnabled(),
                cfg.getDhis2BaseUrl(),
                cfg.getAuthType(),
                cfg.getUsername() != null ? cfg.getUsername() : "",
                StringUtils.hasText(cfg.getSecretEncrypted()),
                cfg.getOrgUnitUid() != null ? cfg.getOrgUnitUid() : "",
                cfg.getDataSetUid() != null ? cfg.getDataSetUid() : "",
                cfg.getDefaultAttributeOptionCombo() != null ? cfg.getDefaultAttributeOptionCombo() : "",
                parseMappings(cfg.getElementMappingJson()),
                cfg.getLastTestedAt(),
                cfg.getLastTestStatus(),
                cfg.getLastTestMessage()
        );
    }

    private Map<String, ElementMappingEntry> parseMappings(String json) {
        if (!StringUtils.hasText(json)) return Map.of();
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception ignored) {
            return Map.of();
        }
    }

    private static String truncate(String s, int max) {
        if (s == null) return null;
        return s.length() <= max ? s : s.substring(0, max);
    }
}
