package np.com.lims.hr.service;

import np.com.lims.hr.entity.HrEmployee;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Enterprise Nepal Statutory Payroll & Income Tax Engine (IRD FY 2081/82–2083/84 & Labor Act 2074):
 * - SSF (11% employee + 20% employer on basic, waives 1% SST; 31% retirement deduction up to min(1/3 assessable, 500k))
 * - EPF/PF (10% employee + 10% employer for non-SSF organizations) & CIT (Citizen Investment Trust) up to min(1/3, 300k)
 * - Life Insurance (cap 40k/yr), Medical Insurance (cap 20k/yr), Remote Area (cap 50k/yr), Disabled 50% first-slab boost
 * - Progressive Slabs: 1% SST (5L Single / 6L Married), 10% (next 2L), 20% (next 3L), 30% (up to 20L),
 *   36% (20L–50L), and 39% (above 50L)
 * - Female 10% Tax Rebate (single female employment income per Schedule 1 Sec 1(11))
 * - Consultant flat TDS (default 15% per IRD service/consultancy rule, no SSF/PF)
 * - Accurate marginal tax for one-time earnings (Dashain/Festival bonus, Overtime) without x12 annualization shock
 * - Nepal Labor Act 2074 Section 28/31 Overtime divisor: 208 hours/month (48 hrs/week) x 1.5x
 */
@Component
public class NepalPayrollCalculator {

    private static final BigDecimal SSF_EMP_RATE = new BigDecimal("0.11");
    private static final BigDecimal SSF_EMPR_RATE = new BigDecimal("0.20");
    private static final BigDecimal PF_RATE = new BigDecimal("0.10");
    private static final BigDecimal OT_MULTIPLIER = new BigDecimal("1.5");
    private static final BigDecimal MONTHLY_HOURS = new BigDecimal("208");
    private static final BigDecimal TWELVE = BigDecimal.valueOf(12);
    private static final BigDecimal THREE = BigDecimal.valueOf(3);
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private static final BigDecimal SSF_RETIREMENT_CAP = new BigDecimal("500000");
    private static final BigDecimal NON_SSF_RETIREMENT_CAP = new BigDecimal("300000");
    private static final BigDecimal LIFE_INS_CAP = new BigDecimal("40000");
    private static final BigDecimal MED_INS_CAP = new BigDecimal("20000");
    private static final BigDecimal REMOTE_CAP = new BigDecimal("50000");
    private static final BigDecimal FEMALE_REBATE_RATE = new BigDecimal("0.10");

    public record CalcInput(
            BigDecimal monthlyBasic,
            BigDecimal monthlyAllowances,
            HrEmployee.EmploymentType employmentType,
            HrEmployee.MaritalStatus maritalStatus,
            HrEmployee.Gender gender,
            boolean ssfEnrolled,
            boolean pfEnrolled,
            BigDecimal citMonthly,
            BigDecimal lifeInsuranceAnnual,
            BigDecimal medicalInsuranceAnnual,
            BigDecimal remoteAreaAllowance,
            boolean disabledExemption,
            BigDecimal consultantTdsRate,
            int workingDays,
            BigDecimal absentDays,
            BigDecimal overtimeHours,
            BigDecimal nightShiftAllowance,
            BigDecimal bonus,
            BigDecimal festivalBonus,
            BigDecimal advanceRecovery,
            BigDecimal otherDeductions,
            BigDecimal manualTdsOverride
    ) {}

    public record AnnualTaxBreakdown(
            BigDecimal sst,
            BigDecimal incomeTax,
            BigDecimal femaleRebate,
            BigDecimal totalTax
    ) {}

    public record PayrollCalcResult(
            BigDecimal proratedBasic,
            BigDecimal proratedAllowances,
            BigDecimal overtimePay,
            BigDecimal nightShiftAllowance,
            BigDecimal bonus,
            BigDecimal festivalBonus,
            BigDecimal grossSalary,
            BigDecimal ssfEmployee,
            BigDecimal ssfEmployer,
            BigDecimal pfEmployee,
            BigDecimal pfEmployer,
            BigDecimal citDeduction,
            BigDecimal sstTax,
            BigDecimal incomeTaxTds,
            BigDecimal monthlyTds,
            BigDecimal femaleTaxRebate,
            BigDecimal annualTaxableIncome,
            BigDecimal advanceRecovery,
            BigDecimal otherDeductions,
            BigDecimal netSalary
    ) {}

