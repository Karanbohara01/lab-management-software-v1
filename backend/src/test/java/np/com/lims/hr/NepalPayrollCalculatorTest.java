package np.com.lims.hr;

import np.com.lims.hr.entity.HrEmployee;
import np.com.lims.hr.service.NepalPayrollCalculator;
import np.com.lims.hr.service.NepalPayrollCalculator.CalcInput;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

class NepalPayrollCalculatorTest {

    private final NepalPayrollCalculator calc = new NepalPayrollCalculator();

    @Test
    void singleEmployeeWithSsf_waivesFirstSlabSstAndComputes11And20Percent() {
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
        assertEquals(new BigDecimal("400.00"), res.sstTax());
        assertEquals(new BigDecimal("0.00"), res.incomeTaxTds());
        assertEquals(new BigDecimal("400.00"), res.monthlyTds());
        assertEquals(new BigDecimal("39600.00"), res.netSalary());
    }

    @Test
    void marriedHigherEarner_computesProgressiveTaxSlabs() {
        BigDecimal annualTax = calc.computeNepalAnnualTax(
                new BigDecimal("800000"), HrEmployee.MaritalStatus.MARRIED, true);
        assertEquals(new BigDecimal("20000.00"), annualTax);
    }

    @Test
    void ultraHighEarner_applies39PercentSlabAbove50Lakh() {
        // Single SSF enrolled, annual taxable = 6,000,000:
        // 0-5L: 0, 5L-7L (2L@10%): 20k, 7L-10L (3L@20%): 60k, 10L-20L (10L@30%): 300k,
        // 20L-50L (30L@36%): 1,080k, 50L-60L (10L@39%): 390k -> Total = 1,850,000
        BigDecimal annualTax = calc.computeNepalAnnualTax(
                new BigDecimal("6000000"), HrEmployee.MaritalStatus.SINGLE, true);
        assertEquals(new BigDecimal("1850000.00"), annualTax);
    }

    @Test
    void singleFemaleEmployee_receives10PercentNepalTaxRebate() {
        // Annual taxable 700,000 single SSF: base tax = 20,000 -> 10% female rebate = 2,000 -> net tax = 18,000
        var breakdown = calc.computeDetailedAnnualTax(
                new BigDecimal("700000"), HrEmployee.MaritalStatus.SINGLE, true, false, true);
        assertEquals(new BigDecimal("2000.00"), breakdown.femaleRebate());
        assertEquals(new BigDecimal("18000.00"), breakdown.totalTax());
    }

    @Test
    void consultantDoctor_appliesFlat15PercentTdsAndZeroSsf() {
        var res = calc.calculate(new CalcInput(
                new BigDecimal("100000"), BigDecimal.ZERO,
                HrEmployee.EmploymentType.CONSULTANT,
                HrEmployee.MaritalStatus.MARRIED, HrEmployee.Gender.MALE,
                true, false,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                false, new BigDecimal("15.00"),
                30, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, null
        ));
        assertEquals(new BigDecimal("0.00"), res.ssfEmployee());
        assertEquals(new BigDecimal("0.00"), res.ssfEmployer());
        assertEquals(new BigDecimal("0.00"), res.sstTax());
        assertEquals(new BigDecimal("15000.00"), res.incomeTaxTds());
        assertEquals(new BigDecimal("15000.00"), res.monthlyTds());
        assertEquals(new BigDecimal("85000.00"), res.netSalary());
    }

    @Test
    void oneTimeDashainFestivalBonus_doesNotAnnualizeBy12() {
        // Regular: Basic 40,000 + Allow 10,000 = 50,000/mo, SSF enrolled -> regular annual taxable = 547,200
        // (annual assessable (50k+8k)*12 = 696,000, SSF 31% = 148,800 -> taxable 547,200 -> 10% on 47,200 = 4,720/yr = 393.33/mo)
        var regular = calc.calculate(new CalcInput(
                new BigDecimal("40000"), new BigDecimal("10000"),
                HrEmployee.EmploymentType.FULL_TIME, HrEmployee.MaritalStatus.SINGLE, HrEmployee.Gender.MALE,
                true, false, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                false, new BigDecimal("15.00"),
                30, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, null
        ));
        var withDashain = calc.calculate(new CalcInput(
                new BigDecimal("40000"), new BigDecimal("10000"),
                HrEmployee.EmploymentType.FULL_TIME, HrEmployee.MaritalStatus.SINGLE, HrEmployee.Gender.MALE,
                true, false, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                false, new BigDecimal("15.00"),
                30, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, new BigDecimal("40000"),
                BigDecimal.ZERO, BigDecimal.ZERO, null
        ));
        // Marginal tax on one-time 40,000 bonus in 10% slab should be EXACTLY 4,000.00 (not 12x inflated!)
        BigDecimal extraTax = withDashain.monthlyTds().subtract(regular.monthlyTds());
        assertEquals(new BigDecimal("4000.00"), extraTax);
    }

    @Test
    void laborAct2074Overtime_uses208HourDivisorAt1Point5x() {
        // Basic 20,800 -> hourly rate = 100.00 -> 10 hrs OT @ 1.5x = 1,500.00
        var res = calc.calculate(new CalcInput(
                new BigDecimal("20800"), BigDecimal.ZERO,
                HrEmployee.EmploymentType.FULL_TIME, HrEmployee.MaritalStatus.SINGLE, HrEmployee.Gender.MALE,
                true, false, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                false, new BigDecimal("15.00"),
                30, BigDecimal.ZERO, new BigDecimal("10"),
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, null
        ));
        assertEquals(new BigDecimal("1500.00"), res.overtimePay());
    }

    @Test
    void pfAndInsuranceExemptions_reduceTaxAndKeepGlBalanced() {
        // Non-SSF with EPF (10%+10%), CIT 3,000/mo, Life Ins 40,000/yr, Med Ins 20,000/yr, Advance EMI 5,000
        var res = calc.calculate(new CalcInput(
                new BigDecimal("60000"), new BigDecimal("20000"),
                HrEmployee.EmploymentType.FULL_TIME, HrEmployee.MaritalStatus.SINGLE, HrEmployee.Gender.MALE,
                false, true, new BigDecimal("3000"),
                new BigDecimal("40000"), new BigDecimal("20000"), BigDecimal.ZERO,
                false, new BigDecimal("15.00"),
                30, BigDecimal.ZERO, BigDecimal.ZERO,
                new BigDecimal("2000"), BigDecimal.ZERO, BigDecimal.ZERO,
                new BigDecimal("5000"), new BigDecimal("500"), null
        ));
        assertEquals(new BigDecimal("6000.00"), res.pfEmployee());
        assertEquals(new BigDecimal("6000.00"), res.pfEmployer());
        assertEquals(new BigDecimal("3000.00"), res.citDeduction());
        assertEquals(new BigDecimal("5000.00"), res.advanceRecovery());
        // Verify exact GL double-entry invariant:
        // DR (gross + ssfEmpr + pfEmpr) == CR (net + ssfEmp + ssfEmpr + pfEmp + pfEmpr + cit + tds + adv + other)
        BigDecimal totalDebits = res.grossSalary().add(res.ssfEmployer()).add(res.pfEmployer());
        BigDecimal totalCredits = res.netSalary()
                .add(res.ssfEmployee()).add(res.ssfEmployer())
                .add(res.pfEmployee()).add(res.pfEmployer())
                .add(res.citDeduction()).add(res.monthlyTds())
                .add(res.advanceRecovery()).add(res.otherDeductions());
        assertEquals(totalDebits, totalCredits);
    }
}
