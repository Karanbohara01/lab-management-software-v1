import { useCallback, useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Printer, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { hmisApi, type HmisMonthlyReport } from './api';
import { exportHmisCsv, printHmisGovernmentReport, type HmisHeaderOverrides } from './hmisPrint';

const META_STORAGE_KEY = 'lims.hmis.header.meta.v1';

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
    facilityType: 'Hospital / Clinic',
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
  const [fromDate, setFromDate] = useState(initial.from);
  const [toDate, setToDate] = useState(initial.to);
  const [report, setReport] = useState<HmisMonthlyReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [meta, setMeta] = useState<HmisHeaderOverrides>(loadSavedMeta);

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
      className="w-16 rounded border border-transparent bg-transparent px-1.5 py-1 text-right font-mono text-xs text-foreground hover:border-border focus:border-primary focus:bg-surface focus:outline-none tabular-nums"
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

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Nepal HMIS 9.4 — Monthly Hospital Services Report
          </h1>
          <p className="mt-0.5 text-xs text-muted">
            Auto-populated from live OPD, IPD, Lab, Radiology, Procedures, Dental, Dermatology &amp; Physiotherapy records. Click any cell to adjust before printing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              const r = monthRange(0);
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
            Print Official HMIS (A4 Landscape)
          </Button>
        </div>
      </div>

      {/* Period & Palika Submission Header */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          <Input label="From Date" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          <Input label="To Date" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          <Input
            label="Reporting To (Palika / RM)"
            placeholder="e.g. Budhiganga RM, Morang"
            value={meta.reportingTo}
            onChange={(e) => updateMeta('reportingTo', e.target.value)}
          />
          <Input
            label="HF Code (HMIS Facility Code)"
            placeholder="e.g. 05-014-001"
            value={meta.hfCode}
            onChange={(e) => updateMeta('hfCode', e.target.value)}
          />
          <Input
            label="Facility Type"
            placeholder="Hospital / Clinic / Polyclinic"
            value={meta.facilityType}
            onChange={(e) => updateMeta('facilityType', e.target.value)}
          />
          <Input
            label="Reference No."
            placeholder="e.g. 2083/84-01"
            value={meta.referenceNo}
            onChange={(e) => updateMeta('referenceNo', e.target.value)}
          />
        </div>
      </Card>

      {!report ? (
        <Card className="p-10 text-center text-sm text-muted">
          {loading ? 'Aggregating live hospital data across all modules…' : 'Select a reporting period to generate HMIS 9.4.'}
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* LEFT 7 COLS: Age x Gender + Impoverished Citizen + ORC + Referrals */}
          <div className="space-y-4 xl:col-span-7">
            {/* Hospital Services & Emergency Matrix */}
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

            {/* Impoverished Citizen & Referrals */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Card className="overflow-hidden">
                <div className="border-b border-border bg-surface-muted/40 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-foreground">
                  Free Service — Impoverished Citizen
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
                  <div className="border-b border-border bg-surface-muted/40 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-foreground">
                    ORC Clinics / FCHV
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

            {/* Signatories */}
            <Card className="p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
              <div className="border-b border-border bg-surface-muted/40 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-foreground">
                Diagnostic / Other Services (Auto-Counted)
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
      )}
    </div>
  );
}
