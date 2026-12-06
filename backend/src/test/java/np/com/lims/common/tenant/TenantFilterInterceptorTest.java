package np.com.lims.common.tenant;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Pins the path discipline of {@link TenantFilterInterceptor}: the tenant-filter bypass and the
 * suspension carve-outs are real mount points matched by prefix, never keywords matched anywhere
 * in the URL. A substring test here once left {@code /patients/by-platform-id} with no tenant
 * filter at all. Pure functions, so no Spring context, no servlet request, no Mockito.
 */
class TenantFilterInterceptorTest {

    @Test
    void platformMountPointAndItsSubtreeSkipTenantScoping() {
        assertThat(TenantFilterInterceptor.isPlatformPath("/platform")).isTrue();
        assertThat(TenantFilterInterceptor.isPlatformPath("/platform/organizations")).isTrue();
        assertThat(TenantFilterInterceptor.isPlatformPath("/platform/organizations/7/suspend")).isTrue();
    }

    @Test
    void tenantPathsThatMerelyMentionPlatformStayScoped() {
        assertThat(TenantFilterInterceptor.isPlatformPath("/patients/by-platform-id")).isFalse();
        assertThat(TenantFilterInterceptor.isPlatformPath("/reports/1/platform")).isFalse();
        assertThat(TenantFilterInterceptor.isPlatformPath("/platformx")).isFalse();
        assertThat(TenantFilterInterceptor.isPlatformPath("/platform-settings")).isFalse();
        assertThat(TenantFilterInterceptor.isPlatformPath("/")).isFalse();
        assertThat(TenantFilterInterceptor.isPlatformPath("")).isFalse();
    }

    @Test
    void authAndOwnSubscriptionBillingAreExemptFromSuspension() {
        assertThat(TenantFilterInterceptor.isSuspensionExempt("/auth")).isTrue();
        assertThat(TenantFilterInterceptor.isSuspensionExempt("/auth/login")).isTrue();
        assertThat(TenantFilterInterceptor.isSuspensionExempt("/auth/refresh")).isTrue();
        assertThat(TenantFilterInterceptor.isSuspensionExempt("/billing/subscription")).isTrue();
        assertThat(TenantFilterInterceptor.isSuspensionExempt("/billing/subscription/pay")).isTrue();
    }

    @Test
    void everythingElseIsBlockedWhileSuspended() {
        assertThat(TenantFilterInterceptor.isSuspensionExempt("/authors")).isFalse();
        assertThat(TenantFilterInterceptor.isSuspensionExempt("/billing")).isFalse();
        assertThat(TenantFilterInterceptor.isSuspensionExempt("/billing/invoices")).isFalse();
        assertThat(TenantFilterInterceptor.isSuspensionExempt("/billing/subscriptions")).isFalse();
        assertThat(TenantFilterInterceptor.isSuspensionExempt("/patients/auth/login")).isFalse();
        assertThat(TenantFilterInterceptor.isSuspensionExempt("/")).isFalse();
    }
}
