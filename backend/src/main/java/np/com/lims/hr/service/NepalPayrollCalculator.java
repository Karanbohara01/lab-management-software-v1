package np.com.lims.hr.service;

import np.com.lims.hr.entity.HrEmployee;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Nepal statutory payroll calculator:
 * - SSF (Social Security Fund): 11% employee + 20% employer on basic salary (when enrolled)
 * - Nepal Income Tax (IRD FY 2081/82-2083/84 progressive slabs, Single 5L / Married 6L)
 *   - 1% SST on first slab waived when enrolled in SSF
 * - Attendance pro-ration for unexcused absences and 1.5x overtime calculation
 */
@Component
public class NepalPayrollCalculator {

    private static final BigDecimal SSF_EMP_RATE = new BigDecimal("0.11");
    private static final BigDecimal SSF_EMPR_RATE = new BigDecimal("0.20");
    private static final BigDecimal OT_MULTIPLIER = new BigDecimal("1.5");
    private static final BigDecimal MONTHLY_HOURS = new BigDecimal("240");
    private static final BigDecimal TWELVE = BigDecimal.valueOf(12);

    public record PayrollCalcResult(
            BigDecimal proratedBasic,
            BigDecimal proratedAllowances,
            BigDecimal overtimePay,
            BigDecimal grossSalary,
            BigDecimal ssfEmployee,
            BigDecimal ssfEmployer,
            BigDecimal monthlyTds,
            BigDecimal netSalary
    ) {}

    public PayrollCalcResult calculate(
            BigDecimal monthlyBasic,
            BigDecimal monthlyAllowances,
            HrEmployee.MaritalStatus maritalStatus,
            boolean ssfEnrolled,
            int workingDays,
            BigDecimal absentDays,
            BigDecimal overtimeHours,
            BigDecimal bonus,
            BigDecimal otherDeductions) {

        BigDecimal basic = nonNeg(monthlyBasic);
        BigDecimal allow = nonNeg(monthlyAllowances);
        BigDecimal absent = nonNeg(absentDays);
        BigDecimal otHours = nonNeg(overtimeHours);
        BigDecimal bns = nonNeg(bonus);
        BigDecimal otherDed = nonNeg(otherDeductions);

        int days = Math.max(1, workingDays);
        BigDecimal payableRatio = BigDecimal.valueOf(days).subtract(absent)
                .max(BigDecimal.ZERO)
                .divide(BigDecimal.valueOf(days), 6, RoundingMode.HALF_UP);

        BigDecimal proratedBasic = basic.multiply(payableRatio).setScale(2, RoundingMode.HALF_UP);
        BigDecimal proratedAllow = allow.multiply(payableRatio).setScale(2, RoundingMode.HALF_UP);
        BigDecimal otPay = basic.divide(MONTHLY_HOURS, 6, RoundingMode.HALF_UP)
                .multiply(OT_MULTIPLIER)
                .multiply(otHours)
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal gross = proratedBasic.add(proratedAllow).add(otPay).add(bns).setScale(2, RoundingMode.HALF_UP);

        BigDecimal ssfEmp = ssfEnrolled
                ? proratedBasic.multiply(SSF_EMP_RATE).setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal ssfEmpr = ssfEnrolled
                ? proratedBasic.multiply(SSF_EMPR_RATE).setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

        // Annualized taxable income (gross minus employee SSF, capped at NPR 500,000/yr exemption)
        BigDecimal annualSsfDeduction = ssfEmp.multiply(TWELVE).min(new BigDecimal("500000"));
        BigDecimal annualTaxable = gross.multiply(TWELVE).subtract(annualSsfDeduction).max(BigDecimal.ZERO);
        BigDecimal annualTax = computeNepalAnnualTax(annualTaxable, maritalStatus, ssfEnrolled);
        BigDecimal monthlyTds = annualTax.divide(TWELVE, 2, RoundingMode.HALF_UP);

        BigDecimal net = gross.subtract(ssfEmp).subtract(monthlyTds).subtract(otherDed)
                .max(BigDecimal.ZERO)
                .setScale(2, RoundingMode.HALF_UP);

        return new PayrollCalcResult(proratedBasic, proratedAllow, otPay, gross, ssfEmp, ssfEmpr, monthlyTds, net);
    }

    public BigDecimal computeNepalAnnualTax(BigDecimal annualTaxable, HrEmployee.MaritalStatus status, boolean ssfEnrolled) {
        if (annualTaxable == null || annualTaxable.signum() <= 0) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        boolean married = status == HrEmployee.MaritalStatus.MARRIED;
        BigDecimal slab1 = married ? new BigDecimal("600000") : new BigDecimal("500000");
        BigDecimal slab2 = new BigDecimal("200000");
        BigDecimal slab3 = new BigDecimal("300000");
        BigDecimal slab4 = married ? new BigDecimal("900000") : new BigDecimal("1000000");

        BigDecimal remaining = annualTaxable;
        BigDecimal tax = BigDecimal.ZERO;

        // Slab 1: 1% SST (exempt if SSF enrolled)
        BigDecimal s1 = remaining.min(slab1);
        if (!ssfEnrolled) {
            tax = tax.add(s1.multiply(new BigDecimal("0.01")));
        }
        remaining = remaining.subtract(s1);
        if (remaining.signum() <= 0) return tax.setScale(2, RoundingMode.HALF_UP);

        // Slab 2: 10%
        BigDecimal s2 = remaining.min(slab2);
        tax = tax.add(s2.multiply(new BigDecimal("0.10")));
        remaining = remaining.subtract(s2);
        if (remaining.signum() <= 0) return tax.setScale(2, RoundingMode.HALF_UP);

        // Slab 3: 20%
        BigDecimal s3 = remaining.min(slab3);
        tax = tax.add(s3.multiply(new BigDecimal("0.20")));
        remaining = remaining.subtract(s3);
        if (remaining.signum() <= 0) return tax.setScale(2, RoundingMode.HALF_UP);

        // Slab 4: 30%
        BigDecimal s4 = remaining.min(slab4);
        tax = tax.add(s4.multiply(new BigDecimal("0.30")));
        remaining = remaining.subtract(s4);
        if (remaining.signum() <= 0) return tax.setScale(2, RoundingMode.HALF_UP);

        // Slab 5: 36% above 20L
        tax = tax.add(remaining.multiply(new BigDecimal("0.36")));
        return tax.setScale(2, RoundingMode.HALF_UP);
    }

    private static BigDecimal nonNeg(BigDecimal v) {
        return v != null && v.signum() > 0 ? v : BigDecimal.ZERO;
    }
}
