import type { OpdTriagePriority } from './types';

export interface News2Result {
  score: number;
  hasSingleRedFlag: boolean;
  risk: 'LOW' | 'LOW_MEDIUM' | 'MEDIUM' | 'HIGH';
  suggestedPriority: OpdTriagePriority;
  label: string;
  triggered: string[];
}

/**
 * Royal College of Physicians NEWS2 (National Early Warning Score 2) clinical deterioration score
 * computed from standard nursing triage vitals (RR, SpO2, Temp °C, Systolic BP, Pulse).
 */
export function computeNews2(input: {
  respiratoryRate?: number | null;
  spo2Percent?: number | null;
  temperatureC?: number | null;
  bpSystolic?: number | null;
  pulseBpm?: number | null;
}): News2Result | null {
  let score = 0;
  let count = 0;
  let redFlag = false;
  const triggered: string[] = [];

  if (input.respiratoryRate != null && input.respiratoryRate > 0) {
    count++;
    const rr = input.respiratoryRate;
    let p = 0;
    if (rr <= 8 || rr >= 25) p = 3;
    else if (rr >= 21) p = 2;
    else if (rr <= 11) p = 1;
    if (p > 0) triggered.push(`RR ${rr}/m (+${p})`);
    if (p === 3) redFlag = true;
    score += p;
  }

  if (input.spo2Percent != null && input.spo2Percent > 0) {
    count++;
    const sp = input.spo2Percent;
    let p = 0;
    if (sp <= 91) p = 3;
    else if (sp <= 93) p = 2;
    else if (sp <= 95) p = 1;
    if (p > 0) triggered.push(`SpO₂ ${sp}% (+${p})`);
    if (p === 3) redFlag = true;
    score += p;
  }

  if (input.bpSystolic != null && input.bpSystolic > 0) {
    count++;
    const bp = input.bpSystolic;
    let p = 0;
    if (bp <= 90 || bp >= 220) p = 3;
    else if (bp <= 100) p = 2;
    else if (bp <= 110) p = 1;
    if (p > 0) triggered.push(`SBP ${bp} (+${p})`);
    if (p === 3) redFlag = true;
    score += p;
  }

  if (input.pulseBpm != null && input.pulseBpm > 0) {
    count++;
    const hr = input.pulseBpm;
    let p = 0;
    if (hr <= 40 || hr >= 131) p = 3;
    else if (hr >= 111) p = 2;
    else if (hr <= 50 || hr >= 91) p = 1;
    if (p > 0) triggered.push(`HR ${hr} (+${p})`);
    if (p === 3) redFlag = true;
    score += p;
  }

  if (input.temperatureC != null && input.temperatureC > 0) {
    count++;
    const t = input.temperatureC;
    let p = 0;
    if (t <= 35.0) p = 3;
    else if (t >= 39.1) p = 2;
    else if (t <= 36.0 || t >= 38.1) p = 1;
    if (p > 0) triggered.push(`Temp ${t}°C (+${p})`);
    if (p === 3) redFlag = true;
    score += p;
  }

  if (count === 0) return null;

  if (score >= 7) {
    return {
      score,
      hasSingleRedFlag: redFlag,
      risk: 'HIGH',
      suggestedPriority: 'EMERGENCY',
      label: 'HIGH RISK · Immediate Emergency Review',
      triggered,
    };
  }
  if (score >= 5) {
    return {
      score,
      hasSingleRedFlag: redFlag,
      risk: 'MEDIUM',
      suggestedPriority: 'URGENT',
      label: 'MEDIUM RISK · Urgent Clinical Review',
      triggered,
    };
  }
  if (redFlag) {
    return {
      score,
      hasSingleRedFlag: true,
      risk: 'LOW_MEDIUM',
      suggestedPriority: 'URGENT',
      label: 'SINGLE RED FLAG · Urgent Escalation',
      triggered,
    };
  }
  return {
    score,
    hasSingleRedFlag: false,
    risk: 'LOW',
    suggestedPriority: 'ROUTINE',
    label: 'LOW RISK · Routine Queue',
    triggered,
  };
}
