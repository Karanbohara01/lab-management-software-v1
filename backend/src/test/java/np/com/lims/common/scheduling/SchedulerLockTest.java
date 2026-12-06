package np.com.lims.common.scheduling;

import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Exercises the exclusion logic in {@link SchedulerLock} against an in-memory
 * {@link SchedulerLock.LockStore} that mirrors the SQL contract (free, expired or own → take and
 * extend; otherwise leave alone; release only if still owner). No Spring context, no database,
 * no Mockito — the latter does not run on the JDK this project is developed on.
 */
class SchedulerLockTest {

    /** Behaves like the scheduler_lock table, with a controllable "database clock". */
    static class InMemoryStore implements SchedulerLock.LockStore {
        record Row(Instant lockedUntil, String lockedBy) {
        }

        final Map<String, Row> rows = new ConcurrentHashMap<>();
        final List<String> log = new ArrayList<>();
        Instant now = Instant.parse("2026-01-01T00:00:00Z");

        @Override
        public boolean tryAcquire(String name, Duration ttl, String owner) {
            Row current = rows.get(name);
            // Same comparison as the SQL: locked_until < NOW(6), strictly.
            boolean free = current == null || current.lockedUntil().isBefore(now) || current.lockedBy().equals(owner);
            if (free) {
                rows.put(name, new Row(now.plus(ttl), owner));
            }
            log.add("acquire:" + name + ":" + owner + ":" + free);
            return rows.get(name).lockedBy().equals(owner);
        }

        @Override
        public void release(String name, String owner) {
            Row current = rows.get(name);
            if (current != null && current.lockedBy().equals(owner)) {
                rows.put(name, new Row(now, owner));
            }
            log.add("release:" + name + ":" + owner);
        }
    }

    @Test
    void runsTaskWhenLockIsFreeAndReleasesAfterwards() {
        InMemoryStore store = new InMemoryStore();
        SchedulerLock lock = new SchedulerLock(store, "node-a:1");
        AtomicInteger runs = new AtomicInteger();

        boolean ran = lock.runExclusive("backup", Duration.ofMinutes(10), runs::incrementAndGet);

        assertThat(ran).isTrue();
        assertThat(runs).hasValue(1);
        assertThat(store.log).containsExactly("acquire:backup:node-a:1:true", "release:backup:node-a:1");
        // Released: the row expires "now", so the very next schedule is not held back by the ttl.
        assertThat(store.rows.get("backup").lockedUntil()).isEqualTo(store.now);
    }

    @Test
    void skipsWhenAnotherNodeHoldsTheLock() {
        InMemoryStore store = new InMemoryStore();
        SchedulerLock nodeA = new SchedulerLock(store, "node-a:1");
        SchedulerLock nodeB = new SchedulerLock(store, "node-b:2");
        AtomicInteger runs = new AtomicInteger();

        // Node A crashes mid-run: it took the lock but never released.
        store.tryAcquire("ird-submit", Duration.ofMinutes(5), "node-a:1");

        assertThat(nodeB.runExclusive("ird-submit", Duration.ofMinutes(5), runs::incrementAndGet)).isFalse();
        assertThat(runs).hasValue(0);
        assertThat(store.rows.get("ird-submit").lockedBy()).isEqualTo("node-a:1");
        // The skipped node must not have "released" someone else's lock either.
        assertThat(store.log).doesNotContain("release:ird-submit:node-b:2");
        // The owner itself may re-take its own unreleased row (a lost release must not strand the job).
        assertThat(nodeA.runExclusive("ird-submit", Duration.ofMinutes(5), runs::incrementAndGet)).isTrue();
        assertThat(runs).hasValue(1);
    }

