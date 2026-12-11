package np.com.lims.pathologyops.service;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The check that stops an analyzer value being stored under a unit it was not measured in.
 *
 * <p>The failure this guards against is silent: a reagent or firmware change flips an instrument
 * from mg/dL to mmol/L, every subsequent number lands in a field configured for the old unit, and
 * nothing about the result looks wrong. It has to be strict enough to catch that and loose enough
 * not to reject the many ways instruments spell the same unit.
 */
class AnalyzerUnitGuardTest {

    @Test
    void anInstrumentReportingADifferentUnitIsAConflict() {
        assertThat(PathologyOpsService.unitConflicts("mmol/L", "mg/dL")).isTrue();
    }

    @Test
    void theSameUnitSpeltTheSameWayIsNotAConflict() {
        assertThat(PathologyOpsService.unitConflicts("mg/dL", "mg/dL")).isFalse();
    }

    @Test
    void theSameUnitSpeltDifferentlyIsNotAConflict() {
        // Instruments write these interchangeably; rejecting them would block working integrations.
        assertThat(PathologyOpsService.unitConflicts("10*3/uL", "10^3/µL")).isFalse();
        assertThat(PathologyOpsService.unitConflicts("10^9/L", "10*9/L")).isFalse();
        assertThat(PathologyOpsService.unitConflicts("G/DL", "g/dL")).isFalse();
        assertThat(PathologyOpsService.unitConflicts(" mg/dL ", "mg/dL")).isFalse();
    }

    @Test
    void anHl7CodedUnitMatchesOnAnyOfItsComponents() {
        // OBX-6 is a coded element, so the unit may arrive with its display text and code system.
        assertThat(PathologyOpsService.unitConflicts("mg/dL^milligram per deciliter^UCUM", "mg/dL")).isFalse();
    }

    @Test
    void aUnitContainingTheComponentSeparatorIsComparedWhole() {
        // 10^9/L must be read as one unit, not split into "10" at the first caret.
        assertThat(PathologyOpsService.unitConflicts("10^9/L", "10^9/L")).isFalse();
        assertThat(PathologyOpsService.unitConflicts("10^9/L", "10^12/L")).isTrue();
    }

    @Test
    void silenceOnEitherSideIsNotAConflict() {
        // A parameter with no unit (a ratio, an index, a titre) has nothing to contradict, and an
        // instrument that sends no unit is not making a claim to check.
        assertThat(PathologyOpsService.unitConflicts(null, "mg/dL")).isFalse();
        assertThat(PathologyOpsService.unitConflicts("", "mg/dL")).isFalse();
        assertThat(PathologyOpsService.unitConflicts("mg/dL", null)).isFalse();
        assertThat(PathologyOpsService.unitConflicts("mg/dL", "")).isFalse();
    }
}
