export type ItemCategory =
  | 'REAGENT'
  | 'TEST_KIT'
  | 'CHEMICAL'
  | 'CONTROL'
  | 'CALIBRATOR'
  | 'CONSUMABLE'
  | 'GLASSWARE'
  | 'OTHER';

export type StorageCondition =
  | 'COLD_2_8'
  | 'FREEZER_MINUS_20'
  | 'DEEP_FREEZER_MINUS_80'
  | 'AMBIENT_15_25'
  | 'CONTROLLED_ROOM';

export type BatchQcStatus = 'QUARANTINE' | 'RELEASED' | 'REJECTED';

export type StockStatus = 'EXPIRED' | 'OUT_OF_STOCK' | 'LOW_STOCK' | 'EXPIRING_SOON' | 'IN_STOCK';

export type PurchaseOrderStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'PARTIALLY_RECEIVED'
  | 'RECEIVED'
  | 'CANCELLED';

export type RequisitionStatus = 'PENDING' | 'ISSUED' | 'REJECTED';
export type RequisitionPriority = 'ROUTINE' | 'URGENT';

export interface Supplier {
  id: number;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  panNumber: string | null;
  active: boolean;
  /** What this supplier was owed when the lab moved onto this system. */
  openingBalance?: number;
  /** What is owed right now, kept on the row so a list can show it without summing a ledger. */
  currentBalance?: number;
  creditDays?: number | null;
}

export interface SupplierLedgerRow {
  id: number;
  entryType: 'OPENING' | 'BILL' | 'PAYMENT' | 'DEBIT_NOTE' | 'ADJUSTMENT';
  entryDate: string;
  /** Positive increases what is owed, negative reduces it. */
  amount: number;
  runningBalance: number;
  referenceNo: string | null;
  description: string | null;
  postedBy: string | null;
}

export interface SupplierStatement {
  supplierId: number;
  supplierName: string;
  fromDate: string | null;
  toDate: string | null;
  openingBalance: number;
  totalBilled: number;
  totalPaid: number;
  closingBalance: number;
  entries: SupplierLedgerRow[];
}

export interface InventoryBatch {
  id: number;
  batchNumber: string;
  manufacturerLot: string | null;
  supplierName: string | null;
  receivedDate: string;
  expiryDate: string | null;
  openedDate: string | null;
  openVialExpiryDate: string | null;
  effectiveExpiryDate: string | null;
  initialQuantity: number;
  remainingQuantity: number;
  unitCost: number | null;
  remainingValue: number;
  qcStatus: BatchQcStatus;
  qcVerifiedBy: string | null;
  qcVerifiedAt: string | null;
  qcNotes: string | null;
  storageLocation: string | null;
  expired: boolean;
  expiringSoon: boolean;
  usable: boolean;
}

export interface StockTransaction {
  id: number;
  type: string;
  quantity: number;
  balanceAfter: number;
  unitCost: number | null;
  totalCost: number | null;
  batchNumber: string | null;
  reason: string | null;
  reference: string | null;
  departmentName: string | null;
  performedBy: string;
  occurredAt: string;
}

export interface InventoryItemListItem {
  id: number;
  code: string;
  name: string;
  manufacturer: string | null;
  catalogNumber: string | null;
  category: ItemCategory;
  unit: string;
  storageCondition: StorageCondition;
  openStabilityDays: number | null;
  requiresLotQc: boolean;
  quantityOnHand: number;
  quarantinedQuantity: number;
  expiredQuantity: number;
  minimumStock: number;
  reorderQuantity: number;
  stockValuation: number;
  latestUnitCost: number;
  departmentName: string | null;
  preferredSupplierName: string | null;
  analyzerName: string | null;
  status: StockStatus;
  active: boolean;
}

