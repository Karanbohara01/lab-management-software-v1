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
                .containsEntry("WBC", "7.42")
                .containsEntry("HGB", "138")
                .containsEntry("PLT", "248")
                .doesNotContainKey("RBC_HIST");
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
                .containsEntry("ALT", "36.5")
                .containsEntry("AST", "29.0");
        assertThat(batches.get(1).sampleBarcode()).isEqualTo("QC-LEVEL1");
        assertThat(batches.get(1).readings()).containsEntry("ALT", "42.1");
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
