export interface Doctor {
  id: number;
  fullName: string;
  specialization: string | null;
  qualification: string | null;
  nmcNumber: string | null;
  panNumber: string | null;
  phone: string | null;
  email: string | null;
  affiliatedOrganization: string | null;
  commissionRate: number | null;
  tdsRate: number;
  bankName: string | null;
  bankAccountNumber: string | null;
  excludeReferralTests: boolean;
  active: boolean;
}

export interface DoctorUpsertPayload {
  fullName: string;
  specialization?: string;
  qualification?: string;
  nmcNumber?: string;
  panNumber?: string;
  phone?: string;
  email?: string;
  affiliatedOrganization?: string;
  commissionRate?: number | null;
  tdsRate?: number | null;
  bankName?: string;
  bankAccountNumber?: string;
  excludeReferralTests?: boolean;
}
