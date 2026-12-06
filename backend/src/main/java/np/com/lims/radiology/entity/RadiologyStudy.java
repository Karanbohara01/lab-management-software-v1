package np.com.lims.radiology.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.OneToMany;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "radiology_study")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class RadiologyStudy extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "order_id", nullable = false)
    private Long orderId;

    @Column(name = "order_item_id")
    private Long orderItemId;

    @Column(name = "accession_number", nullable = false, length = 60)
    private String accessionNumber;

    @Column(name = "study_instance_uid", nullable = false, length = 128)
    private String studyInstanceUid;

    @Column(name = "modality_code", nullable = false, length = 30)
    private String modalityCode;

    @Column(name = "body_part", nullable = false, length = 100)
    private String bodyPart;

    @Column(name = "technique_protocol", length = 200)
    private String techniqueProtocol;

    @Column(length = 30)
    private String kvp;

    @Column(length = 30)
    private String mas;

    @Column(name = "slices_count")
    private Integer slicesCount = 1;

    @Column(name = "contrast_agent_name", length = 100)
    private String contrastAgentName;

    @Column(name = "contrast_volume_ml", precision = 6, scale = 2)
    private BigDecimal contrastVolumeMl;

    @Column(name = "radiation_dose_dlp", length = 50)
    private String radiationDoseDlp;

    @Column(name = "technologist_name", length = 120)
    private String technologistName;

    @Column(name = "study_date")
    private Instant studyDate = Instant.now();

    @Column(nullable = false, length = 40)
    private String status = "ACQUIRED"; // ACQUIRED, IN_REVIEW, REPORTED

    @OneToMany(mappedBy = "study", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @org.hibernate.annotations.BatchSize(size = 50)
    private List<RadiologyImage> images = new ArrayList<>();

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            this.organizationId = TenantContext.require();
        }
        if (studyDate == null) {
            this.studyDate = Instant.now();
        }
    }

    public void addImage(RadiologyImage image) {
        images.add(image);
        image.setStudy(this);
    }

    public void removeImage(RadiologyImage image) {
        images.remove(image);
        image.setStudy(null);
    }

    public Long getOrganizationId() {
        return organizationId;
    }

    public void setOrganizationId(Long organizationId) {
        this.organizationId = organizationId;
    }

    public Long getOrderId() {
        return orderId;
    }

    public void setOrderId(Long orderId) {
        this.orderId = orderId;
    }

    public Long getOrderItemId() {
        return orderItemId;
    }

    public void setOrderItemId(Long orderItemId) {
        this.orderItemId = orderItemId;
    }

    public String getAccessionNumber() {
        return accessionNumber;
    }

    public void setAccessionNumber(String accessionNumber) {
        this.accessionNumber = accessionNumber;
    }

    public String getStudyInstanceUid() {
        return studyInstanceUid;
    }

    public void setStudyInstanceUid(String studyInstanceUid) {
        this.studyInstanceUid = studyInstanceUid;
    }

    public String getModalityCode() {
        return modalityCode;
    }

    public void setModalityCode(String modalityCode) {
        this.modalityCode = modalityCode;
    }

    public String getBodyPart() {
        return bodyPart;
    }

    public void setBodyPart(String bodyPart) {
        this.bodyPart = bodyPart;
    }

    public String getTechniqueProtocol() {
        return techniqueProtocol;
    }

    public void setTechniqueProtocol(String techniqueProtocol) {
        this.techniqueProtocol = techniqueProtocol;
    }

    public String getKvp() {
        return kvp;
    }

    public void setKvp(String kvp) {
        this.kvp = kvp;
    }

    public String getMas() {
        return mas;
    }

    public void setMas(String mas) {
        this.mas = mas;
    }

    public Integer getSlicesCount() {
        return slicesCount;
    }

    public void setSlicesCount(Integer slicesCount) {
        this.slicesCount = slicesCount;
    }

    public String getContrastAgentName() {
        return contrastAgentName;
    }

    public void setContrastAgentName(String contrastAgentName) {
        this.contrastAgentName = contrastAgentName;
    }

    public BigDecimal getContrastVolumeMl() {
        return contrastVolumeMl;
    }

    public void setContrastVolumeMl(BigDecimal contrastVolumeMl) {
        this.contrastVolumeMl = contrastVolumeMl;
    }

    public String getRadiationDoseDlp() {
        return radiationDoseDlp;
    }

    public void setRadiationDoseDlp(String radiationDoseDlp) {
        this.radiationDoseDlp = radiationDoseDlp;
    }

    public String getTechnologistName() {
        return technologistName;
    }

    public void setTechnologistName(String technologistName) {
        this.technologistName = technologistName;
    }

    public Instant getStudyDate() {
        return studyDate;
    }

    public void setStudyDate(Instant studyDate) {
        this.studyDate = studyDate;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public List<RadiologyImage> getImages() {
        return images;
    }

    public void setItems(List<RadiologyImage> images) {
        this.images = images;
    }
}
