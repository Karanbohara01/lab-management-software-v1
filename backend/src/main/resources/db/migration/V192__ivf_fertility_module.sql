-- V192: Dedicated IVF & Fertility Center Module
-- Couples, Ovarian Stimulation & Folliculometry, Embryology Lab (OPU -> Day 5/6),
-- WHO 6th Ed. Andrology & Sperm Prep, LN2 Cryopreservation Tank Inventory, and Dual Consents.

INSERT IGNORE INTO permission (name, description) VALUES
('IVF_READ', 'View IVF couple case files, cycles, stimulation charts, embryology, andrology, and cryo tank'),
('IVF_WRITE', 'Register IVF couples, create cycles, and manage cryo storage inventory'),
('IVF_CLINICAL', 'Record stimulation days, OPU/embryology grading, andrology prep, and dual-partner consents'),
('IVF_BILLING', 'Manage IVF cycle package fees and cryo annual storage renewals');

-- Grant IVF permissions to administrative & clinical roles (enforced per-tenant by organization_module)
INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM role r
JOIN permission p ON p.name IN ('IVF_READ', 'IVF_WRITE', 'IVF_CLINICAL', 'IVF_BILLING')
WHERE r.name IN ('SUPER_ADMIN', 'HOSPITAL_ADMINISTRATOR', 'PATHOLOGY_ADMIN', 'LAB_ADMINISTRATOR');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM role r
JOIN permission p ON p.name IN ('IVF_READ', 'IVF_WRITE', 'IVF_CLINICAL')
WHERE r.name IN ('DOCTOR', 'NURSE', 'WARD_INCHARGE');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM role r
JOIN permission p ON p.name IN ('IVF_READ', 'IVF_WRITE', 'IVF_BILLING')
WHERE r.name = 'RECEPTIONIST';

-- Enable IVF module automatically for existing HOSPITAL organizations
INSERT IGNORE INTO organization_module (organization_id, module, enabled, version, created_at, updated_at, created_by, updated_by)
SELECT id, 'IVF', 1, 0, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), 'system', 'system'
FROM organization
WHERE organization_type = 'HOSPITAL';

-- 1. Couple Case File (Female + Male partner linked)
CREATE TABLE IF NOT EXISTS ivf_couple (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    couple_code VARCHAR(40) NOT NULL,
    female_patient_id BIGINT NULL,
    female_name VARCHAR(160) NOT NULL,
    female_mrn VARCHAR(60) NULL,
    female_age INT NULL,
    female_phone VARCHAR(40) NULL,
    female_amh DECIMAL(6,2) NULL,
    female_afc INT NULL,
    male_patient_id BIGINT NULL,
    male_name VARCHAR(160) NULL,
    male_mrn VARCHAR(60) NULL,
    male_age INT NULL,
    male_phone VARCHAR(40) NULL,
    infertility_type VARCHAR(30) NOT NULL DEFAULT 'PRIMARY',
    duration_years DECIMAL(4,1) NULL,
    primary_factor VARCHAR(40) NOT NULL DEFAULT 'UNEXPLAINED',
    assigned_specialist VARCHAR(160) NULL,
    referring_doctor VARCHAR(160) NULL,
    female_consent_sig MEDIUMTEXT NULL,
    male_consent_sig MEDIUMTEXT NULL,
    witness_name VARCHAR(160) NULL,
    consent_signed_at TIMESTAMP NULL,
    notes TEXT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100) NULL,
    updated_by VARCHAR(100) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_ivf_couple_org (organization_id),
    INDEX idx_ivf_couple_code (organization_id, couple_code)
);

-- 2. IVF / ICSI / FET / IUI Treatment Cycles
CREATE TABLE IF NOT EXISTS ivf_cycle (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    couple_id BIGINT NOT NULL,
    cycle_number VARCHAR(40) NOT NULL,
    cycle_type VARCHAR(30) NOT NULL DEFAULT 'IVF_ICSI',
    protocol_type VARCHAR(40) NOT NULL DEFAULT 'ANTAGONIST',
    lmp_date DATE NULL,
    start_date DATE NOT NULL,
    trigger_date DATE NULL,
    trigger_drug VARCHAR(160) NULL,
    opu_date DATE NULL,
    et_date DATE NULL,
    beta_hcg_date DATE NULL,
    beta_hcg_value DECIMAL(10,2) NULL,
    oocytes_retrieved INT DEFAULT 0,
    mii_count INT DEFAULT 0,
    mi_count INT DEFAULT 0,
    gv_count INT DEFAULT 0,
    fertilized_2pn INT DEFAULT 0,
    embryos_transferred INT DEFAULT 0,
    embryos_frozen INT DEFAULT 0,
    status VARCHAR(30) NOT NULL DEFAULT 'STIMULATION',
    outcome VARCHAR(30) NOT NULL DEFAULT 'ONGOING',
    package_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    paid_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    notes TEXT NULL,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100) NULL,
    updated_by VARCHAR(100) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_ivf_cycle_org (organization_id),
    INDEX idx_ivf_cycle_couple (couple_id)
);

