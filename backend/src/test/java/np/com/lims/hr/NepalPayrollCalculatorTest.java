package np.com.lims.hr;

import np.com.lims.hr.entity.HrEmployee;
import np.com.lims.hr.service.NepalPayrollCalculator;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

class NepalPayrollCalculatorTest {

    private final NepalPayrollCalculator calc = new NepalPayrollCalculator();

    @Test
    void singleEmployeeWithSsf_waivesFirstSlabSstAndComputes11And20Percent() {
        // Basic 30,000 + Allowances 10,000 = 40,000/mo -> 480,000/yr (< 500,000 single slab)
        var res = calc.calculate(
                new BigDecimal("30000"),
                new BigDecimal("10000"),
                HrEmployee.MaritalStatus.SINGLE,
                true,
                30,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO
        );
        assertEquals(new BigDecimal("40000.00"), res.grossSalary());
        assertEquals(new BigDecimal("3300.00"), res.ssfEmployee());
        assertEquals(new BigDecimal("6000.00"), res.ssfEmployer());
        assertEquals(new BigDecimal("0.00"), res.monthlyTds());
        assertEquals(new BigDecimal("36700.00"), res.netSalary());
    }

    @Test
    void nonSsfEmployee_paysOnePercentSstOnFirstSlab() {
        // Basic 30,000 + Allowances 10,000 = 40,000/mo -> 480,000/yr -> 1% SST = 4,800/yr = 400/mo
        var res = calc.calculate(
                new BigDecimal("30000"),
                new BigDecimal("10000"),
                HrEmployee.MaritalStatus.SINGLE,
                false,
                30,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO
        );
        assertEquals(new BigDecimal("0.00"), res.ssfEmployee());
        assertEquals(new BigDecimal("400.00"), res.monthlyTds());
        assertEquals(new BigDecimal("39600.00"), res.netSalary());
    }

    @Test
    void marriedHigherEarner_computesProgressiveTaxSlabs() {
        // Annual taxable 800,000 married, SSF enrolled: 0 on 600k + 10% on 200k = 20,000/yr
        BigDecimal annualTax = calc.computeNepalAnnualTax(
                new BigDecimal("800000"), HrEmployee.MaritalStatus.MARRIED, true);
        assertEquals(new BigDecimal("20000.00"), annualTax);
    }
}
