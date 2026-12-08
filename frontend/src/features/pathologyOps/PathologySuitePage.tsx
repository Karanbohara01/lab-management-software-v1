import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Building2,
  Cpu,
  ExternalLink,
  Home,
  ImagePlus,
  MessageCircle,
  Microscope,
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
import { Modal } from '@/components/ui/Modal';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { PrintLetterhead } from '@/components/print';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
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

type TabKey = 'analyzers' | 'home-collection' | 'outsource' | 'whatsapp' | 'histopathology';

export function PathologySuitePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();

  const derivedTab: TabKey = useMemo(() => {
    const p = location.pathname;
    if (p.includes('home-collection')) return 'home-collection';
    if (p.includes('outsource')) return 'outsource';
    if (p.includes('whatsapp')) return 'whatsapp';
    if (p.includes('histopathology')) return 'histopathology';
    return 'analyzers';
  }, [location.pathname]);

  const [tab, setTab] = useState<TabKey>(derivedTab);
  useEffect(() => setTab(derivedTab), [derivedTab]);

  const switchTab = (next: TabKey) => {
    setTab(next);
    const target = `/app/pathology/${next}`;
    if (location.pathname !== target) navigate(target);
  };

  // Data
  const [analyzers, setAnalyzers] = useState<LabAnalyzer[]>([]);
  const [messages, setMessages] = useState<LabAnalyzerMessage[]>([]);
  const [partners, setPartners] = useState<LabB2bPartner[]>([]);
  const [outsourceOrders, setOutsourceOrders] = useState<LabOutsourceOrder[]>([]);
  const [homeBookings, setHomeBookings] = useState<LabHomeCollection[]>([]);
  const [waLogs, setWaLogs] = useState<LabWhatsappDispatch[]>([]);
  const [histoReports, setHistoReports] = useState<LabHistopathReport[]>([]);

  // Modals & forms
  const [showAnalyzerModal, setShowAnalyzerModal] = useState(false);
  const [anCode, setAnCode] = useState('');
  const [anName, setAnName] = useState('');
  const [anMfg, setAnMfg] = useState('Mindray');
  const [anProto, setAnProto] = useState('ASTM');
  const [anConn, setAnConn] = useState('TCP 192.168.1.50:5000');

  const [showIngestModal, setShowIngestModal] = useState(false);
  const [ingAnalyzerId, setIngAnalyzerId] = useState('');
  const [ingBarcode, setIngBarcode] = useState('');
  const [ingJson, setIngJson] = useState('{"HB":"13.8","WBC":"7.4","PLT":"245"}');

  const [showPartnerModal, setShowPartnerModal] = useState(false);
  const [pType, setPType] = useState('REFERENCE_LAB');
  const [pCode, setPCode] = useState('');
  const [pName, setPName] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [pCity, setPCity] = useState('Kathmandu');
  const [pDiscount, setPDiscount] = useState('15');
  const [pCredit, setPCredit] = useState('100000');

  const [showOutsourceModal, setShowOutsourceModal] = useState(false);
  const [outBarcode, setOutBarcode] = useState('');
  const [outPatient, setOutPatient] = useState('');
  const [outTest, setOutTest] = useState('');
  const [outRefLabId, setOutRefLabId] = useState('');
  const [outCost, setOutCost] = useState('1500');
  const [outPrice, setOutPrice] = useState('2500');

  const [showHomeModal, setShowHomeModal] = useState(false);
  const [hcPatient, setHcPatient] = useState('');
  const [hcPhone, setHcPhone] = useState('');
  const [hcAddress, setHcAddress] = useState('');
  const [hcDate, setHcDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [hcSlot, setHcSlot] = useState('07:00 - 09:00 AM');
  const [hcTests, setHcTests] = useState('CBC, Fasting Blood Sugar, Lipid Profile');
  const [hcPhleb, setHcPhleb] = useState('');
  const [hcFee, setHcFee] = useState('300');

  // WhatsApp composer
  const [waPhone, setWaPhone] = useState('');
  const [waPatient, setWaPatient] = useState('');
  const [waRef, setWaRef] = useState('');
  const [waUrl, setWaUrl] = useState('https://limssoftwarenepal.com/verify');

  // Histopathology modal & print preview
  const [showHistoModal, setShowHistoModal] = useState(false);
  const [hpAcc, setHpAcc] = useState('');
  const [hpPatient, setHpPatient] = useState('');
  const [hpAgeSex, setHpAgeSex] = useState('');
  const [hpSpecimen, setHpSpecimen] = useState('');
  const [hpHistory, setHpHistory] = useState('');
  const [hpGross, setHpGross] = useState('');
  const [hpMicro, setHpMicro] = useState('');
  const [hpStains, setHpStains] = useState('H&E');
  const [hpImpression, setHpImpression] = useState('');
  const [hpImages, setHpImages] = useState<HistopathImage[]>([]);
  const [printHisto, setPrintHisto] = useState<LabHistopathReport | null>(null);

  const loadTab = useCallback(async () => {
    try {
      if (tab === 'analyzers') {
        const [a, m] = await Promise.all([
          pathologyOpsApi.listAnalyzers(),
          pathologyOpsApi.listAnalyzerMessages(),
        ]);
        setAnalyzers(a);
        setMessages(m);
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
        setWaLogs(await pathologyOpsApi.listWhatsappDispatches());
      } else if (tab === 'histopathology') {
        setHistoReports(await pathologyOpsApi.listHistopathReports());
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
        description="LIS Analyzer Interfacing, Home Sample Collection, Outsourcing & B2B Centers, WhatsApp Reports, and Histopathology"
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
        {(
          [
            { key: 'analyzers', label: 'Analyzer Bridge (LIS)', icon: Cpu },
            { key: 'home-collection', label: 'Home Collection', icon: Home },
            { key: 'outsource', label: 'Outsourcing & B2B', icon: Truck },
            { key: 'whatsapp', label: 'WhatsApp Reports', icon: MessageCircle },
            { key: 'histopathology', label: 'Histopathology & Cytology', icon: Microscope },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => switchTab(item.key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                active
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted hover:bg-surface-muted hover:text-foreground'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ANALYZERS & LIS BRIDGE */}
      {tab === 'analyzers' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader
              title="Connected Lab Analyzers"
              description="ASTM / HL7 / REST machines pushing results by barcode to /api/pathology-ops/analyzers/ingest"
              action={
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setShowIngestModal(true)}>
                    Test Ingest
                  </Button>
                  <Button size="sm" onClick={() => setShowAnalyzerModal(true)}>
                    <Plus className="h-3.5 w-3.5" /> Add Machine
                  </Button>
                </div>
              }
            />
            <CardBody className="space-y-2.5">
              {analyzers.length === 0 ? (
                <div className="py-6 text-center text-xs text-muted">No analyzers registered yet.</div>
              ) : (
                analyzers.map((a) => (
                  <div key={a.id} className="rounded-lg border border-border bg-surface-muted/30 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-foreground">
                        {a.name} <span className="font-mono text-xs text-muted">({a.code})</span>
                      </span>
                      <Badge tone={a.active ? 'success' : 'neutral'}>{a.protocol}</Badge>
                    </div>
                    <div className="text-muted">
                      {a.manufacturer || 'Generic'} · {a.connectionInfo || 'REST Bridge'}
                    </div>
                    <div className="font-mono text-[11px] text-primary">API Key: {a.apiKey}</div>
                  </div>
                ))
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Incoming LIS Result Queue" description="Barcode-matched machine readings ready to apply" />
            <CardBody className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-surface-muted/50 uppercase text-muted">
                  <tr>
                    <th className="px-3 py-2 text-left">Barcode</th>
                    <th className="px-3 py-2 text-left">Analyzer</th>
                    <th className="px-3 py-2 text-left">Readings</th>
                    <th className="px-3 py-2 text-center">Status</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {messages.map((m) => (
                    <tr key={m.id}>
                      <td className="px-3 py-2 font-mono font-semibold">{m.sampleBarcode}</td>
                      <td className="px-3 py-2">{m.analyzerName}</td>
                      <td className="px-3 py-2 font-mono text-[11px] max-w-[200px] truncate">{m.parsedResultsJson}</td>
                      <td className="px-3 py-2 text-center">
                        <Badge tone={m.status === 'APPLIED' ? 'success' : 'warning'}>{m.status}</Badge>
                      </td>
                      <td className="px-3 py-2 text-right">
                        {m.status !== 'APPLIED' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={async () => {
                              await pathologyOpsApi.markMessageApplied(m.id);
                              toast.success('Marked applied to lab result');
                              void loadTab();
                            }}
                          >
                            Apply
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardBody>
          </Card>
        </div>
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
                            await pathologyOpsApi.updateHomeCollectionStatus(h.id, 'COLLECTED');
                            void loadTab();
                          }}
                        >
                          Mark Collected
                        </Button>
                      ) : h.status === 'COLLECTED' ? (
                        <Button
                          size="sm"
                          onClick={async () => {
                            await pathologyOpsApi.updateHomeCollectionStatus(h.id, 'RECEIVED_AT_LAB');
                            void loadTab();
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

      {/* TAB 3: OUTSOURCING & B2B */}
      {tab === 'outsource' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader
              title="B2B & Reference Labs"
              action={
                <Button size="sm" variant="secondary" onClick={() => setShowPartnerModal(true)}>
                  <Building2 className="h-3.5 w-3.5" /> Add Partner
                </Button>
              }
            />
            <CardBody className="space-y-2">
              {partners.map((p) => (
                <div key={p.id} className="rounded-lg border border-border bg-surface-muted/30 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-foreground">{p.name}</span>
                    <Badge tone={p.partnerType === 'REFERENCE_LAB' ? 'info' : 'success'}>{p.partnerType}</Badge>
                  </div>
                  <div className="text-muted">
                    {p.code} · {p.city || 'Nepal'} · Discount {p.discountPercent}% · Credit {formatMoney(p.creditLimit)}
                  </div>
                </div>
              ))}
            </CardBody>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader
              title="Outsourced Samples (Send-Out Tracker)"
              description="Track send-out costs, margins, and external reference lab turnaround"
              action={
                <Button size="sm" onClick={() => setShowOutsourceModal(true)}>
                  <Plus className="h-3.5 w-3.5" /> Send-Out Sample
                </Button>
              }
            />
            <CardBody className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-surface-muted/50 uppercase text-muted">
                  <tr>
                    <th className="px-3 py-2 text-left">Ref #</th>
                    <th className="px-3 py-2 text-left">Patient & Test</th>
                    <th className="px-3 py-2 text-left">Reference Lab</th>
                    <th className="px-3 py-2 text-right">Cost / Price</th>
                    <th className="px-3 py-2 text-center">Status</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {outsourceOrders.map((o) => (
                    <tr key={o.id}>
                      <td className="px-3 py-2 font-mono font-semibold">{o.outsourceNumber}</td>
                      <td className="px-3 py-2">
                        <div className="font-medium">{o.patientName}</div>
                        <div className="text-muted">{o.testName} ({o.sampleBarcode})</div>
                      </td>
                      <td className="px-3 py-2">{o.referenceLabName}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        <div>{formatMoney(o.sendOutCost)} / {formatMoney(o.patientPrice)}</div>
                        <div className="text-emerald-600 font-semibold">Margin: {formatMoney(o.margin)}</div>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <Badge tone={o.status === 'REPORTED' ? 'success' : o.status === 'DISPATCHED' ? 'info' : 'warning'}>
                          {o.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-right">
                        {o.status === 'PENDING' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={async () => {
                              await pathologyOpsApi.updateOutsourceStatus(o.id, 'DISPATCHED');
                              void loadTab();
                            }}
                          >
                            Dispatch
                          </Button>
                        )}
                        {o.status === 'DISPATCHED' && (
                          <Button
                            size="sm"
                            onClick={async () => {
                              await pathologyOpsApi.updateOutsourceStatus(o.id, 'REPORTED');
                              void loadTab();
                            }}
                          >
                            Mark Reported
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardBody>
          </Card>
        </div>
      )}

      {/* TAB 4: WHATSAPP REPORT DELIVERY */}
      {tab === 'whatsapp' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader title="Send Report via WhatsApp" description="1-click WhatsApp launch + audit dispatch log" />
            <CardBody className="space-y-3">
              <Input label="Patient WhatsApp Phone *" placeholder="98XXXXXXXX" value={waPhone} onChange={(e) => setWaPhone(e.target.value)} />
              <Input label="Patient Name *" value={waPatient} onChange={(e) => setWaPatient(e.target.value)} />
              <Input label="Report / Order Ref *" placeholder="e.g. ORD-2083-0012" value={waRef} onChange={(e) => setWaRef(e.target.value)} />
              <Input label="Secure Report / QR Portal Link" value={waUrl} onChange={(e) => setWaUrl(e.target.value)} />
              <Button className="w-full" onClick={handleSendWhatsapp}>
                <Send className="h-4 w-4" /> Send & Open WhatsApp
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
              <Button size="sm" onClick={() => setShowHistoModal(true)}>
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
                  <th className="px-4 py-2 text-left">Specimen</th>
                  <th className="px-4 py-2 text-left">Impression</th>
                  <th className="px-4 py-2 text-center">Status</th>
                  <th className="px-4 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {histoReports.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2 font-mono text-xs font-semibold text-primary">{r.caseNumber}</td>
                    <td className="px-4 py-2">
                      <div className="font-medium">{r.patientName}</div>
                      <div className="text-xs text-muted">{r.patientAgeSex || '—'}</div>
                    </td>
                    <td className="px-4 py-2 text-xs">{r.specimenType}</td>
                    <td className="px-4 py-2 text-xs max-w-xs truncate">{r.impression}</td>
                    <td className="px-4 py-2 text-center">
                      <Badge tone={r.status === 'FINALIZED' ? 'success' : 'warning'}>{r.status}</Badge>
                    </td>
                    <td className="px-4 py-2 text-right space-x-1">
                      <Button size="sm" variant="secondary" onClick={() => setPrintHisto(r)}>
                        <ExternalLink className="h-3.5 w-3.5" /> View / Print
                      </Button>
                      {r.status !== 'FINALIZED' && (
                        <Button
                          size="sm"
                          onClick={async () => {
                            await pathologyOpsApi.finalizeHistopathReport(r.id);
                            void loadTab();
                          }}
                        >
                          Finalize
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

      {/* MODALS */}
      <Modal
        open={showAnalyzerModal}
        onClose={() => setShowAnalyzerModal(false)}
        title="Register Lab Analyzer"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowAnalyzerModal(false)}>Cancel</Button>
            <Button
              onClick={async () => {
                await pathologyOpsApi.createAnalyzer({
                  code: anCode,
                  name: anName,
                  manufacturer: anMfg,
                  protocol: anProto,
                  connectionInfo: anConn,
                });
                toast.success('Analyzer registered');
                setShowAnalyzerModal(false);
                setAnCode('');
                setAnName('');
                void loadTab();
              }}
            >
              Register
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Code *" placeholder="BC-5300" value={anCode} onChange={(e) => setAnCode(e.target.value)} />
            <Input label="Manufacturer" value={anMfg} onChange={(e) => setAnMfg(e.target.value)} />
          </div>
          <Input label="Analyzer Name *" placeholder="Mindray BC-5300 Hematology" value={anName} onChange={(e) => setAnName(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Protocol"
              value={anProto}
              onChange={(e) => setAnProto(e.target.value)}
              options={[
                { value: 'ASTM', label: 'ASTM E1381/1394' },
                { value: 'HL7', label: 'HL7 v2.x (MLLP)' },
                { value: 'REST_JSON', label: 'REST JSON Bridge' },
              ]}
            />
            <Input label="Port / IP" value={anConn} onChange={(e) => setAnConn(e.target.value)} />
          </div>
        </div>
      </Modal>

      <Modal
        open={showIngestModal}
        onClose={() => setShowIngestModal(false)}
        title="Test LIS Analyzer Ingest"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowIngestModal(false)}>Cancel</Button>
            <Button
              onClick={async () => {
                try {
                  const parsed = JSON.parse(ingJson) as Record<string, string>;
                  await pathologyOpsApi.ingestAnalyzerPayload({
                    analyzerId: Number(ingAnalyzerId),
                    sampleBarcode: ingBarcode,
                    results: parsed,
                  });
                  toast.success('Payload ingested into LIS queue');
                  setShowIngestModal(false);
                  void loadTab();
                } catch {
                  toast.error('Check analyzer selection and valid JSON readings');
                }
              }}
            >
              Ingest Payload
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Analyzer *</label>
            <Combobox
              value={ingAnalyzerId}
              onChange={setIngAnalyzerId}
              placeholder="Select analyzer…"
              options={analyzers.map((a) => ({ value: String(a.id), label: a.name, badge: a.code }))}
            />
          </div>
          <Input label="Sample Barcode *" placeholder="ACC-2083-0001" value={ingBarcode} onChange={(e) => setIngBarcode(e.target.value)} />
          <Textarea label="Parsed Readings (JSON) *" value={ingJson} onChange={(e) => setIngJson(e.target.value)} rows={3} />
        </div>
      </Modal>

      <Modal
        open={showPartnerModal}
        onClose={() => setShowPartnerModal(false)}
        title="Add B2B Partner / Reference Lab"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowPartnerModal(false)}>Cancel</Button>
            <Button
              onClick={async () => {
                await pathologyOpsApi.createPartner({
                  partnerType: pType,
                  code: pCode,
                  name: pName,
                  phone: pPhone,
                  city: pCity,
                  discountPercent: Number(pDiscount) || 0,
                  creditLimit: Number(pCredit) || 0,
                });
                toast.success('Partner added');
                setShowPartnerModal(false);
                setPCode('');
                setPName('');
                void loadTab();
              }}
            >
              Save Partner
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
                { value: 'REFERENCE_LAB', label: 'Reference Lab (Outsource)' },
                { value: 'COLLECTION_CENTER', label: 'Collection Center (B2B)' },
                { value: 'CORPORATE', label: 'Corporate / Panel Client' },
              ]}
            />
            <Input label="Code *" placeholder="REF-NRL" value={pCode} onChange={(e) => setPCode(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Partner Name *" value={pName} onChange={(e) => setPName(e.target.value)} />
            <Input label="City" value={pCity} onChange={(e) => setPCity(e.target.value)} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input label="Phone" value={pPhone} onChange={(e) => setPPhone(e.target.value)} />
            <Input label="Discount %" type="number" value={pDiscount} onChange={(e) => setPDiscount(e.target.value)} />
            <Input label="Credit Limit" type="number" value={pCredit} onChange={(e) => setPCredit(e.target.value)} />
          </div>
        </div>
      </Modal>

      <Modal
        open={showOutsourceModal}
        onClose={() => setShowOutsourceModal(false)}
        title="Send-Out Sample to Reference Lab"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowOutsourceModal(false)}>Cancel</Button>
            <Button
              onClick={async () => {
                await pathologyOpsApi.createOutsourceOrder({
                  sampleBarcode: outBarcode,
                  patientName: outPatient,
                  testName: outTest,
                  referenceLabId: Number(outRefLabId),
                  sendOutCost: Number(outCost) || 0,
                  patientPrice: Number(outPrice) || 0,
                });
                toast.success('Outsource order created');
                setShowOutsourceModal(false);
                void loadTab();
              }}
            >
              Create Send-Out
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Sample Barcode *" value={outBarcode} onChange={(e) => setOutBarcode(e.target.value)} />
            <Input label="Patient Name *" value={outPatient} onChange={(e) => setOutPatient(e.target.value)} />
          </div>
          <Input label="Test / Panel Name *" placeholder="e.g. Karyotyping / Biopsy IHC" value={outTest} onChange={(e) => setOutTest(e.target.value)} />
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Reference Lab *</label>
            <Combobox
              value={outRefLabId}
              onChange={setOutRefLabId}
              placeholder="Select reference lab…"
              options={partners.map((p) => ({ value: String(p.id), label: p.name, badge: p.code }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Send-Out Cost (NPR)" type="number" value={outCost} onChange={(e) => setOutCost(e.target.value)} />
            <Input label="Patient Charge (NPR)" type="number" value={outPrice} onChange={(e) => setOutPrice(e.target.value)} />
          </div>
        </div>
      </Modal>

      <Modal
        open={showHomeModal}
        onClose={() => setShowHomeModal(false)}
        title="Book Home Sample Collection"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowHomeModal(false)}>Cancel</Button>
            <Button
              onClick={async () => {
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
              }}
            >
              Confirm Booking
            </Button>
          </>
        }
      >
        <div className="space-y-3">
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
          <Input label="Requested Tests *" value={hcTests} onChange={(e) => setHcTests(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Assigned Phlebotomist" value={hcPhleb} onChange={(e) => setHcPhleb(e.target.value)} />
            <Input label="Visit Fee (NPR)" type="number" value={hcFee} onChange={(e) => setHcFee(e.target.value)} />
          </div>
        </div>
      </Modal>

      <Modal
        open={showHistoModal}
        onClose={() => setShowHistoModal(false)}
        title="New Histopathology / Cytology Report"
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowHistoModal(false)}>Cancel</Button>
            <Button
              onClick={async () => {
                await pathologyOpsApi.createHistopathReport({
                  accessionNumber: hpAcc || undefined,
                  patientName: hpPatient,
                  patientAgeSex: hpAgeSex || undefined,
                  specimenType: hpSpecimen,
                  clinicalHistory: hpHistory || undefined,
                  grossExamination: hpGross || undefined,
                  microscopy: hpMicro || undefined,
                  specialStains: hpStains || undefined,
                  impression: hpImpression,
                  imagesJson: hpImages.length > 0 ? JSON.stringify(hpImages) : undefined,
                  finalizeNow: false,
                });
                toast.success('Histopathology report saved');
                setShowHistoModal(false);
                setHpImages([]);
                void loadTab();
              }}
            >
              Save Draft Report
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input label="Patient Name *" value={hpPatient} onChange={(e) => setHpPatient(e.target.value)} />
            <Input label="Age / Sex" placeholder="45Y / F" value={hpAgeSex} onChange={(e) => setHpAgeSex(e.target.value)} />
            <Input label="Accession #" value={hpAcc} onChange={(e) => setHpAcc(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="Specimen Type / Biopsy Site *" placeholder="e.g. Right Thyroid FNA / Gallbladder Biopsy" value={hpSpecimen} onChange={(e) => setHpSpecimen(e.target.value)} />
            <Input label="Special Stains / IHC" value={hpStains} onChange={(e) => setHpStains(e.target.value)} />
          </div>
          <Textarea label="Clinical History" rows={2} value={hpHistory} onChange={(e) => setHpHistory(e.target.value)} />
          <Textarea label="Gross Examination" rows={2} value={hpGross} onChange={(e) => setHpGross(e.target.value)} />
          <Textarea label="Microscopy Findings" rows={3} value={hpMicro} onChange={(e) => setHpMicro(e.target.value)} />
          <Textarea label="Final Impression / Diagnosis *" rows={2} value={hpImpression} onChange={(e) => setHpImpression(e.target.value)} />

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
            <div className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-surface-muted/30 p-3 text-xs">
              <div><strong>Patient:</strong> {printHisto.patientName} ({printHisto.patientAgeSex || '—'})</div>
              <div><strong>Case #:</strong> {printHisto.caseNumber}</div>
              <div><strong>Specimen:</strong> {printHisto.specimenType}</div>
              <div><strong>Stains / IHC:</strong> {printHisto.specialStains || 'H&E'}</div>
            </div>
            {printHisto.grossExamination && (
              <div>
                <div className="text-xs font-bold uppercase text-muted">Gross Examination</div>
                <p className="mt-0.5 whitespace-pre-wrap">{printHisto.grossExamination}</p>
              </div>
            )}
            {printHisto.microscopy && (
              <div>
                <div className="text-xs font-bold uppercase text-muted">Microscopy</div>
                <p className="mt-0.5 whitespace-pre-wrap">{printHisto.microscopy}</p>
              </div>
            )}
            <div className="rounded-lg border-2 border-primary/30 bg-primary/5 p-3">
              <div className="text-xs font-bold uppercase text-primary">Final Impression / Diagnosis</div>
              <p className="mt-1 font-semibold whitespace-pre-wrap">{printHisto.impression}</p>
            </div>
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

      {printHisto && (
        <PrintPortal>
          <div className="p-8 text-black bg-white text-sm space-y-4">
            <PrintLetterhead
              variant="full"
              documentTitle="HISTOPATHOLOGY / CYTOLOGY REPORT"
              documentSubtitle={`Case #: ${printHisto.caseNumber}${printHisto.accessionNumber ? ` · Acc: ${printHisto.accessionNumber}` : ''}`}
            />
            <div className="grid grid-cols-2 gap-2 border border-gray-300 rounded p-3 text-xs">
              <div><strong>Patient Name:</strong> {printHisto.patientName}</div>
              <div><strong>Age / Sex:</strong> {printHisto.patientAgeSex || '—'}</div>
              <div><strong>Specimen / Site:</strong> {printHisto.specimenType}</div>
              <div><strong>Special Stains / IHC:</strong> {printHisto.specialStains || 'H&E'}</div>
              <div><strong>Status:</strong> {printHisto.status}</div>
              <div><strong>Pathologist:</strong> {printHisto.pathologistName || '—'}</div>
            </div>
            {printHisto.clinicalHistory && (
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-gray-600">Clinical History</div>
                <p className="mt-1 whitespace-pre-wrap">{printHisto.clinicalHistory}</p>
              </div>
            )}
            {printHisto.grossExamination && (
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-gray-600">Gross Examination</div>
                <p className="mt-1 whitespace-pre-wrap">{printHisto.grossExamination}</p>
              </div>
            )}
            {printHisto.microscopy && (
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-gray-600">Microscopy Findings</div>
                <p className="mt-1 whitespace-pre-wrap">{printHisto.microscopy}</p>
              </div>
            )}
            <div className="border-2 border-gray-800 rounded p-3 bg-gray-50">
              <div className="text-xs font-bold uppercase tracking-wider text-gray-700">Final Impression / Diagnosis</div>
              <p className="mt-1 font-bold whitespace-pre-wrap">{printHisto.impression}</p>
            </div>
            {parsedPrintImages.length > 0 && (
              <div className="grid grid-cols-2 gap-4 pt-2">
                {parsedPrintImages.map((img, i) => (
                  <figure key={i} className="border border-gray-300 rounded p-2">
                    <img src={img.dataUri} alt={img.caption} className="max-h-56 w-full object-contain" />
                    <figcaption className="mt-1 text-center text-xs text-gray-600">{img.caption}</figcaption>
                  </figure>
                ))}
              </div>
            )}
            <div className="pt-10 flex justify-end">
              <div className="text-center border-t border-gray-500 pt-1.5 min-w-[200px] text-xs">
                <div className="font-bold">{printHisto.pathologistName || 'Consultant Pathologist'}</div>
                <div className="text-gray-600">Authorized Signatory</div>
              </div>
            </div>
          </div>
        </PrintPortal>
      )}
    </div>
  );
}
