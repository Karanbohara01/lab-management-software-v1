package np.com.lims.pathologyops.lis;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Production-grade parser for clinical laboratory analyzer protocols:
 * <ul>
 *   <li><strong>HL7 v2.x (ORU^R01)</strong> — supports MLLP framing (0x0B / 0x1C 0x0D), multi-OBR batches,
 *       OBX numeric/coded observations, and skips binary histogram/ED blobs.</li>
 *   <li><strong>ASTM E1394-97 / LIS2-A2 (with optional ASTM E1381 frame stripping)</strong> — handles
 *       ENQ/STX/ETX/ETB/EOT control bytes, frame checksums, H/P/O/R/L records, and multi-specimen sessions.</li>
 *   <li><strong>Structured JSON</strong> — direct key/value readings map.</li>
 * </ul>
 * Also parses per-analyzer parameter mapping JSON (supporting both simple {@code "HGB":"HB"} aliases
 * and rich {@code {"targetCode":"HB","multiplier":0.1,"offset":0,"decimalPlaces":1}} unit conversions).
 */
public final class LisProtocolParser {

    private static final Pattern ASTM_FRAME_PREFIX = Pattern.compile("^\\x02[0-7]");
    private static final Pattern ASTM_FRAME_SUFFIX = Pattern.compile("[\\x03\\x17][0-9A-Fa-f]{2}$");

    private LisProtocolParser() {}

    public record ParsedSpecimen(
            String sampleBarcode,
            String format,
            Map<String, Reading> readings
    ) {}

    /**
     * One observation from the instrument, with the context the instrument sent alongside the
     * number.
     *
     * <p>Only the value used to be kept. Dropping the rest meant a <em>corrected</em> result was
     * indistinguishable from a first final one, and a value whose unit had changed (a reagent or
     * firmware change) looked identical to one that had not — both silently overwriting a patient
     * result.
     *
     * @param status instrument result status, normalised: {@code F} final, {@code P} preliminary,
     *               {@code C} corrected, {@code X} cannot be obtained. Null when the instrument
     *               said nothing, which is treated as final.
     */
    public record Reading(
            String value,
            String units,
            String status,
            String abnormalFlag,
            String referenceRange
    ) {
        public static Reading of(String value) {
            return new Reading(value, null, null, null, null);
        }

        public boolean isCorrected() {
            return "C".equalsIgnoreCase(status);
        }

        public boolean isPreliminary() {
            return "P".equalsIgnoreCase(status);
        }

        /** True when the instrument is saying it could not produce a result at all. */
        public boolean isUnobtainable() {
            return status != null && ("X".equalsIgnoreCase(status) || "N".equalsIgnoreCase(status));
        }
    }

    public record ParameterRule(
            String machineCode,
            String targetCode,
            BigDecimal multiplier,
            BigDecimal offset,
            Integer decimalPlaces
    ) {
        public String transform(String rawValue) {
            if (rawValue == null) return null;
            String trimmed = rawValue.trim();
            if (trimmed.isEmpty()) return null;
            boolean hasMath = (multiplier != null && multiplier.compareTo(BigDecimal.ONE) != 0)
                    || (offset != null && offset.compareTo(BigDecimal.ZERO) != 0)
                    || decimalPlaces != null;
            if (!hasMath) return trimmed;
            try {
                BigDecimal val = new BigDecimal(trimmed);
                if (multiplier != null) {
                    val = val.multiply(multiplier);
                }
                if (offset != null) {
                    val = val.add(offset);
                }
                if (decimalPlaces != null && decimalPlaces >= 0) {
                    val = val.setScale(decimalPlaces, RoundingMode.HALF_UP);
                } else {
                    val = val.stripTrailingZeros();
                }
                return val.toPlainString();
            } catch (NumberFormatException ex) {
                return trimmed;
            }
        }
    }

    /** Detects payload format automatically when not explicitly supplied. */
    public static String detectFormat(String rawPayload, String hint) {
        if (hint != null && !hint.isBlank()) {
            String h = hint.trim().toUpperCase(Locale.ROOT);
            if ("HL7".equals(h) || "ASTM".equals(h) || "JSON".equals(h)) {
                return h;
            }
        }
        if (rawPayload == null || rawPayload.isBlank()) {
            return "JSON";
        }
        String cleaned = stripControlFraming(rawPayload).trim();
        if (cleaned.startsWith("MSH|") || cleaned.contains("\rOBX|") || cleaned.contains("\nOBX|")
                || cleaned.startsWith("OBR|") || cleaned.startsWith("OBX|")) {
            return "HL7";
        }
        String astmClean = stripAstmTransport(rawPayload).trim();
        if (astmClean.startsWith("H|\\") || astmClean.startsWith("H|")
                || astmClean.matches("(?s)^[0-7]?[HOPR]\\|.*")
                || astmClean.contains("\nR|") || astmClean.contains("\rR|")) {
            return "ASTM";
        }
        return "JSON";
    }

