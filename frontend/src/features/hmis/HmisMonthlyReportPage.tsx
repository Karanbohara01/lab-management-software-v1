import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BedDouble,
  Building2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Download,
  FileSpreadsheet,
  FlaskConical,
  Printer,
  RefreshCw,
  Stethoscope,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { hmisApi, type HmisMonthlyReport } from './api';
import { exportHmisCsv, printHmisGovernmentReport, type HmisHeaderOverrides } from './hmisPrint';
import { HmisDhis2Panel } from './HmisDhis2Panel';

type HmisTab = 'cover' | 'ipd' | 'lab' | 'morbidity' | 'dhis2';

const META_STORAGE_KEY = 'lims.hmis.header.meta.v1';

const NEPAL_FACILITY_TYPES = [
  { value: 'Teaching / Tertiary Hospital', label: 'Teaching / Tertiary Hospital' },
  { value: 'General / Private Hospital', label: 'General / Private Hospital' },
  { value: 'Polyclinic / Day-Care Center', label: 'Polyclinic / Day-Care Center' },
  { value: 'Pathology & Diagnostic Laboratory', label: 'Pathology & Diagnostic Laboratory' },
  { value: 'Physiotherapy & Rehabilitation Clinic', label: 'Physiotherapy & Rehabilitation Clinic' },
  { value: 'Dental & Oral Surgery Clinic', label: 'Dental & Oral Surgery Clinic' },
  { value: 'Dermatology & Laser Clinic', label: 'Dermatology & Laser Clinic' },
];

// Official Nepal BS Fiscal Months (FY 2083/84 & 2082/83 standard AD date ranges)
const BS_MONTH_PRESETS: { value: string; label: string; from: string; to: string }[] = [
  { value: 'CUSTOM', label: 'Custom AD Date Range', from: '', to: '' },
  { value: '2083-04', label: 'Shrawan 2083 (FY 2083/84)', from: '2026-07-17', to: '2026-08-16' },
  { value: '2083-05', label: 'Bhadra 2083 (FY 2083/84)', from: '2026-08-17', to: '2026-09-16' },
  { value: '2083-06', label: 'Ashwin 2083 (FY 2083/84)', from: '2026-09-17', to: '2026-10-16' },
  { value: '2083-07', label: 'Kartik 2083 (FY 2083/84)', from: '2026-10-17', to: '2026-11-15' },
  { value: '2083-08', label: 'Mangsir 2083 (FY 2083/84)', from: '2026-11-16', to: '2026-12-15' },
  { value: '2083-09', label: 'Poush 2083 (FY 2083/84)', from: '2026-12-16', to: '2027-01-14' },
  { value: '2083-10', label: 'Magh 2083 (FY 2083/84)', from: '2027-01-15', to: '2027-02-12' },
  { value: '2083-11', label: 'Falgun 2083 (FY 2083/84)', from: '2027-02-13', to: '2027-03-14' },
  { value: '2083-12', label: 'Chaitra 2083 (FY 2083/84)', from: '2027-03-15', to: '2027-04-13' },
  { value: '2084-01', label: 'Baisakh 2084 (FY 2083/84)', from: '2027-04-14', to: '2027-05-14' },
  { value: '2084-02', label: 'Jestha 2084 (FY 2083/84)', from: '2027-05-15', to: '2027-06-14' },
  { value: '2084-03', label: 'Ashadh 2084 (FY 2083/84)', from: '2027-06-15', to: '2027-07-16' },
];

function loadSavedMeta(): HmisHeaderOverrides {
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as HmisHeaderOverrides;
  } catch {
    // ignore
  }
  return {
    reportingTo: '',
    hfCode: '',
    referenceNo: '',
    facilityType: '',
    dispatchedDate: new Date().toISOString().slice(0, 10),
    receivedDate: '',
    preparedBy: '',
    checkedBy: '',
    approvedBy: '',
  };
}

function monthRange(offsetMonths: number): { from: string; to: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() + offsetMonths, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + offsetMonths + 1, 0);
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { from: fmt(start), to: fmt(end) };
}

