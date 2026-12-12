package np.com.lims.common.api;

import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SortGuardTest {

    private static final Set<String> ALLOWED = Set.of("generatedAt", "status", "patient.fullName");

    @Test
    void leavesAnUnsortedRequestAlone() {
        Pageable page = PageRequest.of(0, 20);

        assertThat(SortGuard.apply(page, ALLOWED)).isEqualTo(page);
    }

    @Test
    void addsATiebreakSoPagingCannotRepeatOrSkipRows() {
        // Sorting by a non-unique column leaves equal rows free to come back in any order, and
        // that order can differ between two queries — page 2 then shows a row page 1 already
        // showed, and misses another entirely.
        Pageable guarded = SortGuard.apply(PageRequest.of(0, 20, Sort.by("status")), ALLOWED);

        assertThat(guarded.getSort()).containsExactly(
                Sort.Order.asc("status"), Sort.Order.desc("id"));
    }

    @Test
    void keepsPageAndSizeWhileAddingTheTiebreak() {
        Pageable guarded = SortGuard.apply(PageRequest.of(3, 50, Sort.by("generatedAt")), ALLOWED);

        assertThat(guarded.getPageNumber()).isEqualTo(3);
        assertThat(guarded.getPageSize()).isEqualTo(50);
    }

    @Test
    void doesNotAddASecondTiebreakWhenTheCallerAlreadySortsById() {
        Pageable guarded = SortGuard.apply(
                PageRequest.of(0, 20, Sort.by(Sort.Direction.ASC, "id")), ALLOWED);

        assertThat(guarded.getSort()).containsExactly(Sort.Order.asc("id"));
    }

    @Test
    void acceptsANestedPropertyPath() {
        Pageable guarded = SortGuard.apply(
                PageRequest.of(0, 20, Sort.by("patient.fullName")), ALLOWED);

        assertThat(guarded.getSort()).first().isEqualTo(Sort.Order.asc("patient.fullName"));
    }

    @Test
    void rejectsAPropertyTheEndpointDoesNotOffer() {
        // These endpoints use string @Query JPQL, so Spring Data splices the property straight
        // into the HQL with no metamodel check: left alone, a typo is a Hibernate
        // SemanticException and a 500. A caller asking for something unsortable made a bad
        // request and should be told so.
        assertThatThrownBy(() -> SortGuard.apply(PageRequest.of(0, 20, Sort.by("salary")), ALLOWED))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("salary")
                .extracting(e -> ((ApiException) e).errorCode())
                .isEqualTo(ErrorCode.VALIDATION_FAILED);
    }

    @Test
    void rejectsAnInjectionAttemptRatherThanSplicingIt() {
        assertThatThrownBy(() ->
                SortGuard.apply(PageRequest.of(0, 20, Sort.by("status) OR (1=1")), ALLOWED))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void checksEveryOrderInAMultiPropertySort() {
        assertThatThrownBy(() ->
                SortGuard.apply(PageRequest.of(0, 20, Sort.by("status", "salary")), ALLOWED))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("salary");
    }
}