    /** Parses raw HL7 v2.x ORU^R01 payload into one or more specimen batches. */
    public static List<ParsedSpecimen> parseHl7(String raw, String fallbackBarcode) {
        if (raw == null || raw.isBlank()) return List.of();
        String cleaned = raw.replace("\u000B", "").replace("\u001C", "");
        String[] lines = cleaned.split("\\r\\n|\\r|\\n");

        char fieldSep = '|';
        char compSep = '^';
        String pidBarcode = null;
        String currentBarcode = trimToNull(fallbackBarcode);
        Map<String, Map<String, Reading>> grouped = new LinkedHashMap<>();

        for (String rawLine : lines) {
            String line = rawLine.trim();
            if (line.isEmpty()) continue;

            if (line.startsWith("MSH") && line.length() >= 5) {
                fieldSep = line.charAt(3);
                compSep = line.charAt(4);
                continue;
            }

            String[] fields = splitLiteral(line, fieldSep);
            String seg = fields[0].toUpperCase(Locale.ROOT);

            switch (seg) {
                case "PID" -> {
                    String pid3 = field(fields, 3);
                    if (pid3 != null) {
                        pidBarcode = firstComponent(pid3, compSep);
                    }
                }
                case "SPM" -> {
                    String spm2 = field(fields, 2);
                    if (spm2 != null) {
                        String bc = firstComponent(spm2, compSep);
                        if (bc != null) currentBarcode = bc;
                    }
                }
                case "OBR" -> {
                    // OBR-3 (Filler Order / Sample ID) preferred; fallback OBR-2 (Placer Order)
                    String obr3 = firstComponent(field(fields, 3), compSep);
                    String obr2 = firstComponent(field(fields, 2), compSep);
                    String chosen = obr3 != null ? obr3 : obr2;
                    if (chosen != null) {
                        currentBarcode = chosen;
                    }
                }
                case "OBX" -> {
                    // Skip embedded binary / histogram / image blobs (e.g., Mindray RBC/PLT histograms)
                    String valueType = field(fields, 2);
                    if ("ED".equalsIgnoreCase(valueType) || "RP".equalsIgnoreCase(valueType)) {
                        continue;
                    }
                    String obsId = field(fields, 3);
                    String obsVal = field(fields, 5);
                    String code = extractCode(obsId, compSep);
                    String val = cleanObservationValue(obsVal, compSep);
                    if (code != null && val != null) {
                        String bc = currentBarcode != null ? currentBarcode : (pidBarcode != null ? pidBarcode : "UNKNOWN");
                        grouped.computeIfAbsent(bc, k -> new LinkedHashMap<>()).put(code, new Reading(
                                val,
                                trimToNull(field(fields, 6)),                // OBX-6 units, kept whole:
                                // splitting on the component separator would turn 10^9/L into "10"
                                
                                normalizeStatus(field(fields, 11)),          // OBX-11 result status
                                trimToNull(field(fields, 8)),                // OBX-8 abnormal flags
                                trimToNull(field(fields, 7))));              // OBX-7 reference range
                    }
                }
                default -> {
                    // Ignore NTE, PV1, ORC, etc.
                }
            }
        }

        List<ParsedSpecimen> out = new ArrayList<>();
        for (var entry : grouped.entrySet()) {
            if (!entry.getValue().isEmpty()) {
                out.add(new ParsedSpecimen(entry.getKey(), "HL7", entry.getValue()));
            }
        }
        return out;
    }

