package np.com.lims.catalog;

import np.com.lims.catalog.dto.TestDtos;
import np.com.lims.catalog.dto.TestDtos.Detail;
import np.com.lims.catalog.dto.TestDtos.ListItem;
import np.com.lims.catalog.dto.TestDtos.ParameterRequest;
import np.com.lims.catalog.dto.TestDtos.SpecimenHandling;
import np.com.lims.catalog.dto.TestDtos.UpdateRequest;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.catalog.entity.ParameterDataType;
import np.com.lims.catalog.entity.ResultMode;
import np.com.lims.catalog.entity.SpecimenType;
import np.com.lims.catalog.entity.TestParameter;
import np.com.lims.catalog.entity.TestType;
import np.com.lims.common.audit.AuditService;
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
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class LabTestParameterRetireTest {

    @Mock private LabTestRepository testRepository;
    @Mock private DepartmentRepository departmentRepository;
    @Mock private AuditService auditService;

    private LabTestService service;

    @BeforeEach
    void setUp() {
        TenantContext.set(7L);
        service = new LabTestService(testRepository, departmentRepository, auditService);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void editsCodeInPlaceByIdAndSoftRetiresReferencedRemovedParameters() throws Exception {
        Department dept = mock(Department.class);
        when(dept.getId()).thenReturn(1L);
        when(dept.getName()).thenReturn("Clinical Pathology");
        when(departmentRepository.findById(1L)).thenReturn(Optional.of(dept));

        LabTest ure = LabTest.create("URE", "Urine Routine", dept);
        setField(ure, "id", 83L);
        setField(ure, "organizationId", 7L);

        TestParameter pCol = ure.addParameter("U-COL", "Colour", null, ParameterDataType.TEXT, 1);
        setField(pCol, "id", 650L);
        TestParameter pKet = ure.addParameter("U-KET", "Ketones", null, ParameterDataType.TEXT, 2);
        setField(pKet, "id", 656L);
        TestParameter pTemp = ure.addParameter("U-TMP", "Unused", null, ParameterDataType.TEXT, 3);
        setField(pTemp, "id", 699L);

        when(testRepository.findDetailedById(83L)).thenReturn(Optional.of(ure));
        // Only pKet (656) has historical result_value rows; pTemp (699) is unreferenced.
        when(testRepository.findReferencedParameterIds(anyCollection())).thenReturn(List.of(656L));

        // Edit: rename code of pCol (650) from U-COL -> COLOUR_CODE, drop pKet (referenced) and pTemp (unreferenced)
        UpdateRequest req = new UpdateRequest(
                "Urine Routine", TestType.ANALYTE, ResultMode.PARAMETRIC, 1L, null,
                SpecimenType.URINE, null, null, null, new BigDecimal("200.00"), 2,
                SpecimenHandling.EMPTY, false,
                List.of(new ParameterRequest(
                        650L, "COLOUR_CODE", "Color Updated", null, ParameterDataType.TEXT,
                        1, null, null, null, null, null, null, null, null, null, List.of())),
                List.of(), "STANDARD", null, null, null, null, null, null);

        Detail detail = service.update(83L, req);

        // 1. Detail & ListItem expose ONLY active parameters (pCol updated in place)
        assertThat(detail.parameters()).hasSize(1);
        assertThat(detail.parameters().get(0).id()).isEqualTo(650L);
        assertThat(detail.parameters().get(0).code()).isEqualTo("COLOUR_CODE");
        assertThat(detail.parameters().get(0).name()).isEqualTo("Color Updated");
        assertThat(ListItem.from(ure).parameterCount()).isEqualTo(1);

        // 2. Underlying entity kept pCol (active) + pKet (soft-retired, FK preserved), and hard-deleted pTemp
        assertThat(ure.getParameters()).containsExactlyInAnyOrder(pCol, pKet);
        assertThat(pCol.isActive()).isTrue();
        assertThat(pKet.isActive()).isFalse();
    }

    private static void setField(Object target, String name, Object value) throws Exception {
        Class<?> c = target.getClass();
        while (c != null) {
            try {
                Field f = c.getDeclaredField(name);
                f.setAccessible(true);
                f.set(target, value);
                return;
            } catch (NoSuchFieldException ignored) {
                c = c.getSuperclass();
            }
        }
        throw new NoSuchFieldException(name);
    }
}