export interface InventoryItemDetail {
  id: number;
  code: string;
  name: string;
  manufacturer: string | null;
  catalogNumber: string | null;
  category: ItemCategory;
  unit: string;
  storageCondition: StorageCondition;
  openStabilityDays: number | null;
  requiresLotQc: boolean;
  quantityOnHand: number;
  quarantinedQuantity: number;
  expiredQuantity: number;
  minimumStock: number;
  reorderQuantity: number;
  stockValuation: number;
  latestUnitCost: number;
  departmentId: number | null;
  departmentName: string | null;
  preferredSupplierId: number | null;
  preferredSupplierName: string | null;
  analyzerName: string | null;
  barcode: string | null;
  notes: string | null;
  status: StockStatus;
  active: boolean;
  batches: InventoryBatch[];
}

export interface InventorySummary {
  statusCounts: Record<string, number>;
  alerts: InventoryItemListItem[];
}

export interface LotQueueRow {
  batchId: number;
  itemId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  storageCondition: StorageCondition;
  batchNumber: string;
  supplierName: string | null;
  receivedDate: string;
  expiryDate: string | null;
  openedDate: string | null;
  openVialExpiryDate: string | null;
  effectiveExpiryDate: string | null;
  remainingQuantity: number;
  remainingValue: number;
  qcStatus: BatchQcStatus;
  storageLocation: string | null;
  expired: boolean;
  expiringSoon: boolean;
}

export interface TestBom {
  id: number;
  labTestId: number;
  testCode: string;
  testName: string;
  testPrice: number;
  inventoryItemId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  quantityPerTest: number;
  latestUnitCost: number;
  estimatedLineCost: number;
  autoDeductOnVerify: boolean;
  notes: string | null;
}

export interface BomImportRowError {
  rowNumber: number;
  testCode: string | null;
  itemCode: string | null;
  message: string;
}

export interface BomImportResult {
  dryRun: boolean;
  rowsRead: number;
  /** Worksheet rows naming a test but no reagent — tests the lab chose not to map. */
  rowsSkipped: number;
  created: string[];
  updated: string[];
  unchanged: string[];
  errors: BomImportRowError[];
}

/** A recipe line a verified result could not fully take off the shelf. */
export interface ConsumptionShortfall {
  id: number;
  accessionNumber: string | null;
  testCode: string | null;
  itemCode: string;
  itemName: string;
  unit: string;
  requested: number;
  issued: number;
  shortfall: number;
  status: 'PARTIAL' | 'UNAVAILABLE';
  departmentName: string | null;
  consumedAt: string;
}

export interface CostPerTestRow {
  labTestId: number;
  testCode: string;
  testName: string;
  departmentName: string | null;
  testPrice: number;
  reagentCount: number;
  reagentCostPerTest: number;
  grossMargin: number;
  marginPercent: number;
}

export interface InventoryRequisition {
  id: number;
  reqNumber: string;
  departmentId: number | null;
  departmentName: string | null;
  branchId: number | null;
  branchName: string | null;
  inventoryItemId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  requestedQty: number;
  issuedQty: number;
  status: RequisitionStatus;
  priority: RequisitionPriority;
  purpose: string | null;
  requestedBy: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  issuedBy: string | null;
  issuedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
}

export interface ColdChainLog {
  id: number;
  equipmentName: string;
  storageCondition: StorageCondition;
  minTempC: number;
  maxTempC: number;
  recordedTempC: number;
  inRange: boolean;
  correctiveAction: string | null;
  recordedBy: string;
  recordedAt: string;
}

export interface CycleCountRecord {
  id: number;
  auditNumber: string;
  auditDate: string;
  itemId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  batchId: number;
  batchNumber: string;
  systemQty: number;
  countedQty: number;
  varianceQty: number;
  varianceCost: number;
  reason: string | null;
  countedBy: string;
}

export interface InventoryValuationReport {
  totalActiveItems: number;
  totalUsableValue: number;
  quarantinedValue: number;
  expiredAtRiskValue: number;
  quarantinedBatchCount: number;
  expiredBatchCount: number;
  expiringSoonBatchCount: number;
  pendingRequisitionCount: number;
  coldChainBreaches7d: number;
  consumptionCost30d: number;
  wastageCost30d: number;
  byCategory: { category: string; itemCount: number; usableValue: number }[];
  byDepartment: { departmentName: string; itemCount: number; usableValue: number }[];
}

export interface PoLine {
  id: number;
  itemId: number;
  itemCode: string;
  itemName: string;
  unit: string;
  quantityOrdered: number;
  quantityReceived: number;
  estimatedUnitCost: number | null;
}

