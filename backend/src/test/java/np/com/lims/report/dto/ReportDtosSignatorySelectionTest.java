package np.com.lims.report.dto;

import org.junit.jupiter.api.Test;

import java.util.Set;

import static np.com.lims.report.dto.ReportDtos.Detail.includeSignatureImage;
import static np.com.lims.report.dto.ReportDtos.Detail.parseSelectedSignatoryIds;
import static org.assertj.core.api.Assertions.assertThat;

/**
 * Which signatory's signature IMAGE prints on a report — not their name, which always prints.
 *
 * <p>Before this, every configured signatory's name and image printed on every report regardless
 * of who actually reviewed the case, so a report signed only by one doctor could also show a
 * colleague's signature. This is the logic deciding which images are suppressed, pulled out of
 * {@code Detail.from} (which needs a full Report/LabOrder/Patient graph to call) so it can be
 * tested directly against plain values.
 *
 * <p>The null case is the one that matters most: it is the state of every report ever released
 * before the {@code selected_signatory_ids} column existed, and of any report nobody has curated
 * since. Treating it as anything other than "show everyone" would strip the signature off every
 * historical report the next time it is reprinted or re-viewed — a clinical document that was
 * validly signed suddenly reading as unsigned.
 */
class ReportDtosSignatorySelectionTest {

    @Test
    void aReportWithNoCuratedSelectionShowsEveryone() {
        // Every report released before this feature existed, and this is the only safe default:
        // the alternative silently un-signs every historical report on its next reprint.
        assertThat(includeSignatureImage(null, 1L)).isTrue();
        assertThat(includeSignatureImage(null, 999L)).isTrue();
    }

    @Test
    void anExplicitlyEmptySelectionShowsNoOne() {
        // Distinct from null: someone released this report with every box deliberately unchecked.
        assertThat(includeSignatureImage(Set.of(), 1L)).isFalse();
    }

    @Test
    void onlyTheSelectedSignatoriesShowTheirImage() {
        Set<Long> selected = Set.of(3L, 7L);

        assertThat(includeSignatureImage(selected, 3L)).isTrue();
        assertThat(includeSignatureImage(selected, 7L)).isTrue();
        assertThat(includeSignatureImage(selected, 5L)).isFalse();
    }

    @Test
    void parsingNullIsTheLegacyMarkerNotAnEmptySet() {
        // The distinction the whole feature rests on: these must not collapse into the same value.
        assertThat(parseSelectedSignatoryIds(null)).isNull();
        assertThat(parseSelectedSignatoryIds("")).isEmpty();
    }

    @Test
    void parsingReadsBackExactlyWhatWasStored() {
        assertThat(parseSelectedSignatoryIds("3,7")).containsExactlyInAnyOrder(3L, 7L);
    }

    /** Whitespace from the join on the write side, or hand-edited data, must not break the read. */
    @Test
    void parsingToleratesWhitespaceAndGarbageEntries() {
        assertThat(parseSelectedSignatoryIds(" 3 , abc, 7 ,")).containsExactlyInAnyOrder(3L, 7L);
    }
}
