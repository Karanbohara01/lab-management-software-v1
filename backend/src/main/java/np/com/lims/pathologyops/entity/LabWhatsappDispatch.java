package np.com.lims.pathologyops.entity;

import jakarta.persistence.*;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.time.Instant;

@Entity
@Table(name = "lab_whatsapp_dispatch")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class LabWhatsappDispatch extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "recipient_phone", nullable = false, length = 40)
    private String recipientPhone;

    @Column(name = "patient_name", nullable = false, length = 160)
    private String patientName;

    @Column(name = "report_ref", nullable = false, length = 100)
    private String reportRef;

    @Column(name = "portal_url", length = 500)
    private String portalUrl;

    @Column(name = "message_body", nullable = false, columnDefinition = "TEXT")
    private String messageBody;

    @Column(nullable = false, length = 25)
    private String channel = "WHATSAPP_LINK";

    @Column(nullable = false, length = 20)
    private String status = "SENT";

    @Column(name = "sent_by", length = 100)
    private String sentBy;

    @Column(name = "sent_at", nullable = false)
    private Instant sentAt = Instant.now();

    @PrePersist
    void assignTenant() {
        if (organizationId == null) organizationId = TenantContext.require();
    }

    public Long getOrganizationId() { return organizationId; }
    public String getRecipientPhone() { return recipientPhone; }
    public void setRecipientPhone(String recipientPhone) { this.recipientPhone = recipientPhone; }
    public String getPatientName() { return patientName; }
    public void setPatientName(String patientName) { this.patientName = patientName; }
    public String getReportRef() { return reportRef; }
    public void setReportRef(String reportRef) { this.reportRef = reportRef; }
    public String getPortalUrl() { return portalUrl; }
    public void setPortalUrl(String portalUrl) { this.portalUrl = portalUrl; }
    public String getMessageBody() { return messageBody; }
    public void setMessageBody(String messageBody) { this.messageBody = messageBody; }
    public String getChannel() { return channel; }
    public void setChannel(String channel) { this.channel = channel; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getSentBy() { return sentBy; }
    public void setSentBy(String sentBy) { this.sentBy = sentBy; }
    public Instant getSentAt() { return sentAt; }
    public void setSentAt(Instant sentAt) { this.sentAt = sentAt; }
}
