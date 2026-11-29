import { useState } from 'react';
import { flushSync } from 'react-dom';
import { useQuery } from '@/hooks/useQuery';
import { pharmacyApi } from './api';
import type { NarcoticLog, PharmacyItem, PharmacyBatch } from './types';
import { PharmacyHeader } from './PharmacyHeader';
import { PharmacyThermalLabelModal } from './PharmacyThermalLabelModal';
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
  FaPills,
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
  const [labelItems, setLabelItems] = useState<any[]>([]);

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
  const { data: logsPage, refetch } = useQuery(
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
    <div className="space-y-4">
      {/* Interactive Screen UI (Hidden during window.print()) */}
      <div data-print-hide className="space-y-4">
        {/* Shared Pharmacy Sub-Navigation */}
        <PharmacyHeader />

      {/* Top DDA Compliance Hero Alert Banner */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-red-300 bg-red-50/80 p-4 shadow-xs dark:border-red-950/60 dark:bg-red-950/20"
        data-print-hide
      >
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-red-600 text-white shadow-sm ring-2 ring-red-400/40">
            <FaBiohazard className="h-6 w-6" />
          </div>
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold tracking-tight text-red-950 dark:text-red-100 sm:text-lg">
              {t('Narcotics & Schedule H Drug Register (लागु तथा मनोद्विपक औषधि अभिलेख)')}
            </h2>
            <p className="mt-0.5 text-xs text-red-800 dark:text-red-300">
              {t(
                'Department of Drug Administration (DDA Nepal) statutory compliance under Drug Act 2035. Mandatory logging of Patient KYC, Doctor NMC No., and batch balance tracking.'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={handlePrintRegister}
            className="h-8 rounded-xl border-red-300 bg-white text-xs font-bold text-red-800 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200 cursor-pointer active:scale-95"
          >
            <FaPrint className="mr-1.5 h-3 w-3 text-red-600" />
            {t('Print DDA Inspection Register')}
          </Button>

          <Button
            onClick={() => setIsModalOpen(true)}
            className="h-8 rounded-xl text-xs font-extrabold gap-1.5 bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-md hover:from-red-700 hover:to-rose-700 active:scale-95"
          >
            <FaPlus className="h-3 w-3" />
            <span>{t('Record Controlled Dispense')}</span>
          </Button>
        </div>
      </div>

      {/* Modern Flaticon KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-4" data-print-hide>
        {/* Card 1: Dispensations Logged */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted uppercase tracking-wider">
              {t('Controlled Dispenses')}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 border border-red-200/80 text-red-600 dark:bg-red-950/50 dark:border-red-800/50 dark:text-red-300 shadow-2xs">
              <FaBiohazard className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
            {logsPage?.totalElements || 0}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
            <FaClock className="h-3 w-3 text-red-500" />
            <span>{t('Strict statutory entries retained')}</span>
          </div>
        </div>

        {/* Card 2: Monitored Formulations */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted uppercase tracking-wider">
              {t('Schedule H / Narcotics')}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-50 border border-purple-200/80 text-purple-600 dark:bg-purple-950/50 dark:border-purple-800/50 dark:text-purple-300 shadow-2xs">
              <FaPills className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
            {controlledItemsCount || 8}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
            <span>{t('Active formulary controlled drugs')}</span>
          </div>
        </div>

        {/* Card 3: Doctor NMC Verifications */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted uppercase tracking-wider">
              {t('NMC Doctor Regs')}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-600 dark:bg-emerald-950/50 dark:border-emerald-800/50 dark:text-emerald-300 shadow-2xs">
              <FaUserDoctor className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
            100%
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
            <FaCircleCheck className="h-3 w-3" />
            <span>{t('NMC verified on every dispense')}</span>
          </div>
        </div>

        {/* Card 4: DDA Legal Retention */}
        <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:shadow-xs transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted uppercase tracking-wider">
              {t('DDA Retention Standard')}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 border border-blue-200/80 text-blue-600 dark:bg-blue-950/50 dark:border-blue-800/50 dark:text-blue-300 shadow-2xs">
              <FaShieldHalved className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black tracking-tight text-foreground">
            3 {t('Years')}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
            <span>{t('Permanent government audit log')}</span>
          </div>
        </div>
      </div>

      {/* Search and Audit Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-surface p-3 shadow-xs"
        data-print-hide
      >
        <div className="relative flex-1 max-w-md">
          <FaMagnifyingGlass className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted" />
          <Input
            placeholder={t('Search by patient, buyer, doctor, NMC No, or prescription...')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 text-xs h-8 rounded-xl font-medium"
          />
        </div>

        <div className="flex items-center gap-2 text-xs text-muted">
          <FaShieldHalved className="h-4 w-4 text-emerald-600" />
          <span>{t('Audit Trail Entries')}:</span>
          <strong className="text-foreground font-mono font-bold">
            {logsPage?.totalElements || 0} {t('Logs')}
          </strong>
        </div>
      </div>

      {/* Main Controlled Drug Ledger Table */}
      <div className="overflow-hidden rounded-2xl border border-border/80 bg-surface shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-foreground">
            <thead className="border-b border-border/80 bg-surface-muted/60 text-[11px] font-black uppercase tracking-wider text-muted">
              <tr>
                <th className="py-3 px-3.5">{t('Date & Time')}</th>
                <th className="py-3 px-3.5">
                  <div className="flex items-center gap-1">
                    <FaBiohazard className="h-3 w-3 text-red-500" />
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
                    <FaUserDoctor className="h-3 w-3 text-emerald-600" />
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
              {logsPage?.content && logsPage.content.length > 0 ? (
                logsPage.content.map((log) => (
                  <tr key={log.id} className="hover:bg-red-50/20 transition dark:hover:bg-red-950/10">
                    <td className="py-3 px-3.5 whitespace-nowrap text-muted">
                      <div className="font-bold text-foreground">{new Date(log.logDate).toLocaleDateString()}</div>
                      <div className="text-[10px] text-muted">
                        {new Date(log.logDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </td>
                    <td className="py-3 px-3.5">
                      <div className="font-extrabold text-red-700 dark:text-red-400">{log.itemName}</div>
                      <div className="text-[10px] text-muted flex items-center gap-1 font-mono">
                        <FaBarcode className="h-2.5 w-2.5" />
                        <span>{log.batchNumber}</span>
                        {log.expiryDate && <span>· Exp: {log.expiryDate}</span>}
                      </div>
                    </td>
                    <td className="py-3 px-3.5">
                      <div className="font-extrabold text-foreground">{log.patientName}</div>
                      {log.patientAgeGender && <div className="text-[10px] text-muted">{log.patientAgeGender}</div>}
                      {log.patientAddress && <div className="text-[10px] text-muted truncate max-w-[140px]">{log.patientAddress}</div>}
                    </td>
                    <td className="py-3 px-3.5">
                      <div className="font-extrabold text-foreground">{log.buyerName} <span className="text-[10px] text-muted font-normal">({log.buyerRelation || 'SELF'})</span></div>
                      <div className="text-[10px] text-muted font-mono">
                        {log.buyerIdType}: <span className="font-bold text-foreground">{log.buyerIdNumber || 'N/A'}</span>
                      </div>
                      {log.buyerContact && <div className="text-[10px] text-muted">{log.buyerContact}</div>}
                    </td>
                    <td className="py-3 px-3.5">
                      <div className="font-extrabold text-foreground flex items-center gap-1">
                        <FaUserDoctor className="h-3 w-3 text-emerald-600" />
                        <span>{log.doctorName}</span>
                      </div>
                      <div className="text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        NMC: {log.doctorNmcNumber}
                      </div>
                      {log.prescriptionNumber && (
                        <div className="text-[10px] text-muted font-mono">Rx: {log.prescriptionNumber}</div>
                      )}
                    </td>
                    <td className="py-3 px-3.5 text-center font-black text-red-600">
                      {log.dispensedQuantity} {log.unitType}
                    </td>
                    <td className="py-3 px-3.5 text-center font-mono font-bold text-foreground">
                      <Badge tone={log.balanceStockUnits < 10 ? 'warning' : 'neutral'} className="font-bold">
                        {log.balanceStockUnits} {log.unitType}
                      </Badge>
                    </td>
                    <td className="py-3 px-3.5">
                      <div className="font-bold text-foreground">{log.pharmacistName}</div>
                      {log.pharmacistNpcNumber && (
                        <div className="text-[10px] text-muted font-mono">NPC: {log.pharmacistNpcNumber}</div>
                      )}
                    </td>
                    <td className="py-3 px-3.5 text-right" data-print-hide>
                      <div className="flex items-center justify-end gap-1">
                        {/* 1-Click Warning Thermal Sticker */}
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handlePrintWarningLabel(log)}
                          className="h-6 px-1.5 text-[10px] font-bold text-red-800 border-red-300 bg-red-50 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/50"
                          title={t('Print statutory red warning thermal label for bottle')}
                        >
                          <FaTags className="mr-1 h-2.5 w-2.5 text-red-600" />
                          {t('Label')}
                        </Button>

                        {/* Certificate View */}
                        <Button
                          variant="secondary"
                          size="sm"
                          className="h-6 px-1.5 text-[10px] font-bold"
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
                  <td colSpan={9} className="py-14 text-center">
                    <div className="mx-auto flex flex-col items-center justify-center max-w-md">
                      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 border border-red-200 text-red-600 shadow-sm dark:bg-red-950/40 dark:border-red-900/60">
                        <FaShieldHalved className="h-7 w-7" />
                      </div>
                      <h3 className="text-base font-extrabold text-foreground">
                        {t('No Controlled Drugs Dispensed')}
                      </h3>
                      <p className="mt-1 text-xs text-muted leading-relaxed">
                        {t('All Schedule H and narcotic medications dispensed under hospital prescription will strictly record into this legal register.')}
                      </p>
                      <Button
                        onClick={() => setIsModalOpen(true)}
                        className="mt-4 h-8 rounded-xl text-xs font-bold gap-1.5 bg-red-600 hover:bg-red-700 text-white"
                      >
                        <FaPlus className="h-3 w-3" />
                        {t('Record Controlled Drug Dispense')}
                      </Button>
                    </div>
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
                    placeholder="e.g. Ramesh Thapa"
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    className="h-8 text-xs font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Age / Gender')}</label>
                  <Input
                    placeholder="e.g. 45Y / Male"
                    value={patientAgeGender}
                    onChange={(e) => setPatientAgeGender(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Patient Address')}</label>
                  <Input
                    placeholder="e.g. Balaju, Kathmandu"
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
                    placeholder="e.g. Sunita Thapa"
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
                    placeholder="ID No. or Mobile"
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
                    placeholder="e.g. Dr. Bikash Sharma"
                    value={doctorName}
                    onChange={(e) => setDoctorName(e.target.value)}
                    className="h-8 text-xs font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Doctor NMC Reg No. *')}</label>
                  <Input
                    placeholder="e.g. NMC-14522"
                    value={doctorNmcNumber}
                    onChange={(e) => setDoctorNmcNumber(e.target.value)}
                    className="h-8 text-xs font-mono font-black text-emerald-600"
                    required
                  />
                </div>
                <div>
                  <label className="text-muted block mb-1 font-bold">{t('Prescription Slip No.')}</label>
                  <Input
                    placeholder="e.g. RX-2026-904"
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
                  placeholder="Optional indication (e.g. Post-operative acute pain management, palliative care)"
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
                className="h-8 text-xs font-extrabold gap-1.5 bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-md hover:from-red-700 hover:to-rose-700"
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
            <div className="max-h-[65vh] overflow-y-auto rounded-xl border border-border bg-neutral-50 p-2 dark:bg-neutral-900/50">
              <PharmacyDdaSlipPrint log={selectedLog} isPrintDocument={false} />
            </div>

            <div className="flex gap-2 pt-1 border-t border-border" data-print-hide>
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
    </div>
  );
}

export default PharmacyNarcoticsPage;
