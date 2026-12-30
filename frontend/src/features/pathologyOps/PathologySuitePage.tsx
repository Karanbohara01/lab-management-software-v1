import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Cpu,
  Dna,
  ExternalLink,
  FlaskConical,
  Home,
  ImagePlus,
  MessageCircle,
  Microscope,
  Pencil,
  Plus,
  Printer,
  Send,
  Truck,
} from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { Textarea } from '@/components/ui/Textarea';
import { Modal, ModalCancelButton } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { councilRegistration, signatoryName, signatoryRole } from '@/lib/signatory';
import { PrintLetterhead, usePrintBranding } from '@/components/print';
import { Code128Barcode, CompactQrCode } from '@/components/print/ReportCodes';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { adToBs } from '@/lib/nepaliDate';
import { ApiError } from '@/types/api';
import { settingsApi, type ReportSignatory } from '@/features/settings/api';
import { patientsApi } from '@/features/patients/api';
import type { PatientListItem } from '@/features/patients/types';
import { doctorsApi } from '@/features/doctors/api';
import type { Doctor } from '@/features/doctors/types';
import { testCatalogApi } from '@/features/catalog/api';
import type { TestListItem } from '@/features/catalog/types';
import { parameterMasterApi } from '@/features/catalog/parameterMaster/api';
import type { ParameterMaster } from '@/features/catalog/parameterMaster/types';
import { samplesApi } from '@/features/samples/api';
import type { SampleListItem } from '@/features/samples/types';
import { reportsApi } from '@/features/reports/api';
import type { ReportListItem } from '@/features/reports/types';
import { LisAnalyzerPanel } from './LisAnalyzerPanel';
import { B2bExchangePanel } from './B2bExchangePanel';
import { SpecialtyPathologyPanel } from './SpecialtyPathologyPanel';
import { useFormDirty } from '@/hooks/useFormDirty';
import { pathologyOpsApi } from './api';
import type {
  HistopathImage,
  LabAnalyzer,
  LabAnalyzerMessage,
  LabB2bPartner,
  LabHistopathReport,
  LabHomeCollection,
  LabOutsourceOrder,
  LabWhatsappDispatch,
} from './types';

type TabKey = 'analyzers' | 'home-collection' | 'outsource' | 'whatsapp' | 'histopathology' | 'ihc' | 'molecular';

