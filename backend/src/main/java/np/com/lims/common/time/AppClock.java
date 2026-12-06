package np.com.lims.common.time;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Objects;

/**
 * The one place that knows what "today" means for this deployment.
 *
 * <p>Why: Nepal is UTC+05:45 and the backend runs in a container whose JVM default zone is UTC.
 * Every {@code LocalDate.now()} / {@code LocalDateTime.now()} in the code therefore rolled the
 * clinic's day over at 05:45 in the morning local time — a sample collected at 02:00 Kathmandu on
 * the 15th was filed, numbered and reported under the 14th, the "today" revenue tile dropped the
 * first six hours of each day, and daily jobs that computed "yesterday" in UTC worked on the
 * wrong Nepali date. Fixing the JVM default zone with {@code -Duser.timezone} would also change
 * how Hibernate maps {@code Instant}/{@code DATETIME} columns ({@code hibernate.jdbc.time_zone}
 * is pinned to UTC deliberately), so the zone is applied here, explicitly, and nowhere else.
 *
 * <p>Use {@link #today()} / {@link #now()} wherever business code needs the clinic's calendar
 * date or wall-clock time; keep storing instants ({@link #instant()}) for timestamps. The zone
 * comes from {@code lims.app.time-zone} (default {@code Asia/Kathmandu}) so a deployment outside
 * Nepal is a config change, not a code change — the same property drives the
 * {@code @Scheduled(zone = ...)} attribute on the cron jobs so "02:00 nightly" is 02:00 local.
 *
 * <p>Built on a {@link Clock} so tests can pin time with {@link #AppClock(Clock)} and
 * {@link Clock#fixed} instead of sleeping or mocking.
 */
@Component
public class AppClock {

    public static final String DEFAULT_ZONE_ID = "Asia/Kathmandu";

    private final Clock clock;

    @Autowired
    public AppClock(@Value("${lims.app.time-zone:" + DEFAULT_ZONE_ID + "}") String zoneId) {
        this(Clock.system(ZoneId.of(zoneId == null || zoneId.isBlank() ? DEFAULT_ZONE_ID : zoneId.trim())));
    }

    /** For tests and for code that already has a {@link Clock}; the clock's zone becomes {@link #zone()}. */
    public AppClock(Clock clock) {
        this.clock = Objects.requireNonNull(clock, "clock");
    }

    /** The deployment's business time zone — {@code Asia/Kathmandu} unless configured otherwise. */
    public ZoneId zone() {
        return clock.getZone();
    }

    /** The clinic's calendar date right now, in {@link #zone()}. */
    public LocalDate today() {
        return LocalDate.now(clock);
    }

    /** The clinic's wall-clock date-time right now, in {@link #zone()}. */
    public LocalDateTime now() {
        return LocalDateTime.now(clock);
    }

    /** The current instant — zone-independent; what timestamps should be stored as. */
    public Instant instant() {
        return clock.instant();
    }

    /** The underlying clock, for APIs that take one (e.g. {@code LocalDate.now(Clock)} in a helper). */
    public Clock clock() {
        return clock;
    }
}
