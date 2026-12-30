package np.com.lims.hmis.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Lob;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.time.Instant;

@Entity
@Table(name = "hmis_dhis2_config")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class HmisDhis2Config extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(nullable = false)
    private boolean enabled = false;

    @Column(name = "dhis2_base_url", nullable = false, length = 255)
    private String dhis2BaseUrl = "https://hmis.gov.np/hmis";

    @Column(name = "auth_type", nullable = false, length = 20)
    private String authType = "BASIC"; // BASIC or PAT

    @Column(length = 120)
    private String username;

    @Column(name = "secret_encrypted", columnDefinition = "TEXT")
    private String secretEncrypted;

    @Column(name = "org_unit_uid", length = 64)
    private String orgUnitUid;

    @Column(name = "data_set_uid", length = 64)
    private String dataSetUid;

    @Column(name = "default_attribute_option_combo", length = 64)
    private String defaultAttributeOptionCombo;

    @Lob
    @Column(name = "element_mapping_json", columnDefinition = "LONGTEXT")
    private String elementMappingJson;

    @Column(name = "last_tested_at")
    private Instant lastTestedAt;

    @Column(name = "last_test_status", length = 30)
    private String lastTestStatus;

    @Column(name = "last_test_message", length = 500)
    private String lastTestMessage;

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }
    public String getDhis2BaseUrl() { return dhis2BaseUrl; }
    public void setDhis2BaseUrl(String dhis2BaseUrl) { this.dhis2BaseUrl = dhis2BaseUrl; }
    public String getAuthType() { return authType; }
    public void setAuthType(String authType) { this.authType = authType; }
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public String getSecretEncrypted() { return secretEncrypted; }
    public void setSecretEncrypted(String secretEncrypted) { this.secretEncrypted = secretEncrypted; }
    public String getOrgUnitUid() { return orgUnitUid; }
    public void setOrgUnitUid(String orgUnitUid) { this.orgUnitUid = orgUnitUid; }
    public String getDataSetUid() { return dataSetUid; }
    public void setDataSetUid(String dataSetUid) { this.dataSetUid = dataSetUid; }
    public String getDefaultAttributeOptionCombo() { return defaultAttributeOptionCombo; }
    public void setDefaultAttributeOptionCombo(String defaultAttributeOptionCombo) { this.defaultAttributeOptionCombo = defaultAttributeOptionCombo; }
    public String getElementMappingJson() { return elementMappingJson; }
    public void setElementMappingJson(String elementMappingJson) { this.elementMappingJson = elementMappingJson; }
    public Instant getLastTestedAt() { return lastTestedAt; }
    public void setLastTestedAt(Instant lastTestedAt) { this.lastTestedAt = lastTestedAt; }
    public String getLastTestStatus() { return lastTestStatus; }
    public void setLastTestStatus(String lastTestStatus) { this.lastTestStatus = lastTestStatus; }
    public String getLastTestMessage() { return lastTestMessage; }
    public void setLastTestMessage(String lastTestMessage) { this.lastTestMessage = lastTestMessage; }
}
