import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FaBell,
  FaClock,
  FaTriangleExclamation,
  FaCommentSms,
  FaCircleCheck,
  FaUser,
  FaPhone,
  FaPills,
  FaPlus,
  FaMagnifyingGlass,
  FaRotate,
  FaPaperPlane,
  FaCalendarDays,
  FaCartShopping,
  FaWhatsapp,
  FaCheck,
} from 'react-icons/fa6';
import { PharmacyHeader } from './PharmacyHeader';
import { pharmacyApi } from './api';
import type { RefillSchedule, RefillStats, CreateRefillScheduleRequest } from './types';
import { useT } from '@/i18n';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/toast';

export function PharmacyRefillsPage() {
  const t = useT();
  const toast = useToast();
  const navigate = useNavigate();

  const [refills, setRefills] = useState<RefillSchedule[]>([]);
  const [stats, setStats] = useState<RefillStats>({
    totalScheduled: 0,
    overdue: 0,
    dueThisWeek: 0,
    remindersSent: 0,
    completedRefills: 0,
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [sendingId, setSendingId] = useState<number | null>(null);

  // Quick SMS / WhatsApp Preview Modal
  const [previewRefill, setPreviewRefill] = useState<RefillSchedule | null>(null);

  // New Refill Schedule Modal
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [formData, setFormData] = useState<Partial<CreateRefillScheduleRequest>>({
    patientName: '',
    patientPhone: '',
    itemName: '',
    courseDays: 30,
    dispensedQuantity: 30,
    unitType: 'TAB',
    dosageInstruction: '1 tab daily morning after food',
    notes: 'Chronic maintenance therapy',
  });

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [listRes, statsRes] = await Promise.all([
        pharmacyApi.refills.list({
          status: statusFilter === 'ALL' ? undefined : statusFilter,
          query: searchQuery || undefined,
        }),
        pharmacyApi.refills.stats(),
      ]);
      setRefills(listRes?.content || (Array.isArray(listRes) ? listRes : []));
      setStats(statsRes);
    } catch {
      toast.error(t('Failed to load refill schedules'));
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, searchQuery, toast, t]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSendReminder = async (refill: RefillSchedule) => {
    setSendingId(refill.id);
    try {
      await pharmacyApi.refills.sendReminder(refill.id);
      toast.success(t('SMS alert successfully dispatched to {phone}', { phone: refill.patientPhone }));
      setPreviewRefill(null);
      loadData();
    } catch {
      toast.error(t('Please check SMS gateway connection or patient phone number.'));
    } finally {
      setSendingId(null);
    }
  };

  const handleMarkRefilled = async (id: number) => {
    try {
      await pharmacyApi.refills.markRefilled(id);
      toast.success(t('Patient medication adherence course updated.'));
      loadData();
    } catch {
      toast.error(t('Update failed'));
    }
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.patientName || !formData.patientPhone || !formData.itemName) {
      toast.error(t('Please enter Patient Name, Phone Number, and Medicine Name.'));
      return;
    }

    try {
      await pharmacyApi.refills.create({
        patientName: formData.patientName,
        patientPhone: formData.patientPhone,
        itemId: 1,
        itemName: formData.itemName,
        dispensedQuantity: formData.dispensedQuantity || 30,
        unitType: formData.unitType || 'TAB',
        dosageInstruction: formData.dosageInstruction,
        courseDays: formData.courseDays || 30,
        notes: formData.notes,
      });

      toast.success(t('Auto-reminder scheduled for {name}', { name: formData.patientName }));
      setShowCreateModal(false);
      loadData();
    } catch {
      toast.error(t('Failed to create refill schedule'));
    }
  };

  // Filtered refills list
  const filteredRefills = useMemo(() => {
    return refills.filter((r) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesQuery =
          r.patientName.toLowerCase().includes(q) ||
          r.patientPhone.includes(q) ||
          r.itemName.toLowerCase().includes(q);
        if (!matchesQuery) return false;
      }
      if (statusFilter === 'DUE_THIS_WEEK') return !r.isOverdue && r.status !== 'REFILLED';
      if (statusFilter === 'OVERDUE') return r.isOverdue && r.status !== 'REFILLED';
      if (statusFilter === 'REMINDER_SENT') return r.status === 'REMINDER_SENT';
      if (statusFilter === 'REFILLED') return r.status === 'REFILLED';
      return true;
    });
  }, [refills, searchQuery, statusFilter]);

  // Generate WhatsApp Direct URL
  const getWhatsAppUrl = (refill: RefillSchedule) => {
    const phoneClean = refill.patientPhone.replace(/\D/g, '');
    const phoneWithCountry = phoneClean.length === 10 ? `977${phoneClean}` : phoneClean;
    const msg = `नमस्ते ${refill.patientName} ज्यू, अस्पताल फार्मेसीबाट तपाईंको औषधि (${refill.itemName}) सकिन लागेकोले समयमै रिफिल गराउनुहोला। सम्पर्क: ०१-४४५५६६० / LIMS Pharmacy.`;
    return `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(msg)}`;
  };

  return (
    <div className="space-y-4">
      {/* Shared Pharmacy Sub-Navigation */}
      <PharmacyHeader />

      {/* Modern Flaticon KPI Metric Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {/* Card 1: Total Scheduled */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-3.5 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted uppercase tracking-wider">{t('Total Scheduled')}</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 border border-blue-200/80 text-blue-600 dark:bg-blue-950/50 dark:border-blue-800/50 dark:text-blue-300 shadow-2xs">
              <FaCalendarDays className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-1.5 text-2xl font-black tracking-tight text-foreground">{stats.totalScheduled}</div>
          <div className="mt-0.5 text-[10px] text-muted font-medium">{t('Active chronic regimens')}</div>
        </div>

        {/* Card 2: Due This Week */}
        <div className="relative overflow-hidden rounded-2xl border border-amber-200/80 bg-amber-50/40 p-3.5 shadow-2xs hover:shadow-xs transition dark:border-amber-900/40 dark:bg-amber-950/20">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider">{t('Due This Week')}</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100/80 border border-amber-300 text-amber-700 dark:bg-amber-900/50 dark:border-amber-800 dark:text-amber-300 shadow-2xs">
              <FaClock className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-1.5 text-2xl font-black tracking-tight text-amber-900 dark:text-amber-100">{stats.dueThisWeek}</div>
          <div className="mt-0.5 text-[10px] text-amber-700 dark:text-amber-300 font-semibold">{t('Approaching medication end')}</div>
        </div>

        {/* Card 3: Overdue Refills */}
        <div className="relative overflow-hidden rounded-2xl border border-red-200/80 bg-red-50/40 p-3.5 shadow-2xs hover:shadow-xs transition dark:border-red-900/40 dark:bg-red-950/20">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-red-800 dark:text-red-300 uppercase tracking-wider">{t('Overdue Refills')}</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-100/80 border border-red-300 text-red-700 dark:bg-red-900/50 dark:border-red-800 dark:text-red-300 shadow-2xs">
              <FaTriangleExclamation className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-1.5 text-2xl font-black tracking-tight text-red-900 dark:text-red-100">{stats.overdue}</div>
          <div className="mt-0.5 text-[10px] text-red-700 dark:text-red-300 font-semibold">{t('Missed compliance date')}</div>
        </div>

        {/* Card 4: Reminders Sent */}
        <div className="relative overflow-hidden rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-3.5 shadow-2xs hover:shadow-xs transition dark:border-indigo-900/40 dark:bg-indigo-950/20">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-indigo-800 dark:text-indigo-300 uppercase tracking-wider">{t('Reminders Dispatched')}</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-100/80 border border-indigo-300 text-indigo-700 dark:bg-indigo-900/50 dark:border-indigo-800 dark:text-indigo-300 shadow-2xs">
              <FaCommentSms className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-1.5 text-2xl font-black tracking-tight text-indigo-900 dark:text-indigo-100">{stats.remindersSent}</div>
          <div className="mt-0.5 text-[10px] text-indigo-700 dark:text-indigo-300 font-semibold">{t('Automated SMS & WhatsApp alerts')}</div>
        </div>

        {/* Card 5: Completed Refills */}
        <div className="relative overflow-hidden rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 shadow-2xs hover:shadow-xs transition dark:border-emerald-900/40 dark:bg-emerald-950/20">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider">{t('Adherence Rate')}</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100/80 border border-emerald-300 text-emerald-700 dark:bg-emerald-900/50 dark:border-emerald-800 dark:text-emerald-300 shadow-2xs">
              <FaCircleCheck className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-1.5 text-2xl font-black tracking-tight text-emerald-900 dark:text-emerald-100">{stats.completedRefills}</div>
          <div className="mt-0.5 text-[10px] text-emerald-700 dark:text-emerald-300 font-semibold">{t('Refills dispensed successfully')}</div>
        </div>
      </div>

      {/* Main Header and Filter Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-border/80 bg-surface p-3 shadow-xs">
        <div className="relative flex-1 max-w-md">
          <FaMagnifyingGlass className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted" />
          <Input
            placeholder={t('Search by patient name, phone, or medicine...')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-8 text-xs rounded-xl font-medium"
          />
        </div>

        {/* Status Filters */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'ALL', label: t('All Schedules') },
            { id: 'DUE_THIS_WEEK', label: t('Due This Week') },
            { id: 'OVERDUE', label: t('Overdue') },
            { id: 'REMINDER_SENT', label: t('SMS Alerted') },
            { id: 'REFILLED', label: t('Refilled') },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition shadow-2xs cursor-pointer active:scale-95 ${
                statusFilter === tab.id
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'border border-border bg-surface-muted/60 text-muted hover:text-foreground hover:bg-surface-muted'
              }`}
            >
              {tab.label}
            </button>
          ))}

          <Button
            size="sm"
            onClick={() => setShowCreateModal(true)}
            className="h-8 rounded-xl text-xs font-extrabold gap-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md hover:from-blue-700 hover:to-indigo-700 active:scale-95 cursor-pointer ml-1"
          >
            <FaPlus className="h-3 w-3" />
            {t('New Refill Schedule')}
          </Button>
        </div>
      </div>

      {/* Refills Table */}
      <div className="rounded-2xl border border-border/80 bg-surface shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-muted/60 text-muted font-black text-[11px] uppercase tracking-wider border-b border-border/80">
              <tr>
                <th className="px-4 py-3.5">{t('Patient Details')}</th>
                <th className="px-4 py-3.5">{t('Medicine & Regimen')}</th>
                <th className="px-4 py-3.5">{t('Refill Due Date')}</th>
                <th className="px-4 py-3.5">{t('Status')}</th>
                <th className="px-4 py-3.5">{t('Reminders')}</th>
                <th className="px-4 py-3.5 text-right">{t('Adherence Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-muted">
                    <FaRotate className="mx-auto h-5 w-5 animate-spin text-primary mb-2" />
                    {t('Loading refill schedules...')}
                  </td>
                </tr>
              ) : filteredRefills.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center">
                    <div className="mx-auto flex flex-col items-center justify-center max-w-sm">
                      <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-muted text-muted">
                        <FaBell className="h-6 w-6 opacity-60" />
                      </div>
                      <p className="font-extrabold text-foreground text-sm">{t('No refill schedules found')}</p>
                      <p className="text-xs text-muted max-w-sm mx-auto mt-1">
                        {t('When dispensing chronic maintenance medications at POS, schedule automated SMS reminders to keep patient adherence high.')}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredRefills.map((refill) => {
                  return (
                    <tr key={refill.id} className="hover:bg-blue-50/20 transition dark:hover:bg-blue-950/10">
                      <td className="px-4 py-3">
                        <div className="font-bold text-foreground flex items-center gap-1.5">
                          <FaUser className="h-3 w-3 text-muted" />
                          {refill.patientName}
                        </div>
                        <div className="text-[11px] text-muted flex items-center gap-1 mt-0.5 font-mono font-medium">
                          <FaPhone className="h-2.5 w-2.5" />
                          {refill.patientPhone}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-bold text-foreground flex items-center gap-1.5">
                          <FaPills className="h-3 w-3 text-primary" />
                          {refill.itemName}
                        </div>
                        <div className="text-[10px] text-muted mt-0.5">
                          {refill.dispensedQuantity} {refill.unitType} ({refill.courseDays} days) • {refill.dosageInstruction || 'Standard regimen'}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground">
                          {new Date(refill.refillDueDate).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </div>
                        {refill.isOverdue && refill.status !== 'REFILLED' ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-600 dark:text-red-400">
                            <FaTriangleExclamation className="h-2.5 w-2.5" />
                            {t('Overdue')}
                          </span>
                        ) : (
                          <span className="text-[10px] text-muted font-medium">
                            {refill.courseDays} {t('day course')}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {refill.status === 'REFILLED' && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                            <FaCircleCheck className="h-2.5 w-2.5" />
                            {t('Refilled')}
                          </span>
                        )}
                        {refill.status === 'REMINDER_SENT' && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-extrabold text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300">
                            <FaPaperPlane className="h-2.5 w-2.5" />
                            {t('SMS Alerted')}
                          </span>
                        )}
                        {refill.status === 'SCHEDULED' && !refill.isOverdue && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-surface-muted px-2 py-0.5 text-[10px] font-bold text-muted">
                            <FaClock className="h-2.5 w-2.5" />
                            {t('Scheduled')}
                          </span>
                        )}
                        {refill.status === 'SCHEDULED' && refill.isOverdue && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2 py-0.5 text-[10px] font-extrabold text-red-800 dark:bg-red-950/40 dark:text-red-300">
                            <FaTriangleExclamation className="h-2.5 w-2.5" />
                            {t('Overdue')}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <div className="text-xs font-bold text-foreground">
                          {refill.reminderCount} {t('dispatched')}
                        </div>
                        {refill.lastReminderSentAt && (
                          <div className="text-[10px] text-muted font-mono">
                            {new Date(refill.lastReminderSentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {refill.status !== 'REFILLED' && (
                            <>
                              {/* SMS / WhatsApp Quick Preview */}
                              <Button
                                size="sm"
                                variant="secondary"
                                className="h-7 text-[10px] font-bold gap-1 cursor-pointer border-blue-200 text-blue-700 hover:bg-blue-50"
                                onClick={() => setPreviewRefill(refill)}
                              >
                                <FaCommentSms className="h-2.5 w-2.5 text-blue-600" />
                                {t('Alert')}
                              </Button>

                              {/* WhatsApp Direct */}
                              <a
                                href={getWhatsAppUrl(refill)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-emerald-300 bg-emerald-50 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100 transition"
                                title="Open WhatsApp Direct Chat"
                              >
                                <FaWhatsapp className="h-3 w-3 text-emerald-600" />
                                WA
                              </a>

                              {/* Mark Refilled */}
                              <Button
                                size="sm"
                                variant="secondary"
                                className="h-7 text-[10px] font-bold gap-1 cursor-pointer border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                                onClick={() => handleMarkRefilled(refill.id)}
                              >
                                <FaCheck className="h-2.5 w-2.5 text-emerald-600" />
                                {t('Refilled')}
                              </Button>

                              {/* Dispense at POS */}
                              <Button
                                size="sm"
                                className="h-7 text-[10px] font-bold gap-1 bg-primary text-primary-foreground cursor-pointer"
                                onClick={() => navigate(`/app/pharmacy/pos?search=${encodeURIComponent(refill.itemName)}`)}
                              >
                                <FaCartShopping className="h-2.5 w-2.5" />
                                {t('Dispense')}
                              </Button>
                            </>
                          )}
                          {refill.status === 'REFILLED' && (
                            <span className="text-[10px] text-emerald-600 font-extrabold flex items-center gap-1">
                              <FaCircleCheck className="h-2.5 w-2.5" />
                              {t('Adherence completed')}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SMS & WhatsApp Alert Preview Modal */}
      {previewRefill && (
        <Modal
          open={true}
          onClose={() => setPreviewRefill(null)}
          title={t('Dispatch Patient Refill Reminder')}
          size="md"
        >
          <div className="space-y-4 p-1 text-xs">
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 space-y-1.5 dark:border-blue-900/40 dark:bg-blue-950/20">
              <div className="flex justify-between">
                <span className="text-muted font-bold">Patient Name:</span>
                <strong className="text-foreground">{previewRefill.patientName}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted font-bold">Phone Number:</span>
                <strong className="text-foreground font-mono">{previewRefill.patientPhone}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted font-bold">Prescribed Drug:</span>
                <strong className="text-foreground">{previewRefill.itemName} ({previewRefill.courseDays} days)</strong>
              </div>
            </div>

            {/* Bilingual SMS Message Preview Box */}
            <div className="rounded-xl border border-border p-3 bg-surface space-y-2">
              <label className="font-extrabold text-foreground block">
                {t('Bilingual Nepali SMS Preview (Telephony Gateway):')}
              </label>
              <div className="rounded-lg bg-surface-muted p-2.5 font-sans text-xs text-foreground leading-relaxed border border-border/60">
                नमस्ते <strong>{previewRefill.patientName}</strong> ज्यू, अस्पताल फार्मेसीबाट तपाईंको औषधि (<strong>{previewRefill.itemName}</strong>) को {previewRefill.courseDays} दिने मात्रा सकिन लागेकोले नियमित सेवन कायम राख्न समयमै रिफिल गराउनुहोला। सम्पर्क: ०१-४४५५६६० / LIMS Hospital Pharmacy.
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button variant="secondary" onClick={() => setPreviewRefill(null)}>
                {t('Cancel')}
              </Button>
              <a
                href={getWhatsAppUrl(previewRefill)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition"
              >
                <FaWhatsapp className="h-3.5 w-3.5 text-emerald-600" />
                {t('Send via WhatsApp')}
              </a>
              <Button
                onClick={() => handleSendReminder(previewRefill)}
                disabled={sendingId === previewRefill.id}
                className="gap-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-extrabold shadow-md hover:from-blue-700 hover:to-indigo-700"
              >
                {sendingId === previewRefill.id ? (
                  <FaRotate className="h-3 w-3 animate-spin" />
                ) : (
                  <FaPaperPlane className="h-3 w-3" />
                )}
                {t('Dispatch Gateway SMS')}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Manual Refill Schedule Modal */}
      {showCreateModal && (
        <Modal
          open={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          title={t('Schedule Chronic Patient Refill Reminder')}
          size="lg"
        >
          <form onSubmit={handleCreateSchedule} className="space-y-4 p-1 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-foreground block mb-1">{t('Patient Full Name *')}</label>
                <Input
                  required
                  placeholder="e.g. Ram Bahadur Thapa"
                  value={formData.patientName}
                  onChange={(e) => setFormData({ ...formData, patientName: e.target.value })}
                  className="h-8 rounded-xl text-xs font-medium"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-foreground block mb-1">{t('Patient Mobile Number *')}</label>
                <Input
                  required
                  placeholder="e.g. 9841234567"
                  value={formData.patientPhone}
                  onChange={(e) => setFormData({ ...formData, patientPhone: e.target.value })}
                  className="h-8 rounded-xl text-xs font-mono font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-foreground block mb-1">{t('Chronic Medicine *')}</label>
                <Input
                  required
                  placeholder="e.g. Amlodipine 5mg"
                  value={formData.itemName}
                  onChange={(e) => setFormData({ ...formData, itemName: e.target.value })}
                  className="h-8 rounded-xl text-xs font-medium"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-foreground block mb-1">{t('Course Duration (Days) *')}</label>
                <Input
                  type="number"
                  min="1"
                  required
                  value={formData.courseDays}
                  onChange={(e) => setFormData({ ...formData, courseDays: parseInt(e.target.value) || 30 })}
                  className="h-8 rounded-xl text-xs font-mono font-bold"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-foreground block mb-1">{t('Dispensed Quantity')}</label>
                <Input
                  type="number"
                  min="1"
                  value={formData.dispensedQuantity}
                  onChange={(e) => setFormData({ ...formData, dispensedQuantity: parseInt(e.target.value) || 30 })}
                  className="h-8 rounded-xl text-xs font-mono font-bold"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-foreground block mb-1">{t('Dosage Direction / Instructions')}</label>
              <Input
                placeholder="e.g. 1 Tablet daily morning after meals (बिहान १ चक्की खानापछि)"
                value={formData.dosageInstruction}
                onChange={(e) => setFormData({ ...formData, dosageInstruction: e.target.value })}
                className="h-8 rounded-xl text-xs font-medium"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-foreground block mb-1">{t('Clinical Maintenance Notes')}</label>
              <Input
                placeholder="e.g. Essential Hypertension maintenance (Blood Pressure)"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                className="h-8 rounded-xl text-xs font-medium"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="secondary" onClick={() => setShowCreateModal(false)}>
                {t('Cancel')}
              </Button>
              <Button type="submit" className="gap-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-extrabold shadow-md hover:from-blue-700 hover:to-indigo-700">
                <FaCheck className="h-3 w-3" />
                {t('Schedule Chronic Reminder')}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export default PharmacyRefillsPage;
