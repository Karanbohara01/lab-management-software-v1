package np.com.lims.inventory.entity;

/** How much of a recipe line a verified result managed to consume. */
public enum ConsumptionStatus {
    /** The whole requested quantity came off usable stock. */
    FULL,
    /** Some came off; the rest had no usable stock behind it. */
    PARTIAL,
    /** Nothing usable was on the shelf, so no stock moved and no cost was posted. */
    UNAVAILABLE
}
