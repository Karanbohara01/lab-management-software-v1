import { useMemo, useState, type ChangeEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  KeyRound,
  RefreshCw,
  Send,
  Truck,
  Upload,
  XCircle,
} from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { Textarea } from '@/components/ui/Textarea';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import type { PatientListItem } from '@/features/patients/types';
import type { SampleListItem } from '@/features/samples/types';
import type { TestListItem } from '@/features/catalog/types';
import type { ReportListItem } from '@/features/reports/types';
import { pathologyOpsApi } from './api';
import type { LabB2bPartner, LabOutsourceOrder } from './types';

function statusTone(status: string): 'success' | 'info' | 'warning' | 'danger' | 'neutral' {
  switch (status) {
    case 'REPORTED':
      return 'success';
    case 'RECEIVED_AT_LAB':
    case 'RECEIVED':
    case 'PROCESSING':
      return 'info';
    case 'DISPATCHED':
    case 'SUBMITTED':
    case 'PENDING':
      return 'warning';
    case 'REJECTED':
    case 'CANCELLED':
      return 'danger';
    default:
      return 'neutral';
  }
}

export interface B2bExchangePanelProps {
  partners: LabB2bPartner[];
  orders: LabOutsourceOrder[];
  patients: PatientListItem[];
  samples: SampleListItem[];
  catalogTests: TestListItem[];
  releasedReports: ReportListItem[];
  onRefresh: () => Promise<void>;
}