    /** Parses raw ASTM E1394-97 / LIS2-A2 (and E1381 framed) text into one or more specimen batches. */
    public static List<ParsedSpecimen> parseAstm(String raw, String fallbackBarcode) {
        if (raw == null || raw.isBlank()) return List.of();
        String stripped = stripAstmTransport(raw);
        String[] lines = stripped.split("\\r\\n|\\r|\\n");

        char fieldSep = '|';
        char compSep = '^';
        String currentBarcode = trimToNull(fallbackBarcode);
        Map<String, Map<String, Reading>> grouped = new LinkedHashMap<>();

        for (String rawLine : lines) {
            String line = rawLine.trim();
            if (line.isEmpty()) continue;

            // Remove leading frame sequence digit if line starts with e.g. "1H|", "2P|", "3O|", "4R|"
            if (line.length() >= 3 && Character.isDigit(line.charAt(0)) && Character.isLetter(line.charAt(1))
                    && (line.charAt(2) == '|' || line.charAt(2) == fieldSep)) {
                line = line.substring(1);
            }

            if (line.startsWith("H") && line.length() >= 5 && !Character.isLetterOrDigit(line.charAt(1))) {
                fieldSep = line.charAt(1);
                // H|\^& -> index 2=repeat (\), 3=component (^), 4=escape (&)
                if (line.length() >= 4) {
                    compSep = line.charAt(3);
                }
                continue;
            }

            String[] fields = splitLiteral(line, fieldSep);
            String rec = fields[0].toUpperCase(Locale.ROOT);

            switch (rec) {
                case "O" -> {
                    // ASTM O record: field 2 = Specimen ID (barcode^rack^pos), field 3 = Instrument Specimen ID
                    String specId = firstComponent(field(fields, 2), compSep);
                    String instId = firstComponent(field(fields, 3), compSep);
                    String chosen = specId != null ? specId : instId;
                    if (chosen != null) {
                        currentBarcode = chosen;
                    }
                }
                case "R" -> {
                    // ASTM R record: field 2 = Universal Test ID (^^^WBC^1), field 3 = Measurement Value
                    String testIdField = field(fields, 2);
                    String valueField = field(fields, 3);
                    String code = extractAstmTestCode(testIdField, compSep);
                    String val = cleanObservationValue(valueField, compSep);
                    if (code != null && val != null) {
                        String bc = currentBarcode != null ? currentBarcode : "UNKNOWN";
                        grouped.computeIfAbsent(bc, k -> new LinkedHashMap<>()).put(code, new Reading(
                                val,
                                trimToNull(field(fields, 4)),        // R-4 units
                                normalizeStatus(field(fields, 8)),   // R-8 result status
                                trimToNull(field(fields, 6)),        // R-6 abnormal flag
                                trimToNull(field(fields, 5))));      // R-5 reference range
                    }
                }
                default -> {
                    // P, C, Q, L records
                }
            }
        }

        List<ParsedSpecimen> out = new ArrayList<>();
        for (var entry : grouped.entrySet()) {
            if (!entry.getValue().isEmpty()) {
                out.add(new ParsedSpecimen(entry.getKey(), "ASTM", entry.getValue()));
            }
        }
        return out;
    }

    /**
     * Parses analyzer parameterMapJson into normalized uppercase machineCode -> {@link ParameterRule}.
     * Supports both {@code {"HGB": "HB"}} and {@code {"HGB": {"targetCode": "HB", "multiplier": 0.1}}}.
     */
    public static Map<String, ParameterRule> parseParameterMap(String parameterMapJson, ObjectMapper mapper) {
        Map<String, ParameterRule> result = new LinkedHashMap<>();
        if (parameterMapJson == null || parameterMapJson.isBlank()) {
            return result;
        }
        try {
            JsonNode root = mapper.readTree(parameterMapJson);
            if (!root.isObject()) return result;
            var fields = root.fields();
            while (fields.hasNext()) {
                var e = fields.next();
                String machineCode = e.getKey().trim();
                if (machineCode.isEmpty()) continue;
                JsonNode val = e.getValue();
                if (val.isTextual()) {
                    String target = val.asText().trim();
                    if (!target.isEmpty()) {
                        result.put(normalizeKey(machineCode),
                                new ParameterRule(machineCode, target, null, null, null));
                    }
                } else if (val.isObject()) {
                    String target = val.hasNonNull("targetCode") ? val.get("targetCode").asText().trim() : machineCode;
                    BigDecimal mult = val.hasNonNull("multiplier") && !val.get("multiplier").asText().isBlank()
                            ? new BigDecimal(val.get("multiplier").asText().trim()) : null;
                    BigDecimal off = val.hasNonNull("offset") && !val.get("offset").asText().isBlank()
                            ? new BigDecimal(val.get("offset").asText().trim()) : null;
                    Integer dec = val.hasNonNull("decimalPlaces") && val.get("decimalPlaces").isInt()
                            ? val.get("decimalPlaces").asInt() : null;
                    result.put(normalizeKey(machineCode),
                            new ParameterRule(machineCode, target, mult, off, dec));
                }
            }
        } catch (Exception ignored) {
            // Malformed map JSON shouldn't crash ingestion; fallback matching still works
        }
        return result;
    }

