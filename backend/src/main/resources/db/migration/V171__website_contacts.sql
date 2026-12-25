-- Dynamic website contact channels (top navbar strip, floating WhatsApp button, footer, and
-- "More" team contacts dropdown). Platform-level content — one set for the whole product, never
-- per clinic — edited by Super Admin under Platform > Leadership.

CREATE TABLE platform_contact_settings (
    id               BIGINT AUTO_INCREMENT PRIMARY KEY,
    whatsapp_display VARCHAR(40)  NOT NULL,
    whatsapp_digits  VARCHAR(24)  NOT NULL,
    phone_display    VARCHAR(40)  NOT NULL,
    phone_digits     VARCHAR(24)  NOT NULL,
    support_email    VARCHAR(160) NOT NULL,
    office_hours     VARCHAR(120) NULL,
    location_label   VARCHAR(120) NULL,
    version          BIGINT       NOT NULL DEFAULT 0,
    created_at       DATETIME(6)  NOT NULL,
    updated_at       DATETIME(6)  NOT NULL,
    created_by       VARCHAR(100),
    updated_by       VARCHAR(100)
) ENGINE=InnoDB;

CREATE TABLE platform_team_contact (
    id                BIGINT AUTO_INCREMENT PRIMARY KEY,
    name              VARCHAR(160) NOT NULL,
    display_phone     VARCHAR(40)  NOT NULL,
    digits            VARCHAR(24)  NOT NULL,
    leader_first_name VARCHAR(80)  NULL,
    badge_label       VARCHAR(40)  NULL,
    display_order     INT          NOT NULL DEFAULT 0,
    version           BIGINT       NOT NULL DEFAULT 0,
    created_at        DATETIME(6)  NOT NULL,
    updated_at        DATETIME(6)  NOT NULL,
    created_by        VARCHAR(100),
    updated_by        VARCHAR(100)
) ENGINE=InnoDB;

INSERT INTO platform_contact_settings (
    whatsapp_display, whatsapp_digits,
    phone_display, phone_digits,
    support_email, office_hours, location_label,
    created_at, updated_at, created_by, updated_by
) VALUES (
    '+977 974-7214634', '9779747214634',
    '+977 970-6127862', '9779706127862',
    'support@limssoftwarenepal.com',
    'Office: 9:00 AM – 6:00 PM NPT',
    'Kathmandu, Nepal',
    NOW(6), NOW(6), 'system', 'system'
);

INSERT INTO platform_team_contact (
    name, display_phone, digits, leader_first_name, badge_label, display_order,
    created_at, updated_at, created_by, updated_by
) VALUES
 ('Mr. Karan', '+977 970-6127862', '9779706127862', 'Karan', 'Direct', 1, NOW(6), NOW(6), 'system', 'system'),
 ('Ms. Namita', '+977 981-7253042', '9779817253042', 'Namita', 'Direct', 2, NOW(6), NOW(6), 'system', 'system'),
 ('Neural Software Solutions Nepal', '+977 974-7214634', '9779747214634', NULL, 'Company', 3, NOW(6), NOW(6), 'system', 'system');
