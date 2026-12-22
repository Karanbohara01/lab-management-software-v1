-- Platform-wide operational announcements & maintenance banners.
-- Global (not tenant-owned): managed solely by platform operators (PERM_PLATFORM_MANAGE) and
-- displayed inside AppShell to all clinics or filtered by OrganizationType (e.g. HOSPITAL only).

CREATE TABLE platform_announcement (
    id              BIGINT        AUTO_INCREMENT PRIMARY KEY,
    title           VARCHAR(160)  NOT NULL,
    message         VARCHAR(1000) NOT NULL,
    severity        VARCHAR(20)   NOT NULL DEFAULT 'INFO', -- INFO, WARNING, CRITICAL
    target_type     VARCHAR(32)   NULL,                    -- NULL = all clinics, or PATHOLOGY_LAB / POLYCLINIC / HOSPITAL / CUSTOM
    starts_at       DATETIME(6)   NULL,
    ends_at         DATETIME(6)   NULL,
    active          BOOLEAN       NOT NULL DEFAULT TRUE,
    version         BIGINT        NOT NULL DEFAULT 0,
    created_at      DATETIME(6)   NOT NULL,
    updated_at      DATETIME(6)   NOT NULL,
    created_by      VARCHAR(100)  NOT NULL DEFAULT 'system',
    updated_by      VARCHAR(100)  NOT NULL DEFAULT 'system',

    INDEX idx_platform_announcement_active (active, starts_at, ends_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