    public static String normalizeKey(String raw) {
        if (raw == null) return "";
        return raw.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
    }

    private static String stripControlFraming(String raw) {
        return raw.replace("\u000B", "").replace("\u001C", "")
                .replace("\u0005", "").replace("\u0004", "").replace("\u0006", "");
    }

    private static String stripAstmTransport(String raw) {
        // Handle E1381 intermediate frames (ETB = 0x17) by stitching continued payloads cleanly
        String cleaned = raw.replace("\u0005", "").replace("\u0004", "").replace("\u0006", "").replace("\u0015", "");
        String[] rawFrames = cleaned.split("\\r\\n|\\n");
        StringBuilder out = new StringBuilder();
        for (String f : rawFrames) {
            boolean continued = f.indexOf('\u0017') >= 0;
            String s = ASTM_FRAME_PREFIX.matcher(f).replaceFirst("");
            s = ASTM_FRAME_SUFFIX.matcher(s).replaceFirst("");
            s = s.replace("\u0002", "").replace("\u0003", "").replace("\u0017", "");
            out.append(s);
            if (!continued) {
                out.append('\n');
            }
        }
        return out.toString();
    }

    private static String[] splitLiteral(String line, char sep) {
        return line.split(Pattern.quote(String.valueOf(sep)), -1);
    }

    private static String field(String[] fields, int index) {
        if (index < 0 || index >= fields.length) return null;
        return trimToNull(fields[index]);
    }

    private static String firstComponent(String value, char compSep) {
        if (value == null) return null;
        String[] parts = value.split(Pattern.quote(String.valueOf(compSep)), -1);
        for (String p : parts) {
            String t = trimToNull(p);
            if (t != null) return t;
        }
        return null;
    }

    private static String extractCode(String obsId, char compSep) {
        if (obsId == null) return null;
        String[] parts = obsId.split(Pattern.quote(String.valueOf(compSep)), -1);
        // HL7 OBX-3: Code^Display^System — prefer Code (index 0), fallback Display (index 1)
        String p0 = parts.length > 0 ? trimToNull(parts[0]) : null;
        if (p0 != null) return p0;
        return parts.length > 1 ? trimToNull(parts[1]) : null;
    }

    private static String extractAstmTestCode(String universalTestId, char compSep) {
        if (universalTestId == null) return null;
        String[] parts = universalTestId.split(Pattern.quote(String.valueOf(compSep)), -1);
        // ASTM Universal Test ID format: ^^^CODE^DILUTION^... -> component index 3 is manufacturer code
        if (parts.length > 3 && trimToNull(parts[3]) != null) {
            return trimToNull(parts[3]);
        }
        // Fallback: first non-empty component
        for (String p : parts) {
            String t = trimToNull(p);
            if (t != null) return t;
        }
        return null;
    }

    private static String cleanObservationValue(String rawVal, char compSep) {
        if (rawVal == null) return null;
        String first = rawVal.contains(String.valueOf(compSep))
                ? firstComponent(rawVal, compSep)
                : rawVal.trim();
        return trimToNull(first);
    }

    /**
     * Reduces an instrument's result-status field to the single letter the rest of the system
     * reasons about. Instruments spell these inconsistently — "F", "Final", "C", "Corrected" —
     * and HL7 and ASTM use the same letters, so one normaliser serves both.
     */
    static String normalizeStatus(String raw) {
        String s = trimToNull(raw);
        if (s == null) {
            return null;
        }
        String upper = s.toUpperCase(Locale.ROOT);
        if (upper.startsWith("F")) return "F";   // final
        if (upper.startsWith("C")) return "C";   // corrected
        if (upper.startsWith("P")) return "P";   // preliminary
        if (upper.startsWith("X")) return "X";   // cannot be obtained
        // ASTM uses N for "no result"; HL7 uses it for "not asked", both mean nothing to apply.
        if (upper.startsWith("N")) return "N";
        return null;
    }

    private static String trimToNull(String s) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }
}
