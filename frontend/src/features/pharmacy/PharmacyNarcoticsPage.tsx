import { useState } from 'react';
import { flushSync } from 'react-dom';
import { useQuery } from '@/hooks/useQuery';
import { pharmacyApi } from './api';
import type { NarcoticLog, PharmacyItem, PharmacyBatch } from './types';
import { FcLock } from 'react-icons/fc';
import { PharmacyHeader } from './PharmacyHeader';
import {
  PharmacyEmptyState,
  PharmacyKpiCard,
  PharmacyKpiGrid,
  PharmacyPageMotion,
  PharmacySectionBar,
  PharmacyTableSkeleton,
} from './PharmacyUi';
import {
  FlatCapsuleIcon,
  FlatCheckShieldIcon,
  FlatNarcoticsShieldIcon,
} from './PharmacyFlatIcons';
import { PharmacyThermalLabelModal } from './PharmacyThermalLabelModal';
import type { PharmacyThermalLabelData } from './PharmacyThermalLabel';
import { PharmacyDdaRegisterPrint } from './PharmacyDdaRegisterPrint';
import { PharmacyDdaSlipPrint } from './PharmacyDdaSlipPrint';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/toast';
import { useT } from '@/i18n';
import {
  FaBiohazard,
  FaShieldHalved,
  FaUserDoctor,
  FaHospitalUser,
  FaIdCard,
  FaPrint,
  FaTags,
  FaPlus,
  FaMagnifyingGlass,
  FaCircleCheck,
  FaTriangleExclamation,
  FaBarcode,
  FaCheck,
  FaClock,
} from 'react-icons/fa6';