export function PathologySuitePage() {
  const location = useLocation();

  const toast = useToast();

  // The tab IS the route — seven paths render this page — so it is read from the location rather
  // than mirrored into state. The copy that used to sit here could only ever lag or agree.
  const tab: TabKey = useMemo(() => {
    const p = location.pathname;
    if (p.includes('home-collection')) return 'home-collection';
    if (p.includes('outsource')) return 'outsource';
    if (p.includes('whatsapp')) return 'whatsapp';
    if (p.includes('/ihc')) return 'ihc';
    if (p.includes('/molecular')) return 'molecular';
    if (p.includes('histopathology')) return 'histopathology';
    return 'analyzers';
  }, [location.pathname]);

  // Data
  const [analyzers, setAnalyzers] = useState<LabAnalyzer[]>([]);
  const [messages, setMessages] = useState<LabAnalyzerMessage[]>([]);
  const [partners, setPartners] = useState<LabB2bPartner[]>([]);
  const [outsourceOrders, setOutsourceOrders] = useState<LabOutsourceOrder[]>([]);
  const [homeBookings, setHomeBookings] = useState<LabHomeCollection[]>([]);
  const [waLogs, setWaLogs] = useState<LabWhatsappDispatch[]>([]);
  const [histoReports, setHistoReports] = useState<LabHistopathReport[]>([]);

  // Shared searchable directory datasets (Patients, Doctors, Tests, Samples, Reports, Parameters)
  const [patients, setPatients] = useState<PatientListItem[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [catalogTests, setCatalogTests] = useState<TestListItem[]>([]);
  const [samples, setSamples] = useState<SampleListItem[]>([]);
  const [releasedReports, setReleasedReports] = useState<ReportListItem[]>([]);
  const [parameterOptions, setParameterOptions] = useState<ParameterMaster[]>([]);

  // Selection helpers for searchable Comboboxes
  const [hcSelectedPatientId, setHcSelectedPatientId] = useState('');
  const [hcAddTestId, setHcAddTestId] = useState('');
  const [waSelectedReportId, setWaSelectedReportId] = useState('');
  const [waSelectedPatientId, setWaSelectedPatientId] = useState('');
  const [hpSelectedPatientId, setHpSelectedPatientId] = useState('');
  const [hpSelectedDoctorId, setHpSelectedDoctorId] = useState('');
  const [hpSelectedSampleId, setHpSelectedSampleId] = useState('');
  const [hpSelectedSigId, setHpSelectedSigId] = useState('');

  // Modals & forms
  const [showHomeModal, setShowHomeModal] = useState(false);
  const [hcPatient, setHcPatient] = useState('');
  const [hcPhone, setHcPhone] = useState('');
  const [hcAddress, setHcAddress] = useState('');
  const [hcDate, setHcDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [hcSlot, setHcSlot] = useState('07:00 - 09:00 AM');
  // Blank: a home-collection booking must list the tests the patient actually asked for.
  const [hcTests, setHcTests] = useState('');
  const [hcPhleb, setHcPhleb] = useState('');
  const [hcFee, setHcFee] = useState('300');

  // WhatsApp composer
  const [waPhone, setWaPhone] = useState('');
  const [waPatient, setWaPatient] = useState('');
  const [waRef, setWaRef] = useState('');
  const [waUrl, setWaUrl] = useState('https://limssoftwarenepal.com/verify');

  // Histopathology modal & print preview
  const [showHistoModal, setShowHistoModal] = useState(false);
  const [editingHistoId, setEditingHistoId] = useState<number | null>(null);
  const [histoFinalized, setHistoFinalized] = useState(false);
  const [showHistoAmendConfirm, setShowHistoAmendConfirm] = useState(false);
  const [finalizeHistoTarget, setFinalizeHistoTarget] = useState<LabHistopathReport | null>(null);
  const [hpAcc, setHpAcc] = useState('');
  const [hpPatient, setHpPatient] = useState('');
  const [hpAgeSex, setHpAgeSex] = useState('');
  const [hpRefDoc, setHpRefDoc] = useState('');
  const [hpSpecimen, setHpSpecimen] = useState('');
  const [hpProcedure, setHpProcedure] = useState('');
  const [hpReceiptDate, setHpReceiptDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [hpDispatchDate, setHpDispatchDate] = useState('');
  const [hpHistory, setHpHistory] = useState('');
  const [hpGross, setHpGross] = useState('');
  const [hpMicro, setHpMicro] = useState('');
  const [hpStains, setHpStains] = useState('H&E');
  const [hpImpression, setHpImpression] = useState('');
  // Blank: the clinical-correlation comment is the pathologist's, not the software's. The
  // suggested wording is already offered as this field's placeholder.
  const [hpComment, setHpComment] = useState('');
  const [hpPathologist, setHpPathologist] = useState('');
  const [hpQualification, setHpQualification] = useState('');
  const [hpCouncilNo, setHpCouncilNo] = useState('');
  const [hpImages, setHpImages] = useState<HistopathImage[]>([]);
  const [printHisto, setPrintHisto] = useState<LabHistopathReport | null>(null);

  // So a stray click on the backdrop stops silently throwing away a half-written form.
  const homeFormDirty = useFormDirty(
    showHomeModal,
    JSON.stringify([hcPatient, hcPhone, hcAddress, hcDate, hcSlot, hcTests, hcPhleb, hcFee]),
  );
  const histoFormDirty = useFormDirty(
    showHistoModal,
    JSON.stringify([hpAcc, hpPatient, hpSpecimen, hpGross, hpMicro, hpImpression, hpComment, hpImages]),
  );
  const [signatories, setSignatories] = useState<ReportSignatory[]>([]);
  const { branding } = usePrintBranding();
  const isPreprinted = branding ? !branding.printReportLetterhead : false;

  const formatDualDate = (isoDate: string | null | undefined): string => {
    if (!isoDate) return '—';
    const bs = adToBs(isoDate);
    return bs ? `${bs.formatted} BS` : isoDate;
  };

  const openNewHistoModal = () => {
    setEditingHistoId(null);
    setHistoFinalized(false);
    setHpSelectedPatientId('');
    setHpSelectedDoctorId('');
    setHpSelectedSampleId('');
    setHpAcc('');
    setHpPatient('');
    setHpAgeSex('');
    setHpRefDoc('');
    setHpSpecimen('');
    setHpProcedure('');
    setHpReceiptDate(new Date().toISOString().slice(0, 10));
    setHpDispatchDate('');
    setHpHistory('');
    setHpGross('');
    setHpMicro('');
    setHpStains('H&E');
    setHpImpression('');
    setHpComment('Please correlate clinicoradiologically.');
    const defaultPath = signatories.find((s) => /patholog/i.test(s.title)) ?? signatories[0];
    setHpSelectedSigId(defaultPath ? String(defaultPath.id) : '');
    setHpPathologist(defaultPath?.signatoryName || '');
    setHpQualification(defaultPath?.qualification || '');
    setHpCouncilNo(defaultPath?.councilRegNo || '');
    setHpImages([]);
    setShowHistoModal(true);
  };

  const saveHisto = async (amendReason?: string) => {
    if (!hpPatient.trim() || !hpSpecimen.trim() || !hpImpression.trim()) {
      const msg = 'Patient name, biopsy site/specimen, and diagnosis are required.';
      toast.error(msg);
      throw new Error(msg);
    }
    const payload = {
      reportCategory: 'HISTOPATHOLOGY' as const,
      accessionNumber: hpAcc || undefined,
      patientName: hpPatient,
      patientAgeSex: hpAgeSex || undefined,
      referringPhysician: hpRefDoc || undefined,
      specimenType: hpSpecimen,
      procedurePerformed: hpProcedure || undefined,
      receiptDate: hpReceiptDate || undefined,
      dispatchDate: hpDispatchDate || undefined,
      clinicalHistory: hpHistory || undefined,
      grossExamination: hpGross || undefined,
      microscopy: hpMicro || undefined,
      specialStains: hpStains || undefined,
      impression: hpImpression,
      clinicalComment: hpComment || undefined,
      pathologistName: hpPathologist || undefined,
      pathologistQualification: hpQualification || undefined,
      pathologistCouncilNo: hpCouncilNo || undefined,
      imagesJson: hpImages.length > 0 ? JSON.stringify(hpImages) : undefined,
      finalizeNow: false,
      amendReason: amendReason || undefined,
    };
    try {
      if (editingHistoId) {
        await pathologyOpsApi.updateHistopathReport(editingHistoId, payload);
        toast.success(amendReason ? 'Amendment recorded' : 'Histopathology report updated');
      } else {
        await pathologyOpsApi.createHistopathReport(payload);
        toast.success('Histopathology report saved');
      }
      setShowHistoModal(false);
      setEditingHistoId(null);
      setHpImages([]);
      void loadTab();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to save histopathology report');
      throw err;
    }
  };

  const openEditHistoModal = (r: LabHistopathReport) => {
    setEditingHistoId(r.id);
    setHistoFinalized(r.status === 'FINALIZED');
    setHpAcc(r.accessionNumber ?? '');
    setHpPatient(r.patientName);
    setHpAgeSex(r.patientAgeSex ?? '');
    setHpRefDoc(r.referringPhysician ?? '');
    setHpSpecimen(r.specimenType);
    setHpProcedure(r.procedurePerformed ?? '');
    setHpReceiptDate(r.receiptDate ?? new Date().toISOString().slice(0, 10));
    setHpDispatchDate(r.dispatchDate ?? '');
    setHpHistory(r.clinicalHistory ?? '');
    setHpGross(r.grossExamination ?? '');
    setHpMicro(r.microscopy ?? '');
    setHpStains(r.specialStains ?? 'H&E');
    setHpImpression(r.impression);
    setHpComment(r.clinicalComment ?? '');
    setHpPathologist(r.pathologistName ?? '');
    setHpQualification(r.pathologistQualification ?? '');
    setHpCouncilNo(r.pathologistCouncilNo ?? '');
    try {
      setHpImages(r.imagesJson ? (JSON.parse(r.imagesJson) as HistopathImage[]) : []);
    } catch {
      setHpImages([]);
    }
    setShowHistoModal(true);
  };

  // Load shared lookup lists once so searchable Combobox dropdowns work across all tabs
  useEffect(() => {
    Promise.all([
      patientsApi.list({ activeOnly: true, size: 100 }).then((r) => setPatients(r.content)).catch(() => {}),
      doctorsApi.list({ activeOnly: true, size: 100 }).then((r) => setDoctors(r.content)).catch(() => {}),
      testCatalogApi.listAll({ activeOnly: true }).then(setCatalogTests).catch(() => {}),
      samplesApi.list({ size: 100 }).then((r) => setSamples(r.content)).catch(() => {}),
      reportsApi.list({ size: 100 }).then((r) => setReleasedReports(r.content)).catch(() => {}),
      parameterMasterApi.list({ activeOnly: true, size: 250 }).then((r) => setParameterOptions(r.content)).catch(() => {}),
      settingsApi.getReportSignatories().then(setSignatories).catch(() => {}),
    ]).catch(() => {});
  }, []);

  const formatAgeSex = (ageYears: number | null | undefined, gender: string | null | undefined): string => {
    const g = gender ? (gender.startsWith('M') ? 'M' : gender.startsWith('F') ? 'F' : gender) : '';
    const a = ageYears != null ? `${ageYears}Y` : '';
    return [a, g].filter(Boolean).join(' / ');
  };

  const patientOptions = useMemo(
    () =>
      patients.map((p) => ({
        value: String(p.id),
        label: p.fullName,
        description: `${p.mrn}${p.phone ? ` · ${p.phone}` : ''}${p.ageYears != null ? ` · ${formatAgeSex(p.ageYears, p.gender)}` : ''}`,
        badge: p.mrn,
      })),
    [patients],
  );

  const doctorOptions = useMemo(
    () =>
      doctors.map((d) => ({
        value: String(d.id),
        label: d.fullName,
        description: [d.qualification, d.specialization, d.affiliatedOrganization].filter(Boolean).join(' · ') || undefined,
        badge: d.nmcNumber ?? undefined,
      })),
    [doctors],
  );

  const testOptions = useMemo(
    () =>
      catalogTests.map((tst) => ({
        value: String(tst.id),
        label: `${tst.name} (${tst.code})`,
        description: `${tst.departmentName} · ${formatMoney(tst.price)}`,
        badge: tst.code,
      })),
    [catalogTests],
  );

  const sampleOptions = useMemo(
    () =>
      samples.map((s) => ({
        value: String(s.id),
        label: `${s.accessionNumber} — ${s.patientName}`,
        description: `${s.patientMrn} · ${s.specimenType.replace(/_/g, ' ')} · ${s.orderNumber}`,
        badge: s.status,
      })),
    [samples],
  );

  const reportOptions = useMemo(
    () =>
      releasedReports.map((r) => ({
        value: String(r.id),
        label: `${r.reportNumber} — ${r.patientName}`,
        description: `${r.patientMrn} · Order ${r.orderNumber}`,
        badge: r.status,
      })),
    [releasedReports],
  );

  const signatoryOptions = useMemo(
    () =>
      signatories.map((s) => ({
        value: String(s.id),
        label: s.signatoryName ? `${s.signatoryName} (${s.title})` : s.title,
        description: [s.qualification, s.councilRegNo].filter(Boolean).join(' · ') || undefined,
      })),
    [signatories],
  );

  const handlePickHomePatient = async (patientIdStr: string) => {
    setHcSelectedPatientId(patientIdStr);
    if (!patientIdStr) return;
    const summary = patients.find((p) => String(p.id) === patientIdStr);
    if (summary) {
      setHcPatient(summary.fullName);
      if (summary.phone) setHcPhone(summary.phone);
    }
    try {
      const detail = await patientsApi.get(Number(patientIdStr));
      setHcPatient(detail.fullName);
      if (detail.phone) setHcPhone(detail.phone);
      const addr = detail.currentAddress ?? detail.address;
      if (addr) {
        const formattedAddr = [addr.tole, addr.wardNo ? `Ward ${addr.wardNo}` : null, addr.municipality, addr.city, addr.district]
          .filter(Boolean)
          .join(', ');
        if (formattedAddr) setHcAddress(formattedAddr);
      }
    } catch {
      // keep summary fields
    }
  };

  const handlePickWhatsappReport = async (reportIdStr: string) => {
    setWaSelectedReportId(reportIdStr);
    if (!reportIdStr) return;
    try {
      const detail = await reportsApi.get(Number(reportIdStr));
      setWaPatient(detail.patientName);
      if (detail.patientPhone) setWaPhone(detail.patientPhone);
      setWaRef(detail.reportNumber);
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://limssoftwarenepal.com';
      if (detail.verificationToken) {
        setWaUrl(`${origin}/verify/${detail.verificationToken}`);
      } else {
        setWaUrl(`${origin}/verify`);
      }
    } catch {
      const fallback = releasedReports.find((r) => String(r.id) === reportIdStr);
      if (fallback) {
        setWaPatient(fallback.patientName);
        setWaRef(fallback.reportNumber);
      }
    }
  };

  const handlePickWhatsappPatient = (patientIdStr: string) => {
    setWaSelectedPatientId(patientIdStr);
    const p = patients.find((x) => String(x.id) === patientIdStr);
    if (p) {
      setWaPatient(p.fullName);
      if (p.phone) setWaPhone(p.phone);
    }
  };

  const handlePickHistoPatient = (patientIdStr: string) => {
    setHpSelectedPatientId(patientIdStr);
    const p = patients.find((x) => String(x.id) === patientIdStr);
    if (p) {
      setHpPatient(p.fullName);
      setHpAgeSex(formatAgeSex(p.ageYears, p.gender));
      if (p.referringDoctorName && !hpRefDoc) setHpRefDoc(p.referringDoctorName);
    }
  };

  const loadTab = useCallback(async () => {
    try {
      if (tab === 'analyzers') {
        const [a, m, smp] = await Promise.all([
          pathologyOpsApi.listAnalyzers(),
          pathologyOpsApi.listAnalyzerMessages(),
          samplesApi.list({ size: 100 }).catch(() => ({ content: samples })),
        ]);
        setAnalyzers(a);
        setMessages(m);
        setSamples(smp.content);
      } else if (tab === 'home-collection') {
        setHomeBookings(await pathologyOpsApi.listHomeCollections());
      } else if (tab === 'outsource') {
        const [p, o] = await Promise.all([
          pathologyOpsApi.listPartners(),
          pathologyOpsApi.listOutsourceOrders(),
        ]);
        setPartners(p);
        setOutsourceOrders(o);
      } else if (tab === 'whatsapp') {
        const [logs, rpts] = await Promise.all([
          pathologyOpsApi.listWhatsappDispatches(),
          reportsApi.list({ size: 100 }).catch(() => ({ content: releasedReports })),
        ]);
        setWaLogs(logs);
        setReleasedReports(rpts.content);
      } else if (tab === 'histopathology' || tab === 'ihc' || tab === 'molecular') {
        const category = tab === 'ihc' ? 'IHC' : tab === 'molecular' ? 'MOLECULAR' : 'HISTOPATHOLOGY';
        const [reports, sigs] = await Promise.all([
          pathologyOpsApi.listHistopathReports(category),
          settingsApi.getReportSignatories().catch(() => [] as ReportSignatory[]),
        ]);
        setHistoReports(reports);
        setSignatories(sigs);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load pathology module data');
    }
  }, [tab, toast]);

  useEffect(() => {
    void loadTab();
  }, [loadTab]);

  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setHpImages((prev) => [...prev, { caption: file.name.replace(/\.[^.]+$/, ''), dataUri: reader.result as string }]);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSendWhatsapp = async () => {
    if (!waPhone.trim() || !waPatient.trim() || !waRef.trim()) {
      toast.error('Phone, patient name, and report reference are required');
      return;
    }
    const cleanPhone = waPhone.replace(/[^\d]/g, '');
    const fullPhone = cleanPhone.startsWith('977') ? cleanPhone : `977${cleanPhone}`;
    const messageBody = `Namaste ${waPatient.trim()}, your pathology report (${waRef.trim()}) is ready. View & verify securely: ${waUrl.trim()}`;
    try {
      await pathologyOpsApi.logWhatsappDispatch({
        recipientPhone: `+${fullPhone}`,
        patientName: waPatient.trim(),
        reportRef: waRef.trim(),
        portalUrl: waUrl.trim(),
        messageBody,
        channel: 'WHATSAPP_LINK',
      });
      window.open(`https://wa.me/${fullPhone}?text=${encodeURIComponent(messageBody)}`, '_blank', 'noopener');
      toast.success('WhatsApp report dispatch logged & opened');
      setWaPhone('');
      setWaPatient('');
      setWaRef('');
      void loadTab();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to log WhatsApp dispatch');
    }
  };

  const parsedPrintImages: HistopathImage[] = useMemo(() => {
    if (!printHisto?.imagesJson) return [];
    try {
      return JSON.parse(printHisto.imagesJson) as HistopathImage[];
    } catch {
      return [];
    }
  }, [printHisto]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pathology Commercial Suite"
        description="LIS Analyzer Interfacing, Home Sample Collection, Outsourcing & B2B Centers, WhatsApp Reports, Histopathology, IHC & Molecular Pathology"
      />

      {/* Tabs */}
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-b border-border pb-2.5">
        {(
          [
            { key: 'analyzers', label: 'LIS Analyzers', icon: Cpu },
            { key: 'home-collection', label: 'Home Collection', icon: Home },
            { key: 'outsource', label: 'Outsourcing & B2B', icon: Truck },
            { key: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
            { key: 'histopathology', label: 'Histopathology', icon: Microscope },
            { key: 'ihc', label: 'IHC', icon: FlaskConical },
            { key: 'molecular', label: 'Molecular', icon: Dna },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            // Links, not buttons: each of these IS a route, so middle-click, Ctrl-click and
            // "open in new tab" should all work — a lab comparing the analyzer bridge against the
            // B2B desk wants them side by side. aria-current carries the selected state that was
            // previously conveyed by colour alone.
            <Link
              key={item.key}
              to={`/app/pathology/${item.key}`}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted hover:bg-surface-muted hover:text-foreground'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </div>

      {/* TAB 1: ANALYZERS & LIS BRIDGE */}
      {tab === 'analyzers' && (
        <LisAnalyzerPanel
          analyzers={analyzers}
          messages={messages}
          samples={samples}
          parameterOptions={parameterOptions}
          onRefresh={loadTab}
        />
      )}

      {/* TAB 2: HOME COLLECTION */}
      {tab === 'home-collection' && (
        <Card>
          <CardHeader
            title="Home Sample Collection Bookings"
            description="Schedule doorstep phlebotomy visits and track collection status"
            action={
              <Button size="sm" onClick={() => setShowHomeModal(true)}>
                <Plus className="h-3.5 w-3.5" /> New Home Booking
              </Button>
            }
          />
          <CardBody className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-muted/50 text-xs uppercase text-muted">
                <tr>
                  <th className="px-3 py-2 text-left">Booking #</th>
                  <th className="px-3 py-2 text-left">Patient & Address</th>
                  <th className="px-3 py-2 text-left">Slot & Tests</th>
                  <th className="px-3 py-2 text-left">Phlebotomist</th>
                  <th className="px-3 py-2 text-right">Visit Fee</th>
                  <th className="px-3 py-2 text-center">Status</th>
                  <th className="px-3 py-2 text-right">Next Step</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {homeBookings.map((h) => (
                  <tr key={h.id}>
                    <td className="px-3 py-2 font-mono text-xs font-semibold">{h.bookingNumber}</td>
                    <td className="px-3 py-2">
                      <div className="font-medium">{h.patientName} ({h.patientPhone})</div>
                      <div className="text-xs text-muted">{h.address}</div>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      <div className="font-medium">{h.scheduledDate} · {h.timeSlot}</div>
                      <div className="text-muted truncate max-w-xs">{h.requestedTests}</div>
                    </td>
                    <td className="px-3 py-2 text-xs">{h.phlebotomistName || 'Unassigned'}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatMoney(h.visitFee)}</td>
                    <td className="px-3 py-2 text-center">
                      <Badge
                        tone={
                          h.status === 'RECEIVED_AT_LAB'
                            ? 'success'
                            : h.status === 'COLLECTED'
                              ? 'info'
                              : h.status === 'CANCELLED'
                                ? 'danger'
                                : 'warning'
                        }
                      >
                        {h.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-right">
                      {h.status === 'BOOKED' || h.status === 'ASSIGNED' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={async () => {
                            try {
                              await pathologyOpsApi.updateHomeCollectionStatus(h.id, 'COLLECTED');
                              void loadTab();
                            } catch (err) {
                              toast.error(err instanceof ApiError ? err.message : 'Unable to update status');
                            }
                          }}
                        >
                          Mark Collected
                        </Button>
                      ) : h.status === 'COLLECTED' ? (
                        <Button
                          size="sm"
                          onClick={async () => {
                            try {
                              await pathologyOpsApi.updateHomeCollectionStatus(h.id, 'RECEIVED_AT_LAB');
                              void loadTab();
                            } catch (err) {
                              toast.error(err instanceof ApiError ? err.message : 'Unable to update status');
                            }
                          }}
                        >
                          Receive at Lab
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
      )}

      {/* TAB 3: OUTSOURCING & B2B CLIENT PORTAL EXCHANGE */}
      {tab === 'outsource' && (
        <B2bExchangePanel
          partners={partners}
          orders={outsourceOrders}
          patients={patients}
          samples={samples}
          catalogTests={catalogTests}
          releasedReports={releasedReports}
          onRefresh={loadTab}
        />
      )}

      {/* TAB 4: WHATSAPP REPORT DELIVERY */}
      {tab === 'whatsapp' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader title="Send Report via WhatsApp" description="Pick a released report or patient to auto-fill phone & secure link" />
            <CardBody className="space-y-3">
              <Combobox
                label="Quick-Fill from Released Report"
                value={waSelectedReportId}
                onChange={(v) => void handlePickWhatsappReport(v)}
                placeholder="Search report # or patient…"
                options={reportOptions}
              />
              <Combobox
                label="Or Pick Registered Patient"
                value={waSelectedPatientId}
                onChange={handlePickWhatsappPatient}
                placeholder="Search patient by name, MRN, or phone…"
                options={patientOptions}
              />
              <Input label="Patient WhatsApp Phone *" placeholder="98XXXXXXXX" value={waPhone} onChange={(e) => setWaPhone(e.target.value)} />
              <Input label="Patient Name *" value={waPatient} onChange={(e) => setWaPatient(e.target.value)} />
              <Input label="Report / Order Ref *" placeholder="e.g. RPT000001" value={waRef} onChange={(e) => setWaRef(e.target.value)} />
              <Input label="Secure Report / QR Portal Link" value={waUrl} onChange={(e) => setWaUrl(e.target.value)} />
              <Button className="w-full" onClick={handleSendWhatsapp}>
                <Send className="h-4 w-4" /> Send &amp; Open WhatsApp
              </Button>
            </CardBody>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader title="WhatsApp Dispatch Log" description="Recent reports delivered to patients via WhatsApp" />
            <CardBody className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-surface-muted/50 uppercase text-muted">
                  <tr>
                    <th className="px-3 py-2 text-left">Patient</th>
                    <th className="px-3 py-2 text-left">Phone</th>
                    <th className="px-3 py-2 text-left">Report Ref</th>
                    <th className="px-3 py-2 text-center">Status</th>
                    <th className="px-3 py-2 text-right">Sent By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {waLogs.map((w) => (
                    <tr key={w.id}>
                      <td className="px-3 py-2 font-medium">{w.patientName}</td>
                      <td className="px-3 py-2 font-mono">{w.recipientPhone}</td>
                      <td className="px-3 py-2 font-mono text-primary">{w.reportRef}</td>
                      <td className="px-3 py-2 text-center"><Badge tone="success">{w.status}</Badge></td>
                      <td className="px-3 py-2 text-right text-muted">{w.sentBy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardBody>
          </Card>
        </div>
      )}

      {/* TAB 5: HISTOPATHOLOGY & CYTOLOGY */}
      {tab === 'histopathology' && (
        <Card>
          <CardHeader
            title="Histopathology & Cytology Reports"
            description="Structured Gross, Microscopy, Special Stains, Impression & embedded microscopy images"
            action={
              <Button size="sm" onClick={openNewHistoModal}>
                <Plus className="h-3.5 w-3.5" /> New Histopath Case
              </Button>
            }
          />
          <CardBody className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-muted/50 text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-2 text-left">Case #</th>
                  <th className="px-4 py-2 text-left">Patient</th>
                  <th className="px-4 py-2 text-left">Biopsy Site / Procedure</th>
                  <th className="px-4 py-2 text-left">Diagnosis / Impression</th>
                  <th className="px-4 py-2 text-center">Status</th>
                  <th className="px-4 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {histoReports.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2">
                      <div className="font-mono text-xs font-semibold text-primary">{r.caseNumber}</div>
                      {r.receiptDate && (
                        <div className="text-[11px] text-muted">{adToBs(r.receiptDate)?.formatted ?? r.receiptDate}</div>
                      )}
                    </td>
                    <td className="px-4 py-2">
                      <div className="font-medium">{r.patientName}</div>
                      <div className="text-xs text-muted">
                        {r.patientAgeSex || '—'}{r.referringPhysician ? ` · Ref: ${r.referringPhysician}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-2 text-xs">
                      <div className="font-medium text-foreground">{r.specimenType}</div>
                      {r.procedurePerformed && <div className="text-muted">{r.procedurePerformed}</div>}
                    </td>
                    <td className="px-4 py-2 text-xs max-w-xs truncate">{r.impression}</td>
                    <td className="px-4 py-2 text-center">
                      <Badge tone={r.status === 'FINALIZED' ? 'success' : 'warning'}>{r.status}</Badge>
                    </td>
                    <td className="px-4 py-2 text-right space-x-1 whitespace-nowrap">
                      <Button size="sm" variant="secondary" onClick={() => setPrintHisto(r)}>
                        <ExternalLink className="h-3.5 w-3.5" /> View / Print
                      </Button>
                      {r.status !== 'FINALIZED' ? (
                        <>
                          <Button size="sm" variant="ghost" onClick={() => openEditHistoModal(r)}>
                            <Pencil className="h-3.5 w-3.5" /> Edit
                          </Button>
                          <Button size="sm" onClick={() => setFinalizeHistoTarget(r)}>
                            Finalize
                          </Button>
                        </>
                      ) : (
                        <Button size="sm" variant="ghost" onClick={() => openEditHistoModal(r)}>
                          <Pencil className="h-3.5 w-3.5" /> Amend
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
      )}

      {/* TAB 6: IMMUNOHISTOCHEMISTRY (IHC) */}
      {tab === 'ihc' && (
        <SpecialtyPathologyPanel
          mode="IHC"
          reports={histoReports}
          patients={patients}
          doctors={doctors}
          samples={samples}
          signatories={signatories}
          patientOptions={patientOptions}
          doctorOptions={doctorOptions}
          sampleOptions={sampleOptions}
          signatoryOptions={signatoryOptions}
          onRefresh={loadTab}
        />
      )}

      {/* TAB 7: MOLECULAR PATHOLOGY */}
      {tab === 'molecular' && (
        <SpecialtyPathologyPanel
          mode="MOLECULAR"
          reports={histoReports}
          patients={patients}
          doctors={doctors}
          samples={samples}
          signatories={signatories}
          patientOptions={patientOptions}
          doctorOptions={doctorOptions}
          sampleOptions={sampleOptions}
          signatoryOptions={signatoryOptions}
          onRefresh={loadTab}
        />
      )}

      {/* MODALS */}
      <Modal
        open={showHomeModal}
        confirmClose={homeFormDirty}
        onClose={() => setShowHomeModal(false)}
        title="Book Home Sample Collection"
        footer={
          <>
            <ModalCancelButton />
            <Button
              onClick={async () => {
                try {
                  await pathologyOpsApi.createHomeCollection({
                    patientName: hcPatient,
                    patientPhone: hcPhone,
                    address: hcAddress,
                    scheduledDate: hcDate,
                    timeSlot: hcSlot,
                    requestedTests: hcTests,
                    phlebotomistName: hcPhleb || undefined,
                    visitFee: Number(hcFee) || 0,
                  });
                  toast.success('Home collection booked');
                  setShowHomeModal(false);
                  void loadTab();
                } catch (err) {
                  toast.error(err instanceof ApiError ? err.message : 'Unable to book home collection');
                }
              }}
            >
              Confirm Booking
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="rounded-lg border border-border bg-surface-muted/30 p-3">
            <Combobox
              label="Select Already Registered Patient (or leave blank for walk-in)"
              value={hcSelectedPatientId}
              onChange={(val) => void handlePickHomePatient(val)}
              placeholder="Search patient by name, MRN, or phone…"
              options={patientOptions}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Patient Name *" value={hcPatient} onChange={(e) => setHcPatient(e.target.value)} />
            <Input label="Phone *" value={hcPhone} onChange={(e) => setHcPhone(e.target.value)} />
          </div>
          <Input label="Full Address *" value={hcAddress} onChange={(e) => setHcAddress(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Date *" type="date" value={hcDate} onChange={(e) => setHcDate(e.target.value)} />
            <Select
              label="Time Slot"
              value={hcSlot}
              onChange={(e) => setHcSlot(e.target.value)}
              options={[
                { value: '06:30 - 08:00 AM', label: '06:30 - 08:00 AM (Fasting)' },
                { value: '08:00 - 10:00 AM', label: '08:00 - 10:00 AM' },
                { value: '10:00 - 12:00 PM', label: '10:00 - 12:00 PM' },
                { value: '02:00 - 05:00 PM', label: '02:00 - 05:00 PM' },
              ]}
            />
          </div>
          <div className="space-y-2">
            <Combobox
              label="Add Test from Lab Catalog"
              value={hcAddTestId}
              onChange={(val) => {
                setHcAddTestId('');
                const tst = catalogTests.find((x) => String(x.id) === val);
                if (tst) {
                  setHcTests((prev) => {
                    const existing = prev.trim();
                    if (!existing) return tst.name;
                    if (existing.toLowerCase().includes(tst.name.toLowerCase())) return existing;
                    return `${existing}, ${tst.name}`;
                  });
                }
              }}
              placeholder="Search & click a test to append…"
              options={testOptions}
            />
            <Input label="Requested Tests *" placeholder="e.g. CBC, Fasting Blood Sugar, Lipid Profile" value={hcTests} onChange={(e) => setHcTests(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Assigned Phlebotomist" value={hcPhleb} onChange={(e) => setHcPhleb(e.target.value)} />
            <Input label="Visit Fee (NPR)" type="number" value={hcFee} onChange={(e) => setHcFee(e.target.value)} />
          </div>
        </div>
      </Modal>

      <Modal
        open={showHistoModal}
        confirmClose={histoFormDirty}
        onClose={() => setShowHistoModal(false)}
        title={editingHistoId ? 'Edit Histopathology / Cytology Report' : 'New Histopathology / Cytology Report'}
        size="lg"
        footer={
          <>
            <ModalCancelButton />
            <Button
              onClick={async () => {
                if (editingHistoId && histoFinalized) {
                  setShowHistoAmendConfirm(true);
                  return;
                }
                try {
                  await saveHisto();
                } catch {
                  // already surfaced via toast inside saveHisto
                }
              }}
            >
              {editingHistoId ? 'Save Changes' : 'Save Draft Report'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-lg border border-border bg-surface-muted/30 p-3">
            <Combobox
              label="Pick Registered Patient"
              value={hpSelectedPatientId}
              onChange={handlePickHistoPatient}
              placeholder="Search patient by name / MRN…"
              options={patientOptions}
            />
            <Combobox
              label="Pick Referring Physician"
              value={hpSelectedDoctorId}
              onChange={(val) => {
                setHpSelectedDoctorId(val);
                const doc = doctors.find((d) => String(d.id) === val);
                if (doc) setHpRefDoc(doc.fullName);
              }}
              placeholder="Search registered doctor…"
              options={doctorOptions}
            />
            <Combobox
              label="Link Lab Sample Accession"
              value={hpSelectedSampleId}
              onChange={(val) => {
                setHpSelectedSampleId(val);
                const s = samples.find((x) => String(x.id) === val);
                if (s) {
                  setHpAcc(s.accessionNumber);
                  if (!hpPatient) {
                    setHpPatient(s.patientName);
                    setHpAgeSex(formatAgeSex(s.patientAgeYears, s.patientGender));
                  }
                }
              }}
              placeholder="Search accession #…"
              options={sampleOptions}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input label="Patient Name *" value={hpPatient} onChange={(e) => setHpPatient(e.target.value)} />
            <Input label="Age / Sex" placeholder="32Y / F" value={hpAgeSex} onChange={(e) => setHpAgeSex(e.target.value)} />
            <Input label="Referring Physician" placeholder="Dr. R. Sharma" value={hpRefDoc} onChange={(e) => setHpRefDoc(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input label="Accession / In-Out Pt No." value={hpAcc} onChange={(e) => setHpAcc(e.target.value)} />
            <Input label="Date of Receipt (AD)" type="date" value={hpReceiptDate} onChange={(e) => setHpReceiptDate(e.target.value)} />
            <Input label="Date of Dispatch (AD)" type="date" value={hpDispatchDate} onChange={(e) => setHpDispatchDate(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input label="Biopsy Site / Specimen *" placeholder="e.g. Breast / Right Thyroid" value={hpSpecimen} onChange={(e) => setHpSpecimen(e.target.value)} />
            <Input label="Procedure Performed" placeholder="e.g. Excisional Biopsy / FNA" value={hpProcedure} onChange={(e) => setHpProcedure(e.target.value)} />
            <Input label="Special Stains / IHC" value={hpStains} onChange={(e) => setHpStains(e.target.value)} />
          </div>
          <Textarea label="Clinical Features / History" rows={2} value={hpHistory} onChange={(e) => setHpHistory(e.target.value)} />
          <Textarea label="Final Diagnosis / Impression * (displayed prominently at top)" rows={2} value={hpImpression} onChange={(e) => setHpImpression(e.target.value)} />
          <Textarea label="Gross Description" rows={2} value={hpGross} onChange={(e) => setHpGross(e.target.value)} />
          <Textarea label="Microscopic Description" rows={3} value={hpMicro} onChange={(e) => setHpMicro(e.target.value)} />
          <Input label="Comment / Clinical Correlation" placeholder="Please correlate clinicoradiologically." value={hpComment} onChange={(e) => setHpComment(e.target.value)} />
          {signatories.length > 0 && (
            <Combobox
              label="Quick-Fill Reporting Pathologist from Lab Signatories"
              value={hpSelectedSigId}
              onChange={(val) => {
                setHpSelectedSigId(val);
                const sig = signatories.find((s) => String(s.id) === val);
                if (sig) {
                  setHpPathologist(sig.signatoryName || sig.title);
                  setHpQualification(sig.qualification || '');
                  setHpCouncilNo(sig.councilRegNo || '');
                }
              }}
              placeholder="Select configured pathologist / signatory…"
              options={signatoryOptions}
            />
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input label="Reporting Pathologist" placeholder="Dr. Sunita Karki" value={hpPathologist} onChange={(e) => setHpPathologist(e.target.value)} />
            <Input label="Qualification" placeholder="MBBS, MD (Pathology)" value={hpQualification} onChange={(e) => setHpQualification(e.target.value)} />
            <Input label="Council Reg. No." placeholder="NMC Reg. No. 14820" value={hpCouncilNo} onChange={(e) => setHpCouncilNo(e.target.value)} />
          </div>

          <div className="space-y-2">
            <label className="inline-flex items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-xs font-medium text-foreground cursor-pointer hover:bg-surface-muted/40">
              <ImagePlus className="h-4 w-4 text-primary" />
              Attach Microscopy / Smear Image ({hpImages.length} attached)
              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            </label>
            {hpImages.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {hpImages.map((img, i) => (
                  <div key={i} className="rounded border border-border p-1.5 text-center">
                    <img src={img.dataUri} alt={img.caption} className="h-20 w-full object-cover rounded" />
                    <div className="mt-1 truncate text-[10px] text-muted">{img.caption}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={showHistoAmendConfirm}
        onClose={() => setShowHistoAmendConfirm(false)}
        onConfirm={(reason) => saveHisto(reason)}
        title="Amend a finalized report?"
        message="This report has already been finalized and may have been dispatched to the patient. Document why it's being changed — the previous content and this reason are recorded against the case."
        confirmLabel="Save amendment"
        tone="danger"
        reason="required"
      />

      <ConfirmDialog
        open={Boolean(finalizeHistoTarget)}
        onClose={() => setFinalizeHistoTarget(null)}
        onConfirm={async () => {
          if (!finalizeHistoTarget) return;
          try {
            await pathologyOpsApi.finalizeHistopathReport(finalizeHistoTarget.id);
            toast.success('Histopathology report finalized');
            void loadTab();
          } catch (err) {
            toast.error(err instanceof ApiError ? err.message : 'Unable to finalize report');
            throw err;
          }
        }}
        title="Finalize this report?"
        message={`This locks case ${finalizeHistoTarget?.caseNumber ?? ''} as the released diagnosis. Further changes afterwards will require a documented amendment.`}
        confirmLabel="Finalize"
        tone="danger"
        reason="none"
      />

      <Modal
        open={Boolean(printHisto)}
        onClose={() => setPrintHisto(null)}
        title={printHisto ? `Histopathology Report — ${printHisto.caseNumber}` : 'Report'}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPrintHisto(null)}>Close</Button>
            <Button onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print Report
            </Button>
          </>
        }
      >
        {printHisto && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-lg border border-border bg-surface-muted/30 p-3 text-xs">
              <div><strong>Patient:</strong> {printHisto.patientName} ({printHisto.patientAgeSex || '—'})</div>
              <div><strong>Case #:</strong> {printHisto.caseNumber}{printHisto.accessionNumber ? ` · Ref: ${printHisto.accessionNumber}` : ''}</div>
              <div><strong>Referring Physician:</strong> {printHisto.referringPhysician || '—'}</div>
              <div><strong>Date of Receipt:</strong> {formatDualDate(printHisto.receiptDate)}</div>
              <div><strong>Biopsy Site:</strong> {printHisto.specimenType}</div>
              <div><strong>Date of Dispatch:</strong> {formatDualDate(printHisto.dispatchDate)}</div>
              {printHisto.procedurePerformed && (
                <div><strong>Procedure:</strong> {printHisto.procedurePerformed}</div>
              )}
              <div><strong>Stains / IHC:</strong> {printHisto.specialStains || 'H&E'}</div>
              {printHisto.clinicalHistory && (
                <div className="col-span-2"><strong>Clinical Features:</strong> {printHisto.clinicalHistory}</div>
              )}
            </div>

            <div className="rounded-lg border-2 border-primary/40 bg-primary/5 p-3">
              <div className="text-xs font-bold uppercase tracking-wide text-primary">Diagnosis / Final Impression</div>
              <p className="mt-1 font-semibold whitespace-pre-wrap">{printHisto.impression}</p>
            </div>

            {printHisto.grossExamination && (
              <div>
                <div className="text-xs font-bold uppercase text-muted">Gross Description</div>
                <p className="mt-0.5 whitespace-pre-wrap">{printHisto.grossExamination}</p>
              </div>
            )}
            {printHisto.microscopy && (
              <div>
                <div className="text-xs font-bold uppercase text-muted">Microscopic Description</div>
                <p className="mt-0.5 whitespace-pre-wrap">{printHisto.microscopy}</p>
              </div>
            )}
            {printHisto.clinicalComment && (
              <div className="rounded border border-border bg-surface-muted/20 px-3 py-2 text-xs">
                <span className="font-semibold uppercase text-muted">Comment: </span>
                <span className="italic">{printHisto.clinicalComment}</span>
              </div>
            )}
            {parsedPrintImages.length > 0 && (
              <div className="grid grid-cols-2 gap-3 pt-2">
                {parsedPrintImages.map((img, i) => (
                  <figure key={i} className="rounded-lg border border-border p-2">
                    <img src={img.dataUri} alt={img.caption} className="max-h-48 w-full object-contain rounded" />
                    <figcaption className="mt-1 text-center text-xs text-muted">{img.caption}</figcaption>
                  </figure>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      {printHisto && (() => {
        const matchedSig = signatories.find(
          (s) =>
            (printHisto.pathologistName &&
              s.signatoryName &&
              s.signatoryName.toLowerCase().includes(printHisto.pathologistName.toLowerCase())) ||
            /patholog/i.test(s.title),
        );
        return (
          <PrintPortal>
            <div id="report-print" className="mx-auto max-w-3xl bg-white text-[12px] text-black">
              {!isPreprinted && <div className="h-1.5 bg-[hsl(var(--brand-600))]" aria-hidden />}
              <div className="p-4 space-y-2.5">
                <PrintLetterhead
                  variant="full"
                  preprinted={isPreprinted}
                  documentTitle="HISTOPATHOLOGY & CYTOLOGY REPORT"
                  documentSubtitle={`Case #: ${printHisto.caseNumber}${printHisto.accessionNumber ? ` · Ref: ${printHisto.accessionNumber}` : ''}`}
                />

                {/* Compact Patient & Clinical Metadata + Top Barcode */}
                <section className="flex items-center justify-between gap-3 rounded-md border border-gray-300 bg-gray-50/80 px-3 py-2 text-xs">
                  <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-1">
                    <div className="flex items-baseline gap-1.5">
                      <span className="w-24 shrink-0 font-semibold text-gray-700">Patient Name</span>
                      <span className="font-semibold truncate">{printHisto.patientName}</span>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="w-24 shrink-0 font-semibold text-gray-700">Histopathology #</span>
                      <span className="font-mono font-semibold">{printHisto.caseNumber}</span>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="w-24 shrink-0 font-semibold text-gray-700">Age / Sex</span>
                      <span>{printHisto.patientAgeSex || '—'}</span>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="w-24 shrink-0 font-semibold text-gray-700">Receipt Date</span>
                      <span className="whitespace-nowrap">{formatDualDate(printHisto.receiptDate)}</span>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="w-24 shrink-0 font-semibold text-gray-700">Referring Dr.</span>
                      <span className="truncate">{printHisto.referringPhysician || '—'}</span>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="w-24 shrink-0 font-semibold text-gray-700">Dispatch Date</span>
                      <span className="whitespace-nowrap">{formatDualDate(printHisto.dispatchDate)}</span>
                    </div>
                  </div>
                  <div className="shrink-0 border-l border-gray-300 pl-3 flex flex-col items-center justify-center">
                    <Code128Barcode
                      value={printHisto.accessionNumber || printHisto.caseNumber}
                      label={`Case: ${printHisto.caseNumber}`}
                      height={26}
                    />
                  </div>
                </section>

                {/* Specimen & Procedure Strip */}
                <section className="grid grid-cols-3 gap-3 border-y border-[hsl(var(--brand-700))] bg-gray-50/50 px-2 py-1.5 text-[11px]">
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-500">Biopsy Site / Specimen</span>
                    <span className="font-semibold text-gray-900">{printHisto.specimenType}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-500">Procedure Performed</span>
                    <span className="font-semibold text-gray-900">{printHisto.procedurePerformed || '—'}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-500">Stains / IHC</span>
                    <span className="font-semibold text-gray-900">{printHisto.specialStains || 'H&E'}</span>
                  </div>
                </section>

                {/* Diagnosis-First Prominent Callout */}
                <section className="break-inside-avoid rounded border border-[hsl(var(--brand-700))] border-l-4 bg-[hsl(var(--brand-50))]/60 px-3 py-2">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-[hsl(var(--brand-900))]">
                    Diagnosis / Final Impression
                  </div>
                  <p className="mt-1 text-[12.5px] font-bold leading-snug whitespace-pre-wrap text-gray-950">
                    {printHisto.impression}
                  </p>
                </section>

                {/* Narrative Sections: Clinical Features just above Gross Description */}
                {printHisto.clinicalHistory && (
                  <section className="break-inside-avoid grid grid-cols-[120px_1fr] gap-3 border-b border-gray-100 pb-1.5 text-[11.5px]">
                    <div className="text-[10.5px] font-bold uppercase tracking-wide text-gray-700">Clinical Features</div>
                    <p className="whitespace-pre-wrap leading-snug text-gray-900">{printHisto.clinicalHistory}</p>
                  </section>
                )}

                {printHisto.grossExamination && (
                  <section className="break-inside-avoid grid grid-cols-[120px_1fr] gap-3 border-b border-gray-100 pb-1.5 text-[11.5px]">
                    <div className="text-[10.5px] font-bold uppercase tracking-wide text-gray-700">Gross Description</div>
                    <p className="whitespace-pre-wrap leading-snug text-gray-900">{printHisto.grossExamination}</p>
                  </section>
                )}

                {printHisto.microscopy && (
                  <section className="break-inside-avoid grid grid-cols-[120px_1fr] gap-3 border-b border-gray-100 pb-1.5 text-[11.5px]">
                    <div className="text-[10.5px] font-bold uppercase tracking-wide text-gray-700">Microscopic Description</div>
                    <p className="whitespace-pre-wrap leading-snug text-gray-900">{printHisto.microscopy}</p>
                  </section>
                )}

                {printHisto.clinicalComment && (
                  <section className="break-inside-avoid grid grid-cols-[120px_1fr] gap-3 text-[11.5px]">
                    <div className="text-[10.5px] font-bold uppercase tracking-wide text-gray-700">Comment</div>
                    <p className="italic text-gray-800 whitespace-pre-wrap">{printHisto.clinicalComment}</p>
                  </section>
                )}

                {parsedPrintImages.length > 0 && (
                  <section className="break-inside-avoid pt-2">
                    <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-gray-600">
                      Photomicrographs / Gross Reference
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      {parsedPrintImages.map((img, i) => (
                        <figure key={i} className="rounded border border-gray-300 p-2">
                          <img src={img.dataUri} alt={img.caption} className="max-h-52 w-full object-contain" />
                          <figcaption className="mt-1 text-center text-[11px] text-gray-600">{img.caption}</figcaption>
                        </figure>
                      ))}
                    </div>
                  </section>
                )}

                {/* Pathologist Signature + QR Block */}
                <footer className="break-inside-avoid pt-3 space-y-2.5">
                  <div className="flex items-end justify-between gap-4">
                    {printHisto.verificationToken && (
                      <CompactQrCode
                        value={`${typeof window !== 'undefined' ? window.location.origin : 'https://limssoftwarenepal.com'}/verify-case/${encodeURIComponent(printHisto.verificationToken)}`}
                        caption="Scan to Verify"
                        size={52}
                      />
                    )}
                    <div className="min-w-[210px] text-center text-xs">
                      <div className="flex h-8 items-end justify-center border-b border-gray-500 pb-0.5">
                        {matchedSig?.signatureDataUri && (
                          <img
                            src={matchedSig.signatureDataUri}
                            alt="Pathologist Signature"
                            className="max-h-9 max-w-full object-contain"
                          />
                        )}
                      </div>
                      <div className="mt-1 font-bold text-gray-900">
                        {signatoryName(printHisto.pathologistName || matchedSig?.signatoryName, matchedSig?.title)
                          ?? 'Consultant Pathologist'}
                      </div>
                      {(printHisto.pathologistQualification || matchedSig?.qualification) && (
                        <div className="text-[11px] text-gray-700">
                          {printHisto.pathologistQualification || matchedSig?.qualification}
                        </div>
                      )}
                      {(printHisto.pathologistCouncilNo || matchedSig?.councilRegNo) && (
                        <div className="text-[10.5px] font-mono text-gray-600">
                          {councilRegistration(printHisto.pathologistCouncilNo || matchedSig?.councilRegNo)}
                        </div>
                      )}
                      <div className="text-[10.5px] uppercase tracking-wide text-gray-500">
                        {signatoryRole(matchedSig?.title, 'Consultant Pathologist')}
                      </div>
                    </div>
                  </div>

                  {/* Clinical Disclaimer Box */}
                  <div className="rounded border border-gray-300 bg-gray-50 px-3 py-2 text-[10px] leading-snug text-gray-600">
                    <strong className="text-gray-800">Clinical Note:</strong> The diagnostic impression is based solely on
                    the tissue/specimen submitted and may not represent the entire lesion depending on sampling. This
                    histopathology report should not be interpreted in isolation; correlation with clinical, radiological,
                    and other laboratory findings is strongly recommended prior to therapeutic intervention. Intended solely
                    for clinical care and patient welfare; not valid for medico-legal proceedings unless specifically certified.
                  </div>
                </footer>
              </div>
            </div>
          </PrintPortal>
        );
      })()}
    </div>
  );
}
