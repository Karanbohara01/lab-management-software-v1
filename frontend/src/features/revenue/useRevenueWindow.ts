import { useMemo } from 'react';
import { useListParams } from '@/hooks/useListParams';
import type { DateRangeValue } from '@/components/ui/DateRangePicker';
import type { PaymentMethod } from '@/features/billing/types';
import type { RevenuePayerMode, RevenueSourceModule, RevenueWindow } from './api';
import type { RevenuePreset } from './types';

/**
 * The reporting window and global filters, kept in the URL so a slice can be bookmarked, shared
 * and reopened — and so the print route can be handed the exact same filtered view.
 */
export const REVENUE_WINDOW_PARAMS = {
  preset: '',
  from: '',
  to: '',
  branchId: '',
  sourceModule: '',
  payerMode: '',
  partnerId: '',
  doctorId: '',
  payMethod: '',
  cashier: '',
};

export interface RevenueWindowState {
  /** Set when a preset is in force. */
  preset: RevenuePreset | null;
  /** Set when an explicit range is in force. */
  range: DateRangeValue | null;
  branchId: number | undefined;
  sourceModule: RevenueSourceModule | undefined;
  payerMode: RevenuePayerMode | undefined;
  partnerId: number | undefined;
  doctorId: number | undefined;
  payMethod: PaymentMethod | undefined;
  cashier: string;
  /** Number of active non-date filters (excluding preset/range). */
  activeFilterCount: number;
  /** What the API client wants — exactly one of preset or from/to, plus active filters. */
  query: RevenueWindow;
  /** The query string to carry this window + filters onto another route (e.g. printable report). */
  search: string;
  setPreset: (preset: RevenuePreset) => void;
  setRange: (range: DateRangeValue) => void;
  setBranch: (branchId: string) => void;
  setSourceModule: (sourceModule: string) => void;
  setPayerMode: (payerMode: string) => void;
  setPartner: (partnerId: string) => void;
  setDoctor: (doctorId: string) => void;
  setPayMethod: (method: string) => void;
  setCashier: (cashier: string) => void;
  clearFilters: () => void;
}

export function useRevenueWindow(): RevenueWindowState {
  const { params, set } = useListParams(REVENUE_WINDOW_PARAMS);

  const hasRange = !!params.from && !!params.to;
  const preset = hasRange ? null : ((params.preset || 'TODAY') as RevenuePreset);
  const branchId = params.branchId ? Number(params.branchId) : undefined;
  const sourceModule = (params.sourceModule || undefined) as RevenueSourceModule | undefined;
  const payerMode = (params.payerMode || undefined) as RevenuePayerMode | undefined;
  const partnerId = params.partnerId ? Number(params.partnerId) : undefined;
  const doctorId = params.doctorId ? Number(params.doctorId) : undefined;
  const payMethod = (params.payMethod || undefined) as PaymentMethod | undefined;
  const cashier = params.cashier || '';

  const activeFilterCount =
    (branchId ? 1 : 0) +
    (sourceModule ? 1 : 0) +
    (payerMode ? 1 : 0) +
    (partnerId ? 1 : 0) +
    (doctorId ? 1 : 0) +
    (payMethod ? 1 : 0) +
    (cashier.trim() ? 1 : 0);

  const query = useMemo<RevenueWindow>(() => {
    const shared = {
      branchId,
      sourceModule,
      payerMode,
      partnerId,
      doctorId,
      payMethod,
      cashier: cashier.trim() || undefined,
    };
    return hasRange
      ? { from: params.from, to: params.to, ...shared }
      : { preset: preset ?? 'TODAY', ...shared };
  }, [hasRange, params.from, params.to, preset, branchId, sourceModule, payerMode, partnerId, doctorId, payMethod, cashier]);

  const search = useMemo(() => {
    const sp = new URLSearchParams();
    if (hasRange) {
      sp.set('from', params.from);
      sp.set('to', params.to);
    } else if (preset && preset !== 'TODAY') {
      sp.set('preset', preset);
    }
    if (params.branchId) sp.set('branchId', params.branchId);
    if (params.sourceModule) sp.set('sourceModule', params.sourceModule);
    if (params.payerMode) sp.set('payerMode', params.payerMode);
    if (params.partnerId) sp.set('partnerId', params.partnerId);
    if (params.doctorId) sp.set('doctorId', params.doctorId);
    if (params.payMethod) sp.set('payMethod', params.payMethod);
    if (params.cashier) sp.set('cashier', params.cashier);
    const s = sp.toString();
    return s ? `?${s}` : '';
  }, [
    hasRange,
    params.from,
    params.to,
    params.branchId,
    params.sourceModule,
    params.payerMode,
    params.partnerId,
    params.doctorId,
    params.payMethod,
    params.cashier,
    preset,
  ]);

  return {
    preset,
    range: hasRange ? { from: params.from, to: params.to } : null,
    branchId,
    sourceModule,
    payerMode,
    partnerId,
    doctorId,
    payMethod,
    cashier,
    activeFilterCount,
    query,
    search,
    setPreset: (next) => set({ preset: next === 'TODAY' ? '' : next, from: '', to: '' }),
    setRange: (next) => set({ from: next.from, to: next.to, preset: '' }),
    setBranch: (next) => set({ branchId: next }),
    setSourceModule: (next) => set({ sourceModule: next }),
    setPayerMode: (next) => set({ payerMode: next, ...(next === 'SELF_PAY' ? { partnerId: '' } : {}) }),
    setPartner: (next) => set({ partnerId: next, ...(next ? { payerMode: 'B2B' } : {}) }),
    setDoctor: (next) => set({ doctorId: next }),
    setPayMethod: (next) => set({ payMethod: next }),
    setCashier: (next) => set({ cashier: next }),
    clearFilters: () =>
      set({
        branchId: '',
        sourceModule: '',
        payerMode: '',
        partnerId: '',
        doctorId: '',
        payMethod: '',
        cashier: '',
      }),
  };
}
