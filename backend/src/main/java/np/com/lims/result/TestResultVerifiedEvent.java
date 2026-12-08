package np.com.lims.result;

/** Published when a clinical lab test result is verified (manually or auto-verified), triggering optional BOM reagent deduction. */
public record TestResultVerifiedEvent(
        Long resultId,
        Long testId,
        String testCode,
        String testName,
        String accessionNumber,
        String departmentName,
        String verifiedBy
) {}
