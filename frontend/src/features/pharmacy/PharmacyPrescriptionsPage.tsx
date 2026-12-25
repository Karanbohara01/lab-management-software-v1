import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@/hooks/useQuery';
import { pharmacyApi } from './api';
import type { Prescription } from './types';
import { FcClock } from 'react-icons/fc';
import { PharmacyHeader } from './PharmacyHeader';
import {
  PharmacyEmptyState,
  PharmacyFilterPill,
  PharmacyKpiCard,
  PharmacyKpiGrid,
  PharmacyPageMotion,
  PharmacySectionBar,
  PharmacyTableSkeleton,
} from './PharmacyUi';
import {
  FlatAlertWarningIcon,
  FlatCheckShieldIcon,
  FlatRxClipboardIcon,
} from './PharmacyFlatIcons';
import { PharmacyThermalLabelModal } from './PharmacyThermalLabelModal';
import type { PharmacyThermalLabelData } from './PharmacyThermalLabel';
import { PharmacyMedicinePicker } from './PharmacyMedicinePicker';
import { PatientPicker } from '@/features/patients/PatientPicker';
import type { PatientListItem } from '@/features/patients/types';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { useToast } from '@/components/ui/toast';
import { useT } from '@/i18n';
import { PrintLetterhead } from '@/components/print';
import { ApiError } from '@/types/api';
import {
  FaUserDoctor,
  FaHospitalUser,
  FaCashRegister,
  FaPrint,
  FaTags,
  FaClock,
  FaCircleCheck,
  FaTriangleExclamation,
  FaPlus,
  FaTrashCan,
  FaMagnifyingGlass,
  FaCalendarDays,
  FaXmark,
  FaNotesMedical,
  FaCheck,
} from 'react-icons/fa6';

