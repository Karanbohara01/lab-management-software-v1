# syntax=docker/dockerfile:1

# ---- build stage -----------------------------------------------------------
# The official Maven image ships a working `mvn`, deliberately used here instead of this
# project's own ./mvnw — the wrapper script self-downloads a full Maven distribution zip on
# first run (distributionType=only-script in .mvn/wrapper/maven-wrapper.properties, no
# vendored maven-wrapper.jar), and that download reliably corrupts inside a Docker build
# sandbox ("gzip: stdin has more than one entry" / "tar: Child returned status 2" — confirmed
# by actually building this image, not assumed).
FROM maven:3.9.9-eclipse-temurin-21 AS build
WORKDIR /app

# Cache Maven dependencies separately from source so a source-only change
# doesn't re-download the whole repository on every build.
COPY pom.xml ./
RUN mvn -q dependency:go-offline -B

COPY src src
# Not -o (offline): `go-offline` above doesn't reliably fetch every test-scope/plugin-resolved
# artifact `package` ends up needing (confirmed by actually building this image) — let this step
# fetch the handful it's still missing rather than failing outright.
RUN mvn -q -DskipTests package -B

# ---- runtime stage ----------------------------------------------------------
# A JRE, not a JDK — the built jar doesn't need a compiler at runtime.
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

# Run as a non-root user rather than the container default root.
RUN addgroup -S lims && adduser -S -G lims lims
COPY --from=build /app/target/*.jar app.jar
# The three directories docker-compose.prod.yml mounts named volumes on. They are created and
# chown'd HERE, in the image, because of how Docker initialises a named volume: a brand-new
# volume copies the ownership of the directory it is mounted over, but a mount point that does not
# exist in the image is created root-owned 755 — and this process runs as `lims`, so every backup
# and every photo upload would then fail with "Permission denied" while the container still looks
# healthy. (A volume that ALREADY exists keeps whatever ownership it has; see the compose file for
# the one-off chown of a pre-existing lims_backups.)
RUN mkdir -p /backups /uploads /imports \
    && chown lims:lims app.jar /backups /uploads /imports
USER lims

# Turns off Spring's mail health indicator (relaxed binding -> management.health.mail.enabled).
# Boot registers a JavaMailSender even when SMTP_HOST is blank, and the indicator then fails its
# connection test, so /api/actuator/health returned 503 on a healthy backend whenever mail was
# unconfigured — the HEALTHCHECK below would mark the container unhealthy forever. Baked in so a
# bare `docker run` behaves the same as compose (which sets it too, for images that predate this
# line). MAIL_ENABLED — whether mail is actually sent — is a separate switch, unaffected by this.
ENV MANAGEMENT_HEALTH_MAIL_ENABLED=false

EXPOSE 8080
# Every setting this app reads is already externalised as an environment variable with a
# dev-friendly default in application.yml (DB_URL, JWT_SECRET, IRD_*, ESEWA_*, KHALTI_*,
# BACKUP_*, etc. — see docs/ENVIRONMENT.md) — no separate Spring "prod" profile file exists or
# is needed; override what you need via the container's environment. Memory sizing is also left
# to the environment (JAVA_TOOL_OPTIONS in docker-compose.prod.yml) rather than baked in here, so
# the same image runs on a laptop and on the 2 GB VPS.
#
# Flyway runs its migrations on startup (see FlywayMigrationInitializer in the app) — no
# separate migration step is needed before starting the container.
#
# Health: /api/actuator/health (server.servlet.context-path is /api). The mail health indicator
# is disabled (ENV above) because it reported DOWN whenever MAIL_ENABLED=false — this
# deployment's normal state — and made the endpoint useless as a liveness signal. start-period
# covers Flyway: a cold boot with pending migrations has taken over a minute on the production
# host, and failures inside start-period don't count towards `retries`. Identical to the compose
# healthcheck so the image behaves the same run bare (`docker run`) or under compose.
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=5 \
    CMD wget -qO- http://localhost:8080/api/actuator/health || exit 1
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