export function HmisMonthlyReportPage() {
  const toast = useToast();
  const initial = monthRange(0);
  const [bsMonth, setBsMonth] = useState('CUSTOM');
  const [fromDate, setFromDate] = useState(initial.from);
  const [toDate, setToDate] = useState(initial.to);
  const [activeTab, setActiveTab] = useState<HmisTab>('cover');
  const [report, setReport] = useState<HmisMonthlyReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [meta, setMeta] = useState<HmisHeaderOverrides>(loadSavedMeta);
  const [showFacilityPanel, setShowFacilityPanel] = useState(false);

  const updateMeta = <K extends keyof HmisHeaderOverrides>(key: K, value: HmisHeaderOverrides[K]) => {
    setMeta((prev) => {
      const next = { ...prev, [key]: value };
      try {
        localStorage.setItem(META_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const loadReport = useCallback(
    async (f: string, t: string) => {
      setLoading(true);
      try {
        const res = await hmisApi.monthlyReport(f, t);
        setReport(res);
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : 'Failed to generate HMIS monthly report');
      } finally {
        setLoading(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    void loadReport(fromDate, toDate);
  }, [fromDate, toDate, loadReport]);

  const numInput = (val: number, onChange: (n: number) => void) => (
    <input
      type="number"
      min={0}
      value={val}
      onChange={(e) => onChange(Math.max(0, parseInt(e.target.value || '0', 10) || 0))}
      className="w-16 rounded-md border border-border/50 bg-surface-muted/25 px-2 py-1 text-right font-mono text-xs text-foreground transition hover:border-border focus:border-primary focus:bg-surface focus:outline-none tabular-nums"
    />
  );

  const totals = report
    ? report.ageGenderRows.reduce(
        (acc, r) => ({
          newF: acc.newF + r.newFemale,
          newM: acc.newM + r.newMale,
          totF: acc.totF + r.totalFemale,
          totM: acc.totM + r.totalMale,
          erF: acc.erF + r.emergencyFemale,
          erM: acc.erM + r.emergencyMale,
        }),
        { newF: 0, newM: 0, totF: 0, totM: 0, erF: 0, erM: 0 },
      )
    : null;

  const totalDiagServices = report
    ? report.diagnosticServices.reduce((s, d) => s + d.count, 0)
    : 0;
  const totalLabTests = (report?.labDepartments ?? []).reduce((s, d) => s + d.totalTests, 0);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Nepal HMIS 9.4 — Statutory Monthly Report Suite
          </h1>
          <p className="mt-0.5 text-xs text-muted">
            Works for Hospitals, Polyclinics, Pathology Labs, Physio, Dental &amp; Dermatology clinics. Auto-tallies live records with inline overrides &amp; A4 Landscape government print.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              const r = monthRange(0);
              setBsMonth('CUSTOM');
              setFromDate(r.from);
              setToDate(r.to);
            }}
          >
            This Month
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              const r = monthRange(-1);
              setBsMonth('CUSTOM');
              setFromDate(r.from);
              setToDate(r.to);
            }}
          >
            Last Month
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void loadReport(fromDate, toDate)}
            loading={loading}
            className="gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Regenerate
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!report}
            onClick={() => report && exportHmisCsv(report, meta)}
            className="gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button
            size="sm"
            disabled={!report}
            onClick={() => report && printHmisGovernmentReport(report, meta)}
            className="gap-1.5"
          >
            <Printer className="h-3.5 w-3.5" />
            Print HMIS Pack (A4 Landscape)
          </Button>
        </div>
      </div>

      {/* Guided 3-Step Monthly HMIS Close Strip */}
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
        <button
          type="button"
          onClick={() => setActiveTab('cover')}
          className={`group flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
            activeTab === 'cover'
              ? 'border-primary/40 bg-surface'
              : 'border-border bg-surface hover:border-primary/30 hover:bg-surface-muted/40'
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-border bg-surface-muted font-mono text-[10px] text-foreground">1</span>
              Verify Live Counts
            </div>
            <div className="mt-0.5 text-xs text-muted truncate">
              Auto-tallied from OPD, IPD, Lab, Radiology &amp; Specialties
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted group-hover:text-primary" />
        </button>

        <button
          type="button"
          onClick={() => setShowFacilityPanel((v) => !v)}
          className="group flex items-center justify-between rounded-xl border border-border bg-surface px-3.5 py-2.5 text-left transition hover:border-primary/30 hover:bg-surface-muted/40 cursor-pointer"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-border bg-surface-muted font-mono text-[10px] text-foreground">2</span>
              Facility &amp; Manual Entries
            </div>
            <div className="mt-0.5 text-xs text-muted truncate">
              {meta.hfCode ? `HF ${meta.hfCode}` : 'Set Palika, HF Code & Signatories'} · Edit any cell inline
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted group-hover:text-primary" />
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('dhis2')}
          className={`group flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
            activeTab === 'dhis2'
              ? 'border-primary/40 bg-surface'
              : 'border-border bg-surface hover:border-primary/30 hover:bg-surface-muted/40'
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-border bg-surface-muted font-mono text-[10px] text-foreground">3</span>
              Print A4 or Push to DHIS2
            </div>
            <div className="mt-0.5 text-xs text-muted truncate">
              Submit directly to hmis.gov.np or export PDF / CSV
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted group-hover:text-primary" />
        </button>
      </div>

      {/* Compact Period Bar + Collapsible Facility & Signatories Panel */}
      <Card className="p-3.5 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
          <Select
            label="Nepali BS Month"
            value={bsMonth}
            onChange={(e) => {
              const val = e.target.value;
              setBsMonth(val);
              const found = BS_MONTH_PRESETS.find((m) => m.value === val);
              if (found && found.from && found.to) {
                setFromDate(found.from);
                setToDate(found.to);
              }
            }}
            options={BS_MONTH_PRESETS.map((m) => ({ value: m.value, label: m.label }))}
          />
          <Input
            label="From Date (AD)"
            type="date"
            value={fromDate}
            onChange={(e) => {
              setBsMonth('CUSTOM');
              setFromDate(e.target.value);
            }}
          />
          <Input
            label="To Date (AD)"
            type="date"
            value={toDate}
            onChange={(e) => {
              setBsMonth('CUSTOM');
              setToDate(e.target.value);
            }}
          />
          <Select
            label="Facility Type (DoHS)"
            value={meta.facilityType || report?.facilityType || 'General / Private Hospital'}
            onChange={(e) => updateMeta('facilityType', e.target.value)}
            options={NEPAL_FACILITY_TYPES}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowFacilityPanel((v) => !v)}
            className="h-10 w-full justify-between gap-2"
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <Building2 className="h-3.5 w-3.5 shrink-0 text-muted" />
              Palika &amp; Signatories
            </span>
            {showFacilityPanel ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-muted" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
            )}
          </Button>
        </div>

        {showFacilityPanel && (
          <div className="grid grid-cols-1 gap-3 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <Input
              label="Reporting To (Palika / RM)"
              placeholder="e.g. Budhiganga RM, Morang"
              value={meta.reportingTo}
              onChange={(e) => updateMeta('reportingTo', e.target.value)}
            />
            <Input
              label="HF Code (HMIS Code)"
              placeholder="e.g. 05-014-001"
              value={meta.hfCode}
              onChange={(e) => updateMeta('hfCode', e.target.value)}
            />
            <Input
              label="Reference No."
              placeholder="e.g. 2083/84-01"
              value={meta.referenceNo}
              onChange={(e) => updateMeta('referenceNo', e.target.value)}
            />
            <Input
              label="Prepared by"
              placeholder="Medical Records Officer"
              value={meta.preparedBy}
              onChange={(e) => updateMeta('preparedBy', e.target.value)}
            />
            <Input
              label="Checked By"
              placeholder="Hospital Administrator"
              value={meta.checkedBy}
              onChange={(e) => updateMeta('checkedBy', e.target.value)}
            />
            <Input
              label="Approved By"
              placeholder="Medical Director"
              value={meta.approvedBy}
              onChange={(e) => updateMeta('approvedBy', e.target.value)}
            />
          </div>
        )}
      </Card>

      {/* Executive Summary Strip */}
      {report && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card className="p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Outpatient &amp; Specialty Clients</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="font-mono text-xl font-bold text-foreground tabular-nums">
                {(totals?.totF ?? 0) + (totals?.totM ?? 0) + (totals?.erF ?? 0) + (totals?.erM ?? 0)}
              </span>
              <span className="text-xs text-muted">
                {(totals?.newF ?? 0) + (totals?.newM ?? 0)} new · {(totals?.erF ?? 0) + (totals?.erM ?? 0)} ER
              </span>
            </div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Inpatient (IPD) &amp; BOR</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="font-mono text-xl font-bold text-foreground tabular-nums">
                {report.totalPatientsAdmitted}
              </span>
              <span className="text-xs text-muted">
                {report.totalInpatientDays} days · BOR {report.ipdOutcomes?.bedOccupancyRatePct ?? 0}%
              </span>
            </div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Diagnostic &amp; Lab Volume</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="font-mono text-xl font-bold text-foreground tabular-nums">{totalDiagServices}</span>
              <span className="text-xs text-muted">{totalLabTests} lab tests</span>
            </div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Fiscal Year &amp; Active Specialties</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="font-mono text-xl font-bold text-foreground">{report.fiscalYear}</span>
              <span className="text-xs text-muted">{report.specialtyBreakdown?.length ?? 0} active depts</span>
            </div>
          </Card>
        </div>
      )}

      {/* Annex Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-border/70 pb-2">
        {[
          { key: 'cover' as HmisTab, label: 'HMIS 9.4 Cover Sheet', icon: FileSpreadsheet },
          { key: 'ipd' as HmisTab, label: 'Annex B: IPD Outcomes & KPIs', icon: BedDouble },
          { key: 'lab' as HmisTab, label: 'Annex C: Lab Department Tally', icon: FlaskConical },
          { key: 'morbidity' as HmisTab, label: 'Annex D: Top Morbidity & Specialties', icon: Stethoscope },
          { key: 'dhis2' as HmisTab, label: 'DHIS2 / HMIS API Sync', icon: CloudUpload },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                active
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-surface-muted hover:text-foreground'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {!report ? (
        <Card className="p-10 text-center text-sm text-muted">
          {loading ? 'Aggregating live hospital data across all modules…' : 'Select a reporting period to generate HMIS 9.4.'}
        </Card>
      ) : activeTab === 'cover' ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* LEFT 7 COLS: Age x Gender + Impoverished Citizen + ORC + Referrals */}
          <div className="space-y-4 xl:col-span-7">
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-border bg-surface-muted/40 px-4 py-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground">
                  <FileSpreadsheet className="h-4 w-4 text-primary" />
                  Hospital Services &amp; Emergency (Auto-Tallied by Age × Gender)
                </div>
                <span className="font-mono text-xs text-muted">FY {report.fiscalYear}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-surface-muted/30 text-[11px] uppercase tracking-wider text-muted">
                    <tr>
                      <th className="px-3 py-2.5">Age Group</th>
                      <th className="px-2 py-2.5 text-right">New F</th>
                      <th className="px-2 py-2.5 text-right">New M</th>
                      <th className="px-2 py-2.5 text-right">Total F</th>
                      <th className="px-2 py-2.5 text-right">Total M</th>
                      <th className="px-2 py-2.5 text-right">ER F</th>
                      <th className="px-2 py-2.5 text-right">ER M</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {report.ageGenderRows.map((row, idx) => (
                      <tr key={row.ageGroup} className="hover:bg-surface-muted/25">
                        <td className="whitespace-nowrap px-3 py-2 font-medium text-foreground">{row.ageGroup}</td>
                        <td className="px-1 py-1 text-right">
                          {numInput(row.newFemale, (n) =>
                            setReport((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    ageGenderRows: prev.ageGenderRows.map((r, i) =>
                                      i === idx ? { ...r, newFemale: n } : r,
                                    ),
                                  }
                                : prev,
                            ),
                          )}
                        </td>
                        <td className="px-1 py-1 text-right">
                          {numInput(row.newMale, (n) =>
                            setReport((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    ageGenderRows: prev.ageGenderRows.map((r, i) =>
                                      i === idx ? { ...r, newMale: n } : r,
                                    ),
                                  }
                                : prev,
                            ),
                          )}
                        </td>
                        <td className="px-1 py-1 text-right">
                          {numInput(row.totalFemale, (n) =>
                            setReport((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    ageGenderRows: prev.ageGenderRows.map((r, i) =>
                                      i === idx ? { ...r, totalFemale: n } : r,
                                    ),
                                  }
                                : prev,
                            ),
                          )}
                        </td>
                        <td className="px-1 py-1 text-right">
                          {numInput(row.totalMale, (n) =>
                            setReport((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    ageGenderRows: prev.ageGenderRows.map((r, i) =>
                                      i === idx ? { ...r, totalMale: n } : r,
                                    ),
                                  }
                                : prev,
                            ),
                          )}
                        </td>
                        <td className="px-1 py-1 text-right">
                          {numInput(row.emergencyFemale, (n) =>
                            setReport((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    ageGenderRows: prev.ageGenderRows.map((r, i) =>
                                      i === idx ? { ...r, emergencyFemale: n } : r,
                                    ),
                                  }
                                : prev,
                            ),
                          )}
                        </td>
                        <td className="px-1 py-1 text-right">
                          {numInput(row.emergencyMale, (n) =>
                            setReport((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    ageGenderRows: prev.ageGenderRows.map((r, i) =>
                                      i === idx ? { ...r, emergencyMale: n } : r,
                                    ),
                                  }
                                : prev,
                            ),
                          )}
                        </td>
                      </tr>
                    ))}
                    {totals && (
                      <tr className="bg-surface-muted/40 font-semibold text-foreground">
                        <td className="px-3 py-2.5">Total</td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">{totals.newF}</td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">{totals.newM}</td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">{totals.totF}</td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">{totals.totM}</td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">{totals.erF}</td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">{totals.erM}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Card className="overflow-hidden">
                <div className="flex items-center justify-between border-b border-border bg-surface-muted/40 px-4 py-2.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-foreground">
                    Free Service — Impoverished Citizen
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                    Manual entry
                  </span>
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-surface-muted/20 text-[11px] uppercase text-muted">
                    <tr>
                      <th className="px-3 py-2">Condition</th>
                      <th className="px-2 py-2 text-right">Female</th>
                      <th className="px-2 py-2 text-right">Male</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {report.impoverishedCitizenRows.map((row, idx) => (
                      <tr key={row.condition}>
                        <td className="px-3 py-1.5 text-foreground">{row.condition}</td>
                        <td className="px-1 py-1 text-right">
                          {numInput(row.female, (n) =>
                            setReport((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    impoverishedCitizenRows: prev.impoverishedCitizenRows.map((r, i) =>
                                      i === idx ? { ...r, female: n } : r,
                                    ),
                                  }
                                : prev,
                            ),
                          )}
                        </td>
                        <td className="px-1 py-1 text-right">
                          {numInput(row.male, (n) =>
                            setReport((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    impoverishedCitizenRows: prev.impoverishedCitizenRows.map((r, i) =>
                                      i === idx ? { ...r, male: n } : r,
                                    ),
                                  }
                                : prev,
                            ),
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>

              <div className="space-y-4">
                <Card className="overflow-hidden">
                  <div className="flex items-center justify-between border-b border-border bg-surface-muted/40 px-4 py-2.5">
                    <span className="text-xs font-semibold uppercase tracking-wider text-foreground">
                      ORC Clinics / FCHV
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                      Manual entry
                    </span>
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-surface-muted/20 text-[11px] uppercase text-muted">
                      <tr>
                        <th className="px-3 py-2">Program</th>
                        <th className="px-1 py-2 text-right">Plan</th>
                        <th className="px-1 py-2 text-right">Cond.</th>
                        <th className="px-1 py-2 text-right">Clients</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {report.orcFchvRows.map((row, idx) => (
                        <tr key={row.category}>
                          <td className="px-3 py-1.5 text-foreground">{row.category}</td>
                          <td className="px-1 py-1 text-right">
                            {numInput(row.planned, (n) =>
                              setReport((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      orcFchvRows: prev.orcFchvRows.map((r, i) =>
                                        i === idx ? { ...r, planned: n } : r,
                                      ),
                                    }
                                  : prev,
                              ),
                            )}
                          </td>
                          <td className="px-1 py-1 text-right">
                            {numInput(row.conducted, (n) =>
                              setReport((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      orcFchvRows: prev.orcFchvRows.map((r, i) =>
                                        i === idx ? { ...r, conducted: n } : r,
                                      ),
                                    }
                                  : prev,
                              ),
                            )}
                          </td>
                          <td className="px-1 py-1 text-right">
                            {numInput(row.clientsServed, (n) =>
                              setReport((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      orcFchvRows: prev.orcFchvRows.map((r, i) =>
                                        i === idx ? { ...r, clientsServed: n } : r,
                                      ),
                                    }
                                  : prev,
                              ),
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>

                <Card className="overflow-hidden">
                  <div className="border-b border-border bg-surface-muted/40 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-foreground">
                    Referrals (In / Out)
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-surface-muted/20 text-[11px] uppercase text-muted">
                      <tr>
                        <th className="px-3 py-2">Gender</th>
                        <th className="px-1 py-2 text-right">In</th>
                        <th className="px-1 py-2 text-right">OPD</th>
                        <th className="px-1 py-2 text-right">IPD</th>
                        <th className="px-1 py-2 text-right">ER</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {report.referralRows.map((row, idx) => (
                        <tr key={row.gender}>
                          <td className="px-3 py-1.5 font-medium text-foreground">{row.gender}</td>
                          <td className="px-1 py-1 text-right">
                            {numInput(row.referralIn, (n) =>
                              setReport((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      referralRows: prev.referralRows.map((r, i) =>
                                        i === idx ? { ...r, referralIn: n } : r,
                                      ),
                                    }
                                  : prev,
                              ),
                            )}
                          </td>
                          <td className="px-1 py-1 text-right">
                            {numInput(row.referredOutOpd, (n) =>
                              setReport((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      referralRows: prev.referralRows.map((r, i) =>
                                        i === idx ? { ...r, referredOutOpd: n } : r,
                                      ),
                                    }
                                  : prev,
                              ),
                            )}
                          </td>
                          <td className="px-1 py-1 text-right">
                            {numInput(row.referredOutIpd, (n) =>
                              setReport((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      referralRows: prev.referralRows.map((r, i) =>
                                        i === idx ? { ...r, referredOutIpd: n } : r,
                                      ),
                                    }
                                  : prev,
                              ),
                            )}
                          </td>
                          <td className="px-1 py-1 text-right">
                            {numInput(row.referredOutEmergency, (n) =>
                              setReport((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      referralRows: prev.referralRows.map((r, i) =>
                                        i === idx ? { ...r, referredOutEmergency: n } : r,
                                      ),
                                    }
                                  : prev,
                              ),
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              </div>
            </div>

            <Card className="p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <Input
                  label="Reference No."
                  placeholder="e.g. 2083/84-01"
                  value={meta.referenceNo}
                  onChange={(e) => updateMeta('referenceNo', e.target.value)}
                />
                <Input
                  label="Prepared by"
                  placeholder="Medical Records Officer"
                  value={meta.preparedBy}
                  onChange={(e) => updateMeta('preparedBy', e.target.value)}
                />
                <Input
                  label="Checked By"
                  placeholder="Hospital Administrator"
                  value={meta.checkedBy}
                  onChange={(e) => updateMeta('checkedBy', e.target.value)}
                />
                <Input
                  label="Approved By"
                  placeholder="Medical Director"
                  value={meta.approvedBy}
                  onChange={(e) => updateMeta('approvedBy', e.target.value)}
                />
              </div>
            </Card>
          </div>

          {/* RIGHT 5 COLS: Beds / Inpatient + 20 Diagnostic / Other Services */}
          <div className="space-y-4 xl:col-span-5">
            <Card className="p-4">
              <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-foreground">
                Beds &amp; Inpatient Summary (Auto from IPD)
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <Input
                  label="Sanctioned Beds"
                  type="number"
                  min={0}
                  value={String(report.sanctionedBeds)}
                  onChange={(e) =>
                    setReport((prev) =>
                      prev ? { ...prev, sanctionedBeds: Math.max(0, parseInt(e.target.value || '0', 10) || 0) } : prev,
                    )
                  }
                />
                <Input
                  label="Operational IPD"
                  type="number"
                  min={0}
                  value={String(report.operationalIpdBeds)}
                  onChange={(e) =>
                    setReport((prev) =>
                      prev
                        ? { ...prev, operationalIpdBeds: Math.max(0, parseInt(e.target.value || '0', 10) || 0) }
                        : prev,
                    )
                  }
                />
                <Input
                  label="Emergency Beds"
                  type="number"
                  min={0}
                  value={String(report.emergencyBeds)}
                  onChange={(e) =>
                    setReport((prev) =>
                      prev ? { ...prev, emergencyBeds: Math.max(0, parseInt(e.target.value || '0', 10) || 0) } : prev,
                    )
                  }
                />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <Input
                  label="Total Patients Admitted"
                  type="number"
                  min={0}
                  value={String(report.totalPatientsAdmitted)}
                  onChange={(e) =>
                    setReport((prev) =>
                      prev
                        ? { ...prev, totalPatientsAdmitted: Math.max(0, parseInt(e.target.value || '0', 10) || 0) }
                        : prev,
                    )
                  }
                />
                <Input
                  label="Total Inpatient Days"
                  type="number"
                  min={0}
                  value={String(report.totalInpatientDays)}
                  onChange={(e) =>
                    setReport((prev) =>
                      prev
                        ? { ...prev, totalInpatientDays: Math.max(0, parseInt(e.target.value || '0', 10) || 0) }
                        : prev,
                    )
                  }
                />
              </div>
            </Card>

            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-border bg-surface-muted/40 px-4 py-2.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-foreground">
                  Diagnostic / Other Services
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Auto from live records
                </span>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-muted/20 text-[11px] uppercase text-muted">
                  <tr>
                    <th className="px-3 py-2">Service</th>
                    <th className="px-2 py-2 text-center">Unit</th>
                    <th className="px-3 py-2 text-right">Number</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {report.diagnosticServices.map((d, idx) => (
                    <tr key={d.code} className="hover:bg-surface-muted/25">
                      <td className="px-3 py-1.5 text-foreground">{d.name}</td>
                      <td className="px-2 py-1.5 text-center text-muted">{d.unit}</td>
                      <td className="px-2 py-1 text-right">
                        {numInput(d.count, (n) =>
                          setReport((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  diagnosticServices: prev.diagnosticServices.map((item, i) =>
                                    i === idx ? { ...item, count: n } : item,
                                  ),
                                }
                              : prev,
                          ),
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>
        </div>
      ) : activeTab === 'ipd' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card className="p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">Bed Occupancy Rate (BOR)</div>
              <div className="mt-1 font-mono text-2xl font-bold text-foreground tabular-nums">
                {report.ipdOutcomes?.bedOccupancyRatePct ?? 0}%
              </div>
              <div className="mt-0.5 text-xs text-muted">
                {report.totalInpatientDays} inpatient days / {report.operationalIpdBeds} operational beds
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">Avg. Length of Stay (ALOS)</div>
              <div className="mt-1 font-mono text-2xl font-bold text-foreground tabular-nums">
                {report.ipdOutcomes?.averageLengthOfStayDays ?? 0} days
              </div>
              <div className="mt-0.5 text-xs text-muted">Across {report.totalPatientsAdmitted} admissions</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">Hospital Mortality Rate</div>
              <div className="mt-1 font-mono text-2xl font-bold text-foreground tabular-nums">
                {report.ipdOutcomes?.mortalityRatePct ?? 0}%
              </div>
              <div className="mt-0.5 text-xs text-muted">
                {(report.ipdOutcomes?.deathUnder48h ?? 0) + (report.ipdOutcomes?.deathOver48h ?? 0)} total deaths
              </div>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="border-b border-border bg-surface-muted/40 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-foreground">
              IPD Discharge Outcomes Breakdown (HMIS Annex B)
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-surface-muted/20 text-[11px] uppercase text-muted">
                <tr>
                  <th className="px-4 py-2.5">Outcome Category</th>
                  <th className="px-4 py-2.5 text-right">Patients</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {[
                  { label: 'Currently Admitted (Active Census)', val: report.ipdOutcomes?.currentlyAdmitted ?? 0 },
                  { label: 'Discharged / Recovered', val: report.ipdOutcomes?.dischargedRecovered ?? 0 },
                  { label: 'Referred / Transferred to Higher Center', val: report.ipdOutcomes?.transferredReferred ?? 0 },
                  { label: 'LAMA (Discharged Against Medical Advice)', val: report.ipdOutcomes?.lama ?? 0 },
                  { label: 'Absconded', val: report.ipdOutcomes?.absconded ?? 0 },
                  { label: 'Death (< 48 Hours of Admission)', val: report.ipdOutcomes?.deathUnder48h ?? 0 },
                  { label: 'Death (≥ 48 Hours of Admission)', val: report.ipdOutcomes?.deathOver48h ?? 0 },
                ].map((row) => (
                  <tr key={row.label} className="hover:bg-surface-muted/25">
                    <td className="px-4 py-2.5 font-medium text-foreground">{row.label}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-foreground">
                      {row.val}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      ) : activeTab === 'lab' ? (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-border bg-surface-muted/40 px-4 py-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Pathology &amp; Laboratory Department-Wise HMIS Tally (Annex C)
            </span>
            <span className="font-mono text-xs text-muted">{totalLabTests} total tests</span>
          </div>
          {!report.labDepartments || report.labDepartments.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted">
              No pathology lab tests recorded in this reporting period.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-muted/20 text-[11px] uppercase text-muted">
                  <tr>
                    <th className="px-4 py-2.5">Lab Department</th>
                    <th className="px-4 py-2.5 text-right">Tests Performed</th>
                    <th className="px-4 py-2.5 text-right">Female Patients</th>
                    <th className="px-4 py-2.5 text-right">Male Patients</th>
                    <th className="px-4 py-2.5 text-right">Total Patients</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {report.labDepartments.map((d) => (
                    <tr key={d.departmentName} className="hover:bg-surface-muted/25">
                      <td className="px-4 py-2.5 font-medium text-foreground">{d.departmentName}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-foreground">
                        {d.totalTests}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-muted">{d.femalePatients}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-muted">{d.malePatients}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-foreground">
                        {d.totalPatients}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : activeTab === 'dhis2' ? (
        <HmisDhis2Panel
          report={report}
          defaultPeriodCode={
            bsMonth !== 'CUSTOM'
              ? bsMonth.replace('-', '')
              : toDate.slice(0, 7).replace('-', '')
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="overflow-hidden">
            <div className="flex items-center gap-2 border-b border-border bg-surface-muted/40 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-foreground">
              <Stethoscope className="h-4 w-4 text-primary" />
              Top Clinical Morbidity / Diagnoses (Annex D)
            </div>
            {!report.topMorbidity || report.topMorbidity.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">
                No clinical diagnoses recorded in this reporting period.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-muted/20 text-[11px] uppercase text-muted">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Diagnosis</th>
                    <th className="px-3 py-2 text-right">Female</th>
                    <th className="px-3 py-2 text-right">Male</th>
                    <th className="px-3 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {report.topMorbidity.map((m, i) => (
                    <tr key={m.diagnosis} className="hover:bg-surface-muted/25">
                      <td className="px-3 py-2 font-mono text-muted">{i + 1}</td>
                      <td className="px-3 py-2 font-medium text-foreground">{m.diagnosis}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-muted">{m.female}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-muted">{m.male}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-foreground">
                        {m.total}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>

          <Card className="overflow-hidden">
            <div className="flex items-center gap-2 border-b border-border bg-surface-muted/40 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-foreground">
              <Activity className="h-4 w-4 text-primary" />
              Specialty &amp; Department Service Volume
            </div>
            {!report.specialtyBreakdown || report.specialtyBreakdown.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">
                No clinical encounters recorded in this reporting period.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-muted/20 text-[11px] uppercase text-muted">
                  <tr>
                    <th className="px-3 py-2">Specialty / Department</th>
                    <th className="px-3 py-2 text-right">Visits / Orders</th>
                    <th className="px-3 py-2 text-right">Procedures / Tests</th>
                    <th className="px-3 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {report.specialtyBreakdown.map((s) => (
                    <tr key={s.specialty} className="hover:bg-surface-muted/25">
                      <td className="px-3 py-2 font-medium text-foreground">{s.specialty}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-muted">{s.consultations}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-muted">
                        {s.proceduresOrSessions}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-foreground">
                        {s.totalEncounters}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