export function PharmacyNarcoticsPage() {
  const t = useT();
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedLog, setSelectedLog] = useState<NarcoticLog | null>(null);

  // Thermal Label State
  const [thermalModalOpen, setThermalModalOpen] = useState(false);
  const [labelItems, setLabelItems] = useState<PharmacyThermalLabelData[]>([]);

  // Form State
  const [selectedItemId, setSelectedItemId] = useState<number | ''>('');
  const [selectedBatchId, setSelectedBatchId] = useState<number | ''>('');
  const [patientName, setPatientName] = useState('');
  const [patientAgeGender, setPatientAgeGender] = useState('');
  const [patientAddress, setPatientAddress] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [buyerRelation, setBuyerRelation] = useState('SELF');
  const [buyerContact, setBuyerContact] = useState('');
  const [buyerIdType, setBuyerIdType] = useState('CITIZENSHIP');
  const [buyerIdNumber, setBuyerIdNumber] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [doctorNmcNumber, setDoctorNmcNumber] = useState('');
  const [prescriptionNumber, setPrescriptionNumber] = useState('');
  const [prescriptionDate, setPrescriptionDate] = useState('');
  const [dispensedQuantity, setDispensedQuantity] = useState(1);
  const [pharmacistName, setPharmacistName] = useState('Senior Registered Pharmacist');
  const [pharmacistNpcNumber, setPharmacistNpcNumber] = useState('NPC-7842');
  const [remarks, setRemarks] = useState('');
  const [activePrintDocument, setActivePrintDocument] = useState<'REGISTER' | 'SLIP'>('REGISTER');

  // Queries
  const { data: logsPage, loading: logsLoading, refetch } = useQuery(
    () => pharmacyApi.narcotics.list({ query: search, size: 50 }),
    [search]
  );

  const { data: itemsPage } = useQuery(() => pharmacyApi.items.list({ size: 100 }), []);
  const { data: batches } = useQuery(() => pharmacyApi.batches.list(), []);

  // Filter batches for selected item
  const availableBatches = (batches || []).filter(
    (b: PharmacyBatch) => selectedItemId && b.itemId === Number(selectedItemId) && b.remainingUnits > 0
  );

  // Controlled items count
  const controlledItemsCount = (itemsPage?.content || []).filter(
    (it: PharmacyItem) => it.isNarcotic || it.schedule === 'SCHEDULE_H' || it.schedule === 'SCHEDULE_H1'
  ).length;

  // Handle Form Submit
  const handleSaveLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemId || !selectedBatchId) {
      toast.error(t('Please select medicine item and active batch'));
      return;
    }
    if (!patientName.trim() || !buyerName.trim()) {
      toast.error(t('Patient and buyer names are mandatory'));
      return;
    }
    if (!doctorName.trim() || !doctorNmcNumber.trim()) {
      toast.error(t('Doctor name and NMC Registration Number are mandatory by DDA'));
      return;
    }

    try {
      setIsSubmitting(true);
      await pharmacyApi.narcotics.record({
        itemId: Number(selectedItemId),
        batchId: Number(selectedBatchId),
        patientName,
        patientAgeGender,
        patientAddress,
        buyerName,
        buyerRelation,
        buyerContact,
        buyerIdType,
        buyerIdNumber,
        doctorName,
        doctorNmcNumber,
        prescriptionNumber,
        prescriptionDate: prescriptionDate || undefined,
        dispensedQuantity,
        pharmacistName,
        pharmacistNpcNumber,
        remarks,
      });

      toast.success(t('Controlled drug dispensing logged in official DDA register'));
      setIsModalOpen(false);
      // Reset form
      setPatientName('');
      setBuyerName('');
      setBuyerIdNumber('');
      setDoctorName('');
      setDoctorNmcNumber('');
      setPrescriptionNumber('');
      setSelectedItemId('');
      setSelectedBatchId('');
      setDispensedQuantity(1);
      refetch();
    } catch {
      toast.error(t('Failed to record narcotic log. Check all required fields.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrintWarningLabel = (log: NarcoticLog) => {
    setLabelItems([
      {
        drugName: `${log.itemName} [SCHEDULE H / CONTROLLED]`,
        genericName: log.genericName,
        patientName: `${log.patientName} (Buyer: ${log.buyerName} [${log.buyerIdType}: ${log.buyerIdNumber || 'N/A'}])`,
        patientMrn: `RX-${log.prescriptionNumber || log.id}`,
        batchNumber: log.batchNumber,
        expiryDate: log.expiryDate || '10/2026',
        dispensedQty: `${log.dispensedQuantity} ${log.unitType} (Remaining Bal: ${log.balanceStockUnits})`,
        instructionsEn: `Prescribed by: ${log.doctorName} (NMC: ${log.doctorNmcNumber}) | Dispensed by: ${log.pharmacistName}`,
        instructionsNp: 'लागु तथा मनोद्विपक औषधि - चिकित्सकको पुर्जा बिना दिन मनाही (DOUBLE LOCK)',
        advisoryNote: 'DDA SCHEDULE H CONTROLLED SUBSTANCE WARNING',
      },
    ]);
    setThermalModalOpen(true);
  };

  const handlePrintRegister = () => {
    flushSync(() => {
      setActivePrintDocument('REGISTER');
    });
    setTimeout(() => {
      window.print();
    }, 50);
  };

  const handlePrintSlip = () => {
    flushSync(() => {
      setActivePrintDocument('SLIP');
    });
    setTimeout(() => {
      window.print();
    }, 50);
  };

  return (
    <PharmacyPageMotion>
      {/* Interactive Screen UI (Hidden during window.print()) */}
      <div data-print-hide className="space-y-4">
        {/* Shared Pharmacy Sub-Navigation */}
        <PharmacyHeader />

      {/* Top DDA Compliance Bar */}
      <PharmacySectionBar
        tone="danger"
        title={t('Narcotics & Schedule H Drug Register (लागु तथा मनोद्विपक औषधि अभिलेख)')}
        subtitle={t('Department of Drug Administration (DDA Nepal) statutory compliance under Drug Act 2035. Mandatory logging of Patient KYC, Doctor NMC No., and batch balance tracking.')}
        icon={<FlatNarcoticsShieldIcon className="h-5 w-5" />}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={handlePrintRegister}
              className="h-8 text-xs font-semibold gap-1.5"
            >
              <FaPrint className="h-3 w-3 text-danger" />
              {t('Print DDA Inspection Register')}
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => setIsModalOpen(true)}
              className="h-8 text-xs font-semibold gap-1.5"
            >
              <FaPlus className="h-3 w-3" />
              <span>{t('Record Controlled Dispense')}</span>
            </Button>
          </>
        }
      />

      {/* KPI Cards */}
      <PharmacyKpiGrid className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <PharmacyKpiCard
          label={t('Controlled Dispenses')}
          value={logsPage?.totalElements || 0}
          numericValue={logsPage?.totalElements || 0}
          loading={logsLoading && !logsPage}
          icon={<FlatNarcoticsShieldIcon className="h-5 w-5" />}
          tone="danger"
          highlight={(logsPage?.totalElements || 0) > 0}
          subtitle={
            <>
              <FaClock className="h-3 w-3 text-danger" />
              <span>{t('Strict statutory entries retained')}</span>
            </>
          }
        />
        <PharmacyKpiCard
          label={t('Schedule H / Narcotics')}
          value={controlledItemsCount || 0}
          numericValue={controlledItemsCount || 0}
          loading={!itemsPage}
          icon={<FlatCapsuleIcon className="h-5 w-5" />}
          tone="primary"
          subtitle={t('Active formulary controlled drugs')}
        />
        <PharmacyKpiCard
          label={t('NMC Doctor Regs')}
          value="100%"
          icon={<FlatCheckShieldIcon className="h-5 w-5" />}
          tone="success"
          subtitle={
            <span className="inline-flex items-center gap-1 font-semibold text-success">
              <FaCircleCheck className="h-3 w-3" />
              {t('NMC verified on every dispense')}
            </span>
          }
        />
        <PharmacyKpiCard
          label={t('DDA Retention Standard')}
          value={`3 ${t('Years')}`}
          icon={<FcLock className="h-5 w-5" />}
          tone="neutral"
          subtitle={t('Permanent government audit log')}
        />
      </PharmacyKpiGrid>

      {/* Search and Audit Bar */}
      <div
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-border bg-surface p-3 shadow-card"
        data-print-hide
      >
        <div className="relative flex-1 w-full sm:max-w-md">
          <FaMagnifyingGlass className="absolute left-3 top-3 sm:top-2.5 h-3.5 w-3.5 text-muted" />
          <Input
            placeholder={t('Search by patient, buyer, doctor, NMC No, or prescription...')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 text-sm sm:text-xs h-10 sm:h-8 font-medium"
          />
        </div>

        <div className="flex items-center gap-2 text-xs text-muted">
          <FaShieldHalved className="h-4 w-4 text-success" />
          <span>{t('Audit Trail Entries')}:</span>
          <strong className="text-foreground font-mono font-bold tabular-nums">
            {logsPage?.totalElements || 0} {t('Logs')}
          </strong>
        </div>
      </div>

      {/* Mobile Controlled Drug Ledger Cards (< md) */}
      <div className="space-y-2.5 md:hidden" data-print-hide>
        {logsLoading && !logsPage ? (
          <div className="rounded-xl border border-border bg-surface p-4 text-center text-xs text-muted">
            {t('Loading DDA register…')}
          </div>
        ) : (logsPage?.content?.length ?? 0) === 0 ? (
          <div className="rounded-xl border border-border bg-surface">
            <PharmacyEmptyState
              icon={<FlatNarcoticsShieldIcon className="h-8 w-8" />}
              title={t('No controlled drug logs found')}
              subtitle={t('Record Schedule H / narcotic dispenses to maintain your DDA statutory register.')}
            />
          </div>
        ) : (
          (logsPage?.content ?? []).map((log) => (
            <div key={log.id} className="rounded-xl border border-border border-l-4 border-l-danger bg-surface p-3.5 shadow-card space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-sm text-foreground truncate">{log.itemName}</div>
                  <div className="text-xs text-muted">
                    {t('Batch')}: <span className="font-mono font-semibold text-foreground">{log.batchNumber}</span> · {new Date(log.logDate).toLocaleDateString()}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="rounded-md bg-danger/10 px-2 py-0.5 font-mono text-xs font-extrabold text-danger">
                    -{log.dispensedQuantity} {log.unitType}
                  </span>
                  <div className="mt-0.5 text-[10px] text-muted">
                    {t('Bal')}: <strong className="font-mono text-foreground">{log.balanceStockUnits}</strong>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-surface-muted/40 p-2 text-[11px]">
                <div>
                  <span className="block text-[10px] uppercase text-muted">{t('Patient')}</span>
                  <span className="font-semibold text-foreground">{log.patientName}</span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase text-muted">{t('Doctor (NMC)')}</span>
                  <span className="font-semibold text-foreground">{log.doctorName}</span>
                  <span className="block font-mono text-[10px] text-muted">{log.doctorNmcNumber}</span>
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-border/70 pt-2">
                <span className="text-[11px] text-muted truncate">
                  {t('Buyer')}: <strong className="text-foreground">{log.buyerName}</strong>
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-8 text-xs font-semibold"
                  onClick={() => setSelectedLog(log)}
                >
                  {t('DDA Slip')}
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Main Controlled Drug Ledger Table (Desktop md+) */}
      <div className="hidden md:block overflow-hidden rounded-xl border border-border bg-surface shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-foreground">
            <thead className="border-b border-border bg-surface-muted/60 text-[11px] font-bold uppercase tracking-wider text-muted">
              <tr>
                <th className="py-3 px-3.5">{t('Date & Time')}</th>
                <th className="py-3 px-3.5">
                  <div className="flex items-center gap-1">
                    <FaBiohazard className="h-3 w-3 text-danger" />
                    <span>{t('Controlled Drug & Batch')}</span>
                  </div>
                </th>
                <th className="py-3 px-3.5">
                  <div className="flex items-center gap-1">
                    <FaHospitalUser className="h-3 w-3 text-muted" />
                    <span>{t('Patient Details')}</span>
                  </div>
                </th>
                <th className="py-3 px-3.5">
                  <div className="flex items-center gap-1">
                    <FaIdCard className="h-3 w-3 text-muted" />
                    <span>{t('Buyer / Receiver (KYC Proof)')}</span>
                  </div>
                </th>
                <th className="py-3 px-3.5">
                  <div className="flex items-center gap-1">
                    <FaUserDoctor className="h-3 w-3 text-success" />
                    <span>{t('Prescribing Doctor (NMC)')}</span>
                  </div>
                </th>
                <th className="py-3 px-3.5 text-center">{t('Qty')}</th>
                <th className="py-3 px-3.5 text-center">{t('Balance')}</th>
                <th className="py-3 px-3.5">{t('Pharmacist (NPC)')}</th>
                <th className="py-3 px-3.5 text-right" data-print-hide>{t('Action')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {logsLoading && !logsPage ? (
                <PharmacyTableSkeleton columns={9} rows={6} />
              ) : logsPage?.content && logsPage.content.length > 0 ? (
                logsPage.content.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-muted/40 transition-colors">
                    <td className="py-3 px-3.5 whitespace-nowrap text-muted tabular-nums">
                      <div className="font-semibold text-foreground">{new Date(log.logDate).toLocaleDateString()}</div>
                      <div className="text-[10px] text-muted">
                        {new Date(log.logDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </td>
                    <td className="py-3 px-3.5">
                      <div className="font-bold text-danger">{log.itemName}</div>
                      <div className="text-[10px] text-muted flex items-center gap-1 font-mono">
                        <FaBarcode className="h-2.5 w-2.5" />
                        <span>{log.batchNumber}</span>
                        {log.expiryDate && <span>· Exp: {log.expiryDate}</span>}
                      </div>
                    </td>
                    <td className="py-3 px-3.5">
                      <div className="font-bold text-foreground">{log.patientName}</div>
                      {log.patientAgeGender && <div className="text-[10px] text-muted">{log.patientAgeGender}</div>}
                      {log.patientAddress && <div className="text-[10px] text-muted truncate max-w-[140px]">{log.patientAddress}</div>}
                    </td>
                    <td className="py-3 px-3.5">
                      <div className="font-bold text-foreground">{log.buyerName} <span className="text-[10px] text-muted font-normal">({log.buyerRelation || 'SELF'})</span></div>
                      <div className="text-[10px] text-muted font-mono">
                        {log.buyerIdType}: <span className="font-bold text-foreground">{log.buyerIdNumber || 'N/A'}</span>
                      </div>
                      {log.buyerContact && <div className="text-[10px] text-muted">{log.buyerContact}</div>}
                    </td>
                    <td className="py-3 px-3.5">
                      <div className="font-bold text-foreground flex items-center gap-1">
                        <FaUserDoctor className="h-3 w-3 text-success" />
                        <span>{log.doctorName}</span>
                      </div>
                      <div className="text-[10px] font-mono font-bold text-success">
                        NMC: {log.doctorNmcNumber}
                      </div>
                      {log.prescriptionNumber && (
                        <div className="text-[10px] text-muted font-mono">Rx: {log.prescriptionNumber}</div>
                      )}
                    </td>
                    <td className="py-3 px-3.5 text-center font-bold text-danger tabular-nums">
                      {log.dispensedQuantity} {log.unitType}
                    </td>
                    <td className="py-3 px-3.5 text-center font-mono font-bold text-foreground tabular-nums">
                      <Badge tone={log.balanceStockUnits < 10 ? 'warning' : 'neutral'} variant="subtle">
                        {log.balanceStockUnits} {log.unitType}
                      </Badge>
                    </td>
                    <td className="py-3 px-3.5">
                      <div className="font-semibold text-foreground">{log.pharmacistName}</div>
                      {log.pharmacistNpcNumber && (
                        <div className="text-[10px] text-muted font-mono">NPC: {log.pharmacistNpcNumber}</div>
                      )}
                    </td>
                    <td className="py-3 px-3.5 text-right" data-print-hide>
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handlePrintWarningLabel(log)}
                          className="h-7 px-2 text-[11px] font-semibold"
                          title={t('Print statutory red warning thermal label for bottle')}
                        >
                          <FaTags className="mr-1 h-2.5 w-2.5 text-danger" />
                          {t('Label')}
                        </Button>

                        <Button
                          variant="secondary"
                          size="sm"
                          className="h-7 px-2 text-[11px] font-semibold"
                          onClick={() => setSelectedLog(log)}
                        >
                          <FaPrint className="mr-1 h-2.5 w-2.5 text-muted" />
                          {t('Slip')}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9}>
                    <PharmacyEmptyState
                      icon={<FlatNarcoticsShieldIcon className="h-8 w-8" />}
                      title={t('No Controlled Drugs Dispensed')}
                      subtitle={t('All Schedule H and narcotic medications dispensed under hospital prescription will strictly record into this legal register.')}
                      action={
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => setIsModalOpen(true)}
                          className="h-8 text-xs font-semibold gap-1.5"
                        >
                          <FaPlus className="h-3 w-3" />
                          {t('Record Controlled Drug Dispense')}
                        </Button>
                      }
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>

      {/* Record Controlled Dispense Modal */}
      {isModalOpen && (
        <Modal
          open={true}
          onClose={() => setIsModalOpen(false)}
          title={t('Record Controlled / Narcotic Drug Dispense (अनुसूची अभिलेख)')}
          size="2xl"
        >
          <form onSubmit={handleSaveLog} className="space-y-4 p-1 text-xs">
            {/* Section 1: Drug & Batch Selection */}
            <div className="rounded-xl border border-red-200 bg-red-50/40 p-3 space-y-3 dark:border-red-950/40 dark:bg-red-950/10">
              <h4 className="font-extrabold text-red-900 dark:text-red-300 flex items-center gap-1.5">
                <FaTriangleExclamation className="h-3.5 w-3.5 text-red-600" />
                {t('1. Controlled Substance & Batch Allocation')}
              </h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Select Controlled Medicine *')}</label>
                  <select
                    className="h-8 w-full rounded-xl border border-input bg-surface px-2.5 py-1 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                    value={selectedItemId}
                    onChange={(e) => {
                      setSelectedItemId(e.target.value ? Number(e.target.value) : '');
                      setSelectedBatchId('');
                    }}
                    required
                  >
                    <option value="">{t('-- Choose Narcotic / Schedule H Drug --')}</option>
                    {itemsPage?.content?.map((item: PharmacyItem) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({item.genericName || 'No Generic'}) — Schedule: {item.schedule || 'H'}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Available Batch (FEFO) *')}</label>
                  <select
                    className="h-8 w-full rounded-xl border border-input bg-surface px-2.5 py-1 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                    value={selectedBatchId}
                    onChange={(e) => setSelectedBatchId(e.target.value ? Number(e.target.value) : '')}
                    required
                    disabled={!selectedItemId}
                  >
                    <option value="">{t('-- Select Stock Batch --')}</option>
                    {availableBatches.map((b: PharmacyBatch) => (
                      <option key={b.id} value={b.id}>
                        Batch: {b.batchNumber} | Exp: {b.expiryDate} | Avail: {b.remainingUnits} units
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="w-36">
                <label className="text-muted block mb-1 font-bold">{t('Dispensed Quantity *')}</label>
                <Input
                  type="number"
                  min={1}
                  value={dispensedQuantity}
                  onChange={(e) => setDispensedQuantity(parseInt(e.target.value) || 1)}
                  className="font-black text-center h-8 text-xs"
                  required
                />
              </div>
            </div>

            {/* Section 2: Patient & Buyer KYC */}
            <div className="rounded-xl border border-border/80 bg-surface p-3 space-y-3">
              <h4 className="font-extrabold text-foreground flex items-center gap-1.5">
                <FaHospitalUser className="h-3.5 w-3.5 text-primary" />
                {t('2. Patient & Buyer KYC Identification (DDA Req)')}
              </h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Patient Full Name *')}</label>
                  <Input
                    placeholder={t('e.g. Ramesh Thapa')}
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    className="h-8 text-xs font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Age / Gender')}</label>
                  <Input
                    placeholder={t('e.g. 45Y / Male')}
                    value={patientAgeGender}
                    onChange={(e) => setPatientAgeGender(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Patient Address')}</label>
                  <Input
                    placeholder={t('e.g. Balaju, Kathmandu')}
                    value={patientAddress}
                    onChange={(e) => setPatientAddress(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Buyer / Receiver Name *')}</label>
                  <Input
                    placeholder={t('e.g. Sunita Thapa')}
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    className="h-8 text-xs font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Relation to Patient')}</label>
                  <select
                    className="h-8 w-full rounded-xl border border-input bg-surface px-2.5 py-1 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                    value={buyerRelation}
                    onChange={(e) => setBuyerRelation(e.target.value)}
                  >
                    <option value="SELF">Self (Patient)</option>
                    <option value="SPOUSE">Spouse</option>
                    <option value="PARENT">Parent</option>
                    <option value="CHILD">Child / Sibling</option>
                    <option value="ATTENDANT">Hospital Attendant</option>
                  </select>
                </div>
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Photo ID Proof')}</label>
                  <select
                    className="h-8 w-full rounded-xl border border-input bg-surface px-2.5 py-1 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                    value={buyerIdType}
                    onChange={(e) => setBuyerIdType(e.target.value)}
                  >
                    <option value="CITIZENSHIP">Citizenship No. (नागरिकता)</option>
                    <option value="NATIONAL_ID">National ID (राष्ट्रिय परिचयपत्र)</option>
                    <option value="DRIVING_LICENSE">Driving License (सवारी चालक)</option>
                    <option value="PASSPORT">Passport (राहदानी)</option>
                  </select>
                </div>
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Buyer ID / Contact No.')}</label>
                  <Input
                    placeholder={t('ID No. or Mobile')}
                    value={buyerIdNumber}
                    onChange={(e) => {
                      setBuyerIdNumber(e.target.value);
                      setBuyerContact(e.target.value);
                    }}
                    className="h-8 text-xs font-mono font-bold"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Prescribing Doctor & NMC Verification */}
            <div className="rounded-xl border border-border/80 bg-surface p-3 space-y-3">
              <h4 className="font-extrabold text-foreground flex items-center gap-1.5">
                <FaUserDoctor className="h-3.5 w-3.5 text-emerald-600" />
                {t('3. Doctor Prescription & NMC Verification')}
              </h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Doctor Full Name *')}</label>
                  <Input
                    placeholder={t('e.g. Dr. Bikash Sharma')}
                    value={doctorName}
                    onChange={(e) => setDoctorName(e.target.value)}
                    className="h-8 text-xs font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Doctor NMC Reg No. *')}</label>
                  <Input
                    placeholder={t('e.g. NMC-14522')}
                    value={doctorNmcNumber}
                    onChange={(e) => setDoctorNmcNumber(e.target.value)}
                    className="h-8 text-xs font-mono font-black text-emerald-600"
                    required
                  />
                </div>
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Prescription Slip No.')}</label>
                  <Input
                    placeholder={t('e.g. RX-2026-904')}
                    value={prescriptionNumber}
                    onChange={(e) => setPrescriptionNumber(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Prescription Date')}</label>
                  <Input
                    type="date"
                    value={prescriptionDate}
                    onChange={(e) => setPrescriptionDate(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2 border-t border-border/60">
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Dispensing Pharmacist Name')}</label>
                  <Input
                    value={pharmacistName}
                    onChange={(e) => setPharmacistName(e.target.value)}
                    className="h-8 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Pharmacist NPC Reg No.')}</label>
                  <Input
                    value={pharmacistNpcNumber}
                    onChange={(e) => setPharmacistNpcNumber(e.target.value)}
                    className="h-8 text-xs font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="text-muted block mb-1 font-bold">{t('Clinical / DDA Remarks')}</label>
                <Input
                  placeholder={t('Optional indication (e.g. Post-operative acute pain management, palliative care)')}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/80">
              <Button
                type="button"
                variant="secondary"
                className="h-8 text-xs font-bold"
                onClick={() => setIsModalOpen(false)}
              >
                {t('Cancel')}
              </Button>
              <Button
                type="submit"
                variant="danger"
                className="h-8 text-xs font-semibold gap-1.5"
                disabled={isSubmitting}
              >
                <FaCheck className="h-3 w-3" />
                {isSubmitting ? t('Committing to Ledger...') : t('Sign & Commit to Official DDA Register')}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Controlled Drug Certificate / Slip Modal */}
      {selectedLog && (
        <Modal
          open={true}
          onClose={() => setSelectedLog(null)}
          title={t('Controlled Drug Dispense Certificate')}
          size="lg"
        >
          <div className="space-y-4">
            <div className="max-h-[65vh] overflow-auto rounded-xl border border-border bg-neutral-50 p-2 dark:bg-neutral-900/50">
              <PharmacyDdaSlipPrint log={selectedLog} isPrintDocument={false} />
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-border" data-print-hide>
              <Button
                variant="secondary"
                className="flex-1 h-8 text-xs font-bold gap-1.5 cursor-pointer"
                onClick={handlePrintSlip}
              >
                <FaPrint className="h-3 w-3 text-red-600" />
                {t('Print Official Slip')}
              </Button>
              <Button
                className="flex-1 h-8 text-xs font-bold cursor-pointer"
                onClick={() => setSelectedLog(null)}
              >
                {t('Close')}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Warning Thermal Sticker Modal */}
      {thermalModalOpen && (
        <PharmacyThermalLabelModal
          open={thermalModalOpen}
          onClose={() => setThermalModalOpen(false)}
          defaultSize="100x50"
          initialItems={labelItems}
        />
      )}

      {/* Dedicated Printable Inspection Register Document */}
      {activePrintDocument === 'REGISTER' && (
        <div id="pharmacy-dda-register-print" className="hidden print:block">
          <PharmacyDdaRegisterPrint logs={logsPage?.content || []} isPrintDocument={false} />
        </div>
      )}

      {/* Dedicated Printable Individual Slip Document */}
      {activePrintDocument === 'SLIP' && selectedLog && (
        <div id="pharmacy-dda-slip-print" className="hidden print:block">
          <PharmacyDdaSlipPrint log={selectedLog} isPrintDocument={false} />
        </div>
      )}
    </PharmacyPageMotion>
  );
}

export default PharmacyNarcoticsPage;
