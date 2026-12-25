import { useState } from 'react';
import { useQuery } from '@/hooks/useQuery';
import { pharmacyApi } from './api';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { useToast } from '@/components/ui/toast';
import { useT } from '@/i18n';
import { ApiError } from '@/types/api';
import {
  FaBedPulse,
  FaHospitalUser,
  FaPrescriptionBottleMedical,
  FaTriangleExclamation,
  FaClock,
  FaCircleCheck,
  FaPlus,
  FaMagnifyingGlass,
  FaXmark,
  FaTags,
  FaTrashCan,
  FaArrowRotateRight,
  FaBoxesStacked,
  FaPills,
  FaNotesMedical,
  FaHashtag,
  FaCheck,
  FaSun,
  FaMoon,
  FaUtensils,
  FaSuitcaseMedical,
} from 'react-icons/fa6';
import { PharmacyHeader } from './PharmacyHeader';
import {
  PharmacyEmptyState,
  PharmacyFilterPill,
  PharmacyKpiCard,
  PharmacyKpiGrid,
  PharmacyPageMotion,
  PharmacyTableSkeleton,
} from './PharmacyUi';
import {
  FlatAlertWarningIcon,
  FlatCashMoneyIcon,
  FlatCheckShieldIcon,
  FlatWardBedIcon,
} from './PharmacyFlatIcons';
import { PharmacyThermalLabelModal } from './PharmacyThermalLabelModal';
import type { PharmacyThermalLabelData } from './PharmacyThermalLabel';
import {
  WardIndent,
  WardUrgency,
  CreateWardIndentRequest,
  CreateWardIndentItemRequest,
  PharmacyItem,
} from './types';

const WARDS = [
  'All Wards',
  'Intensive Care Unit (ICU)',
  'High Dependency Unit (HDU)',
  'Emergency & Trauma (ER)',
  'Post-Op Surgical Ward A',
  'Post-Op Surgical Ward B',
  'General Inpatient Ward (Male)',
  'General Inpatient Ward (Female)',
  'Pediatrics & Neonatal (NICU)',
  'Maternity & Labor Ward',
  'Day Care Dialysis Unit',
];

const ROUTE_OPTIONS = [
  { value: 'ORAL', label: 'Oral (PO / मुखबाट)' },
  { value: 'IV_INFUSION', label: 'IV Infusion (Drip / नसाबाट ड्रिप)' },
  { value: 'IV_BOLUS', label: 'IV Direct Bolus (नसाबाट इन्जेक्सन)' },
  { value: 'IM', label: 'Intramuscular (IM / मासुमा इन्जेक्सन)' },
  { value: 'SC', label: 'Subcutaneous (SC / छालामुनि)' },
  { value: 'NEBULIZATION', label: 'Nebulization (नेबुलाइजेसन)' },
  { value: 'TOPICAL', label: 'Topical Application (मलम)' },
  { value: 'EYE_DROPS', label: 'Ophthalmic / Eye Drops (आँखाको थोपा)' },
];

const DOSAGE_PRESETS = [
  { label: 'OD', text: '1 Tab Once Daily (दिनको १ पटक)', icon: FaSun, color: 'text-amber-500' },
  { label: 'BD', text: '1 Tab Twice Daily (दिनको २ पटक)', icon: FaClock, color: 'text-sky-500' },
  { label: 'TDS', text: '1 Tab 3 Times Daily (दिनको ३ पटक)', icon: FaNotesMedical, color: 'text-indigo-500' },
  { label: 'QID', text: '1 Tab 4 Times Daily (दिनको ४ पटक)', icon: FaBoxesStacked, color: 'text-purple-500' },
  { label: 'HS', text: '1 Tab At Bedtime (राती सुत्ने बेलामा)', icon: FaMoon, color: 'text-violet-500' },
  { label: 'SOS', text: '1 Tab As Needed (दुख्दा वा आपत पर्दा)', icon: FaSuitcaseMedical, color: 'text-rose-500' },
  { label: 'AC', text: '1 Tab Before Meals (खाना खानु अगाडि)', icon: FaUtensils, color: 'text-emerald-500' },
];