export function B2bExchangePanel({
  partners,
  orders,
  patients,
  samples,
  catalogTests,
  releasedReports,
  onRefresh,
}: B2bExchangePanelProps) {
  const toast = useToast();

  const [dirFilter, setDirFilter] = useState<'ALL' | 'INBOUND' | 'OUTBOUND'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Add Partner Modal
  const [showPartnerModal, setShowPartnerModal] = useState(false);
  const [pType, setPType] = useState('CLIENT_HOSPITAL');
  const [pCode, setPCode] = useState('');
  const [pName, setPName] = useState('');
  const [pContact, setPContact] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [pCity, setPCity] = useState('Kathmandu');
  const [pDiscount, setPDiscount] = useState('15');
  const [pCredit, setPCredit] = useState('100000');

  // Create Sample Transfer Modal (OUTBOUND or INBOUND)
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [tDirection, setTDirection] = useState<'OUTBOUND' | 'INBOUND'>('OUTBOUND');
  const [tSelectedSampleId, setTSelectedSampleId] = useState('');
  const [tSelectedPatientId, setTSelectedPatientId] = useState('');
  const [tSelectedTestId, setTSelectedTestId] = useState('');
  const [tBarcode, setTBarcode] = useState('');
  const [tPatient, setTPatient] = useState('');
  const [tAgeSex, setTAgeSex] = useState('');
  const [tPhone, setTPhone] = useState('');
  const [tTest, setTTest] = useState('');
  const [tSpecimen, setTSpecimen] = useState('BLOOD_SERUM');
  const [tPriority, setTPriority] = useState('ROUTINE');
  const [tPartnerId, setTPartnerId] = useState('');
  const [tCost, setTCost] = useState('1500');
  const [tPrice, setTPrice] = useState('2500');
  const [tCourier, setTCourier] = useState('');
  const [tTracking, setTTracking] = useState('');
  const [tNotes, setTNotes] = useState('');

  // Attach / Link Report Modal
  const [reportTarget, setReportTarget] = useState<LabOutsourceOrder | null>(null);
  const [rLinkedReportId, setRLinkedReportId] = useState('');
  const [rRef, setRRef] = useState('');
  const [rUrl, setRUrl] = useState('');
  const [rFileName, setRFileName] = useState('');
  const [rFileDataUri, setRFileDataUri] = useState('');
  const [rSummary, setRSummary] = useState('');
  const [savingReport, setSavingReport] = useState(false);

  // View Report Modal
  const [viewReport, setViewReport] = useState<LabOutsourceOrder | null>(null);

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

  const patientOptions = useMemo(
    () =>
      patients.map((p) => ({
        value: String(p.id),
        label: p.fullName,
        description: `${p.mrn}${p.phone ? ` · ${p.phone}` : ''}`,
        badge: p.mrn,
      })),
    [patients],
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

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      const dir = o.direction === 'INBOUND' ? 'INBOUND' : 'OUTBOUND';
      if (dirFilter !== 'ALL' && dir !== dirFilter) return false;
      if (!q) return true;
      return (
        o.outsourceNumber.toLowerCase().includes(q) ||
        o.sampleBarcode.toLowerCase().includes(q) ||
        o.patientName.toLowerCase().includes(q) ||
        o.testName.toLowerCase().includes(q) ||
        o.referenceLabName.toLowerCase().includes(q)
      );
    });
  }, [orders, dirFilter, searchQuery]);

  const inboundCount = useMemo(() => orders.filter((o) => o.direction === 'INBOUND').length, [orders]);
  const outboundCount = useMemo(() => orders.filter((o) => o.direction !== 'INBOUND').length, [orders]);

  const portalUrlFor = (token: string | null) => {
    if (!token) return '';
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://limssoftwarenepal.com';
    return `${origin}/partner-portal/${token}`;
  };

  const openTransferModal = (direction: 'OUTBOUND' | 'INBOUND') => {
    setTDirection(direction);
    setTSelectedSampleId('');
    setTSelectedPatientId('');
    setTSelectedTestId('');
    setTBarcode('');
    setTPatient('');
    setTAgeSex('');
    setTPhone('');
    setTTest('');
    setTSpecimen('BLOOD_SERUM');
    setTPriority('ROUTINE');
    setTPartnerId('');
    setTCost('1500');
    setTPrice('2500');
    setTCourier('');
    setTTracking('');
    setTNotes('');
    setShowTransferModal(true);
  };

  const handleReportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3_000_000) {
      toast.error('File must be under 3 MB');
      return;
    }
    setRFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => setRFileDataUri(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  };

  const handleAttachReport = async () => {
    if (!reportTarget) return;
    if (!rLinkedReportId && !rFileDataUri && !rUrl.trim() && !rRef.trim() && !rSummary.trim()) {
      toast.error('Link a released lab report, upload a PDF/image, or enter findings');
      return;
    }
    setSavingReport(true);
    try {
      await pathologyOpsApi.updateOutsourceStatus(reportTarget.id, {
        status: 'REPORTED',
        linkedReportId: rLinkedReportId ? Number(rLinkedReportId) : undefined,
        externalReportRef: rRef.trim() || undefined,
        reportUrl: rUrl.trim() || undefined,
        reportFileName: rFileName || undefined,
        reportFileDataUri: rFileDataUri || undefined,
        reportSummary: rSummary.trim() || undefined,
      });
      toast.success('Report attached — client/partner portal updated immediately');
      setReportTarget(null);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to attach report');
    } finally {
      setSavingReport(false);
    }
  };

  const quickStatus = async (o: LabOutsourceOrder, status: string, notes?: string) => {
    try {
      await pathologyOpsApi.updateOutsourceStatus(o.id, { status, notes });
      toast.success(`Updated ${o.outsourceNumber} → ${status}`);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to update status');
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Partners & Client Portal Links */}
      <Card className="xl:col-span-4">
        <CardHeader
          title="B2B Partners & Client Portals"
          description="Share a secure portal link with client hospitals, collection centers & reference labs"
          action={
            <Button size="sm" variant="secondary" onClick={() => setShowPartnerModal(true)}>
              <Building2 className="h-3.5 w-3.5" /> Add Partner
            </Button>
          }
        />
        <CardBody className="space-y-2.5">
          {partners.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted">No B2B partners registered yet.</div>
          ) : (
            partners.map((p) => {
              const pUrl = portalUrlFor(p.portalToken);
              return (
                <div key={p.id} className="rounded-lg border border-border bg-surface-muted/30 p-3 text-xs space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-foreground">{p.name}</div>
                      <div className="text-[11px] text-muted">
                        {p.code} · {p.city || 'Nepal'} · Disc {p.discountPercent}% · Credit {formatMoney(p.creditLimit)}
                      </div>
                    </div>
                    <Badge tone={p.partnerType === 'REFERENCE_LAB' ? 'info' : 'success'}>
                      {p.partnerType.replace(/_/g, ' ')}
                    </Badge>
                  </div>

                  {p.portalToken && p.portalEnabled ? (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          void navigator.clipboard.writeText(pUrl);
                          toast.success(`Copied B2B Portal link for ${p.name}`);
                        }}
                      >
                        <Copy className="h-3 w-3" /> Copy Portal Link
                      </Button>
                      <a
                        href={pUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-primary hover:bg-surface-muted"
                      >
                        <ExternalLink className="h-3 w-3" /> Open Portal
                      </a>
                      <button
                        type="button"
                        title="Rotate portal link token"
                        onClick={async () => {
                          await pathologyOpsApi.rotatePartnerPortalToken(p.id);
                          toast.success('Rotated portal link (previous URL invalidated)');
                          await onRefresh();
                        }}
                        className="ml-auto rounded p-1 text-muted hover:text-foreground"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await pathologyOpsApi.setPartnerPortalEnabled(p.id, true);
                        toast.success('Partner portal enabled');
                        await onRefresh();
                      }}
                    >
                      Enable Client Portal
                    </Button>
                  )}
                </div>
              );
            })
          )}
        </CardBody>
      </Card>

      {/* Bidirectional Sample Exchange Table */}
      <Card className="xl:col-span-8">
        <CardHeader
          title="Bidirectional Hospital & Client Sample Exchange"
          description="Receive incoming samples from client hospitals/clinics and send outgoing referrals to reference labs"
          action={
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" variant="secondary" onClick={() => openTransferModal('INBOUND')}>
                <ArrowDownLeft className="h-3.5 w-3.5" /> Log Incoming Sample
              </Button>
              <Button size="sm" onClick={() => openTransferModal('OUTBOUND')}>
                <ArrowUpRight className="h-3.5 w-3.5" /> Send-Out Sample
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void onRefresh()}>
                <RefreshCw className="h-3.5 w-3.5" />
              </Button>
            </div>
          }
        />

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5 bg-surface-muted/20">
          <div className="flex gap-1.5">
            {(
              [
                { key: 'ALL', label: `All (${orders.length})` },
                { key: 'INBOUND', label: `Incoming from Clients (${inboundCount})` },
                { key: 'OUTBOUND', label: `Outgoing to Ref Labs (${outboundCount})` },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setDirFilter(f.key)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  dirFilter === f.key ? 'bg-primary text-primary-foreground' : 'text-muted hover:bg-surface hover:text-foreground'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="w-56">
            <Input
              placeholder="Search ref, barcode, patient…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <CardBody className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-surface-muted/50 uppercase text-muted">
              <tr>
                <th className="px-3 py-2 text-left">Direction &amp; Ref #</th>
                <th className="px-3 py-2 text-left">Patient &amp; Test</th>
                <th className="px-3 py-2 text-left">Partner Clinic / Lab</th>
                <th className="px-3 py-2 text-right">B2B / Retail</th>
                <th className="px-3 py-2 text-center">Status</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted">
                    No sample transfers match this filter.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((o) => {
                  const isInbound = o.direction === 'INBOUND';
                  return (
                    <tr key={o.id}>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1">
                          <Badge tone={isInbound ? 'success' : 'info'}>
                            {isInbound ? 'IN' : 'OUT'}
                          </Badge>
                          <span className="font-mono font-semibold">{o.outsourceNumber}</span>
                        </div>
                        <div className="font-mono text-[10.5px] text-muted">{o.sampleBarcode}</div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-foreground">
                          {o.patientName} {o.patientAgeSex ? <span className="text-muted">({o.patientAgeSex})</span> : null}
                        </div>
                        <div className="text-muted">
                          {o.testName}
                          {o.priority === 'STAT' && <span className="ml-1 font-bold text-danger">STAT</span>}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium">{o.referenceLabName}</div>
                        {(o.courierName || o.courierTracking) && (
                          <div className="text-[10.5px] text-muted">
                            Courier: {[o.courierName, o.courierTracking].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        <div>{formatMoney(o.sendOutCost)} / {formatMoney(o.patientPrice)}</div>
                        {!isInbound && (
                          <div className="text-emerald-600 font-semibold">Margin: {formatMoney(o.margin)}</div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <Badge tone={statusTone(o.status)}>{o.status}</Badge>
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap space-x-1">
                        {isInbound ? (
                          <>
                            {(o.status === 'SUBMITTED' || o.status === 'DISPATCHED') && (
                              <>
                                <Button size="sm" variant="secondary" onClick={() => void quickStatus(o, 'RECEIVED_AT_LAB')}>
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Receive
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  title="Reject Sample"
                                  onClick={() => {
                                    const reason = window.prompt('Rejection reason (e.g., hemolyzed, leaked, wrong tube):');
                                    if (reason?.trim()) void quickStatus(o, 'REJECTED', reason.trim());
                                  }}
                                >
                                  <XCircle className="h-3.5 w-3.5 text-danger" />
                                </Button>
                              </>
                            )}
                            {(o.status === 'RECEIVED_AT_LAB' || o.status === 'RECEIVED') && (
                              <Button size="sm" variant="secondary" onClick={() => void quickStatus(o, 'PROCESSING')}>
                                Processing
                              </Button>
                            )}
                            {o.status !== 'REPORTED' && o.status !== 'REJECTED' && (
                              <Button
                                size="sm"
                                onClick={() => {
                                  setReportTarget(o);
                                  setRLinkedReportId(o.linkedReportId ? String(o.linkedReportId) : '');
                                  setRRef(o.externalReportRef ?? '');
                                  setRUrl(o.reportUrl ?? '');
                                  setRFileName(o.reportFileName ?? '');
                                  setRFileDataUri(o.reportFileDataUri ?? '');
                                  setRSummary(o.reportSummary ?? '');
                                }}
                              >
                                <Upload className="h-3.5 w-3.5" /> Link Report
                              </Button>
                            )}
                          </>
                        ) : (
                          <>
                            {o.status === 'PENDING' && (
                              <Button size="sm" variant="secondary" onClick={() => void quickStatus(o, 'DISPATCHED')}>
                                <Truck className="h-3.5 w-3.5" /> Dispatch
                              </Button>
                            )}
                            {o.status !== 'REPORTED' && o.status !== 'REJECTED' && o.status !== 'PENDING' && (
                              <Button
                                size="sm"
                                onClick={() => {
                                  setReportTarget(o);
                                  setRLinkedReportId('');
                                  setRRef(o.externalReportRef ?? '');
                                  setRUrl(o.reportUrl ?? '');
                                  setRFileName(o.reportFileName ?? '');
                                  setRFileDataUri(o.reportFileDataUri ?? '');
                                  setRSummary(o.reportSummary ?? '');
                                }}
                              >
                                <Upload className="h-3.5 w-3.5" /> Attach Report
                              </Button>
                            )}
                          </>
                        )}
                        {(o.status === 'REPORTED' || o.reportUrl || o.reportFileDataUri || o.reportSummary) && (
                          <Button size="sm" variant="ghost" onClick={() => setViewReport(o)}>
                            <FileText className="h-3.5 w-3.5 text-primary" /> Report
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </CardBody>
      </Card>

      {/* Modal 1: Add B2B Partner */}
      <Modal
        open={showPartnerModal}
        onClose={() => setShowPartnerModal(false)}
        title="Add B2B Client Hospital / Collection Center / Reference Lab"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowPartnerModal(false)}>Cancel</Button>
            <Button
              onClick={async () => {
                if (!pCode.trim() || !pName.trim()) {
                  toast.error('Partner code and name are required');
                  return;
                }
                await pathologyOpsApi.createPartner({
                  partnerType: pType,
                  code: pCode,
                  name: pName,
                  contactPerson: pContact || undefined,
                  phone: pPhone || undefined,
                  city: pCity || undefined,
                  discountPercent: Number(pDiscount) || 0,
                  creditLimit: Number(pCredit) || 0,
                });
                toast.success('Partner registered with live Client Portal link');
                setShowPartnerModal(false);
                setPCode('');
                setPName('');
                setPContact('');
                await onRefresh();
              }}
            >
              Save Partner &amp; Generate Portal
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Partner Type"
              value={pType}
              onChange={(e) => setPType(e.target.value)}
              options={[
                { value: 'CLIENT_HOSPITAL', label: 'Client Hospital (Sends & Receives)' },
                { value: 'COLLECTION_CENTER', label: 'Collection Center (B2B)' },
                { value: 'REFERENCE_LAB', label: 'Reference Lab (Outsource)' },
                { value: 'CORPORATE', label: 'Corporate / Panel Client' },
              ]}
            />
            <Input label="Code *" placeholder="HOSP-KMC" value={pCode} onChange={(e) => setPCode(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Hospital / Partner Name *" value={pName} onChange={(e) => setPName(e.target.value)} />
            <Input label="Contact Person" value={pContact} onChange={(e) => setPContact(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Phone" value={pPhone} onChange={(e) => setPPhone(e.target.value)} />
            <Input label="City" value={pCity} onChange={(e) => setPCity(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="B2B Discount %" type="number" value={pDiscount} onChange={(e) => setPDiscount(e.target.value)} />
            <Input label="Credit Limit (NPR)" type="number" value={pCredit} onChange={(e) => setPCredit(e.target.value)} />
          </div>
        </div>
      </Modal>

      {/* Modal 2: Create Bidirectional Sample Transfer */}
      <Modal
        open={showTransferModal}
        onClose={() => setShowTransferModal(false)}
        title={tDirection === 'INBOUND' ? 'Log Incoming Sample from Client Clinic / Hospital' : 'Send-Out Sample to Reference Lab'}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowTransferModal(false)}>Cancel</Button>
            <Button
              onClick={async () => {
                if (!tBarcode.trim() || !tPatient.trim() || !tTest.trim() || !tPartnerId) {
                  toast.error('Barcode, patient name, test name, and partner are required');
                  return;
                }
                await pathologyOpsApi.createOutsourceOrder({
                  direction: tDirection,
                  sampleBarcode: tBarcode,
                  patientName: tPatient,
                  patientAgeSex: tAgeSex || undefined,
                  patientPhone: tPhone || undefined,
                  testName: tTest,
                  specimenType: tSpecimen,
                  priority: tPriority,
                  referenceLabId: Number(tPartnerId),
                  sendOutCost: Number(tCost) || 0,
                  patientPrice: Number(tPrice) || 0,
                  courierName: tCourier || undefined,
                  courierTracking: tTracking || undefined,
                  notes: tNotes || undefined,
                });
                toast.success(tDirection === 'INBOUND' ? 'Incoming B2B sample logged' : 'Send-out sample created');
                setShowTransferModal(false);
                await onRefresh();
              }}
            >
              <Send className="h-4 w-4" /> {tDirection === 'INBOUND' ? 'Log Incoming Sample' : 'Create Send-Out'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-lg border border-border bg-surface-muted/30 p-3">
            <Combobox
              label="Quick-Fill from Sample"
              value={tSelectedSampleId}
              onChange={(val) => {
                setTSelectedSampleId(val);
                const s = samples.find((x) => String(x.id) === val);
                if (s) {
                  setTBarcode(s.accessionNumber);
                  setTPatient(s.patientName);
                  setTSpecimen(s.specimenType);
                }
              }}
              placeholder="Search sample…"
              options={sampleOptions}
            />
            <Combobox
              label="Or Pick Registered Patient"
              value={tSelectedPatientId}
              onChange={(val) => {
                setTSelectedPatientId(val);
                const p = patients.find((x) => String(x.id) === val);
                if (p) {
                  setTPatient(p.fullName);
                  if (p.phone) setTPhone(p.phone);
                  if (p.ageYears != null) {
                    setTAgeSex(`${p.ageYears}Y / ${p.gender.startsWith('M') ? 'M' : p.gender.startsWith('F') ? 'F' : p.gender}`);
                  }
                }
              }}
              placeholder="Search patient…"
              options={patientOptions}
            />
            <Combobox
              label="Pick Test from Catalog"
              value={tSelectedTestId}
              onChange={(val) => {
                setTSelectedTestId(val);
                const tst = catalogTests.find((x) => String(x.id) === val);
                if (tst) {
                  setTTest(`${tst.name} (${tst.code})`);
                  setTSpecimen(tst.specimenType);
                  setTPrice(String(tst.price));
                }
              }}
              placeholder="Search test…"
              options={testOptions}
            />
          </div>

          <Combobox
            label={tDirection === 'INBOUND' ? 'Sending Client Hospital / Clinic *' : 'Receiving Reference Lab / Partner *'}
            value={tPartnerId}
            onChange={(val) => {
              setTPartnerId(val);
              const partner = partners.find((p) => String(p.id) === val);
              if (partner && tDirection === 'INBOUND' && Number(tPrice) > 0) {
                const net = Math.round(Number(tPrice) * (1 - partner.discountPercent / 100));
                setTCost(String(net));
              }
            }}
            placeholder="Select B2B partner…"
            options={partners.map((p) => ({
              value: String(p.id),
              label: p.name,
              description: `${p.partnerType.replace(/_/g, ' ')} · ${p.city || 'Nepal'}`,
              badge: p.code,
            }))}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input label="Sample Barcode *" value={tBarcode} onChange={(e) => setTBarcode(e.target.value)} />
            <Input label="Patient Name *" value={tPatient} onChange={(e) => setTPatient(e.target.value)} />
            <Input label="Age / Sex" placeholder="35Y / F" value={tAgeSex} onChange={(e) => setTAgeSex(e.target.value)} />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input label="Test / Panel Name *" value={tTest} onChange={(e) => setTTest(e.target.value)} />
            <Select
              label="Specimen Type"
              value={tSpecimen}
              onChange={(e) => setTSpecimen(e.target.value)}
              options={[
                { value: 'BLOOD_SERUM', label: 'Blood — Serum' },
                { value: 'BLOOD_EDTA', label: 'Blood — EDTA' },
                { value: 'URINE', label: 'Urine' },
                { value: 'TISSUE', label: 'Biopsy / Tissue' },
                { value: 'OTHER', label: 'Other' },
              ]}
            />
            <Select
              label="Priority"
              value={tPriority}
              onChange={(e) => setTPriority(e.target.value)}
              options={[
                { value: 'ROUTINE', label: 'Routine' },
                { value: 'URGENT', label: 'Urgent' },
                { value: 'STAT', label: 'STAT' },
              ]}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Input
              label={tDirection === 'INBOUND' ? 'B2B Partner Rate' : 'Send-Out Cost'}
              type="number"
              value={tCost}
              onChange={(e) => setTCost(e.target.value)}
            />
            <Input label="Retail / Patient Price" type="number" value={tPrice} onChange={(e) => setTPrice(e.target.value)} />
            <Input label="Courier / Rider" value={tCourier} onChange={(e) => setTCourier(e.target.value)} />
            <Input label="Tracking #" value={tTracking} onChange={(e) => setTTracking(e.target.value)} />
          </div>
          <Input label="Notes / Instructions" value={tNotes} onChange={(e) => setTNotes(e.target.value)} />
        </div>
      </Modal>

      {/* Modal 3: Link Released Lab Report or Upload PDF/Image Report */}
      <Modal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        title={reportTarget ? `Attach / Link Report — ${reportTarget.outsourceNumber}` : 'Attach Report'}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setReportTarget(null)}>Cancel</Button>
            <Button loading={savingReport} onClick={handleAttachReport}>
              <Upload className="h-4 w-4" /> Mark Reported &amp; Share with Partner
            </Button>
          </>
        }
      >
        {reportTarget && (
          <div className="space-y-3">
            <div className="rounded border border-border bg-surface-muted/30 p-3 text-xs">
              <strong>{reportTarget.patientName}</strong> · {reportTarget.testName} · Partner:{' '}
              <strong>{reportTarget.referenceLabName}</strong>
            </div>

            {reportTarget.direction === 'INBOUND' && (
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
                <Combobox
                  label="Option 1: Link Released Lab Report (auto-shares verified online report link)"
                  value={rLinkedReportId}
                  onChange={(val) => {
                    setRLinkedReportId(val);
                    const match = releasedReports.find((r) => String(r.id) === val);
                    if (match && !rRef) setRRef(match.reportNumber);
                  }}
                  placeholder="Search released lab report # or patient…"
                  options={reportOptions}
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label="Report Reference #" placeholder="e.g. RPT000001 / EXT-8812" value={rRef} onChange={(e) => setRRef(e.target.value)} />
              <Input label="Report URL (optional)" placeholder="https://..." value={rUrl} onChange={(e) => setRUrl(e.target.value)} />
            </div>

            <div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border bg-surface px-3 py-2 text-xs font-medium hover:bg-surface-muted/40">
                <Upload className="h-4 w-4 text-primary" />
                {rFileName ? `Attached: ${rFileName} (click to replace)` : 'Option 2: Attach PDF / Image Report (max 3 MB)'}
                <input type="file" accept="application/pdf,image/*" onChange={handleReportFile} className="hidden" />
              </label>
            </div>

            <Textarea
              label="Findings / Report Summary"
              rows={3}
              value={rSummary}
              onChange={(e) => setRSummary(e.target.value)}
            />
          </div>
        )}
      </Modal>

      {/* Modal 4: View / Download Attached or Linked Report */}
      <Modal
        open={Boolean(viewReport)}
        onClose={() => setViewReport(null)}
        title={viewReport ? `B2B Exchange Report — ${viewReport.outsourceNumber}` : 'Report'}
        size="lg"
        footer={<Button variant="ghost" onClick={() => setViewReport(null)}>Close</Button>}
      >
        {viewReport && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2 rounded border border-border bg-surface-muted/30 p-3 text-xs">
              <div><strong>Patient:</strong> {viewReport.patientName}</div>
              <div><strong>Barcode:</strong> <span className="font-mono">{viewReport.sampleBarcode}</span></div>
              <div><strong>Test:</strong> {viewReport.testName}</div>
              <div><strong>Report Ref:</strong> <span className="font-mono">{viewReport.externalReportRef || '—'}</span></div>
            </div>
            {viewReport.reportSummary && (
              <div className="rounded border border-border bg-surface p-3">
                <div className="text-xs font-bold uppercase text-muted mb-1">Summary / Findings</div>
                <p className="whitespace-pre-wrap">{viewReport.reportSummary}</p>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {viewReport.reportUrl && (
                <a
                  href={viewReport.reportUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
                >
                  <ExternalLink className="h-4 w-4" /> Open Online Report
                </a>
              )}
              {viewReport.reportFileDataUri && (
                <a
                  href={viewReport.reportFileDataUri}
                  download={viewReport.reportFileName || `${viewReport.outsourceNumber}-report`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground"
                >
                  <Download className="h-4 w-4" /> Download {viewReport.reportFileName || 'Report File'}
                </a>
              )}
            </div>
            {viewReport.reportFileDataUri && viewReport.reportFileDataUri.startsWith('data:image/') && (
              <img src={viewReport.reportFileDataUri} alt="Report" className="max-h-96 w-full rounded border object-contain bg-white p-2" />
            )}
            {viewReport.reportFileDataUri && viewReport.reportFileDataUri.startsWith('data:application/pdf') && (
              <iframe src={viewReport.reportFileDataUri} title="PDF Preview" className="h-96 w-full rounded border" />
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
