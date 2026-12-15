export type PaymentMethod = 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'DIGITAL_WALLET' | 'CHEQUE' | 'CREDIT';

export type PayoutPaymentMethod = Exclude<PaymentMethod, 'CREDIT'>;

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: 'Cash',
  CARD: 'Card',
  BANK_TRANSFER: 'Bank transfer',
  DIGITAL_WALLET: 'Digital wallet',
  CHEQUE: 'Cheque',
  CREDIT: 'Credit',
};

export const PAYOUT_METHOD_OPTIONS: { value: PayoutPaymentMethod; label: string }[] = [
  { value: 'BANK_TRANSFER', label: 'Bank transfer (IPS / ConnectIPS)' },
  { value: 'CHEQUE', label: 'Cheque' },
  { value: 'CASH', label: 'Cash' },
  { value: 'DIGITAL_WALLET', label: 'Digital wallet (eSewa / Khalti / FonePay)' },
  { value: 'CARD', label: 'Card' },
];

export type CommissionEntryType =
  | 'EARNED'
  | 'CLAWBACK'
  | 'REFUND_ADJUSTMENT'
  | 'MANUAL_BONUS'
  | 'MANUAL_DEDUCTION';

export type CommissionCalcType = 'PERCENTAGE' | 'FIXED_AMOUNT';

export interface DoctorCommissionSummary {
  doctorId: number;
  referrerType?: 'DOCTOR' | 'CLIENT';
  doctorName: string;
  specialization: string | null;
  nmcNumber: string | null;
  panNumber: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  commissionRate: number | null;
  tdsRate: number;
  excludeReferralTests: boolean;
  referralCount: number;
  grossEarned: number;
  totalClawbacks: number;
  totalEarned: number;
  totalPaid: number;
  totalTdsWithheld: number;
  totalNetPaid: number;
  outstanding: number;
  collectedCommission: number;
  uncollectedCommission: number;
}

export interface CommissionEntryRow {
  id: number;
  doctorId: number;
  doctorName: string;
  entryType: CommissionEntryType;
  invoiceId: number | null;
  invoiceNumber: string | null;
  orderId: number | null;
  orderNumber: string | null;
  patientName: string | null;
  baseAmount: number;
  rate: number;
  commissionAmount: number;
  description: string | null;
  reference: string | null;
  journalEntryId: number | null;
  invoicePaymentStatus: string | null;
  earnedAt: string;
}

export interface CommissionPayoutRow {
  id: number;
  doctorId: number;
  doctorName: string;
  doctorPan: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  voucherNumber: string | null;
  amount: number;
  tdsRate: number;
  tdsAmount: number;
  netPaidAmount: number;
  method: PaymentMethod;
  paymentAccountId: number | null;
  paymentAccountName: string | null;
  reference: string | null;
  note: string | null;
  paidAt: string;
  paidBy: string;
  journalEntryId: number | null;
}

export interface PayoutPayload {
  doctorId: number;
  amount: number;
  method: PayoutPaymentMethod;
  tdsRate?: number;
  paymentAccountId?: number | null;
  reference?: string;
  note?: string;
}

export type AdjustmentType = 'MANUAL_BONUS' | 'MANUAL_DEDUCTION' | 'OPENING_BALANCE';

export interface AdjustmentPayload {
  doctorId: number;
  entryType: AdjustmentType;
  amount: number;
  reference?: string;
  description: string;
  /**
   * When the amount was incurred. Only meaningful for an opening balance carried in from before
   * go-live, which would otherwise land in the current period.
   */
  effectiveDate?: string;
}

export interface CommissionRuleRow {
  id: number;
  doctorId: number | null;
  doctorName: string | null;
  departmentId: number | null;
  departmentName: string | null;
  labTestId: number | null;
  labTestCode: string | null;
  labTestName: string | null;
  calcType: CommissionCalcType;
  rateValue: number;
  appliesToReferralTests: boolean;
  active: boolean;
  notes: string | null;
}

export interface CommissionRulePayload {
  doctorId?: number | null;
  departmentId?: number | null;
  labTestId?: number | null;
  calcType: CommissionCalcType;
  rateValue: number;
  appliesToReferralTests: boolean;
  active?: boolean;
  notes?: string;
}

export interface DoctorPortalView {
  summary: DoctorCommissionSummary;
  entries: CommissionEntryRow[];
  payouts: CommissionPayoutRow[];
}

export interface DateRangeParams {
  fromDate?: string;
  toDate?: string;
}

export interface CatalogTestCommissionRow {
  labTestId: number;
  code: string;
  name: string;
  departmentId: number;
  departmentName: string;
  price: number;
  referral: boolean;
  commissionCalcType: CommissionCalcType | null;
  commissionRate: number | null;
  active: boolean;
}

export interface CatalogRateUpdateItem {
  labTestId: number;
  commissionCalcType: CommissionCalcType | null;
  commissionRate: number | null;
}

export interface DoctorTestRateRow {
  ruleId: number;
  labTestId: number;
  testCode: string | null;
  testName: string | null;
  departmentName: string | null;
  price: number;
  referral: boolean;
  catalogCalcType: CommissionCalcType | null;
  catalogRate: number | null;
  calcType: CommissionCalcType;
  rateValue: number;
  estimatedIncentive: number;
  notes: string | null;
}

export interface DoctorTestRatePayload {
  labTestId: number;
  calcType: CommissionCalcType;
  rateValue: number;
  notes?: string;
}