export function PharmacyWardIndentsPage() {
  const t = useT();
  const toast = useToast();

  const [selectedWard, setSelectedWard] = useState('All Wards');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedUrgency, setSelectedUrgency] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  // Modals state
  const [newIndentModalOpen, setNewIndentModalOpen] = useState(false);
  const [fulfillModalIndent, setFulfillModalIndent] = useState<WardIndent | null>(null);
  const [thermalLabelModalOpen, setThermalLabelModalOpen] = useState(false);
  const [labelItems, setLabelItems] = useState<PharmacyThermalLabelData[]>([]);

  // Fetch summary metrics
  const { data: summary, refetch: refetchSummary } = useQuery(
    () => pharmacyApi.wardIndents.summary(),
    []
  );

  // Fetch catalog medicines for nurse item search
  const { data: formularyPage } = useQuery(
    () => pharmacyApi.items.list({ size: 100 }),
    []
  );
  const formularyItems = formularyPage?.content ?? [];

  // Fetch ward indents list
  const { data: indentsPage, loading, refetch: refetchIndents } = useQuery(
    () =>
      pharmacyApi.wardIndents.list({
        status: selectedStatus === 'ALL' ? undefined : selectedStatus,
        wardName: selectedWard === 'All Wards' ? undefined : selectedWard,
        urgency: selectedUrgency === 'ALL' ? undefined : selectedUrgency,
        query: search.trim() ? search.trim() : undefined,
        size: 50,
      }),
    [selectedStatus, selectedWard, selectedUrgency, search]
  );

  const indents = indentsPage?.content ?? [];

  // Form state for creating a new ward indent
  const [newIndentForm, setNewIndentForm] = useState<CreateWardIndentRequest>({
    wardName: 'Intensive Care Unit (ICU)',
    bedNumber: '',
    patientName: '',
    patientMrn: '',
    urgency: 'ROUTINE',
    requestedBy: '',
    doctorName: '',
    clinicalNotes: '',
    items: [{ itemId: 0, requestedQty: 1, dosageInstruction: '1 Tab Twice Daily (दिनको २ पटक)', route: 'ORAL' }],
  });

  // Fulfill form state
  const [fulfillPharmacist, setFulfillPharmacist] = useState('Central Inpatient Pharmacist');
  const [isFulfilling, setIsFulfilling] = useState(false);

  const handleAddItemRow = () => {
    setNewIndentForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        { itemId: 0, requestedQty: 1, dosageInstruction: '1 Tab Twice Daily (दिनको २ पटक)', route: 'ORAL' },
      ],
    }));
  };

  const handleRemoveItemRow = (index: number) => {
    setNewIndentForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));
  };

  const handleItemChange = (index: number, patch: Partial<CreateWardIndentItemRequest>) => {
    setNewIndentForm((prev) => {
      const nextItems = [...prev.items];
      const existing = nextItems[index];
      if (existing) {
        nextItems[index] = { ...existing, ...patch };
      }
      return { ...prev, items: nextItems };
    });
  };

  const handleCreateIndent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIndentForm.patientName.trim()) {
      toast.error(t('Please enter patient name'));
      return;
    }
    const validItems = newIndentForm.items.filter((it) => it.itemId > 0 && it.requestedQty > 0);
    if (validItems.length === 0) {
      toast.error(t('Please select at least one medication from the formulary'));
      return;
    }

    try {
      await pharmacyApi.wardIndents.create({
        ...newIndentForm,
        items: validItems,
      });
      toast.success(t('Ward indent requisition created successfully!'));
      setNewIndentModalOpen(false);
      refetchIndents();
      refetchSummary();
      // Reset form
      setNewIndentForm({
        wardName: 'Intensive Care Unit (ICU)',
        bedNumber: '',
        patientName: '',
        patientMrn: '',
        urgency: 'ROUTINE',
        requestedBy: '',
        doctorName: '',
        clinicalNotes: '',
        items: [{ itemId: 0, requestedQty: 1, dosageInstruction: '1 Tab Twice Daily (दिनको २ पटक)', route: 'ORAL' }],
      });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to create ward indent'));
    }
  };

  const handleFulfillIndent = async () => {
    if (!fulfillModalIndent) return;
    setIsFulfilling(true);
    try {
      const updated = await pharmacyApi.wardIndents.fulfill(fulfillModalIndent.id, {
        dispensedBy: fulfillPharmacist,
      });
      toast.success(
        t('Ward Indent {num} dispensed! Inventory deducted via FEFO and Rs. {amt} charged to IPD patient bill.', {
          num: updated.indentNumber,
          amt: updated.totalBillAmount.toFixed(2),
        })
      );
      setFulfillModalIndent(null);
      refetchIndents();
      refetchSummary();

      // Offer immediate 5-Rights Bedside Thermal Label Print
      prepareThermalLabels(updated);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to fulfill ward indent'));
    } finally {
      setIsFulfilling(false);
    }
  };

  const handleCancelIndent = async (id: number) => {
    const reason = prompt(t('Enter reason for cancelling this ward requisition:'));
    if (reason === null) return;
    try {
      await pharmacyApi.wardIndents.cancel(id, reason);
      toast.success(t('Ward indent requisition cancelled'));
      refetchIndents();
      refetchSummary();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to cancel ward indent'));
    }
  };

  const prepareThermalLabels = (indent: WardIndent) => {
    const labelData = indent.items.map((item) => ({
      drugName: item.itemName,
      genericName: item.genericName,
      patientName: `${indent.patientName} (${indent.wardName}${indent.bedNumber ? ` - Bed ${indent.bedNumber}` : ''})`,
      patientMrn: indent.patientMrn || indent.indentNumber,
      batchNumber: item.batchNumber || 'FEFO-AUTO',
      expiryDate: '10/2026',
      dispensedQty: `${item.dispensedQty || item.requestedQty} Units`,
      instructionsEn: `${item.route ? `[${item.route}] ` : ''}${item.dosageInstruction || 'Administer as prescribed'}`,
      instructionsNp: `वार्ड: ${indent.wardName} - बिरामी: ${indent.patientName}`,
      advisoryNote: indent.urgency === 'STAT_EMERGENCY' ? 'STAT EMERGENCY DOSE' : 'Inpatient Bedside Medication',
    }));

    setLabelItems(labelData);
    setThermalLabelModalOpen(true);
  };

  return (
    <PharmacyPageMotion>
      {/* Shared Pharmacy Sub-Navigation */}
      <PharmacyHeader />

      {/* KPI Cards for Inpatient Requisitions */}
      <PharmacyKpiGrid className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <PharmacyKpiCard
          label={t('Pending Dispense')}
          value={summary?.pendingCount ?? 0}
          numericValue={summary?.pendingCount ?? 0}
          loading={loading && !indentsPage}
          icon={<FlatWardBedIcon className="h-5 w-5" />}
          tone="warning"
          highlight={(summary?.pendingCount ?? 0) > 0}
          subtitle={
            <>
              <FaBedPulse className="h-3 w-3 text-warning" />
              <span>{t('Awaiting central pharmacy fulfillment')}</span>
            </>
          }
        />
        <PharmacyKpiCard
          label={t('STAT Emergency')}
          value={summary?.statUrgentCount ?? 0}
          numericValue={summary?.statUrgentCount ?? 0}
          loading={loading && !indentsPage}
          icon={<FlatAlertWarningIcon className="h-5 w-5" />}
          tone="danger"
          highlight={(summary?.statUrgentCount ?? 0) > 0}
          subtitle={
            (summary?.statUrgentCount ?? 0) > 0 ? (
              <span className="font-semibold text-danger">{t('Immediate bedside dispense required')}</span>
            ) : (
              <span>{t('Zero critical stat orders')}</span>
            )
          }
        />
        <PharmacyKpiCard
          label={t('Dispensed Today')}
          value={summary?.dispensedTodayCount ?? 0}
          numericValue={summary?.dispensedTodayCount ?? 0}
          loading={loading && !indentsPage}
          icon={<FlatCheckShieldIcon className="h-5 w-5" />}
          tone="success"
          subtitle={
            <>
              <FaHospitalUser className="h-3 w-3 text-success" />
              <span>{t('Ward indents completed')}</span>
            </>
          }
        />
        <PharmacyKpiCard
          label={t('IPD Drug Charges Posted')}
          value={`Rs. ${(summary?.totalWardBillingToday ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          numericValue={summary?.totalWardBillingToday ?? 0}
          formatValue={(n) => `Rs. ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          loading={loading && !indentsPage}
          icon={<FlatCashMoneyIcon className="h-5 w-5" />}
          tone="primary"
          subtitle={t('Automatically posted to patient bed bills')}
        />
      </PharmacyKpiGrid>

      {/* Filter Toolbar & Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-border bg-surface p-3 shadow-card">
        <div className="flex flex-wrap items-center gap-1.5">
          <PharmacyFilterPill
            active={selectedStatus === 'ALL'}
            onClick={() => setSelectedStatus('ALL')}
          >
            {t('All Indents')}
          </PharmacyFilterPill>

          <PharmacyFilterPill
            active={selectedStatus === 'PENDING'}
            onClick={() => setSelectedStatus('PENDING')}
            tone="warning"
          >
            <FaClock className="h-3 w-3" />
            <span>{t('Pending Dispense')}</span>
          </PharmacyFilterPill>

          <PharmacyFilterPill
            active={selectedStatus === 'DISPENSED'}
            onClick={() => setSelectedStatus('DISPENSED')}
          >
            <FaCircleCheck className="h-3 w-3" />
            <span>{t('Dispensed')}</span>
          </PharmacyFilterPill>

          <PharmacyFilterPill
            active={selectedUrgency === 'STAT_EMERGENCY'}
            onClick={() => setSelectedUrgency(selectedUrgency === 'STAT_EMERGENCY' ? 'ALL' : 'STAT_EMERGENCY')}
            tone="danger"
          >
            <FaTriangleExclamation className="h-3 w-3" />
            <span>{t('STAT Emergency Only')}</span>
          </PharmacyFilterPill>

          {/* Ward Select */}
          <div className="w-full sm:w-48">
            <Select
              size="sm"
              value={selectedWard}
              onChange={(e) => setSelectedWard(e.target.value)}
              options={WARDS.map((w) => ({ value: w, label: w }))}
            />
          </div>
        </div>

        {/* Search & New Indent Button */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <FaMagnifyingGlass className="absolute left-3 top-3 sm:top-2.5 h-3.5 w-3.5 text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search patient, MRN, indent...')}
              className="pl-9 pr-7 text-sm sm:text-xs h-10 sm:h-8 font-medium"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-3 sm:top-2.5 text-muted hover:text-foreground cursor-pointer"
              >
                <FaXmark className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => refetchIndents()}
              className="h-10 sm:h-8 text-xs font-semibold gap-1"
              title={t('Refresh ward queue')}
            >
              <FaArrowRotateRight className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            </Button>

            <Button
              size="sm"
              onClick={() => setNewIndentModalOpen(true)}
              className="flex-1 sm:flex-none h-10 sm:h-8 text-xs font-semibold gap-1.5 justify-center"
            >
              <FaPlus className="h-3 w-3" />
              <span>{t('New Ward Indent')}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Mobile Ward Indents Card List (< md) */}
      <div className="space-y-2.5 md:hidden">
        {loading && !indentsPage ? (
          <div className="rounded-xl border border-border bg-surface p-4 text-center text-xs text-muted">
            {t('Loading ward indents…')}
          </div>
        ) : indents.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface">
            <PharmacyEmptyState
              icon={<FlatWardBedIcon className="h-8 w-8" />}
              title={t('No Ward Indents Found')}
              subtitle={t('All inpatient ward drug requisitions have been processed.')}
              action={
                <Button onClick={() => setNewIndentModalOpen(true)} size="sm" className="h-9 text-xs font-semibold gap-1.5">
                  <FaPlus className="h-3 w-3" />
                  {t('New Ward Indent')}
                </Button>
              }
            />
          </div>
        ) : (
          indents.map((indent) => (
            <div
              key={indent.id}
              className={`rounded-xl border border-border bg-surface p-3.5 shadow-card space-y-2.5 ${
                indent.urgency === 'STAT_EMERGENCY' ? 'border-l-4 border-l-rose-500' : indent.urgency === 'URGENT' ? 'border-l-4 border-l-amber-400' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-primary">{indent.indentNumber}</span>
                    {indent.urgency !== 'ROUTINE' && (
                      <Badge tone={indent.urgency === 'STAT_EMERGENCY' ? 'danger' : 'warning'} variant="subtle">
                        {indent.urgency.replace('_', ' ')}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-0.5 font-bold text-sm text-foreground truncate">{indent.patientName}</div>
                  <div className="text-xs text-muted">
                    {indent.wardName}
                    {indent.bedNumber ? ` · ${t('Bed')} ${indent.bedNumber}` : ''}
                    {indent.patientMrn ? ` · ${indent.patientMrn}` : ''}
                  </div>
                </div>
                <Badge
                  tone={indent.status === 'DISPENSED' ? 'success' : indent.status === 'CANCELLED' ? 'neutral' : 'warning'}
                  variant="subtle"
                >
                  {indent.status}
                </Badge>
              </div>
              <div className="rounded-lg bg-surface-muted/40 p-2 space-y-1 text-xs">
                {indent.items.slice(0, 3).map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground truncate">{item.itemName}</span>
                    <span className="shrink-0 font-mono text-[11px] font-bold text-muted">×{item.requestedQty}</span>
                  </div>
                ))}
                {indent.items.length > 3 && (
                  <div className="text-[11px] font-semibold text-muted">+{indent.items.length - 3} {t('more drugs')}</div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-2.5">
                {indent.status === 'PENDING' && (
                  <Button
                    size="sm"
                    onClick={() => setFulfillModalIndent(indent)}
                    className="flex-1 h-9 text-xs font-semibold gap-1.5 justify-center bg-success text-success-foreground hover:bg-success/90"
                  >
                    <FaPrescriptionBottleMedical className="h-3 w-3" />
                    {t('Fulfill & Dispense')}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => prepareThermalLabels(indent)}
                  className="flex-1 h-9 text-xs font-semibold gap-1.5 justify-center"
                >
                  <FaTags className="h-3 w-3 text-primary" />
                  {t('Labels')}
                </Button>
                {indent.status === 'PENDING' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleCancelIndent(indent.id)}
                    className="h-9 px-2.5 text-red-600"
                    title={t('Cancel Requisition')}
                  >
                    <FaTrashCan className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Ward Requisitions Table (Desktop md+) */}
      <div className="hidden md:block overflow-hidden rounded-xl border border-border bg-surface shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-foreground">
            <thead className="border-b border-border bg-surface-muted/60 text-[11px] font-bold uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3.5">
                  <div className="flex items-center gap-1.5">
                    <FaHashtag className="h-3 w-3 text-muted" />
                    <span>{t('Indent Number')}</span>
                  </div>
                </th>
                <th className="px-4 py-3.5">
                  <div className="flex items-center gap-1.5">
                    <FaBedPulse className="h-3 w-3 text-primary" />
                    <span>{t('Ward & Bed')}</span>
                  </div>
                </th>
                <th className="px-4 py-3.5">
                  <div className="flex items-center gap-1.5">
                    <FaHospitalUser className="h-3 w-3 text-muted" />
                    <span>{t('Patient Details')}</span>
                  </div>
                </th>
                <th className="px-4 py-3.5">
                  <div className="flex items-center gap-1.5">
                    <FaBoxesStacked className="h-3 w-3 text-muted" />
                    <span>{t('Requested Medications')}</span>
                  </div>
                </th>
                <th className="px-4 py-3.5">
                  <div className="flex items-center gap-1.5">
                    <FaTriangleExclamation className="h-3 w-3 text-amber-500" />
                    <span>{t('Urgency')}</span>
                  </div>
                </th>
                <th className="px-4 py-3.5">
                  <div className="flex items-center gap-1.5">
                    <FaCircleCheck className="h-3 w-3 text-muted" />
                    <span>{t('Status')}</span>
                  </div>
                </th>
                <th className="px-4 py-3.5 text-right">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {loading && !indentsPage ? (
                <PharmacyTableSkeleton columns={7} rows={6} />
              ) : indents.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <PharmacyEmptyState
                      icon={<FlatWardBedIcon className="h-8 w-8" />}
                      title={t('No Ward Indents Found')}
                      subtitle={t('All inpatient ward drug requisitions have been processed, or no indents match your search filters.')}
                      action={
                        <Button
                          onClick={() => setNewIndentModalOpen(true)}
                          size="sm"
                          className="h-8 text-xs font-semibold gap-1.5"
                        >
                          <FaPlus className="h-3 w-3" />
                          {t('Create Inpatient Indent Requisition')}
                        </Button>
                      }
                    />
                  </td>
                </tr>
              ) : (
                indents.map((indent) => (
                  <tr key={indent.id} className="hover:bg-surface-muted/40 transition">
                    {/* Indent Number */}
                    <td className="px-4 py-3">
                      <div className="font-mono font-bold text-xs text-foreground">
                        {indent.indentNumber}
                      </div>
                      <div className="text-[10px] text-muted">
                        {new Date(indent.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </td>

                    {/* Ward & Bed */}
                    <td className="px-4 py-3">
                      <div className="font-extrabold text-xs text-foreground flex items-center gap-1.5">
                        <FaBedPulse className="h-3 w-3 text-primary shrink-0" />
                        <span>{indent.wardName}</span>
                      </div>
                      {indent.bedNumber && (
                        <div className="text-[11px] font-bold text-muted">
                          {t('Bed')}: <span className="text-foreground">{indent.bedNumber}</span>
                        </div>
                      )}
                    </td>

                    {/* Patient Name & MRN */}
                    <td className="px-4 py-3">
                      <div className="font-extrabold text-xs text-foreground">
                        {indent.patientName}
                      </div>
                      <div className="text-[10px] text-muted font-mono">
                        {indent.patientMrn ? `MRN: ${indent.patientMrn}` : t('No MRN')}
                      </div>
                    </td>

                    {/* Requested Medications */}
                    <td className="px-4 py-3">
                      <div className="space-y-1">
                        {indent.items.slice(0, 2).map((item) => (
                          <div key={item.id} className="text-xs flex items-center gap-1.5">
                            <span className="font-bold text-foreground">{item.itemName}</span>
                            <span className="rounded bg-surface-muted px-1.5 py-0.2 text-[10px] font-bold text-muted">
                              x{item.requestedQty}
                            </span>
                            {item.route && (
                              <span className="text-[10px] text-primary/80 font-semibold">
                                [{item.route}]
                              </span>
                            )}
                          </div>
                        ))}
                        {indent.items.length > 2 && (
                          <div className="text-[10px] font-bold text-muted">
                            +{indent.items.length - 2} {t('more drugs')}
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Urgency */}
                    <td className="px-4 py-3">
                      {indent.urgency === 'STAT_EMERGENCY' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[10px] font-black text-red-900 border border-red-300 dark:bg-red-950/60 dark:text-red-200 animate-pulse">
                          <FaTriangleExclamation className="h-2.5 w-2.5 text-red-600" /> STAT EMERGENCY
                        </span>
                      ) : indent.urgency === 'URGENT' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-200">
                          <FaClock className="h-2.5 w-2.5 text-amber-600" /> {t('URGENT')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2.5 py-0.5 text-[10px] font-bold text-muted border border-border">
                          {t('ROUTINE')}
                        </span>
                      )}
                    </td>

                    {/* Status */}
                    <td className="px-4 py-3">
                      {indent.status === 'DISPENSED' ? (
                        <div>
                          <Badge tone="success" className="font-extrabold gap-1 text-[10px]">
                            <FaCircleCheck className="h-2.5 w-2.5" /> {t('DISPENSED')}
                          </Badge>
                          <div className="text-[10px] text-muted mt-0.5 font-bold">
                            Rs. {indent.totalBillAmount.toFixed(2)}
                          </div>
                        </div>
                      ) : indent.status === 'CANCELLED' ? (
                        <Badge tone="neutral" className="font-extrabold text-[10px]">
                          {t('CANCELLED')}
                        </Badge>
                      ) : (
                        <Badge tone="warning" className="font-extrabold gap-1 text-[10px]">
                          <FaClock className="h-2.5 w-2.5" /> PENDING DISPENSE
                        </Badge>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {indent.status === 'PENDING' && (
                          <Button
                            size="sm"
                            onClick={() => setFulfillModalIndent(indent)}
                            className="h-7 px-2.5 text-xs font-semibold gap-1 bg-success text-success-foreground hover:bg-success/90"
                          >
                            <FaPrescriptionBottleMedical className="h-3 w-3" />
                            {t('Fulfill & Dispense')}
                          </Button>
                        )}

                        {/* Bedside 5-Rights Thermal Barcode Label Button */}
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => prepareThermalLabels(indent)}
                          className="h-7 px-2 text-xs font-semibold"
                          title={t('Print 5-rights bedside barcode thermal stickers for nurse administration')}
                        >
                          <FaTags className="mr-1 h-3 w-3 text-primary" />
                          {t('5-Rights Labels')}
                        </Button>

                        {indent.status === 'PENDING' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleCancelIndent(indent.id)}
                            className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/50 h-7 px-1.5"
                            title={t('Cancel Requisition')}
                          >
                            <FaTrashCan className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal 1: Create Ward Indent Requisition */}
      {newIndentModalOpen && (
        <Modal
          open={newIndentModalOpen}
          onClose={() => setNewIndentModalOpen(false)}
          title={t('New Inpatient Ward Drug Requisition (Nurse Indent)')}
          size="2xl"
        >
          <form onSubmit={handleCreateIndent} className="space-y-4">
            {/* Row 1: Ward, Bed, Patient, MRN */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-xl border border-border/80 bg-surface-muted/30 p-3">
              <div>
                <label className="text-xs font-bold text-foreground block mb-1">
                  {t('Ward / Clinical Department')} *
                </label>
                <Select
                  size="sm"
                  value={newIndentForm.wardName}
                  onChange={(e) => setNewIndentForm({ ...newIndentForm, wardName: e.target.value })}
                  options={WARDS.filter((w) => w !== 'All Wards').map((w) => ({ value: w, label: w }))}
                />
              </div>

              <div>
                <label className="text-xs font-bold text-foreground block mb-1">
                  {t('Bed Number')}
                </label>
                <Input
                  value={newIndentForm.bedNumber || ''}
                  onChange={(e) => setNewIndentForm({ ...newIndentForm, bedNumber: e.target.value })}
                  placeholder={t('e.g. Bed 104 / ICU-03')}
                  className="h-8 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-foreground block mb-1">
                  {t('Patient Full Name')} *
                </label>
                <Input
                  required
                  value={newIndentForm.patientName}
                  onChange={(e) => setNewIndentForm({ ...newIndentForm, patientName: e.target.value })}
                  placeholder={t('e.g. Ram Bahadur Thapa')}
                  className="h-8 text-xs font-bold"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-foreground block mb-1">
                  {t('Patient MRN / IPD No.')}
                </label>
                <Input
                  value={newIndentForm.patientMrn || ''}
                  onChange={(e) => setNewIndentForm({ ...newIndentForm, patientMrn: e.target.value })}
                  placeholder={t('e.g. MRN-2026-089')}
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>

            {/* Row 2: Urgency, Doctor, Nurse */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-foreground block mb-1">
                  {t('Clinical Urgency Level')}
                </label>
                <Select
                  size="sm"
                  value={newIndentForm.urgency}
                  onChange={(e) => setNewIndentForm({ ...newIndentForm, urgency: e.target.value as WardUrgency })}
                  options={[
                    { value: 'ROUTINE', label: t('Routine Dispense (नियमित)') },
                    { value: 'URGENT', label: t('Urgent (जरुरी)') },
                    { value: 'STAT_EMERGENCY', label: t('STAT EMERGENCY (तत्काल आपतकालीन)') },
                  ]}
                />
              </div>

              <div>
                <label className="text-xs font-bold text-foreground block mb-1">
                  {t('Attending Doctor')}
                </label>
                <Input
                  value={newIndentForm.doctorName || ''}
                  onChange={(e) => setNewIndentForm({ ...newIndentForm, doctorName: e.target.value })}
                  placeholder={t('e.g. Dr. A. Sharma')}
                  className="h-8 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-foreground block mb-1">
                  {t('Requesting Nurse Name')}
                </label>
                <Input
                  value={newIndentForm.requestedBy || ''}
                  onChange={(e) => setNewIndentForm({ ...newIndentForm, requestedBy: e.target.value })}
                  placeholder={t('e.g. Staff Nurse Sita')}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            {/* Drug Requisition Items Grid */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <FaPills className="h-3 w-3 text-primary" />
                  {t('Requested Medications')} ({newIndentForm.items.length})
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleAddItemRow}
                  className="h-7 text-xs font-bold gap-1"
                >
                  <FaPlus className="h-2.5 w-2.5" />
                  {t('Add Drug')}
                </Button>
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {newIndentForm.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col sm:flex-row items-start sm:items-center gap-2 rounded-xl border border-border/80 bg-surface p-2 shadow-sm"
                  >
                    {/* Item Select */}
                    <div className="flex-1 w-full">
                      <Combobox
                        size="sm"
                        clearable={false}
                        value={item.itemId ? String(item.itemId) : ''}
                        onChange={(val) => handleItemChange(idx, { itemId: Number(val) })}
                        placeholder={t('— Select Medicine from Formulary —')}
                        options={formularyItems.map((med: PharmacyItem) => ({
                          value: String(med.id),
                          label: med.name,
                          badge: med.dispensingUnit,
                          description: med.strength || undefined,
                        }))}
                      />
                    </div>

                    {/* Quantity */}
                    <div className="w-20">
                      <Input
                        type="number"
                        min="1"
                        value={item.requestedQty}
                        onChange={(e) => handleItemChange(idx, { requestedQty: Number(e.target.value) })}
                        placeholder={t('Qty')}
                        className="h-8 text-xs font-bold text-center"
                      />
                    </div>

                    {/* Route */}
                    <div className="w-40">
                      <Select
                        size="sm"
                        value={item.route}
                        onChange={(e) => handleItemChange(idx, { route: e.target.value })}
                        options={ROUTE_OPTIONS.map((r) => ({ value: r.value, label: r.label }))}
                      />
                    </div>

                    {/* Directions & 1-Click Dosage Chips */}
                    <div className="flex-1 w-full space-y-1">
                      <Input
                        value={item.dosageInstruction || ''}
                        onChange={(e) => handleItemChange(idx, { dosageInstruction: e.target.value })}
                        placeholder={t('e.g. 1 Tablet TDS after food')}
                        className="h-8 text-xs"
                      />
                      <div className="flex flex-wrap gap-1">
                        {DOSAGE_PRESETS.map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => handleItemChange(idx, { dosageInstruction: preset.text })}
                            className="inline-flex items-center gap-1 rounded bg-surface-muted px-1.5 py-0.5 text-[9px] font-bold text-muted hover:text-foreground hover:bg-surface-muted/80 transition"
                          >
                            <preset.icon className={`h-2 w-2 ${preset.color}`} />
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Remove */}
                    {newIndentForm.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveItemRow(idx)}
                        className="p-1.5 text-muted hover:text-red-600 transition"
                      >
                        <FaTrashCan className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Clinical Notes */}
            <div>
              <label className="text-xs font-bold text-foreground block mb-1">
                {t('Clinical Notes / Diagnosis / Indications')}
              </label>
              <Input
                value={newIndentForm.clinicalNotes || ''}
                onChange={(e) => setNewIndentForm({ ...newIndentForm, clinicalNotes: e.target.value })}
                placeholder={t('e.g. Post-operative antibiotic prophylaxis, pain management')}
                className="h-8 text-xs"
              />
            </div>

            {/* Form Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/80">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setNewIndentModalOpen(false)}
                className="h-8 text-xs font-bold"
              >
                {t('Cancel')}
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-8 text-xs font-semibold gap-1.5"
              >
                <FaCheck className="h-3 w-3" />
                {t('Submit Ward Requisition')}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal 2: Fulfill Ward Indent & Central Dispense */}
      {fulfillModalIndent && (
        <Modal
          open={!!fulfillModalIndent}
          onClose={() => setFulfillModalIndent(null)}
          title={t('Fulfill & Dispense Inpatient Indent ({num})', { num: fulfillModalIndent.indentNumber })}
          size="2xl"
        >
          <div className="space-y-4">
            {/* Indent Header Info */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-border/80 bg-surface-muted/30 p-3 text-xs">
              <div>
                <span className="text-muted block text-[10px] uppercase font-bold">{t('Ward & Bed')}</span>
                <span className="font-extrabold text-foreground">{fulfillModalIndent.wardName} {fulfillModalIndent.bedNumber ? `(${fulfillModalIndent.bedNumber})` : ''}</span>
              </div>
              <div>
                <span className="text-muted block text-[10px] uppercase font-bold">{t('Patient')}</span>
                <span className="font-extrabold text-foreground">{fulfillModalIndent.patientName}</span>
                {fulfillModalIndent.patientMrn && <span className="block text-[10px] text-muted font-mono">{fulfillModalIndent.patientMrn}</span>}
              </div>
              <div>
                <span className="text-muted block text-[10px] uppercase font-bold">{t('Urgency')}</span>
                <span className="font-extrabold text-rose-600">{fulfillModalIndent.urgency}</span>
              </div>
              <div>
                <span className="text-muted block text-[10px] uppercase font-bold">{t('Estimated Bill')}</span>
                <span className="font-extrabold text-emerald-600">Rs. {fulfillModalIndent.totalBillAmount.toFixed(2)}</span>
              </div>
            </div>

            {/* Items to Dispense */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-foreground block">
                {t('Medications to Issue from FEFO Batches')}
              </span>
              <div className="rounded-xl border border-border/80 divide-y divide-border/60 overflow-hidden">
                {fulfillModalIndent.items.map((item) => (
                  <div key={item.id} className="p-3 flex items-center justify-between text-xs bg-surface">
                    <div>
                      <div className="font-extrabold text-foreground flex items-center gap-1.5">
                        <FaPills className="h-3 w-3 text-primary" />
                        <span>{item.itemName}</span>
                      </div>
                      <div className="text-muted text-[11px] mt-0.5">
                        {item.route ? `[${item.route}] ` : ''}{item.dosageInstruction || 'As directed'}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-black text-foreground">
                        {t('Requested')}: {item.requestedQty} Units
                      </div>
                      <div className="text-[10px] font-bold text-emerald-600">
                        {t('Rate')}: Rs. {item.unitPrice.toFixed(2)} / unit
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Dispenser Pharmacist Sign-Off */}
            <div className="rounded-xl border border-border/80 bg-surface p-3 space-y-2">
              <label className="text-xs font-bold text-foreground block">
                {t('Dispensing Pharmacist Sign-Off')}
              </label>
              <Input
                value={fulfillPharmacist}
                onChange={(e) => setFulfillPharmacist(e.target.value)}
                placeholder={t('e.g. Central Inpatient Pharmacist')}
                className="h-8 text-xs font-bold"
              />
              <p className="text-[10px] text-muted">
                {t('Upon confirming, physical batch units are deducted via FEFO and charges are logged to the patient IPD bill.')}
              </p>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/80">
              <Button
                variant="secondary"
                onClick={() => setFulfillModalIndent(null)}
                className="h-8 text-xs font-bold"
              >
                {t('Close')}
              </Button>
              <Button
                onClick={handleFulfillIndent}
                disabled={isFulfilling}
                size="sm"
                className="h-8 text-xs font-semibold gap-1.5 bg-success text-success-foreground hover:bg-success/90"
              >
                <FaCircleCheck className="h-3 w-3" />
                {isFulfilling ? t('Deducting FEFO Stock...') : t('Confirm Dispense & Post to IPD Bill')}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal 3: Standalone 5-Rights Bedside Thermal Label Maker */}
      {thermalLabelModalOpen && (
        <PharmacyThermalLabelModal
          open={thermalLabelModalOpen}
          onClose={() => setThermalLabelModalOpen(false)}
          defaultSize="100x50"
          initialItems={labelItems}
        />
      )}
    </PharmacyPageMotion>
  );
}

export default PharmacyWardIndentsPage;