export function PharmacyPrescriptionsPage() {
  const t = useT();
  const toast = useToast();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [activePrescription, setActivePrescription] = useState<Prescription | null>(null);
  const [labelModalItems, setLabelModalItems] = useState<PharmacyThermalLabelData[] | null>(null);

  const handlePrintPrescriptionLabels = (rx: Prescription) => {
    if (!rx.items || rx.items.length === 0) return;
    const labelItems: PharmacyThermalLabelData[] = rx.items.map((it) => ({
      patientName: rx.patientName || 'Patient',
      patientMrn: rx.patientMrn || (rx.patientId ? `MRN-${rx.patientId}` : 'WALKIN'),
      doctorName: rx.doctorName || undefined,
      drugName: it.itemName,
      genericName: it.genericName || undefined,
      dispensedQty: `${it.quantityPrescribed || it.durationDays || 5} ${it.unitType === 'PACK' ? 'Packs' : 'Units'}`,
      batchNumber: 'CURRENT_LOT',
      expiryDate: '12/2026',
      dispenseDate: (rx.createdAt || new Date().toISOString()).split('T')[0],
      instructionsEn: it.dosage || it.instructions || '1 Tablet Twice Daily After Meals',
      instructionsNp: 'बिहान-बेलुका १-१ चक्की खानापछि',
    }));
    setLabelModalItems(labelItems);
  };

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State for creating new Prescription
  const [selectedPatientId, setSelectedPatientId] = useState<number | undefined>(undefined);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientMrn, setPatientMrn] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [doctorNmc, setDoctorNmc] = useState('');
  const [department, setDepartment] = useState('Outpatient OPD');
  const [diagnosis, setDiagnosis] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<
    {
      itemId: number;
      dosage: string;
      frequency: string;
      durationDays: number;
      quantityPrescribed: number;
      unitType: 'PACK' | 'UNIT';
      instructions: string;
    }[]
  >([]);

  // Load available catalog medicines for prescription picker
  const { data: medicinesPage } = useQuery(() => pharmacyApi.items.list({ size: 200 }), []);

  // Temporary row state for adding items to the form
  const [selectedItemId, setSelectedItemId] = useState<number | ''>('');
  const [tempDosage, setTempDosage] = useState('1 Tab BD');
  const [tempFrequency, setTempFrequency] = useState('1-0-1');
  const [tempDuration, setTempDuration] = useState(5);
  const [tempQty, setTempQty] = useState(10);
  const [tempUnitType, setTempUnitType] = useState<'PACK' | 'UNIT'>('UNIT');
  const [tempInstructions, setTempInstructions] = useState('After meals');

  // Load Prescriptions List
  const {
    data: prescriptionsPage,
    loading,
    refetch,
  } = useQuery(
    () =>
      pharmacyApi.prescriptions.list({
        status: selectedStatus === 'ALL' ? undefined : selectedStatus,
        query: search || undefined,
        size: 50,
      }),
    [selectedStatus, search]
  );

  const prescriptions = prescriptionsPage?.content || [];

  // KPI telemetry
  const totalPrescriptions = prescriptions.length;
  const pendingCount = prescriptions.filter((p) => p.status === 'PENDING').length;
  const partialCount = prescriptions.filter((p) => p.status === 'PARTIALLY_DISPENSED').length;
  const completedCount = prescriptions.filter((p) => p.status === 'COMPLETED').length;

  const handleAddItemToPrescription = () => {
    if (!selectedItemId) return;
    setItems((prev) => [
      ...prev,
      {
        itemId: Number(selectedItemId),
        dosage: tempDosage,
        frequency: tempFrequency,
        durationDays: tempDuration,
        quantityPrescribed: tempQty,
        unitType: tempUnitType,
        instructions: tempInstructions,
      },
    ]);
    setSelectedItemId('');
  };

  const handleRemoveItem = (index: number) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSelectPatient = (p: PatientListItem) => {
    setSelectedPatientId(p.id);
    setPatientName(p.fullName);
    setPatientPhone(p.phone || '');
    setPatientMrn(p.mrn || '');
  };

  const handleCreatePrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientName.trim()) {
      toast.error(t('Please enter patient name.'));
      return;
    }
    if (!doctorName.trim()) {
      toast.error(t('Please enter prescriber doctor name.'));
      return;
    }
    if (items.length === 0) {
      toast.error(t('Please add at least one medication to the prescription.'));
      return;
    }

    try {
      setIsSubmitting(true);
      await pharmacyApi.prescriptions.create({
        patientId: selectedPatientId,
        patientName,
        patientPhone: patientPhone || undefined,
        patientMrn: patientMrn || undefined,
        doctorName,
        doctorNmc: doctorNmc || undefined,
        department,
        diagnosis: diagnosis || undefined,
        notes: notes || undefined,
        items,
      });

      toast.success(t('E-Prescription issued successfully'));
      setIsCreateModalOpen(false);
      // Reset form
      setSelectedPatientId(undefined);
      setPatientName('');
      setPatientPhone('');
      setPatientMrn('');
      setDoctorName('');
      setDoctorNmc('');
      setDiagnosis('');
      setNotes('');
      setItems([]);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to create prescription.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusBadge = (status: Prescription['status']) => {
    switch (status) {
      case 'PENDING':
        return (
          <Badge tone="warning" variant="subtle" icon={<FaClock className="h-2.5 w-2.5" />}>
            {t('Pending Dispense')}
          </Badge>
        );
      case 'PARTIALLY_DISPENSED':
        return (
          <Badge tone="info" variant="subtle" icon={<FaTriangleExclamation className="h-2.5 w-2.5" />}>
            {t('Partially Dispensed')}
          </Badge>
        );
      case 'COMPLETED':
        return (
          <Badge tone="success" variant="subtle" icon={<FaCircleCheck className="h-2.5 w-2.5" />}>
            {t('Completed / Dispensed')}
          </Badge>
        );
      case 'CANCELLED':
        return (
          <Badge tone="neutral" variant="subtle">
            {t('Cancelled')}
          </Badge>
        );
      default:
        return <Badge tone="neutral">{status}</Badge>;
    }
  };

  return (
    <PharmacyPageMotion>
      {/* Shared Pharmacy Sub-Navigation */}
      <PharmacyHeader />

      {/* Top Section Bar */}
      <PharmacySectionBar
        title={t('Doctor E-Prescriptions & Clinical Rx Queue')}
        subtitle={t('Receive doctor prescriptions, audit clinical drug orders, print thermal bottle labels, and dispense in 1-click at POS.')}
        icon={<FlatRxClipboardIcon className="h-5 w-5" />}
        actions={
          <Button
            size="sm"
            onClick={() => setIsCreateModalOpen(true)}
            className="h-8 text-xs font-semibold gap-1.5"
          >
            <FaPlus className="h-3 w-3" />
            <span>{t('Issue New E-Prescription')}</span>
          </Button>
        }
      />

      {/* KPI Cards */}
      <PharmacyKpiGrid className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <PharmacyKpiCard
          label={t('Total Prescriptions')}
          value={totalPrescriptions}
          numericValue={totalPrescriptions}
          loading={loading}
          icon={<FlatRxClipboardIcon className="h-5 w-5" />}
          tone="primary"
          subtitle={t('OPD & clinical electronic orders')}
        />
        <PharmacyKpiCard
          label={t('Pending Dispense')}
          value={pendingCount}
          numericValue={pendingCount}
          loading={loading}
          icon={<FcClock className="h-5 w-5" />}
          tone="warning"
          highlight={pendingCount > 0}
          subtitle={t('Awaiting POS counter fulfillment')}
        />
        <PharmacyKpiCard
          label={t('Partially Dispensed')}
          value={partialCount}
          numericValue={partialCount}
          loading={loading}
          icon={<FlatAlertWarningIcon className="h-5 w-5" />}
          tone="primary"
          highlight={partialCount > 0}
          subtitle={t('Multi-course refill remaining')}
        />
        <PharmacyKpiCard
          label={t('Completed Dispense')}
          value={completedCount}
          numericValue={completedCount}
          loading={loading}
          icon={<FlatCheckShieldIcon className="h-5 w-5" />}
          tone="success"
          highlight={completedCount > 0}
          subtitle={t('Fully checked out and receipted')}
        />
      </PharmacyKpiGrid>

      {/* Search and Status Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-border bg-surface p-3 shadow-card">
        <div className="relative flex-1 sm:w-80">
          <FaMagnifyingGlass className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted pointer-events-none" />
          <Input
            placeholder={t('Search by Rx #, patient name, MRN, phone, doctor, or diagnosis...')}
            className="pl-9 text-xs h-8"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-2 text-muted hover:text-foreground cursor-pointer"
            >
              <FaXmark className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'PENDING', 'PARTIALLY_DISPENSED', 'COMPLETED'] as const).map((status) => (
            <PharmacyFilterPill
              key={status}
              active={selectedStatus === status}
              onClick={() => setSelectedStatus(status)}
            >
              {status === 'ALL'
                ? t('All Rx')
                : status === 'PENDING'
                  ? t('Pending')
                  : status === 'PARTIALLY_DISPENSED'
                    ? t('Partial')
                    : t('Completed')}
            </PharmacyFilterPill>
          ))}
        </div>
      </div>

      {/* Prescriptions Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-card">
        {/* Mobile & Small Tablet Stacked Cards */}
        <div className="divide-y divide-border/70 md:hidden">
          {loading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="animate-pulse space-y-2 rounded-lg border border-border/60 p-3">
                  <div className="h-4 w-2/3 rounded bg-surface-muted" />
                  <div className="h-3.5 w-1/2 rounded bg-surface-muted" />
                  <div className="h-3.5 w-3/4 rounded bg-surface-muted" />
                </div>
              ))}
            </div>
          ) : prescriptions.length === 0 ? (
            <PharmacyEmptyState
              icon={<FlatRxClipboardIcon className="h-8 w-8" />}
              title={t('No E-Prescriptions found')}
              subtitle={t('Click "Issue New E-Prescription" to create one or adjust your filter criteria.')}
              action={
                <Button onClick={() => setIsCreateModalOpen(true)} size="sm" className="h-8 text-xs font-semibold gap-1.5">
                  <FaPlus className="h-3 w-3" />
                  {t('Issue Prescription')}
                </Button>
              }
            />
          ) : (
            prescriptions.map((rx) => (
              <div key={`m-${rx.id}`} className="space-y-2.5 p-4 transition-colors hover:bg-surface-muted/35">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs font-bold text-primary whitespace-nowrap">{rx.prescriptionNumber}</div>
                    <div className="mt-0.5 flex items-center gap-1 text-[11px] text-muted tabular-nums">
                      <FaCalendarDays className="h-2.5 w-2.5 text-muted" />
                      {new Date(rx.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  {getStatusBadge(rx.status)}
                </div>

                <div className="space-y-1 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-foreground">
                    <FaHospitalUser className="h-3 w-3 shrink-0 text-muted" />
                    <span>{rx.patientName}</span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted tabular-nums">
                    {rx.patientMrn && <span className="font-mono font-semibold text-foreground">MRN: {rx.patientMrn}</span>}
                    {rx.patientPhone && <span>Tel: {rx.patientPhone}</span>}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
                    <span className="inline-flex items-center gap-1 font-medium text-foreground">
                      <FaUserDoctor className="h-3 w-3 text-muted" />
                      {rx.doctorName}
                    </span>
                    <span>·</span>
                    <span>{rx.diagnosis || 'General Clinical'} ({rx.department || 'OPD'})</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1">
                  {rx.items.slice(0, 3).map((item, idx) => (
                    <span
                      key={idx}
                      className="inline-flex max-w-full items-center truncate rounded-md border border-border bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-foreground"
                    >
                      {item.itemName} ({item.quantityPrescribed} {item.unitType})
                    </span>
                  ))}
                  {rx.items.length > 3 && (
                    <span className="self-center text-[10px] font-semibold text-muted">
                      +{rx.items.length - 3} {t('more')}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  {rx.status !== 'COMPLETED' && (
                    <Button
                      size="sm"
                      className="h-8 gap-1.5 px-3 text-xs font-semibold whitespace-nowrap"
                      onClick={() => navigate(`/app/pharmacy/pos?rx=${encodeURIComponent(rx.prescriptionNumber)}`)}
                    >
                      <FaCashRegister className="h-3 w-3" />
                      {t('Dispense')}
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    className="h-8 gap-1.5 px-3 text-xs font-semibold whitespace-nowrap"
                    onClick={() => setActivePrescription(rx)}
                  >
                    <FaNotesMedical className="h-3 w-3 text-primary" />
                    {t('View Rx')}
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Tablet & Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-surface-muted/60 text-muted uppercase tracking-wider text-[11px] font-bold">
              <tr>
                <th className="py-3 px-4 whitespace-nowrap">{t('Rx Number & Date')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('Patient Information')}</th>
                <th className="hidden py-3 px-4 whitespace-nowrap lg:table-cell">{t('Doctor Prescriber')}</th>
                <th className="hidden py-3 px-4 whitespace-nowrap xl:table-cell">{t('Diagnosis / Dept')}</th>
                <th className="py-3 px-4">{t('Prescribed Medications')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('Dispense Status')}</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">{t('Action')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loading ? (
                <PharmacyTableSkeleton columns={7} rows={6} />
              ) : prescriptions.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <PharmacyEmptyState
                      icon={<FlatRxClipboardIcon className="h-8 w-8" />}
                      title={t('No E-Prescriptions found')}
                      subtitle={t('Click "Issue New E-Prescription" to create one or adjust your filter criteria.')}
                      action={
                        <Button onClick={() => setIsCreateModalOpen(true)} size="sm" className="h-8 text-xs font-semibold gap-1.5">
                          <FaPlus className="h-3 w-3" />
                          {t('Issue Prescription')}
                        </Button>
                      }
                    />
                  </td>
                </tr>
              ) : (
                prescriptions.map((rx) => (
                  <tr key={rx.id} className="align-top hover:bg-surface-muted/40 transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono font-bold text-primary text-xs">{rx.prescriptionNumber}</div>
                      <div className="text-[11px] text-muted flex items-center gap-1 mt-0.5 tabular-nums">
                        <FaCalendarDays className="h-2.5 w-2.5 text-muted" />
                        {new Date(rx.createdAt).toLocaleDateString()}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-bold text-foreground flex items-center gap-1.5 whitespace-nowrap">
                        <FaHospitalUser className="h-3 w-3 shrink-0 text-muted" />
                        {rx.patientName}
                      </div>
                      <div className="text-[11px] text-muted tabular-nums whitespace-nowrap">
                        {rx.patientMrn && <span className="font-mono mr-2 font-semibold text-foreground">MRN: {rx.patientMrn}</span>}
                        {rx.patientPhone && <span>Tel: {rx.patientPhone}</span>}
                      </div>
                      <div className="mt-1 text-[11px] text-muted lg:hidden">
                        {rx.doctorName} · {rx.department || 'OPD'}
                      </div>
                    </td>

                    <td className="hidden py-3 px-4 lg:table-cell">
                      <div className="font-semibold text-foreground flex items-center gap-1.5 whitespace-nowrap">
                        <FaUserDoctor className="h-3 w-3 shrink-0 text-muted" />
                        {rx.doctorName}
                      </div>
                      {rx.doctorNmc && (
                        <div className="text-[11px] text-muted font-mono font-semibold whitespace-nowrap">NMC: {rx.doctorNmc}</div>
                      )}
                    </td>

                    <td className="hidden py-3 px-4 xl:table-cell">
                      <div className="font-semibold text-foreground max-w-[14rem]">{rx.diagnosis || 'General Clinical'}</div>
                      <div className="text-[11px] text-muted">{rx.department || 'OPD'}</div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1 max-w-sm">
                        {rx.items.slice(0, 3).map((item, idx) => (
                          <span
                            key={idx}
                            className="inline-flex max-w-full items-center truncate rounded-md border border-border bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-foreground"
                          >
                            {item.itemName} ({item.quantityPrescribed} {item.unitType})
                          </span>
                        ))}
                        {rx.items.length > 3 && (
                          <span className="text-[10px] text-muted font-semibold self-center">
                            +{rx.items.length - 3} {t('more')}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">{getStatusBadge(rx.status)}</td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        {rx.status !== 'COMPLETED' && (
                          <Button
                            size="sm"
                            className="h-7 gap-1 px-2.5 text-xs font-semibold whitespace-nowrap"
                            onClick={() => navigate(`/app/pharmacy/pos?rx=${encodeURIComponent(rx.prescriptionNumber)}`)}
                          >
                            <FaCashRegister className="h-3 w-3" />
                            {t('Dispense')}
                          </Button>
                        )}

                        <Button
                          variant="secondary"
                          size="sm"
                          className="h-7 gap-1 px-2.5 text-xs font-semibold whitespace-nowrap"
                          onClick={() => setActivePrescription(rx)}
                        >
                          <FaNotesMedical className="h-3 w-3 text-primary" />
                          {t('View Rx')}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Prescription Detail & Print Modal */}
      {activePrescription && (() => {
        const rxSheet = (
          <div className="rounded-xl border border-border/80 bg-white p-6 text-gray-950 font-sans shadow-sm print:border-0 print:rounded-none print:shadow-none print:p-2">
              {/* Header Letterhead */}
              <div className="border-b-2 border-black pb-3 flex justify-between items-start">
                <div>
                  <PrintLetterhead variant="compact" className="border-b-0 pb-0" />
                  <p className="text-xs font-bold text-gray-800">Department: {activePrescription.department}</p>
                </div>
                <div className="text-right">
                  <div className="text-xs font-black text-red-700 font-mono">
                    Rx #: {activePrescription.prescriptionNumber}
                  </div>
                  <div className="text-xs text-gray-600 font-semibold">
                    Date: {new Date(activePrescription.createdAt).toLocaleDateString()}
                  </div>
                  <div className="mt-1">{getStatusBadge(activePrescription.status)}</div>
                </div>
              </div>

              {/* Patient & Doctor Meta */}
              <div className="grid grid-cols-2 gap-4 border-b border-gray-200 py-3 text-xs">
                <div>
                  <div className="text-gray-500 font-semibold">{t('Patient Details')}:</div>
                  <div className="font-black text-gray-900 text-sm">{activePrescription.patientName}</div>
                  {activePrescription.patientMrn && <div>MRN: <span className="font-mono font-bold">{activePrescription.patientMrn}</span></div>}
                  {activePrescription.patientPhone && <div>Phone: {activePrescription.patientPhone}</div>}
                </div>
                <div>
                  <div className="text-gray-500 font-semibold">{t('Prescribing Physician')}:</div>
                  <div className="font-bold text-gray-900">{activePrescription.doctorName}</div>
                  {activePrescription.doctorNmc && <div>NMC Reg: <span className="font-mono font-bold">{activePrescription.doctorNmc}</span></div>}
                  {activePrescription.diagnosis && <div>Diagnosis: <span className="font-semibold text-gray-800">{activePrescription.diagnosis}</span></div>}
                </div>
              </div>

              {/* Medications Table */}
              <div className="py-4">
                <div className="text-sm font-black text-black flex items-center gap-1 mb-2">
                  <span className="text-xl font-serif">℞</span> {t('Prescribed Medicines')}
                </div>
                <table className="w-full text-left text-xs border border-gray-300">
                  <thead className="bg-gray-100 font-bold border-b border-gray-300">
                    <tr>
                      <th className="p-2 w-8">#</th>
                      <th className="p-2">{t('Medicine & Generic')}</th>
                      <th className="p-2">{t('Dosage')}</th>
                      <th className="p-2">{t('Frequency')}</th>
                      <th className="p-2 text-center">{t('Duration')}</th>
                      <th className="p-2 text-center">{t('Qty')}</th>
                      <th className="p-2">{t('Instructions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {activePrescription.items.map((item, idx) => (
                      <tr key={idx} className="hover:bg-gray-50">
                        <td className="p-2 text-gray-500 font-bold">{idx + 1}</td>
                        <td className="p-2">
                          <div className="font-bold text-gray-900">{item.itemName}</div>
                          {item.genericName && <div className="text-[10px] text-gray-500 italic">{item.genericName}</div>}
                        </td>
                        <td className="p-2 font-semibold">{item.dosage}</td>
                        <td className="p-2 font-mono font-bold">{item.frequency || 'N/A'}</td>
                        <td className="p-2 text-center font-medium">{item.durationDays} days</td>
                        <td className="p-2 text-center font-black">
                          {item.quantityPrescribed} {item.unitType}
                        </td>
                        <td className="p-2 text-gray-700 italic">{item.instructions || 'As advised'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Doctor Sign */}
              <div className="pt-8 flex justify-between items-end text-xs">
                <div className="text-gray-500 text-[10px]">
                  {t('Generated via LIMS Clinical EHR & E-Prescription Suite')}
                </div>
                <div className="text-center">
                  <div className="w-40 border-t border-gray-900 pt-1 font-bold">{activePrescription.doctorName}</div>
                  <div className="text-[10px] text-gray-500 font-medium">Authorized Doctor Signature</div>
                </div>
              </div>
          </div>
        );

        return (
          <>
            <Modal
              open={true}
              onClose={() => setActivePrescription(null)}
              title={t('E-Prescription #{num}', { num: activePrescription.prescriptionNumber })}
              size="lg"
            >
              <div className="space-y-4">
                <div className="max-h-[72vh] overflow-y-auto [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border">
                  {rxSheet}
                </div>

                {/* Modal Actions */}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
                  {activePrescription.status !== 'COMPLETED' && (
                    <Button
                      className="flex-1 h-8 text-xs font-semibold gap-1.5"
                      onClick={() => {
                        navigate(`/app/pharmacy/pos?rx=${encodeURIComponent(activePrescription.prescriptionNumber)}`);
                      }}
                    >
                      <FaCashRegister className="h-3 w-3" />
                      {t('Dispense at POS Counter')}
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    className="flex-1 h-8 text-xs font-bold rounded-xl gap-1.5 cursor-pointer"
                    onClick={() => window.print()}
                  >
                    <FaPrint className="h-3 w-3 text-muted" />
                    {t('Print Rx Slip')}
                  </Button>
                  <Button
                    variant="secondary"
                    className="flex-1 h-8 text-xs font-bold rounded-xl gap-1.5 cursor-pointer"
                    onClick={() => handlePrintPrescriptionLabels(activePrescription)}
                  >
                    <FaTags className="h-3 w-3 text-primary" />
                    {t('Print Labels')}
                  </Button>
                  <Button
                    variant="secondary"
                    className="h-8 text-xs font-bold rounded-xl cursor-pointer"
                    onClick={() => setActivePrescription(null)}
                  >
                    {t('Close')}
                  </Button>
                </div>
              </div>
            </Modal>

            <PrintPortal>
              <div id="prescription-print" className="max-w-3xl mx-auto p-4">
                {rxSheet}
              </div>
            </PrintPortal>
          </>
        );
      })()}

      {/* Modal: Issue New E-Prescription */}
      {isCreateModalOpen && (
        <Modal
          open={true}
          onClose={() => setIsCreateModalOpen(false)}
          title={t('Issue New E-Prescription')}
          size="lg"
        >
          <form onSubmit={handleCreatePrescription} className="space-y-4 text-xs">
            {/* Patient & Doctor Form Header */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-border bg-surface-muted/30 p-3.5">
              <div className="sm:col-span-2">
                <label className="text-foreground block mb-1 font-bold">{t('Quick Lookup Registered Patient (Optional)')}</label>
                <PatientPicker onSelect={handleSelectPatient} />
              </div>

              <div>
                <label className="text-foreground block mb-1 font-bold">{t('Patient Full Name *')}</label>
                <Input
                  required
                  placeholder={t('e.g. Ramesh Thapa')}
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  className="text-xs h-8 rounded-xl"
                />
              </div>

              <div>
                <label className="text-foreground block mb-1 font-bold">{t('Patient Phone / MRN')}</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Input
                    placeholder={t('Mobile 98xxxxxxxx')}
                    value={patientPhone}
                    onChange={(e) => setPatientPhone(e.target.value)}
                    className="text-xs h-8 rounded-xl"
                  />
                  <Input
                    placeholder={t('MRN #')}
                    value={patientMrn}
                    onChange={(e) => setPatientMrn(e.target.value)}
                    className="text-xs h-8 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="text-foreground block mb-1 font-bold">{t('Prescribing Doctor Name *')}</label>
                <Input
                  required
                  placeholder={t('e.g. Dr. Rajesh Shrestha')}
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  className="text-xs h-8 rounded-xl"
                />
              </div>

              <div>
                <label className="text-foreground block mb-1 font-bold">{t('Doctor NMC Reg & Dept')}</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Input
                    placeholder={t('NMC-18292')}
                    value={doctorNmc}
                    onChange={(e) => setDoctorNmc(e.target.value)}
                    className="text-xs h-8 rounded-xl font-mono"
                  />
                  <Input
                    placeholder={t('Department')}
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="text-xs h-8 rounded-xl"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="text-foreground block mb-1 font-bold">{t('Diagnosis / Clinical Summary')}</label>
                <Input
                  placeholder={t('e.g. Acute upper respiratory infection, mild hypertension')}
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  className="text-xs h-8 rounded-xl"
                />
              </div>
            </div>

            {/* Medication Items Adder */}
            <div className="rounded-xl border border-dashed border-border p-3.5 space-y-3 bg-surface-muted/20">
              <h4 className="font-extrabold text-foreground flex items-center gap-1.5">
                <FaPlus className="h-3 w-3 text-primary" />
                {t('Add Medicine to Prescription')}
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-2.5">
                <div className="sm:col-span-2 md:col-span-4">
                  <label className="text-muted block mb-1 font-bold">{t('Select Drug')}</label>
                  <PharmacyMedicinePicker
                    medicines={medicinesPage?.content || []}
                    value={selectedItemId}
                    onChange={(id) => setSelectedItemId(id)}
                  />
                </div>

                <div className="sm:col-span-1 md:col-span-2">
                  <label className="text-muted block mb-1 font-bold">{t('Dosage')}</label>
                  <Input
                    value={tempDosage}
                    onChange={(e) => setTempDosage(e.target.value)}
                    placeholder={t('1 Tab')}
                    className="text-xs h-8 rounded-xl"
                  />
                </div>

                <div className="sm:col-span-1 md:col-span-2">
                  <label className="text-muted block mb-1 font-bold">{t('Frequency')}</label>
                  <select
                    className="h-8 w-full rounded-xl border border-border bg-surface px-2 text-xs"
                    value={tempFrequency}
                    onChange={(e) => setTempFrequency(e.target.value)}
                  >
                    <option value="1-0-1">1-0-1 (BD)</option>
                    <option value="1-1-1">1-1-1 (TDS)</option>
                    <option value="1-0-0">1-0-0 (Morning)</option>
                    <option value="0-0-1">0-0-1 (Night)</option>
                    <option value="SOS">SOS (As needed)</option>
                    <option value="STAT">STAT (Immediately)</option>
                  </select>
                </div>

                <div className="sm:col-span-1 md:col-span-1">
                  <label className="text-muted block mb-1 font-bold">{t('Days')}</label>
                  <Input
                    type="number"
                    min="1"
                    value={tempDuration}
                    onChange={(e) => setTempDuration(Number(e.target.value))}
                    className="text-xs h-8 rounded-xl"
                  />
                </div>

                <div className="sm:col-span-1 md:col-span-3">
                  <label className="text-muted block mb-1 font-bold">{t('Total Qty')}</label>
                  <div className="flex gap-1.5">
                    <div className="min-w-[4.5rem] flex-1">
                      <Input
                        type="number"
                        min="1"
                        value={tempQty}
                        onChange={(e) => setTempQty(Number(e.target.value))}
                        className="text-xs h-8 rounded-xl"
                      />
                    </div>
                    <select
                      value={tempUnitType}
                      onChange={(e) => setTempUnitType(e.target.value as 'PACK' | 'UNIT')}
                      className="h-8 shrink-0 rounded-xl border border-border bg-surface px-2 text-[11px] font-semibold"
                    >
                      <option value="UNIT">Tab/Unit</option>
                      <option value="PACK">Pack</option>
                    </select>
                  </div>
                </div>

                <div className="sm:col-span-2 md:col-span-4">
                  <label className="text-muted block mb-1 font-bold">{t('Doctor Instructions / Advice')}</label>
                  <Input
                    value={tempInstructions}
                    onChange={(e) => setTempInstructions(e.target.value)}
                    placeholder={t('After food with warm water')}
                    className="text-xs h-8 rounded-xl"
                  />
                </div>

                <div className="sm:col-span-2 md:col-span-2 flex items-end">
                  <Button
                    type="button"
                    variant="secondary"
                    className="w-full h-8 text-xs font-bold gap-1 rounded-xl"
                    onClick={handleAddItemToPrescription}
                    disabled={!selectedItemId}
                  >
                    <FaPlus className="h-3 w-3" />
                    {t('Add')}
                  </Button>
                </div>
              </div>

              {/* Items List Table */}
              {items.length > 0 && (
                <div className="mt-3 rounded-xl border border-border bg-surface overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-surface-muted/50 text-muted uppercase text-[10px] font-bold">
                      <tr>
                        <th className="p-2">{t('Drug')}</th>
                        <th className="p-2">{t('Dosage')}</th>
                        <th className="p-2">{t('Frequency')}</th>
                        <th className="p-2">{t('Duration')}</th>
                        <th className="p-2">{t('Qty')}</th>
                        <th className="p-2">{t('Instructions')}</th>
                        <th className="p-2 text-right">{t('Action')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {items.map((item, idx) => {
                        const medicine = (medicinesPage?.content || []).find((m) => m.id === item.itemId);
                        return (
                          <tr key={idx} className="hover:bg-surface-muted/30">
                            <td className="p-2 font-bold text-foreground">{medicine?.name || `Item #${item.itemId}`}</td>
                            <td className="p-2">{item.dosage}</td>
                            <td className="p-2 font-mono">{item.frequency}</td>
                            <td className="p-2">{item.durationDays} days</td>
                            <td className="p-2 font-extrabold">{item.quantityPrescribed} {item.unitType}</td>
                            <td className="p-2 italic text-muted">{item.instructions || '—'}</td>
                            <td className="p-2 text-right">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-6 w-6 p-0 text-danger hover:bg-red-50 dark:hover:bg-red-950/40"
                                onClick={() => handleRemoveItem(idx)}
                              >
                                <FaTrashCan className="h-3 w-3" />
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <label className="text-muted block mb-1 font-bold">{t('Additional Clinical Notes / Follow-up')}</label>
              <Input
                placeholder={t('Follow-up after 5 days with CBC test report...')}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="text-xs h-8 rounded-xl"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="secondary" onClick={() => setIsCreateModalOpen(false)} className="h-8 text-xs font-bold rounded-xl">
                {t('Cancel')}
              </Button>
              <Button type="submit" disabled={isSubmitting} className="h-8 text-xs font-bold rounded-xl gap-1.5">
                <FaCheck className="h-3 w-3" />
                {isSubmitting ? t('Submitting...') : t('Save & Issue Prescription')}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Thermal Label Modal */}
      {labelModalItems && (
        <PharmacyThermalLabelModal
          open={!!labelModalItems}
          onClose={() => setLabelModalItems(null)}
          defaultSize="100x50"
          initialItems={labelModalItems}
        />
      )}
    </PharmacyPageMotion>
  );
}

export default PharmacyPrescriptionsPage;
