package np.com.lims.dental.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.time.Instant;

@Entity
@Table(name = "dental_recall_log")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class DentalRecallLog extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "patient_id")
    private Long patientId;

    @Column(name = "patient_name", nullable = false, length = 160)
    private String patientName;

    @Column(name = "patient_phone", length = 40)
    private String patientPhone;

    @Column(name = "visit_id")
    private Long visitId;

    @Column(name = "lab_case_id")
    private Long labCaseId;

    @Column(name = "recall_type", nullable = false, length = 32)
    private String recallType = "FOLLOW_UP";

    @Column(name = "channel", nullable = false, length = 20)
    private String channel = "WHATSAPP";

    @Column(name = "language", nullable = false, length = 10)
    private String language = "EN";

    @Column(name = "message_body", nullable = false, columnDefinition = "TEXT")
    private String messageBody;

    @Column(name = "sent_by", length = 120)
    private String sentBy;

    @Column(name = "sent_at", nullable = false)
    private Instant sentAt = Instant.now();

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public Long getPatientId() { return patientId; }
    public void setPatientId(Long patientId) { this.patientId = patientId; }
    public String getPatientName() { return patientName; }
    public void setPatientName(String patientName) { this.patientName = patientName; }
    public String getPatientPhone() { return patientPhone; }
    public void setPatientPhone(String patientPhone) { this.patientPhone = patientPhone; }
    public Long getVisitId() { return visitId; }
    public void setVisitId(Long visitId) { this.visitId = visitId; }
    public Long getLabCaseId() { return labCaseId; }
    public void setLabCaseId(Long labCaseId) { this.labCaseId = labCaseId; }
    public String getRecallType() { return recallType; }
    public void setRecallType(String recallType) { this.recallType = recallType; }
    public String getChannel() { return channel; }
    public void setChannel(String channel) { this.channel = channel; }
    public String getLanguage() { return language; }
    public void setLanguage(String language) { this.language = language; }
    public String getMessageBody() { return messageBody; }
    public void setMessageBody(String messageBody) { this.messageBody = messageBody; }
    public String getSentBy() { return sentBy; }
    public void setSentBy(String sentBy) { this.sentBy = sentBy; }
    public Instant getSentAt() { return sentAt; }
    public void setSentAt(Instant sentAt) { this.sentAt = sentAt; }
}