    /** Backward-compatible 9-arg helper delegating to enterprise calculation. */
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
        return calculate(new CalcInput(
                monthlyBasic, monthlyAllowances,
                HrEmployee.EmploymentType.FULL_TIME,
                maritalStatus != null ? maritalStatus : HrEmployee.MaritalStatus.SINGLE,
                HrEmployee.Gender.MALE,
                ssfEnrolled, false,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                false, new BigDecimal("15.00"),
                workingDays, absentDays, overtimeHours,
                BigDecimal.ZERO, bonus, BigDecimal.ZERO,
                BigDecimal.ZERO, otherDeductions, null
        ));
    }

    public PayrollCalcResult calculate(CalcInput in) {
        BigDecimal basic = nonNeg(in.monthlyBasic());
        BigDecimal allow = nonNeg(in.monthlyAllowances());
        BigDecimal absent = nonNeg(in.absentDays());
        BigDecimal otHours = nonNeg(in.overtimeHours());
        BigDecimal nightAllow = nonNeg(in.nightShiftAllowance());
        BigDecimal bns = nonNeg(in.bonus());
        BigDecimal festBns = nonNeg(in.festivalBonus());
        BigDecimal advRec = nonNeg(in.advanceRecovery());
        BigDecimal otherDed = nonNeg(in.otherDeductions());

        int days = Math.max(1, in.workingDays());
        BigDecimal payableDays = BigDecimal.valueOf(days).subtract(absent).max(BigDecimal.ZERO);
        BigDecimal daysBd = BigDecimal.valueOf(days);

        // Multiply before divide to eliminate 1-paisa intermediate rounding artifacts (e.g. 30,000 * 14 / 30 = 14,000.00)
        BigDecimal proratedBasic = basic.multiply(payableDays).divide(daysBd, 2, RoundingMode.HALF_UP);
        BigDecimal proratedAllow = allow.multiply(payableDays).divide(daysBd, 2, RoundingMode.HALF_UP);
        BigDecimal otPay = basic.multiply(OT_MULTIPLIER)
                .multiply(otHours)
                .divide(MONTHLY_HOURS, 2, RoundingMode.HALF_UP);

        BigDecimal regularMonthlyGross = proratedBasic.add(proratedAllow).add(nightAllow).setScale(2, RoundingMode.HALF_UP);
        BigDecimal oneTimeEarnings = otPay.add(bns).add(festBns).setScale(2, RoundingMode.HALF_UP);
        BigDecimal gross = regularMonthlyGross.add(oneTimeEarnings).setScale(2, RoundingMode.HALF_UP);

        boolean isConsultant = in.employmentType() == HrEmployee.EmploymentType.CONSULTANT;

        BigDecimal ssfEmp = (!isConsultant && in.ssfEnrolled())
                ? proratedBasic.multiply(SSF_EMP_RATE).setScale(2, RoundingMode.HALF_UP)
                : zero();
        BigDecimal ssfEmpr = (!isConsultant && in.ssfEnrolled())
                ? proratedBasic.multiply(SSF_EMPR_RATE).setScale(2, RoundingMode.HALF_UP)
                : zero();
        BigDecimal pfEmp = (!isConsultant && !in.ssfEnrolled() && in.pfEnrolled())
                ? proratedBasic.multiply(PF_RATE).setScale(2, RoundingMode.HALF_UP)
                : zero();
        BigDecimal pfEmpr = (!isConsultant && !in.ssfEnrolled() && in.pfEnrolled())
                ? proratedBasic.multiply(PF_RATE).setScale(2, RoundingMode.HALF_UP)
                : zero();
        BigDecimal cit = !isConsultant
                ? nonNeg(in.citMonthly()).min(proratedBasic).setScale(2, RoundingMode.HALF_UP)
                : zero();

        BigDecimal sstTax;
        BigDecimal incomeTaxTds;
        BigDecimal monthlyTds;
        BigDecimal femaleRebate = zero();
        BigDecimal annualTaxable = zero();

        if (in.manualTdsOverride() != null && in.manualTdsOverride().signum() >= 0) {
            sstTax = zero();
            incomeTaxTds = in.manualTdsOverride().setScale(2, RoundingMode.HALF_UP);
            monthlyTds = incomeTaxTds;
        } else if (isConsultant) {
            BigDecimal rate = (in.consultantTdsRate() != null && in.consultantTdsRate().signum() > 0)
                    ? in.consultantTdsRate()
                    : new BigDecimal("15.00");
            sstTax = zero();
            incomeTaxTds = gross.multiply(rate).divide(HUNDRED, 2, RoundingMode.HALF_UP);
            monthlyTds = incomeTaxTds;
            annualTaxable = gross.multiply(TWELVE).setScale(2, RoundingMode.HALF_UP);
        } else {
            BigDecimal annualRegAssessable = regularMonthlyGross.add(ssfEmpr).add(pfEmpr).multiply(TWELVE);
            BigDecimal annualTotalAssessable = annualRegAssessable.add(oneTimeEarnings);

            BigDecimal annualRetContrib = ssfEmp.add(ssfEmpr).add(pfEmp).add(pfEmpr).add(cit).multiply(TWELVE);
            BigDecimal retAbsoluteCap = in.ssfEnrolled() ? SSF_RETIREMENT_CAP : NON_SSF_RETIREMENT_CAP;

            BigDecimal regRetDeduction = annualRetContrib.min(annualRegAssessable.divide(THREE, 2, RoundingMode.HALF_UP)).min(retAbsoluteCap);
            BigDecimal totRetDeduction = annualRetContrib.min(annualTotalAssessable.divide(THREE, 2, RoundingMode.HALF_UP)).min(retAbsoluteCap);

            BigDecimal otherExemptions = nonNeg(in.lifeInsuranceAnnual()).min(LIFE_INS_CAP)
                    .add(nonNeg(in.medicalInsuranceAnnual()).min(MED_INS_CAP))
                    .add(nonNeg(in.remoteAreaAllowance()).min(REMOTE_CAP));

            BigDecimal annualTaxableReg = annualRegAssessable.subtract(regRetDeduction).subtract(otherExemptions)
                    .max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
            BigDecimal annualTaxableTot = annualTotalAssessable.subtract(totRetDeduction).subtract(otherExemptions)
                    .max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
            annualTaxable = annualTaxableTot;

            boolean eligibleFemaleRebate = in.gender() == HrEmployee.Gender.FEMALE
                    && in.maritalStatus() == HrEmployee.MaritalStatus.SINGLE;

            AnnualTaxBreakdown regTax = computeDetailedAnnualTax(
                    annualTaxableReg, in.maritalStatus(), in.ssfEnrolled(), in.disabledExemption(), eligibleFemaleRebate);
            AnnualTaxBreakdown totTax = computeDetailedAnnualTax(
                    annualTaxableTot, in.maritalStatus(), in.ssfEnrolled(), in.disabledExemption(), eligibleFemaleRebate);

            BigDecimal deltaSst = totTax.sst().subtract(regTax.sst()).max(BigDecimal.ZERO);
            BigDecimal deltaIncomeTax = totTax.incomeTax().subtract(regTax.incomeTax()).max(BigDecimal.ZERO);
            BigDecimal deltaRebate = totTax.femaleRebate().subtract(regTax.femaleRebate()).max(BigDecimal.ZERO);

            sstTax = regTax.sst().divide(TWELVE, 2, RoundingMode.HALF_UP).add(deltaSst).setScale(2, RoundingMode.HALF_UP);
            incomeTaxTds = regTax.incomeTax().divide(TWELVE, 2, RoundingMode.HALF_UP).add(deltaIncomeTax).setScale(2, RoundingMode.HALF_UP);
            femaleRebate = regTax.femaleRebate().divide(TWELVE, 2, RoundingMode.HALF_UP).add(deltaRebate).setScale(2, RoundingMode.HALF_UP);
            monthlyTds = sstTax.add(incomeTaxTds).setScale(2, RoundingMode.HALF_UP);
        }

        // Guard disposable pay so GL debits == GL credits to the exact paisa
        BigDecimal disposable = gross.subtract(ssfEmp).subtract(pfEmp).subtract(cit).subtract(monthlyTds)
                .max(BigDecimal.ZERO);
        BigDecimal effectiveAdv = advRec.min(disposable).setScale(2, RoundingMode.HALF_UP);
        BigDecimal effectiveOther = otherDed.min(disposable.subtract(effectiveAdv)).setScale(2, RoundingMode.HALF_UP);
        BigDecimal net = disposable.subtract(effectiveAdv).subtract(effectiveOther)
                .max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);

        return new PayrollCalcResult(
                proratedBasic, proratedAllow, otPay, nightAllow, bns, festBns, gross,
                ssfEmp, ssfEmpr, pfEmp, pfEmpr, cit,
                sstTax, incomeTaxTds, monthlyTds, femaleRebate, annualTaxable,
                effectiveAdv, effectiveOther, net
        );
    }

    /** Backward-compatible 3-arg Nepal annual tax calculator. */
    public BigDecimal computeNepalAnnualTax(BigDecimal annualTaxable, HrEmployee.MaritalStatus status, boolean ssfEnrolled) {
        return computeDetailedAnnualTax(annualTaxable, status, ssfEnrolled, false, false).totalTax();
    }

    public AnnualTaxBreakdown computeDetailedAnnualTax(
            BigDecimal annualTaxable,
            HrEmployee.MaritalStatus status,
            boolean ssfEnrolled,
            boolean disabledExemption,
            boolean femaleRebateEligible) {
        if (annualTaxable == null || annualTaxable.signum() <= 0) {
            return new AnnualTaxBreakdown(zero(), zero(), zero(), zero());
        }
        boolean married = status == HrEmployee.MaritalStatus.MARRIED;
        BigDecimal baseSlab1 = married ? new BigDecimal("600000") : new BigDecimal("500000");
        BigDecimal slab1 = disabledExemption
                ? baseSlab1.multiply(new BigDecimal("1.50"))
                : baseSlab1;
        BigDecimal slab2 = new BigDecimal("200000");
        BigDecimal slab3 = new BigDecimal("300000");
        // Total through slab 4 is 20L (2,000,000)
        BigDecimal slab4 = new BigDecimal("2000000").subtract(slab1).subtract(slab2).subtract(slab3)
                .max(BigDecimal.ZERO);
        // Slab 5: 20L to 50L (3,000,000) @ 36%
        BigDecimal slab5 = new BigDecimal("3000000");

        BigDecimal remaining = annualTaxable;
        BigDecimal sst = BigDecimal.ZERO;
        BigDecimal incTax = BigDecimal.ZERO;

        // Slab 1: 1% SST (exempt if SSF enrolled)
        BigDecimal s1 = remaining.min(slab1);
        if (!ssfEnrolled) {
            sst = sst.add(s1.multiply(new BigDecimal("0.01")));
        }
        remaining = remaining.subtract(s1);

        // Slab 2: 10%
        if (remaining.signum() > 0) {
            BigDecimal s2 = remaining.min(slab2);
            incTax = incTax.add(s2.multiply(new BigDecimal("0.10")));
            remaining = remaining.subtract(s2);
        }

        // Slab 3: 20%
        if (remaining.signum() > 0) {
            BigDecimal s3 = remaining.min(slab3);
            incTax = incTax.add(s3.multiply(new BigDecimal("0.20")));
            remaining = remaining.subtract(s3);
        }

        // Slab 4: 30% (up to 20L)
        if (remaining.signum() > 0 && slab4.signum() > 0) {
            BigDecimal s4 = remaining.min(slab4);
            incTax = incTax.add(s4.multiply(new BigDecimal("0.30")));
            remaining = remaining.subtract(s4);
        }

        // Slab 5: 36% (20L to 50L)
        if (remaining.signum() > 0) {
            BigDecimal s5 = remaining.min(slab5);
            incTax = incTax.add(s5.multiply(new BigDecimal("0.36")));
            remaining = remaining.subtract(s5);
        }

        // Slab 6: 39% (above 50L)
        if (remaining.signum() > 0) {
            incTax = incTax.add(remaining.multiply(new BigDecimal("0.39")));
        }

        BigDecimal rebate = BigDecimal.ZERO;
        if (femaleRebateEligible) {
            BigDecimal sstRebate = sst.multiply(FEMALE_REBATE_RATE);
            BigDecimal incRebate = incTax.multiply(FEMALE_REBATE_RATE);
            rebate = sstRebate.add(incRebate);
            sst = sst.subtract(sstRebate);
            incTax = incTax.subtract(incRebate);
        }

        BigDecimal finalSst = sst.setScale(2, RoundingMode.HALF_UP);
        BigDecimal finalInc = incTax.setScale(2, RoundingMode.HALF_UP);
        BigDecimal finalReb = rebate.setScale(2, RoundingMode.HALF_UP);
        return new AnnualTaxBreakdown(finalSst, finalInc, finalReb, finalSst.add(finalInc));
    }

    private static BigDecimal nonNeg(BigDecimal v) {
        return v != null && v.signum() > 0 ? v : BigDecimal.ZERO;
    }

    private static BigDecimal zero() {
        return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
    }
}
