package np.com.lims.pathologyops.entity;

import jakarta.persistence.*;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.time.Instant;

@Entity
@Table(name = "lab_analyzer")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class LabAnalyzer extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(nullable = false, length = 40)
    private String code;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(length = 100)
    private String manufacturer;

    @Column(nullable = false, length = 30)
    private String protocol = "ASTM";

    @Column(name = "connection_info", length = 200)
    private String connectionInfo;

    @Column(name = "api_key", nullable = false, length = 80)
    private String apiKey;

    @Column(name = "parameter_map_json", columnDefinition = "TEXT")
    private String parameterMapJson;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "last_seen_at")
    private Instant lastSeenAt;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) organizationId = TenantContext.require();
    }

    public Long getOrganizationId() { return organizationId; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getManufacturer() { return manufacturer; }
    public void setManufacturer(String manufacturer) { this.manufacturer = manufacturer; }
    public String getProtocol() { return protocol; }
    public void setProtocol(String protocol) { this.protocol = protocol; }
    public String getConnectionInfo() { return connectionInfo; }
    public void setConnectionInfo(String connectionInfo) { this.connectionInfo = connectionInfo; }
    public String getApiKey() { return apiKey; }
    public void setApiKey(String apiKey) { this.apiKey = apiKey; }
    public String getParameterMapJson() { return parameterMapJson; }
    public void setParameterMapJson(String parameterMapJson) { this.parameterMapJson = parameterMapJson; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public Instant getLastSeenAt() { return lastSeenAt; }
    public void setLastSeenAt(Instant lastSeenAt) { this.lastSeenAt = lastSeenAt; }
}
