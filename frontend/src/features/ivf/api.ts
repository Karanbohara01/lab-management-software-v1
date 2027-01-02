import { httpClient } from '@/api/client';
import type {
  IvfAndrology,
  IvfCouple,
  IvfCryoStraw,
  IvfCycle,
  IvfEmbryo,
  IvfStats,
  IvfStimulationDay,
} from './types';

export const ivfApi = {
  stats: () => httpClient.get<IvfStats>('/ivf/stats').then((r) => r.data),

  couples: {
    list: (search?: string) =>
      httpClient.get<IvfCouple[]>('/ivf/couples', { params: { search: search || undefined } }).then((r) => r.data),
    create: (payload: Record<string, unknown>) =>
      httpClient.post<IvfCouple>('/ivf/couples', payload).then((r) => r.data),
    saveConsent: (id: number, payload: { femaleConsentSig?: string; maleConsentSig?: string; witnessName?: string }) =>
      httpClient.post<IvfCouple>(`/ivf/couples/${id}/consent`, payload).then((r) => r.data),
  },

  cycles: {
    list: (coupleId?: number) =>
      httpClient.get<IvfCycle[]>('/ivf/cycles', { params: { coupleId } }).then((r) => r.data),
    create: (payload: Record<string, unknown>) =>
      httpClient.post<IvfCycle>('/ivf/cycles', payload).then((r) => r.data),
    update: (id: number, payload: Record<string, unknown>) =>
      httpClient.patch<IvfCycle>(`/ivf/cycles/${id}`, payload).then((r) => r.data),
    recordPayment: (id: number, amount: number, paymentMethod = 'CASH') =>
      httpClient
        .post<IvfCycle>(`/ivf/cycles/${id}/payment`, null, { params: { amount, paymentMethod } })
        .then((r) => r.data),
  },

  stimulation: {
    list: (cycleId: number) =>
      httpClient.get<IvfStimulationDay[]>(`/ivf/cycles/${cycleId}/stimulation`).then((r) => r.data),
    add: (payload: Record<string, unknown>) =>
      httpClient.post<IvfStimulationDay>('/ivf/stimulation', payload).then((r) => r.data),
    remove: (id: number) => httpClient.delete(`/ivf/stimulation/${id}`),
  },

  embryos: {
    list: (cycleId: number) =>
      httpClient.get<IvfEmbryo[]>(`/ivf/cycles/${cycleId}/embryos`).then((r) => r.data),
    save: (payload: Record<string, unknown>) =>
      httpClient.post<IvfEmbryo>('/ivf/embryos', payload).then((r) => r.data),
    update: (id: number, params: { disposition?: string; day5Grade?: string }) =>
      httpClient.patch<IvfEmbryo>(`/ivf/embryos/${id}`, null, { params }).then((r) => r.data),
  },

  andrology: {
    list: (coupleId?: number) =>
      httpClient.get<IvfAndrology[]>('/ivf/andrology', { params: { coupleId } }).then((r) => r.data),
    create: (payload: Record<string, unknown>) =>
      httpClient.post<IvfAndrology>('/ivf/andrology', payload).then((r) => r.data),
  },

  cryo: {
    list: (coupleId?: number) =>
      httpClient.get<IvfCryoStraw[]>('/ivf/cryo', { params: { coupleId } }).then((r) => r.data),
    create: (payload: Record<string, unknown>) =>
      httpClient.post<IvfCryoStraw>('/ivf/cryo', payload).then((r) => r.data),
    updateStatus: (id: number, params: { status?: string; nextExpiryDate?: string }) =>
      httpClient.patch<IvfCryoStraw>(`/ivf/cryo/${id}`, null, { params }).then((r) => r.data),
  },
};
