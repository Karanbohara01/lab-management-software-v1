package np.com.lims.physiotherapy.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.math.BigDecimal;

@Entity
@Table(name = "physio_session_item")
public class PhysioSessionItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "session_id", nullable = false)
    private PhysioSession session;

    @Column(name = "modality_id")
    private Long modalityId;

    @Column(name = "modality_code", nullable = false, length = 40)
    private String modalityCode;

    @Column(name = "modality_name", nullable = false, length = 180)
    private String modalityName;

    @Column(name = "tier_code", nullable = false, length = 10)
    private String tierCode = "P1";

    @Column(name = "body_area", length = 120)
    private String bodyArea;

    @Column(name = "machine_params", length = 250)
    private String machineParams;

    @Column(name = "duration_min", nullable = false)
    private int durationMin = 20;

    @Column(name = "unit_price", nullable = false, precision = 10, scale = 2)
    private BigDecimal unitPrice = BigDecimal.ZERO;

    @Column(name = "quantity", nullable = false)
    private int quantity = 1;

    @Column(name = "line_total", nullable = false, precision = 10, scale = 2)
    private BigDecimal lineTotal = BigDecimal.ZERO;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public PhysioSession getSession() { return session; }
    public void setSession(PhysioSession session) { this.session = session; }
    public Long getModalityId() { return modalityId; }
    public void setModalityId(Long modalityId) { this.modalityId = modalityId; }
    public String getModalityCode() { return modalityCode; }
    public void setModalityCode(String modalityCode) { this.modalityCode = modalityCode; }
    public String getModalityName() { return modalityName; }
    public void setModalityName(String modalityName) { this.modalityName = modalityName; }
    public String getTierCode() { return tierCode; }
    public void setTierCode(String tierCode) { this.tierCode = tierCode; }
    public String getBodyArea() { return bodyArea; }
    public void setBodyArea(String bodyArea) { this.bodyArea = bodyArea; }
    public String getMachineParams() { return machineParams; }
    public void setMachineParams(String machineParams) { this.machineParams = machineParams; }
    public int getDurationMin() { return durationMin; }
    public void setDurationMin(int durationMin) { this.durationMin = durationMin; }
    public BigDecimal getUnitPrice() { return unitPrice; }
    public void setUnitPrice(BigDecimal unitPrice) { this.unitPrice = unitPrice; }
    public int getQuantity() { return quantity; }
    public void setQuantity(int quantity) { this.quantity = quantity; }
    public BigDecimal getLineTotal() { return lineTotal; }
    public void setLineTotal(BigDecimal lineTotal) { this.lineTotal = lineTotal; }
}
