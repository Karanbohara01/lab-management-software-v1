export type OrderStatus = 'DRAFT' | 'CONFIRMED' | 'CANCELLED';
export type DiscountType = 'NONE' | 'PERCENT' | 'AMOUNT';
export type OrderItemStatus = 'PENDING' | 'CANCELLED';

/** Per-test prices as the server resolved them, so the UI never recomputes a rate card itself. */
export interface OrderPricingLine {
  testId: number;
  unitPrice: number;
  catalogPrice: number;
  lineDiscount?: number;
  lineTotal?: number;
  b2bDiscount?: number;
}

export interface OrderPricing {
  subtotal: number;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  taxableAmount: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  b2bDiscountAmount?: number;
  netLedgerAmount?: number;
  lines?: OrderPricingLine[];
}

export interface OrderItem {
  id: number;
  testId: number;
  testCode: string;
  testName: string;
  departmentName: string;
  unitPrice: number;
  /** Catalogue price at order time; above unitPrice when a client rate card applied. */
  catalogPrice?: number;
  quantity: number;
  lineDiscount: number;
  b2bDiscount?: number;
  lineTotal: number;
  status: OrderItemStatus;
}

export type OrderPriority = 'ROUTINE' | 'URGENT' | 'STAT';

export interface OrderPrescriptionSummary {
  id: number;
  title: string;
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  documentType: string | null;
  documentDate: string | null;
  doctorOrFacility: string | null;
}

export interface OrderListItem {
  id: number;
  orderNumber: string;
  patientId: number;
  patientName: string;
  patientMrn: string;
  branchId: number;
  branchName: string;
  status: OrderStatus;
  priority: OrderPriority;
  hasPrescription?: boolean;
  itemCount: number;
  totalAmount: number;
  orderedAt: string;
}

export interface OrderDetail {
  id: number;
  orderNumber: string;
  patientId: number;
  patientName: string;
  patientMrn: string;
  patientGender?: string;
  patientAgeYears?: number | null;
  patientPhone?: string | null;
  branchId: number;
  branchName: string;
  referringDoctorId: number | null;
  referringDoctorName: string | null;
  /** Institutional client billed for this order; null for a self-paying walk-in. */
  billToClientId: number | null;
  billToClientName: string | null;
  prescription: OrderPrescriptionSummary | null;
  status: OrderStatus;
  priority: OrderPriority;
  clinicalNotes: string | null;
  orderedAt: string;
  confirmedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  ipdAdmissionId?: number | null;
  items: OrderItem[];
  pricing: OrderPricing;
}

export interface OrderItemPayload {
  testId: number;
  quantity: number;
  lineDiscount: number;
}

export interface SaveOrderPayload {
  patientId: number;
  /** Omit for HQ default resolution: explicit request > actor's home branch > first active branch. */
  branchId?: number | null;
  referringDoctorId?: number | null;
  /**
   * Bill this order to an institutional client, pricing every line from their contract rate card.
   * Null/omitted charges the catalogue price (self-pay). Separate from referringDoctorId, which
   * only decides who earns commission.
   */
  billToClientId?: number | null;
  prescriptionDocumentId?: number | null;
  clinicalNotes?: string;
  priority?: OrderPriority;
  items: OrderItemPayload[];
  discountType: DiscountType;
  discountValue: number;
  taxRate: number;
  confirm: boolean;
  chargeToIpd?: boolean;
  ipdAdmissionId?: number | null;
}

export interface PreviewPayload {
  items: OrderItemPayload[];
  discountType: DiscountType;
  discountValue: number;
  taxRate: number;
  /** Prices the preview against this client's rate card; omit to preview self-pay. */
  billToClientId?: number | null;
}

export const ORDER_STATUS_TONE: Record<OrderStatus, 'neutral' | 'info' | 'success' | 'danger'> = {
  DRAFT: 'neutral',
  CONFIRMED: 'success',
  CANCELLED: 'danger',
};

export interface OrderSummary {
  total: number;
  draft: number;
  confirmed: number;
  cancelled: number;
  urgent: number;
}
