package np.com.lims.radiology.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

@Entity
@Table(name = "radiology_modality")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class RadiologyModality extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(nullable = false, length = 30)
    private String code; // XRAY, USG, CT, MRI, MAMMOGRAPHY, DEXA, OPG

    @Column(nullable = false, length = 100)
    private String name;

    @Column(name = "room_number", length = 50)
    private String roomNumber;

    @Column(name = "machine_model", length = 120)
    private String machineModel;

    @Column(name = "ae_title", length = 50)
    private String aeTitle = "LIMS_PACS";

    @Column(name = "dicom_port")
    private Integer dicomPort = 11112;

    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            Long tenant = TenantContext.get();
            this.organizationId = tenant != null ? tenant : 1L;
        }
    }

    public Long getOrganizationId() {
        return organizationId;
    }

    public void setOrganizationId(Long organizationId) {
        this.organizationId = organizationId;
    }

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getRoomNumber() {
        return roomNumber;
    }

    public void setRoomNumber(String roomNumber) {
        this.roomNumber = roomNumber;
    }

    public String getMachineModel() {
        return machineModel;
    }

    public void setMachineModel(String machineModel) {
        this.machineModel = machineModel;
    }

    public String getAeTitle() {
        return aeTitle;
    }

    public void setAeTitle(String aeTitle) {
        this.aeTitle = aeTitle;
    }

    public Integer getDicomPort() {
        return dicomPort;
    }

    public void setDicomPort(Integer dicomPort) {
        this.dicomPort = dicomPort;
    }

    public Boolean getIsActive() {
        return isActive;
    }

    public void setIsActive(Boolean isActive) {
        this.isActive = isActive;
    }
}
