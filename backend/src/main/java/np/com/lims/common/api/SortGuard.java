package np.com.lims.common.api;

import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.util.Set;

/**
 * Checks a client-supplied sort against what a list endpoint actually allows, and guarantees a
 * stable order.
 *
 * <p>Two problems, both of which have to be solved on the server.
 *
 * <p><b>An unknown property is a 500, not a 400.</b> These list endpoints use string {@code @Query}
 * JPQL rather than derived finders, so Spring Data splices the sort property straight into the HQL
 * with no metamodel check: a typo surfaces as a Hibernate {@code SemanticException} wrapped in
 * {@code InvalidDataAccessApiUsageException} and the handler turns it into a server error. A
 * caller asking for something that is not sortable has made a bad request, and should be told so.
 *
 * <p><b>A sort without a tiebreak is not an order.</b> Sorting by a non-unique column — status,
 * department, a date with no time — leaves rows that compare equal free to come back in any order
 * the database finds convenient, and that order can differ between two queries. Paging through
 * such a list can show the same row twice and skip another entirely. Appending {@code id} makes
 * every sort total. Doing it here rather than in each caller means it holds for consumers that do
 * not exist yet.
 */
public final class SortGuard {

    private SortGuard() {
    }

    /**
     * @param allowed property names the endpoint can sort by — entity paths, e.g. {@code
     *                "patient.fullName"}, since they are spliced into JPQL
     */
    public static Pageable apply(Pageable pageable, Set<String> allowed) {
        if (pageable == null) return null;
        Sort sort = pageable.getSort();
        if (sort.isUnsorted()) return pageable;

        boolean hasTiebreak = false;
        for (Sort.Order order : sort) {
            if ("id".equals(order.getProperty())) {
                hasTiebreak = true;
                continue;
            }
            if (!allowed.contains(order.getProperty())) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED,
                        "Cannot sort by '" + order.getProperty() + "'.");
            }
        }

        Sort stable = hasTiebreak ? sort : sort.and(Sort.by(Sort.Direction.DESC, "id"));
        return PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), stable);
    }
}
