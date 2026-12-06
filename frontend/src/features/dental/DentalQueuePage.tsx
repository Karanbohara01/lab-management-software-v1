import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, FileCheck2, Plus, Printer, Search, Wallet } from 'lucide-react';
import { useQuery } from '@/hooks/useQuery';
import { usePageTitle } from '@/components/layout/PageTitleContext';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { patientsApi } from '@/features/patients/api';
import { doctorsApi } from '@/features/doctors/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { ErrorState, LoadingState, EmptyState } from '@/components/ui/PageState';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { tOpts, useT } from '@/i18n';
import { dentalApi } from './api';
import { DentalHeader } from './DentalHeader';
import { DentalReceiptModal } from './DentalPrintModal';
import {
  FlatDentalCatalogIcon,
  FlatDentalDeskIcon,
  FlatDentalImplantIcon,
  FlatDentalToothIcon,
} from '@/components/ui/SectionFlatIcons';
import type { DentalVisit } from './types';

function localIsoToday(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const STATUS_TONE: Record<string, 'neutral' | 'info' | 'warning' | 'success' | 'danger'> = {
  CHECKED_IN: 'warning',
  IN_CONSULTATION: 'info',
  PROCEDURE_IN_PROGRESS: 'info',
  COMPLETED: 'success',
  CANCELLED: 'danger',
};

export function DentalQueuePage() {
  const t = useT();
  usePageTitle(t('Dental & Oral Surgery'));
  const navigate = useNavigate();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.DENTAL_WRITE);
  const canBill = hasPermission(PERMISSIONS.DENTAL_WRITE) || hasPermission(PERMISSIONS.DENTAL_BILLING);

  const [visitDate, setVisitDate] = useState(localIsoToday());
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  // Register visit modal
  const [registerOpen, setRegisterOpen] = useState(false);
  const [patientQuery, setPatientQuery] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [visitType, setVisitType] = useState('CONSULTATION');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [medicalAlerts, setMedicalAlerts] = useState('');
  const [consultationFee, setConsultationFee] = useState('600');
  const [collectNow, setCollectNow] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [submitting, setSubmitting] = useState(false);

  // Fee collection & receipt
  const [feeVisit, setFeeVisit] = useState<DentalVisit | null>(null);
  const [receiptVisit, setReceiptVisit] = useState<DentalVisit | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('CASH');
  const [payBusy, setPayBusy] = useState(false);
  const [issuingVisitId, setIssuingVisitId] = useState<number | null>(null);

  const { data: stats, refetch: refetchStats } = useQuery(
    () => dentalApi.stats(visitDate || undefined),
    [visitDate],
  );

  const { data: visitsPage, loading, error, refetch: refetchVisits } = useQuery(
    () =>
      dentalApi.visits.list({
        visitDate: visitDate || undefined,
        status: statusFilter || undefined,
        search: search || undefined,
        size: 50,
      }),
    [visitDate, statusFilter, search],
  );

  const { data: patientsPage } = useQuery(
    () => (registerOpen ? patientsApi.list({ query: patientQuery || undefined, activeOnly: true, size: 20 }) : Promise.resolve(null)),
    [registerOpen, patientQuery],
  );

  const { data: doctorsPage } = useQuery(
    () => (registerOpen ? doctorsApi.list({ activeOnly: true, size: 50 }) : Promise.resolve(null)),
    [registerOpen],
  );

  const handleIssueInvoice = async (v: DentalVisit) => {
    setIssuingVisitId(v.id);
    try {
      const updated = await dentalApi.visits.issueInvoice(v.id);
      toast.success(t('Issued IRD Tax Invoice {num}', { num: updated.invoiceNumber ?? '' }));
      refetchVisits();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to issue IRD tax invoice'));
    } finally {
      setIssuingVisitId(null);
    }
  };

  const handleCreateVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId && !walkInName.trim()) {
      toast.error(t('Please select a patient or enter a walk-in patient name'));
      return;
    }
    setSubmitting(true);
    try {
      const created = await dentalApi.visits.create({
        patientId: selectedPatientId ? Number(selectedPatientId) : null,
        patientName: !selectedPatientId ? walkInName.trim() : undefined,
        patientPhone: !selectedPatientId ? walkInPhone.trim() || undefined : undefined,
        doctorId: doctorId ? Number(doctorId) : null,
        visitType,
        chiefComplaint: chiefComplaint.trim() || undefined,
        medicalAlerts: medicalAlerts.trim() || undefined,
        consultationFee: Number(consultationFee) || 0,
        collectPaymentNow: collectNow,
        paymentMethod,
      });
      toast.success(t('Dental visit {num} registered', { num: created.visitNumber }));
      setRegisterOpen(false);
      setSelectedPatientId('');
      setWalkInName('');
      setWalkInPhone('');
      setChiefComplaint('');
      setMedicalAlerts('');
      refetchVisits();
      refetchStats();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to register dental visit'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCollectFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feeVisit) return;
    setPayBusy(true);
    try {
      await dentalApi.visits.collectFee(feeVisit.id, {
        amount: Number(payAmount) || 0,
        paymentMethod: payMethod,
      });
      toast.success(t('Consultation fee collected'));
      setFeeVisit(null);
      refetchVisits();
      refetchStats();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to collect fee'));
    } finally {
      setPayBusy(false);
    }
  };

  return (
    <>
      <DentalHeader
        actions={
          canWrite && (
            <Button onClick={() => setRegisterOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden />
              {t('Register Dental Visit')}
            </Button>
          )
        }
      />

      {/* KPI Strip */}
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 shadow-card">
          <div>
            <div className="text-xs font-medium text-muted">{t('Visits Today')}</div>
            <div className="mt-1 text-2xl font-bold text-foreground">{stats?.totalVisitsToday ?? 0}</div>
          </div>
          <div className="rounded-lg bg-sky-500/10 p-2.5">
            <FlatDentalDeskIcon className="h-6 w-6" />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 shadow-card">
          <div>
            <div className="text-xs font-medium text-muted">{t('Active Treatments')}</div>
            <div className="mt-1 text-2xl font-bold text-foreground">{stats?.activeTreatments ?? 0}</div>
          </div>
          <div className="rounded-lg bg-sky-500/10 p-2.5">
            <FlatDentalToothIcon className="h-6 w-6" />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 shadow-card">
          <div>
            <div className="text-xs font-medium text-muted">{t('Completed Today')}</div>
            <div className="mt-1 text-2xl font-bold text-emerald-600">{stats?.completedTreatmentsToday ?? 0}</div>
          </div>
          <div className="rounded-lg bg-emerald-500/10 p-2.5">
            <FlatDentalImplantIcon className="h-6 w-6" />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 shadow-card">
          <div>
            <div className="text-xs font-medium text-muted">{t('Ortho / Implant Plans')}</div>
            <div className="mt-1 text-2xl font-bold text-foreground">{stats?.activePackages ?? 0}</div>
          </div>
          <div className="rounded-lg bg-indigo-500/10 p-2.5">
            <FlatDentalImplantIcon className="h-6 w-6" />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 shadow-card">
          <div>
            <div className="text-xs font-medium text-muted">{t('Revenue Today')}</div>
            <div className="mt-1 text-xl font-bold text-foreground">{formatMoney(stats?.collectedRevenueToday ?? 0)}</div>
            {(stats?.pendingDuesToday ?? 0) > 0 && (
              <div className="text-[11px] text-rose-600">{t('Due')}: {formatMoney(stats?.pendingDuesToday ?? 0)}</div>
            )}
          </div>
          <div className="rounded-lg bg-amber-500/10 p-2.5">
            <FlatDentalCatalogIcon className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* Filters */}
      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { value: '', label: t('All Visits') },
              { value: 'CHECKED_IN', label: t('Checked In') },
              { value: 'IN_CONSULTATION', label: t('In Chair') },
              { value: 'PROCEDURE_IN_PROGRESS', label: t('Procedure') },
              { value: 'COMPLETED', label: t('Completed') },
            ].map((pill) => (
              <button
                key={pill.value || 'all'}
                type="button"
                onClick={() => setStatusFilter(pill.value)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  statusFilter === pill.value
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'border border-border bg-surface-muted/50 text-muted hover:text-foreground'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} className="w-40" />
            {visitDate && (
              <Button variant="ghost" size="sm" onClick={() => setVisitDate('')}>
                {t('All dates')}
              </Button>
            )}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
              <Input
                placeholder={t('Search patient, visit # or diagnosis…')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-64 pl-9"
              />
            </div>
          </div>
        </div>
      </Card>

      {/* Queue Table */}
      <Card>
        {loading && !visitsPage ? (
          <LoadingState label={t('Loading dental queue…')} />
        ) : error ? (
          <ErrorState message={error} onRetry={refetchVisits} />
        ) : !visitsPage || visitsPage.content.length === 0 ? (
          <EmptyState
            title={t('No dental visits found')}
            message={t('Register a dental consultation, emergency toothache, or ortho/implant visit.')}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-label uppercase text-muted">
                  <th className="px-4 py-3">{t('Visit #')}</th>
                  <th className="px-4 py-3">{t('Patient')}</th>
                  <th className="px-4 py-3">{t('Dental Surgeon & Type')}</th>
                  <th className="px-4 py-3">{t('Complaint & Alerts')}</th>
                  <th className="px-4 py-3">{t('Fee Status')}</th>
                  <th className="px-4 py-3">{t('Status')}</th>
                  <th className="px-4 py-3 text-right">{t('Workspace')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {visitsPage.content.map((v) => {
                  const balance = Math.max(0, v.consultationFee - v.paidAmount);
                  return (
                    <tr key={v.id} className="hover:bg-surface-muted/40">
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-foreground">{v.visitNumber}</div>
                        <div className="text-[11px] text-muted">{v.visitDate}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground">{v.patientName}</div>
                        <div className="text-xs text-muted">
                          {v.patientMrn || 'WALK-IN'}
                          {v.patientAgeGender ? ` · ${v.patientAgeGender}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">{v.doctorName}</div>
                        <div className="text-xs text-muted">{v.visitType.replace(/_/g, ' ')}</div>
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <div className="truncate text-xs text-foreground">{v.diagnosis || v.chiefComplaint || '—'}</div>
                        {v.medicalAlerts && (
                          <div className="mt-0.5 truncate text-[11px] font-semibold text-rose-600">
                            Alert: {v.medicalAlerts}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-foreground">{formatMoney(v.consultationFee)}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1">
                          <Badge tone={v.paymentStatus === 'PAID' ? 'success' : v.paymentStatus === 'PARTIAL' ? 'warning' : 'danger'}>
                            {v.paymentStatus}
                          </Badge>
                          {v.invoiceId && (
                            <Link
                              to={`/app/invoices/${v.invoiceId}`}
                              className="inline-flex items-center gap-0.5 rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 hover:underline dark:bg-indigo-950/40 dark:text-indigo-300"
                            >
                              <FileCheck2 className="h-3 w-3" aria-hidden />
                              {v.invoiceNumber}
                            </Link>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={STATUS_TONE[v.status] ?? 'neutral'}>{v.status.replace(/_/g, ' ')}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canBill && !v.invoiceId && v.patientId && v.consultationFee > 0 && v.status !== 'CANCELLED' && (
                            <Button
                              variant="secondary"
                              size="sm"
                              loading={issuingVisitId === v.id}
                              onClick={() => handleIssueInvoice(v)}
                            >
                              <FileCheck2 className="h-3.5 w-3.5" aria-hidden />
                              {t('IRD Bill')}
                            </Button>
                          )}
                          {canBill && balance > 0 && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setFeeVisit(v);
                                setPayAmount(String(balance));
                              }}
                            >
                              <Wallet className="h-3.5 w-3.5" aria-hidden />
                              {t('Collect')}
                            </Button>
                          )}
                          <Button variant="ghost" size="sm" onClick={() => setReceiptVisit(v)} title={t('Print Receipt')}>
                            <Printer className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                          <Button size="sm" onClick={() => navigate(`/app/dental/visit/${v.id}`)}>
                            {t('Odontogram & EMR')}
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Register Dental Visit Modal */}
      <Modal open={registerOpen} onClose={() => setRegisterOpen(false)} title={t('Register Dental Visit')} size="lg">
        <form onSubmit={handleCreateVisit} className="space-y-4">
          <div className="rounded-lg border border-border bg-surface-muted/40 p-3">
            <Input
              label={t('Search Registered Patient')}
              placeholder={t('Name, MRN, or phone…')}
              value={patientQuery}
              onChange={(e) => setPatientQuery(e.target.value)}
              className="mb-2"
            />
            <Select
              label={t('Select Patient')}
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              options={[
                { value: '', label: t('— Or register as Walk-in below —') },
                ...(patientsPage?.content ?? []).map((p) => ({
                  value: String(p.id),
                  label: `${p.fullName} (${p.mrn}) · ${p.phone ?? ''}`,
                })),
              ]}
            />
            {!selectedPatientId && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Input label={t('Walk-in Patient Name')} value={walkInName} onChange={(e) => setWalkInName(e.target.value)} placeholder="e.g., Suman Karki" required={!selectedPatientId} />
                <Input label={t('Phone Number')} value={walkInPhone} onChange={(e) => setWalkInPhone(e.target.value)} placeholder="98XXXXXXXX" />
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label={t('Dental Surgeon')}
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
              options={[
                { value: '', label: t('Duty Dental Surgeon') },
                ...(doctorsPage?.content ?? []).map((d) => ({ value: String(d.id), label: d.fullName })),
              ]}
            />
            <Select
              label={t('Visit Type')}
              value={visitType}
              onChange={(e) => setVisitType(e.target.value)}
              options={[
                { value: 'CONSULTATION', label: t('Dental Consultation') },
                { value: 'EMERGENCY_PAIN', label: t('Emergency Toothache / Trauma') },
                { value: 'ORTHO_ADJUSTMENT', label: t('Ortho Braces / Aligner Check') },
                { value: 'IMPLANT_STAGE', label: t('Implant Stage Review') },
                { value: 'ORAL_SURGERY', label: t('Oral Surgery') },
                { value: 'FOLLOW_UP', label: t('Follow-up') },
              ]}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={t('Chief Complaint')}
              value={chiefComplaint}
              onChange={(e) => setChiefComplaint(e.target.value)}
              placeholder="e.g., Lower right molar pain / bleeding gums"
            />
            <Input
              label={t('Medical Alerts (Allergies / Anticoagulants / Diabetes)')}
              value={medicalAlerts}
              onChange={(e) => setMedicalAlerts(e.target.value)}
              placeholder="e.g., Penicillin allergy, Aspirin, Diabetes"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={t('Consultation Fee (NPR)')}
              type="number"
              min="0"
              step="0.01"
              value={consultationFee}
              onChange={(e) => setConsultationFee(e.target.value)}
            />
            <Select
              label={t('Payment Method')}
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              options={tOpts([
                { value: 'CASH', label: 'Cash' },
                { value: 'QR_ESEWA', label: 'Fonepay / eSewa QR' },
                { value: 'CARD', label: 'Card' },
              ])}
            />
          </div>

          <label className="flex items-center gap-2 text-sm font-medium text-foreground">
            <input type="checkbox" checked={collectNow} onChange={(e) => setCollectNow(e.target.checked)} className="h-4 w-4 rounded text-sky-600" />
            {t('Collect consultation fee now')}
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setRegisterOpen(false)}>{t('Cancel')}</Button>
            <Button type="submit" loading={submitting}>{t('Check In Patient')}</Button>
          </div>
        </form>
      </Modal>

      {/* Collect Fee Modal */}
      <Modal open={!!feeVisit} onClose={() => setFeeVisit(null)} title={t('Collect Dental Fee')}>
        <form onSubmit={handleCollectFee} className="space-y-4">
          <Input label={t('Amount (NPR)')} type="number" min="1" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required />
          <Select
            label={t('Payment Method')}
            value={payMethod}
            onChange={(e) => setPayMethod(e.target.value)}
            options={tOpts([
              { value: 'CASH', label: 'Cash' },
              { value: 'QR_ESEWA', label: 'Fonepay / eSewa QR' },
              { value: 'CARD', label: 'Card' },
            ])}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setFeeVisit(null)}>{t('Cancel')}</Button>
            <Button type="submit" loading={payBusy}>{t('Confirm Payment')}</Button>
          </div>
        </form>
      </Modal>

      {receiptVisit && (
        <DentalReceiptModal
          open={true}
          onClose={() => setReceiptVisit(null)}
          refNumber={receiptVisit.visitNumber}
          date={receiptVisit.visitDate}
          patientName={receiptVisit.patientName}
          patientMrn={receiptVisit.patientMrn}
          providerName={receiptVisit.doctorName}
          itemTitle={`Dental Consultation (${receiptVisit.visitType.replace(/_/g, ' ')})`}
          itemSubtitle={receiptVisit.chiefComplaint}
          feeAmount={receiptVisit.consultationFee}
          paidAmount={receiptVisit.paidAmount}
          paymentStatus={receiptVisit.paymentStatus}
          paymentMethod={receiptVisit.paymentMethod}
        />
      )}
    </>
  );
}
