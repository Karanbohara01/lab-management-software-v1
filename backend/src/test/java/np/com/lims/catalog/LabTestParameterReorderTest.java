package np.com.lims.catalog;

import np.com.lims.common.audit.AuditService;
import np.com.lims.catalog.dto.TestDtos.Detail;
import np.com.lims.catalog.dto.TestDtos.ParameterRequest;
import np.com.lims.catalog.dto.TestDtos.SpecimenHandling;
import np.com.lims.catalog.dto.TestDtos.UpdateRequest;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.catalog.entity.ParameterDataType;
import np.com.lims.catalog.entity.ResultMode;
import np.com.lims.catalog.entity.SpecimenType;
import np.com.lims.catalog.entity.TestParameter;
import np.com.lims.catalog.entity.TestType;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.department.DepartmentRepository;
import np.com.lims.department.entity.Department;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class LabTestParameterReorderTest {

    @Mock
    private LabTestRepository testRepository;
    @Mock
    private DepartmentRepository departmentRepository;
    @Mock
    private AuditService auditService;

    private LabTestService service;

    @BeforeEach
    void setUp() {
        TenantContext.set(1L);
        service = new LabTestService(testRepository, departmentRepository, auditService);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void reorderingParametersPreservesEntityIdentityAndReturnsSortedDetail() throws Exception {
        Department dept = Department.create("HEM", "Hematology");
        setId(dept, 10L);
        LabTest test = LabTest.create("CBC", "Complete Blood Count", dept);
        setId(test, 100L);

        TestParameter hb = test.addParameter("HB", "Hemoglobin", "g/dL", ParameterDataType.NUMERIC, 1);
        setId(hb, 1001L);
        TestParameter wbc = test.addParameter("WBC", "Total WBC", "/uL", ParameterDataType.NUMERIC, 2);
        setId(wbc, 1002L);
        TestParameter note = test.addParameter(null, "Peripheral Smear", null, ParameterDataType.TEXT, 3);
        setId(note, 1003L);

        when(testRepository.findDetailedById(100L)).thenReturn(Optional.of(test));
        when(departmentRepository.findById(10L)).thenReturn(Optional.of(dept));

        // Swap order: Peripheral Smear (codeless) -> 1, Total WBC -> 2, Hemoglobin -> 3
        UpdateRequest req = new UpdateRequest(
                "Complete Blood Count",
                TestType.ANALYTE,
                ResultMode.PARAMETRIC,
                10L,
                "Hematology",
                SpecimenType.WHOLE_BLOOD,
                null,
                null,
                null,
                BigDecimal.valueOf(500),
                4,
                SpecimenHandling.EMPTY,
                false,
                List.of(
                        paramReq(null, "Peripheral Smear", null, ParameterDataType.TEXT, 1),
                        paramReq("WBC", "Total WBC", "/uL", ParameterDataType.NUMERIC, 2),
                        paramReq("HB", "Hemoglobin", "g/dL", ParameterDataType.NUMERIC, 3)
                ),
                List.of()
        );

        Detail detail = service.update(100L, req);

        // Response is immediately sorted in the new displayOrder
        assertThat(detail.parameters()).extracting(p -> p.name())
                .containsExactly("Peripheral Smear", "Total WBC", "Hemoglobin");
        assertThat(detail.parameters()).extracting(p -> p.displayOrder())
                .containsExactly(1, 2, 3);
        // Existing TestParameter entities were updated in place (including the codeless one!)
        assertThat(detail.parameters()).extracting(p -> p.id())
                .containsExactly(1003L, 1002L, 1001L);
        assertThat(note.getDisplayOrder()).isEqualTo(1);
        assertThat(wbc.getDisplayOrder()).isEqualTo(2);
        assertThat(hb.getDisplayOrder()).isEqualTo(3);
    }

    private static ParameterRequest paramReq(String code, String name, String unit, ParameterDataType type, int order) {
        return new ParameterRequest(code, name, unit, type, order, null, null, null,
                null, null, null, null, null, null, List.of());
    }

    private static void setId(Object entity, Long id) throws Exception {
        Class<?> c = entity.getClass();
        while (c != null) {
            try {
                Field f = c.getDeclaredField("id");
                f.setAccessible(true);
                f.set(entity, id);
                return;
            } catch (NoSuchFieldException ignored) {
                c = c.getSuperclass();
            }
        }
        throw new IllegalStateException("No id field on " + entity.getClass());
    }
}
