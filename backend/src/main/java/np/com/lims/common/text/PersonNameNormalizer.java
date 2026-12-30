package np.com.lims.common.text;

import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Smart clinical person-name normalizer tailored for Nepal & international names.
 *
 * <p>Handles:
 * <ul>
 *   <li>Missing spaces &amp; inconsistent casing on salutations: {@code mrs.uma kandel},
 *       {@code Mrs.Suntaula Parja}, {@code MR.MADHAV RIJAL} → salutation {@code Mrs.}/{@code Mr.},
 *       fullName {@code Uma Kandel}/{@code Suntaula Parja}/{@code Madhav Rijal}.</li>
 *   <li>Dotted Nepali &amp; initial-based surnames: {@code k.c}, {@code b.k}, {@code g.c},
 *       {@code g.m}, {@code d.c}, {@code r.k.} → {@code K.C.}, {@code B.K.}, {@code G.C.}.</li>
 *   <li>Hyphenated and apostrophe names: {@code ram-krishna} → {@code Ram-Krishna},
 *       {@code o'brien} → {@code O'Brien}.</li>
 *   <li>Preserves non-Latin scripts (e.g. Devanagari) untouched.</li>
 * </ul>
 */
public final class PersonNameNormalizer {

    private static final Pattern LEADING_SALUTATION = Pattern.compile(
            "^(?i)(mr|mrs|ms|miss|dr|prof|master|baby|mst|smt|shri|er|adv)\\.?\\s*(?:(?<=\\.)|(?<=\\s))(.+)$"
    );

    private static final Pattern DOTTED_INITIALS = Pattern.compile(
            "^[a-zA-Z](?:\\.[a-zA-Z])+\\.?$"
    );

    private static final Map<String, String> CANONICAL_SALUTATIONS = Map.ofEntries(
            Map.entry("mr", "Mr."),
            Map.entry("mrs", "Mrs."),
            Map.entry("ms", "Ms."),
            Map.entry("miss", "Miss"),
            Map.entry("dr", "Dr."),
            Map.entry("prof", "Prof."),
            Map.entry("master", "Master"),
            Map.entry("mst", "Master"),
            Map.entry("baby", "Baby"),
            Map.entry("smt", "Smt."),
            Map.entry("shri", "Shri"),
            Map.entry("er", "Er."),
            Map.entry("adv", "Adv.")
    );

    private PersonNameNormalizer() {
    }

    public record NormalizedName(String salutation, String fullName) {
    }

    /**
     * Normalizes a patient's {@code salutation} and {@code fullName} together.
     * Extracts a leading title embedded in {@code fullName} (e.g. {@code "mrs.uma kandel"})
     * into {@code salutation} when absent, or strips duplicates when {@code salutation} is already set.
     */
    public static NormalizedName normalizePatientName(String rawSalutation, String rawFullName) {
        String salutation = normalizeSalutation(rawSalutation);
        if (rawFullName == null || rawFullName.isBlank()) {
            return new NormalizedName(salutation, rawFullName == null ? null : rawFullName.trim());
        }

        String working = rawFullName.trim().replaceAll("\\s+", " ");
        Matcher m = LEADING_SALUTATION.matcher(working);
        if (m.matches()) {
            String extractedSal = canonicalSalutation(m.group(1));
            String rest = m.group(2).trim();
            if (!rest.isEmpty()) {
                if (salutation == null || salutation.isBlank()) {
                    salutation = extractedSal;
                }
                working = rest;
            }
        }

        String normalizedFull = normalizeName(working);
        return new NormalizedName(salutation, normalizedFull);
    }

    public static String normalizeSalutation(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String key = raw.trim().replace(".", "").toLowerCase(Locale.ROOT);
        String canonical = CANONICAL_SALUTATIONS.get(key);
        return canonical != null ? canonical : titleCaseToken(raw.trim());
    }

    /**
     * Normalizes a standalone person name (e.g. walk-in name, emergency contact, doctor name)
     * into clean Title Case while respecting dotted initials and preserving non-Latin scripts.
     */
    public static String normalizeName(String raw) {
        if (raw == null || raw.isBlank()) {
            return raw == null ? null : raw.trim();
        }
        // Insert a space after a period when glued to a multi-letter word (e.g. "Mrs.Suntaula" -> "Mrs. Suntaula"),
        // while keeping dotted initials like "k.c" or "b.k." intact.
        String collapsed = raw.trim().replaceAll("\\s+", " ");
        String[] tokens = collapsed.split(" ");
        StringBuilder out = new StringBuilder(collapsed.length() + 4);
        for (String tok : tokens) {
            if (tok.isEmpty()) {
                continue;
            }
            if (!out.isEmpty()) {
                out.append(' ');
            }
            out.append(normalizeToken(tok));
        }
        return out.toString();
    }

    private static String normalizeToken(String token) {
        // Dotted initials like "k.c", "k.c.", "b.k", "g.m." -> "K.C.", "B.K.", "G.M."
        if (DOTTED_INITIALS.matcher(token).matches()) {
            String upper = token.toUpperCase(Locale.ROOT);
            return upper.endsWith(".") ? upper : upper + ".";
        }

        // Glued salutation inside a standalone name (e.g. "mrs.uma")
        int dotIdx = token.indexOf('.');
        if (dotIdx > 0 && dotIdx < token.length() - 1) {
            String before = token.substring(0, dotIdx);
            String after = token.substring(dotIdx + 1);
            String sal = CANONICAL_SALUTATIONS.get(before.toLowerCase(Locale.ROOT));
            if (sal != null) {
                return sal + " " + normalizeToken(after);
            }
        }

        return titleCaseToken(token);
    }

    private static String titleCaseToken(String token) {
        // Only transform Latin letters; leave Devanagari or other scripts untouched
        boolean hasLatin = false;
        for (int i = 0; i < token.length(); i++) {
            char c = token.charAt(i);
            if ((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z')) {
                hasLatin = true;
                break;
            }
        }
        if (!hasLatin) {
            return token;
        }

        StringBuilder sb = new StringBuilder(token.length());
        boolean capitalizeNext = true;
        for (int i = 0; i < token.length(); i++) {
            char c = token.charAt(i);
            if (c == '-' || c == '\'' || c == '’' || c == '(' || c == '/') {
                sb.append(c);
                capitalizeNext = true;
            } else if (Character.isLetter(c)) {
                sb.append(capitalizeNext ? Character.toUpperCase(c) : Character.toLowerCase(c));
                capitalizeNext = false;
            } else {
                sb.append(c);
            }
        }
        return sb.toString();
    }

    private static String canonicalSalutation(String raw) {
        String key = raw.toLowerCase(Locale.ROOT);
        return CANONICAL_SALUTATIONS.getOrDefault(key, titleCaseToken(raw));
    }
}