-- 3. Ovarian Stimulation & Daily Folliculometry Sheet
CREATE TABLE IF NOT EXISTS ivf_stimulation_day (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    cycle_id BIGINT NOT NULL,
    stim_day INT NOT NULL,
    monitor_date DATE NOT NULL,
    right_ovary_follicles VARCHAR(255) NULL,
    left_ovary_follicles VARCHAR(255) NULL,
    lead_follicle_mm DECIMAL(5,1) NULL,
    endometrium_mm DECIMAL(4,1) NULL,
    endometrium_pattern VARCHAR(30) NULL DEFAULT 'TRILAMINAR',
    estradiol_e2 DECIMAL(10,2) NULL,
    lh_level DECIMAL(8,2) NULL,
    progesterone_p4 DECIMAL(8,2) NULL,
    medication_dose VARCHAR(300) NULL,
    notes VARCHAR(500) NULL,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100) NULL,
    updated_by VARCHAR(100) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_ivf_stim_org (organization_id),
    INDEX idx_ivf_stim_cycle (cycle_id, stim_day)
);

-- 4. Embryology Lab Cohort & Gardner Blastocyst Grading
CREATE TABLE IF NOT EXISTS ivf_embryo (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    cycle_id BIGINT NOT NULL,
    couple_id BIGINT NOT NULL,
    embryo_code VARCHAR(30) NOT NULL,
    fertilization_method VARCHAR(20) NOT NULL DEFAULT 'ICSI',
    day0_maturity VARCHAR(20) NULL DEFAULT 'MII',
    day1_pn VARCHAR(20) NULL DEFAULT '2PN',
    day3_cells VARCHAR(40) NULL,
    day5_grade VARCHAR(30) NULL,
    day6_grade VARCHAR(30) NULL,
    disposition VARCHAR(30) NOT NULL DEFAULT 'CULTURING',
    cryo_straw_id BIGINT NULL,
    embryologist_name VARCHAR(120) NULL,
    notes VARCHAR(400) NULL,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100) NULL,
    updated_by VARCHAR(100) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_ivf_embryo_org (organization_id),
    INDEX idx_ivf_embryo_cycle (cycle_id)
);

-- 5. Andrology / WHO 6th Ed. Semen Analysis & IUI/ICSI Sperm Prep
CREATE TABLE IF NOT EXISTS ivf_andrology (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    couple_id BIGINT NOT NULL,
    cycle_id BIGINT NULL,
    sample_date DATE NOT NULL,
    abstinence_days INT NULL,
    collection_method VARCHAR(40) DEFAULT 'MASTURBATION',
    volume_ml DECIMAL(5,2) NULL,
    concentration_million_ml DECIMAL(7,2) NULL,
    total_motility_pct DECIMAL(5,2) NULL,
    progressive_motility_pct DECIMAL(5,2) NULL,
    normal_morphology_pct DECIMAL(5,2) NULL,
    prep_method VARCHAR(40) DEFAULT 'DENSITY_GRADIENT',
    post_wash_concentration DECIMAL(7,2) NULL,
    post_wash_motility_pct DECIMAL(5,2) NULL,
    post_wash_volume_ml DECIMAL(5,2) NULL,
    andrologist_name VARCHAR(120) NULL,
    impression VARCHAR(400) NULL,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100) NULL,
    updated_by VARCHAR(100) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_ivf_andro_org (organization_id),
    INDEX idx_ivf_andro_couple (couple_id)
);

-- 6. Cryopreservation LN2 Dewar Tank & Straw Inventory
CREATE TABLE IF NOT EXISTS ivf_cryo_straw (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    couple_id BIGINT NOT NULL,
    cycle_id BIGINT NULL,
    straw_code VARCHAR(50) NOT NULL,
    specimen_type VARCHAR(20) NOT NULL DEFAULT 'EMBRYO',
    tank_code VARCHAR(40) NOT NULL DEFAULT 'TANK-A',
    canister_no VARCHAR(20) NOT NULL DEFAULT 'C1',
    cane_code VARCHAR(30) NOT NULL DEFAULT 'A1',
    goblet_color VARCHAR(20) NOT NULL DEFAULT 'BLUE',
    grade_summary VARCHAR(200) NULL,
    freeze_date DATE NOT NULL,
    expiry_date DATE NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'STORED',
    annual_fee_npr DECIMAL(10,2) NOT NULL DEFAULT 15000.00,
    notes VARCHAR(400) NULL,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100) NULL,
    updated_by VARCHAR(100) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_ivf_cryo_org (organization_id),
    INDEX idx_ivf_cryo_tank (organization_id, tank_code, canister_no),
    INDEX idx_ivf_cryo_couple (couple_id)
);