    @Test
    void takesOverOnceTheTtlHasExpired() {
        InMemoryStore store = new InMemoryStore();
        SchedulerLock nodeB = new SchedulerLock(store, "node-b:2");
        AtomicInteger runs = new AtomicInteger();
        store.tryAcquire("sms-sweep", Duration.ofMinutes(5), "node-a:1");

        store.now = store.now.plus(Duration.ofMinutes(5).plusSeconds(1)); // past locked_until

        assertThat(nodeB.runExclusive("sms-sweep", Duration.ofMinutes(5), runs::incrementAndGet)).isTrue();
        assertThat(runs).hasValue(1);
        assertThat(store.rows.get("sms-sweep").lockedBy()).isEqualTo("node-b:2");
    }

    @Test
    void releasesAndPropagatesWhenTheTaskThrows() {
        InMemoryStore store = new InMemoryStore();
        SchedulerLock lock = new SchedulerLock(store, "node-a:1");

        assertThatThrownBy(() -> lock.runExclusive("billing", Duration.ofMinutes(5), () -> {
            throw new IllegalStateException("boom");
        })).isInstanceOf(IllegalStateException.class).hasMessage("boom");

        assertThat(store.log).containsExactly("acquire:billing:node-a:1:true", "release:billing:node-a:1");
        // And the name is free again in-process: the next run is not refused as "still in progress".
        AtomicInteger runs = new AtomicInteger();
        assertThat(lock.runExclusive("billing", Duration.ofMinutes(5), runs::incrementAndGet)).isTrue();
        assertThat(runs).hasValue(1);
    }

    @Test
    void refusesToOverlapWithItselfOnTheSameNode() {
        InMemoryStore store = new InMemoryStore();
        SchedulerLock lock = new SchedulerLock(store, "node-a:1");
        AtomicInteger inner = new AtomicInteger();
        List<Boolean> innerResult = new ArrayList<>();

        // A manual "run now" arriving while the cron run holds the same name: the DB row would
        // re-grant to the same owner, so the in-process guard has to be what says no.
        boolean outer = lock.runExclusive("backup", Duration.ofMinutes(10),
                () -> innerResult.add(lock.runExclusive("backup", Duration.ofMinutes(10), inner::incrementAndGet)));

        assertThat(outer).isTrue();
        assertThat(innerResult).containsExactly(false);
        assertThat(inner).hasValue(0);
        // Only the outer run touched the store.
        assertThat(store.log).containsExactly("acquire:backup:node-a:1:true", "release:backup:node-a:1");
    }

    @Test
    void differentNamesDoNotBlockEachOther() {
        InMemoryStore store = new InMemoryStore();
        SchedulerLock lock = new SchedulerLock(store, "node-a:1");
        AtomicInteger runs = new AtomicInteger();

        boolean outer = lock.runExclusive("backup", Duration.ofMinutes(10),
                () -> lock.runExclusive("sms-sweep", Duration.ofMinutes(1), runs::incrementAndGet));

        assertThat(outer).isTrue();
        assertThat(runs).hasValue(1);
    }

    @Test
    void aFailedReleaseDoesNotMaskTheTaskOutcome() {
        InMemoryStore store = new InMemoryStore() {
            @Override
            public void release(String name, String owner) {
                throw new IllegalStateException("connection lost");
            }
        };
        SchedulerLock lock = new SchedulerLock(store, "node-a:1");
        AtomicInteger runs = new AtomicInteger();

        assertThat(lock.runExclusive("backup", Duration.ofMinutes(10), runs::incrementAndGet)).isTrue();
        assertThat(runs).hasValue(1);
    }

    @Test
    void rejectsUnusableArguments() {
        SchedulerLock lock = new SchedulerLock(new InMemoryStore(), "node-a:1");
        Runnable noop = () -> {
        };

        assertThatThrownBy(() -> lock.runExclusive(" ", Duration.ofMinutes(1), noop))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> lock.runExclusive("x".repeat(101), Duration.ofMinutes(1), noop))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> lock.runExclusive("backup", Duration.ZERO, noop))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> lock.runExclusive("backup", null, noop))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void workerNameIsHostAndPid() {
        assertThat(SchedulerLock.workerName()).contains(":" + ProcessHandle.current().pid());
    }
}
