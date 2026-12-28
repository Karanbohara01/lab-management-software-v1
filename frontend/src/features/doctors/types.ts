export type ReferrerType = 'DOCTOR' | 'CLIENT';

export interface Doctor {
  id: number;
  referrerType: ReferrerType;
  fullName: string;
  contactPerson: string | null;
  specialization: string | null;
  qualification: string | null;
  nmcNumber: string | null;
  panNumber: string | null;
  phone: string | null;
  email: string | null;
  affiliatedOrganization: string | null;
  commissionRate: number | null;
  consultationFee: number | null;
  followUpFee: number | null;
  tdsRate: number;
  bankName: string | null;
  bankAccountNumber: string | null;
  excludeReferralTests: boolean;
  /**
   * Institutional client (B2B partner) this referrer bills through. The order builder offers that
   * client's contract rates when this referrer is picked; commission still goes to the referrer.
   */
  b2bPartnerId: number | null;
  active: boolean;
}

export interface DoctorUpsertPayload {
  referrerType?: ReferrerType;
  fullName: string;
  contactPerson?: string;
  specialization?: string;
  qualification?: string;
  nmcNumber?: string;
  panNumber?: string;
  phone?: string;
  email?: string;
  affiliatedOrganization?: string;
  commissionRate?: number | null;
  consultationFee?: number | null;
  followUpFee?: number | null;
  tdsRate?: number | null;
  bankName?: string;
  bankAccountNumber?: string;
  excludeReferralTests?: boolean;
  b2bPartnerId?: number | null;
}
