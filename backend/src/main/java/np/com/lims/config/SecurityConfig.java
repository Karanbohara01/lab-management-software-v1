package np.com.lims.config;

import np.com.lims.security.JwtAuthenticationFilter;
import np.com.lims.security.RateLimitFilter;
import np.com.lims.security.RestAuthEntryPoints;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import np.com.lims.security.JwtProperties;

import java.util.List;

@Configuration
@EnableMethodSecurity
@EnableConfigurationProperties(JwtProperties.class)
public class SecurityConfig {

    private static final String[] PUBLIC_ENDPOINTS = {
            "/auth/login",
            "/auth/refresh",
            // Logout revokes the refresh token in its body. Public so a client whose access token
            // has already expired can still end its session; the refresh token's own signature is
            // the proof of possession. See AuthController.logout.
            "/auth/logout",
            "/auth/forgot-password",
            "/auth/reset-password",
            "/actuator/health",
            "/actuator/info",
            // The OpenAPI document and Swagger UI are permitted here but only EXIST in the local
            // profile: application-docker.yml / application-prod.yml set springdoc.*.enabled=false,
            // so in production these paths 404 rather than serve the API's full endpoint map.
            "/docs/**",
            "/v3/api-docs/**",
            "/swagger-ui/**",
            // Self-serve clinic signup — see PublicSignupController's class javadoc for why this
            // is a separate path rather than exempting one method under /platform/**.
            "/public/plans",
            "/public/signup",
            // The landing page's leadership profiles and contact numbers — read-only.
            "/public/leadership",
            "/public/contacts",
            // Histopathology / IHC / molecular QR on the printed case report — the person scanning
            // it is a referring doctor or patient with no LabOS login. Safe on the same basis as
            // the report link below: PublicPathologyCaseController looks up ONLY by an unguessable
            // per-report token minted at finalisation (never by the sequential case number), masks
            // the patient name, and returns nothing that is not already printed on the page the
            // scanner is holding. A draft has no token and so is unreachable.
            "/public/pathology-cases/**",
            // Patient-facing report verification link (SMS/WhatsApp) — no LabOS login exists for
            // the person opening it. See ReportController.verify's javadoc for why this is safe.
            "/reports/verify/**",
            // Patient self-service portal — same reasoning, token-authenticated instead of
            // username/password. See PatientPortalController's class javadoc.
            "/patient-portal/**",
            // B2B Partner / Client Hospital & Reference Lab Portal — token-authenticated per partner.
            "/partner-portal/**",
            // LIS Analyzer machine-to-cloud bridge endpoints — authenticated strictly by per-analyzer
            // X-Analyzer-Key header inside LisMachineController (auto-scoping tenant per API key).
            "/lis/**"
    };

    /**
     * Browser features the API never needs. This backend only ever serves JSON and file bytes to
     * the SPA (which the reverse proxy serves separately), so no API response should be allowed
     * to act as a top-level document that uses the camera, location, payment or device APIs — a
     * stored HTML upload rendered inline would otherwise inherit the origin's full feature set.
     */
    private static final String PERMISSIONS_POLICY =
            "camera=(), microphone=(), geolocation=(), payment=(), usb=(), display-capture=()";

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http,
                                           JwtAuthenticationFilter jwtFilter,
                                           RateLimitFilter rateLimitFilter,
                                           np.com.lims.common.web.ActiveBranchFilter activeBranchFilter,
                                           RestAuthEntryPoints authEntryPoints,
                                           DaoAuthenticationProvider authenticationProvider,
                                           CorsConfigurationSource corsConfigurationSource) throws Exception {
        http
                .csrf(csrf -> csrf.disable())
                .cors(cors -> cors.configurationSource(corsConfigurationSource))
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authenticationProvider(authenticationProvider)
                .exceptionHandling(eh -> eh
                        .authenticationEntryPoint(authEntryPoints)
                        .accessDeniedHandler(authEntryPoints))
                // Spring Security already sends nosniff and DENY by default; they are spelled out
                // so the policy is visible in one place and survives a future headers(...)
                // customisation that would otherwise silently drop the defaults.
                .headers(headers -> headers
                        // Browsers must honour our Content-Type: an uploaded "image" that is really
                        // HTML must not be sniffed into a page running in the API origin.
                        .contentTypeOptions(Customizer.withDefaults())
                        // Nothing this API returns is meant to be framed; the SPA previews files
                        // through same-origin blob: URLs, which this header does not affect.
                        .frameOptions(frame -> frame.deny())
                        // Full URL to same-origin requests, origin only cross-origin, nothing on a
                        // downgrade — a download URL carrying ?token= must never leak into a
                        // third-party Referer.
                        .referrerPolicy(referrer -> referrer
                                .policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
                        .permissionsPolicyHeader(permissions -> permissions.policy(PERMISSIONS_POLICY)))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers(PUBLIC_ENDPOINTS).permitAll()
                        .anyRequest().authenticated())
                .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class)
                // Ahead of the JWT filter so a throttled request costs no token parsing or user
                // load. See RateLimitFilter for the rules.
                .addFilterBefore(rateLimitFilter, JwtAuthenticationFilter.class)
                // After authentication: whether a selected branch is honoured depends on whether
                // the authenticated user is confined to a home branch.
                .addFilterAfter(activeBranchFilter, JwtAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(
            @org.springframework.beans.factory.annotation.Value("${lims.cors.allowed-origins}") String allowedOrigins) {
        CorsConfiguration config = new CorsConfiguration();
        // Patterns so dev ports (5173/5174/...) work without reconfiguration; lock this down per-env in prod.
        config.setAllowedOriginPatterns(List.of(allowedOrigins.split(",")));
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept", "Origin", "X-Analyzer-Key", "X-Partner-Pin",
                np.com.lims.common.web.ActiveBranch.HEADER));
        // Retry-After lets the SPA tell a rate-limited user how long to wait (RateLimitFilter).
        config.setExposedHeaders(List.of("Location", "Retry-After"));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }
}
