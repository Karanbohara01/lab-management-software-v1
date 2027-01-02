export interface IvfStats {
  totalCouples: number;
  activeCycles: number;
  completedCycles: number;
  clinicalPregnancies: number;
  clinicalPregnancyRatePct: number;
  storedCryoStraws: number;
  expiringCryoIn30Days: number;
}

export interface IvfCouple {
  id: number;
  coupleCode: string;
  femalePatientId?: number | null;
  femaleName: string;
  femaleMrn?: string | null;
  femaleAge?: number | null;
  femalePhone?: string | null;
  femaleAmh?: number | null;
  femaleAfc?: number | null;
  malePatientId?: number | null;
  maleName?: string | null;
  maleMrn?: string | null;
  maleAge?: number | null;
  malePhone?: string | null;
  infertilityType: string;
  durationYears?: number | null;
  primaryFactor: string;
  assignedSpecialist?: string | null;
  referringDoctor?: string | null;
  femaleConsentSig?: string | null;
  maleConsentSig?: string | null;
  witnessName?: string | null;
  consentSignedAt?: string | null;
  notes?: string | null;
  status: string;
  createdAt?: string | null;
}

export interface IvfCycle {
  id: number;
  coupleId: number;
  coupleCode?: string | null;
  coupleLabel: string;
  cycleNumber: string;
  cycleType: string;
  protocolType: string;
  lmpDate?: string | null;
  startDate: string;
  triggerDate?: string | null;
  triggerDrug?: string | null;
  opuDate?: string | null;
  etDate?: string | null;
  betaHcgDate?: string | null;
  betaHcgValue?: number | null;
  oocytesRetrieved: number;
  miiCount: number;
  miCount: number;
  gvCount: number;
  fertilized2pn: number;
  embryosTransferred: number;
  embryosFrozen: number;
  status: string;
  outcome: string;
  packageAmount: number;
  paidAmount: number;
  notes?: string | null;
}

export interface IvfStimulationDay {
  id: number;
  cycleId: number;
  stimDay: number;
  monitorDate: string;
  rightOvaryFollicles?: string | null;
  leftOvaryFollicles?: string | null;
  leadFollicleMm?: number | null;
  endometriumMm?: number | null;
  endometriumPattern?: string | null;
  estradiolE2?: number | null;
  lhLevel?: number | null;
  progesteroneP4?: number | null;
  medicationDose?: string | null;
  notes?: string | null;
}

export interface IvfEmbryo {
  id: number;
  cycleId: number;
  coupleId: number;
  embryoCode: string;
  fertilizationMethod: string;
  day0Maturity?: string | null;
  day1Pn?: string | null;
  day3Cells?: string | null;
  day5Grade?: string | null;
  day6Grade?: string | null;
  disposition: string;
  cryoStrawId?: number | null;
  embryologistName?: string | null;
  notes?: string | null;
}

export interface IvfAndrology {
  id: number;
  coupleId: number;
  coupleLabel: string;
  cycleId?: number | null;
  sampleDate: string;
  abstinenceDays?: number | null;
  collectionMethod?: string | null;
  volumeMl?: number | null;
  concentrationMillionMl?: number | null;
  totalMotilityPct?: number | null;
  progressiveMotilityPct?: number | null;
  normalMorphologyPct?: number | null;
  prepMethod?: string | null;
  postWashConcentration?: number | null;
  postWashMotilityPct?: number | null;
  postWashVolumeMl?: number | null;
  andrologistName?: string | null;
  impression?: string | null;
}

export interface IvfCryoStraw {
  id: number;
  coupleId: number;
  coupleCode?: string | null;
  coupleLabel: string;
  cycleId?: number | null;
  strawCode: string;
  specimenType: string;
  tankCode: string;
  canisterNo: string;
  caneCode: string;
  gobletColor: string;
  gradeSummary?: string | null;
  freezeDate: string;
  expiryDate?: string | null;
  status: string;
  annualFeeNpr: number;
  notes?: string | null;
}
