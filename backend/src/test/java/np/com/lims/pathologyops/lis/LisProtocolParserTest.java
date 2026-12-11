package np.com.lims.pathologyops.lis;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class LisProtocolParserTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void parsesMindrayHl7OruWithMllpFramingAndSkipsBinaryHistograms() {
        String hl7 = "\u000B"
                + "MSH|^~\\&|Mindray|BC-5300|LabOS|NPH|20261208101500||ORU^R01|MSG001|P|2.3.1\r"
                + "PID|1||MRN000001||Tamang^Sarita||19920512|F\r"
                + "OBR|1||ACC-2083-0001|CBC^Complete Blood Count\r"
                + "OBX|1|NM|WBC^White Blood Cells||7.42|10^9/L|4.0-11.0|N|||F\r"
                + "OBX|2|NM|HGB^Hemoglobin||138|g/L|120-160|N|||F\r"
                + "OBX|3|NM|PLT^Platelets||248|10^9/L|150-450|N|||F\r"
                + "OBX|4|ED|RBC_HIST||^Image^BMP^Base64^Qk02AAA=||||||F\r"
                + "\u001C\r";

        assertThat(LisProtocolParser.detectFormat(hl7, null)).isEqualTo("HL7");

        List<LisProtocolParser.ParsedSpecimen> batches = LisProtocolParser.parseHl7(hl7, null);
        assertThat(batches).hasSize(1);
        assertThat(batches.get(0).sampleBarcode()).isEqualTo("ACC-2083-0001");
        assertThat(batches.get(0).readings())
                .doesNotContainKey("RBC_HIST")
                .extractingByKeys("WBC", "HGB", "PLT")
                .extracting(LisProtocolParser.Reading::value)
                .containsExactly("7.42", "138", "248");
    }

    @Test
    void parsesErbaAstmFramedMessageAndMultiSpecimenBatches() {
        String astm = "\u0005\n"
                + "\u00021H|\\^&|||Erba^XL-200|||||||P|1\u0003A1\r\n"
                + "\u00022P|1|MRN000002|||Karki^Bikash\u0003B2\r\n"
                + "\u00023O|1|ACC-2083-0002^R1^04||^^^ALT\\^^^AST|R\u0003C3\r\n"
                + "\u00024R|1|^^^ALT^1|36.5|U/L||N||F\u0003D4\r\n"
                + "\u00025R|2|^^^AST^1|29.0|U/L||N||F\u0003E5\r\n"
                + "\u00026O|2|QC-LEVEL1||^^^ALT|Q\u0003F6\r\n"
                + "\u00027R|1|^^^ALT^1|42.1|U/L||N||F\u000307\r\n"
                + "\u00020L|1|N\u000318\r\n"
                + "\u0004";

        assertThat(LisProtocolParser.detectFormat(astm, null)).isEqualTo("ASTM");

        List<LisProtocolParser.ParsedSpecimen> batches = LisProtocolParser.parseAstm(astm, null);
        assertThat(batches).hasSize(2);
        assertThat(batches.get(0).sampleBarcode()).isEqualTo("ACC-2083-0002");
        assertThat(batches.get(0).readings())
                .extractingByKeys("ALT", "AST")
                .extracting(LisProtocolParser.Reading::value)
                .containsExactly("36.5", "29.0");
        assertThat(batches.get(1).sampleBarcode()).isEqualTo("QC-LEVEL1");
        assertThat(batches.get(1).readings().get("ALT").value()).isEqualTo("42.1");
    }

    @Test
    void keepsTheUnitsStatusAndFlagsTheInstrumentSentWithEachHl7Value() {
        String hl7 = "MSH|^~\\&|Mindray|BC-5300|LabOS|NPH|20261208101500||ORU^R01|MSG002|P|2.3.1\r"
                + "OBR|1||ACC-2083-0007|CBC^Complete Blood Count\r"
                + "OBX|1|NM|WBC^White Blood Cells||14.2|10^9/L|4.0-11.0|H|||F\r";

        LisProtocolParser.Reading wbc = LisProtocolParser.parseHl7(hl7, null).get(0).readings().get("WBC");

        assertThat(wbc.value()).isEqualTo("14.2");
        assertThat(wbc.units()).isEqualTo("10^9/L");
        assertThat(wbc.referenceRange()).isEqualTo("4.0-11.0");
        assertThat(wbc.abnormalFlag()).isEqualTo("H");
        assertThat(wbc.status()).isEqualTo("F");
        assertThat(wbc.isCorrected()).isFalse();
    }

    @Test
    void marksAnHl7CorrectedResultAsCorrectedRatherThanJustAnotherFinalOne() {
        // The instrument is revising a value it already sent; applying it as if it were a first
        // final result is how a correction gets lost.
        String hl7 = "MSH|^~\\&|Mindray|BC-5300|LabOS|NPH|20261208103000||ORU^R01|MSG003|P|2.3.1\r"
                + "OBR|1||ACC-2083-0007|CBC^Complete Blood Count\r"
                + "OBX|1|NM|WBC^White Blood Cells||9.1|10^9/L|4.0-11.0|N|||C\r";

        LisProtocolParser.Reading wbc = LisProtocolParser.parseHl7(hl7, null).get(0).readings().get("WBC");

        assertThat(wbc.status()).isEqualTo("C");
        assertThat(wbc.isCorrected()).isTrue();
        assertThat(wbc.isPreliminary()).isFalse();
    }

    @Test
    void keepsTheUnitsAndStatusAstmSendsOnItsResultRecords() {
        String astm = "H|\\^&|||Erba^XL-200|||||||P|1\r"
                + "O|1|ACC-2083-0008||^^^ALT|R\r"
                + "R|1|^^^ALT^1|36.5|U/L|10-40|H||P\r";

        LisProtocolParser.Reading alt = LisProtocolParser.parseAstm(astm, null).get(0).readings().get("ALT");

        assertThat(alt.value()).isEqualTo("36.5");
        assertThat(alt.units()).isEqualTo("U/L");
        assertThat(alt.referenceRange()).isEqualTo("10-40");
        assertThat(alt.abnormalFlag()).isEqualTo("H");
        assertThat(alt.isPreliminary()).isTrue();
    }

    @Test
    void readsTheResultStatusHoweverTheInstrumentSpellsIt() {
        assertThat(LisProtocolParser.normalizeStatus("F")).isEqualTo("F");
        assertThat(LisProtocolParser.normalizeStatus("final")).isEqualTo("F");
        assertThat(LisProtocolParser.normalizeStatus("Corrected")).isEqualTo("C");
        assertThat(LisProtocolParser.normalizeStatus("p")).isEqualTo("P");
        assertThat(LisProtocolParser.normalizeStatus("X")).isEqualTo("X");
    }

    @Test
    void anAbsentOrUnrecognisedStatusIsTreatedAsNothingSaid() {
        // Null must mean "the instrument did not qualify this", which the apply path reads as a
        // plain final result — not as an unknown state that blocks the value.
        assertThat(LisProtocolParser.normalizeStatus(null)).isNull();
        assertThat(LisProtocolParser.normalizeStatus("   ")).isNull();
        assertThat(LisProtocolParser.normalizeStatus("ZZ")).isNull();
        assertThat(LisProtocolParser.Reading.of("5.1").status()).isNull();
        assertThat(LisProtocolParser.Reading.of("5.1").isUnobtainable()).isFalse();
    }

    @Test
    void anInstrumentSayingItCouldNotMeasureIsNotAResult() {
        String hl7 = "MSH|^~\\&|Mindray|BC-5300|LabOS|NPH|20261208104500||ORU^R01|MSG004|P|2.3.1\r"
                + "OBR|1||ACC-2083-0009|CBC^Complete Blood Count\r"
                + "OBX|1|NM|PLT^Platelets||0|10^9/L|150-450||||X\r";

        LisProtocolParser.Reading plt = LisProtocolParser.parseHl7(hl7, null).get(0).readings().get("PLT");

        assertThat(plt.isUnobtainable()).isTrue();
    }

    @Test
    void appliesParameterCodeMappingAndUnitMultiplierConversion() {
        String mapJson = """
                {
                  "ALT": "SGPT",
                  "HGB": { "targetCode": "HB", "multiplier": 0.1, "decimalPlaces": 1 },
                  "GLU": { "targetCode": "FBS", "multiplier": 18.0182, "decimalPlaces": 0 }
                }
                """;
        var rules = LisProtocolParser.parseParameterMap(mapJson, objectMapper);

        assertThat(rules.get("ALT").targetCode()).isEqualTo("SGPT");
        assertThat(rules.get("ALT").transform("36.5")).isEqualTo("36.5");

        assertThat(rules.get("HGB").targetCode()).isEqualTo("HB");
        assertThat(rules.get("HGB").transform("138")).isEqualTo("13.8");

        assertThat(rules.get("GLU").targetCode()).isEqualTo("FBS");
        assertThat(rules.get("GLU").transform("5.5")).isEqualTo("99");
    }
}
