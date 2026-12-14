package np.com.lims.commission.entity;

public enum CommissionEntryType {
    EARNED,
    CLAWBACK,
    REFUND_ADJUSTMENT,
    MANUAL_BONUS,
    MANUAL_DEDUCTION,
    /**
     * Commission already owed when the lab started using this software. It is not earnings of the
     * current year, so it posts against opening-balance equity rather than commission expense.
     */
    OPENING_BALANCE
}
