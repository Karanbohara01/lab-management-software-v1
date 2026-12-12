package np.com.lims.catalog.entity;

/** Shape of a result value entered against a {@link TestParameter}. */
public enum ParameterDataType {
    NUMERIC,
    TEXT,
    CATEGORICAL,
    POSITIVE_NEGATIVE,
    REACTIVE_NONREACTIVE,
    /**
     * A narrative paragraph — a smear description, a microscopy finding, an impression.
     *
     * <p>Deliberately never range-compared, flagged or delta-checked: prose has no "normal" to
     * differ from, and comparing it to one marks every real finding abnormal. Entered in a
     * textarea, stored with its newlines, and printed as written under a section heading.
     */
    LONG_TEXT
}
