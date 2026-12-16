package np.com.lims.result;

import np.com.lims.catalog.entity.LabTest;
import np.com.lims.catalog.entity.ParameterDataType;
import np.com.lims.catalog.entity.RangeGender;
import np.com.lims.catalog.entity.TestParameter;
import np.com.lims.department.entity.Department;
import np.com.lims.patient.entity.Gender;
import np.com.lims.result.entity.ResultFlag;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

class ReferenceRangeResolverTextFlagTest {

    private final ReferenceRangeResolver resolver = new ReferenceRangeResolver();

    private TestParameter paramWithNormalText(String name, String normalText) {
        LabTest test = LabTest.create("URE", "Urine Routine", mock(Department.class));
        TestParameter p = test.addParameter("U-1", name, null, ParameterDataType.CATEGORICAL, 1);
        p.addRange(RangeGender.ALL, null, null, null, null, normalText, null, null);
        return p;
    }

    @Test
    void treatsNilNillNegativeAbsentAsNormalAgainstSlashSeparatedReference() {
        TestParameter protein = paramWithNormalText("Protein (Albumin)", "Nil / Negative");

        assertThat(resolver.interpret(protein, Gender.MALE, 30, ParameterDataType.CATEGORICAL, null, "Nil").flag())
                .isEqualTo(ResultFlag.NORMAL);
        assertThat(resolver.interpret(protein, Gender.MALE, 30, ParameterDataType.CATEGORICAL, null, "Nill").flag())
                .isEqualTo(ResultFlag.NORMAL);
        assertThat(resolver.interpret(protein, Gender.MALE, 30, ParameterDataType.CATEGORICAL, null, "Negative").flag())
                .isEqualTo(ResultFlag.NORMAL);
        assertThat(resolver.interpret(protein, Gender.MALE, 30, ParameterDataType.CATEGORICAL, null, "Absent").flag())
                .isEqualTo(ResultFlag.NORMAL);
        assertThat(resolver.interpret(protein, Gender.MALE, 30, ParameterDataType.CATEGORICAL, null, "+").flag())
                .isEqualTo(ResultFlag.ABNORMAL);
    }

    @Test
    void treatsLightYellowAndStrawAsNormalForUrineColour() {
        TestParameter colour = paramWithNormalText("Colour", "Pale yellow");

        assertThat(resolver.interpret(colour, Gender.MALE, 30, ParameterDataType.TEXT, null, "Light Yellow").flag())
                .isEqualTo(ResultFlag.NORMAL);
        assertThat(resolver.interpret(colour, Gender.MALE, 30, ParameterDataType.TEXT, null, "Straw").flag())
                .isEqualTo(ResultFlag.NORMAL);
        assertThat(resolver.interpret(colour, Gender.MALE, 30, ParameterDataType.TEXT, null, "Red").flag())
                .isEqualTo(ResultFlag.ABNORMAL);
    }
}