export interface PurchaseOrderListItem {
  id: number;
  poNumber: string;
  supplierId: number;
  supplierName: string;
  status: PurchaseOrderStatus;
  lineCount: number;
  grandTotal: number;
  grnNumber: string | null;
  expectedDate: string | null;
  createdAt: string;
}

export interface PurchaseOrderDetail {
  id: number;
  poNumber: string;
  supplierId: number;
  supplierName: string;
  supplierPan: string | null;
  supplierAddress: string | null;
  supplierPhone: string | null;
  status: PurchaseOrderStatus;
  expectedDate: string | null;
  vatRate: number;
  subtotalAmount: number;
  vatAmount: number;
  grandTotal: number;
  supplierInvoiceNo: string | null;
  grnNumber: string | null;
  journalEntryId: number | null;
  notes: string | null;
  cancelReason: string | null;
  submittedAt: string | null;
  submittedBy: string | null;
  receivedAt: string | null;
  receivedBy: string | null;
  lines: PoLine[];
}

export const CATEGORY_LABEL: Record<ItemCategory, string> = {
  REAGENT: 'Reagent',
  TEST_KIT: 'Test kit',
  CHEMICAL: 'Chemical',
  CONTROL: 'Control',
  CALIBRATOR: 'Calibrator',
  CONSUMABLE: 'Consumable',
  GLASSWARE: 'Glassware',
  OTHER: 'Other',
};

export const STORAGE_LABEL: Record<StorageCondition, string> = {
  COLD_2_8: '2–8°C Cold Chain',
  FREEZER_MINUS_20: '-20°C Freezer',
  DEEP_FREEZER_MINUS_80: '-80°C Deep Freezer',
  AMBIENT_15_25: '15–25°C Ambient',
  CONTROLLED_ROOM: 'Controlled Room',
};

export const STOCK_STATUS_LABEL: Record<StockStatus, string> = {
  EXPIRED: 'Expired stock',
  OUT_OF_STOCK: 'Out of stock',
  LOW_STOCK: 'Low stock',
  EXPIRING_SOON: 'Expiring soon',
  IN_STOCK: 'In stock',
};

export const STOCK_STATUS_TONE: Record<StockStatus, 'neutral' | 'success' | 'warning' | 'danger' | 'critical'> = {
  EXPIRED: 'critical',
  OUT_OF_STOCK: 'danger',
  LOW_STOCK: 'warning',
  EXPIRING_SOON: 'warning',
  IN_STOCK: 'success',
};

export const PO_STATUS_TONE: Record<PurchaseOrderStatus, 'neutral' | 'info' | 'warning' | 'success' | 'danger'> = {
  DRAFT: 'neutral',
  SUBMITTED: 'info',
  PARTIALLY_RECEIVED: 'warning',
  RECEIVED: 'success',
  CANCELLED: 'danger',
};

// ---- goods receipt: receive a supplier bill with several items at once ------------------------

export type LineDiscountType = 'PERCENT' | 'FLAT';

export interface GoodsReceiptLineRow {
  itemId: number;
  itemCode: string;
  itemName: string;
  batchNumber: string | null;
  expiryDate: string | null;
  quantity: number;
  unit: string;
  unitCost: number;
  discountType?: LineDiscountType | null;
  discountValue?: number | null;
  discountAmount?: number;
  vatRate?: number | null;
  vatAmount?: number;
  lineTotal: number;
}

export interface GoodsReceiptResponse {
  id: number;
  grnNumber: string;
  supplierId: number;
  supplierName: string;
  supplierInvoiceNo: string;
  invoiceDate: string;
  receivedDate: string;
  vatRate: number;
  subtotalAmount: number;
  discountAmount?: number;
  vatAmount: number;
  grandTotal: number;
  notes: string | null;
  lines: GoodsReceiptLineRow[];
}

export interface GoodsReceiptListRow {
  id: number;
  grnNumber: string;
  supplierName: string;
  supplierInvoiceNo: string;
  receivedDate: string;
  grandTotal: number;
  itemCount: number;
}
