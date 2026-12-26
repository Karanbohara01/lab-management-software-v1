import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileCheck2,
  Plus,
  Printer,
  RefreshCw,
  Sparkles,
  Trash2,
  UserMinus,
} from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { hrApi } from './api';
import type {
  DutyRosterEntry,
  ExitSettlement,
  ExitSettlementPreview,
  HrEmployee,
  HrHoliday,
  RosterShiftCode,
} from './types';

type SubTab = 'roster' | 'holidays' | 'exit';

const SHIFT_CYCLE: RosterShiftCode[] = ['DAY', 'MORNING', 'EVENING', 'NIGHT', 'ON_CALL', 'WEEK_OFF'];

const SHIFT_STYLE: Record<string, { short: string; cls: string }> = {
  MORNING: { short: 'AM', cls: 'bg-sky-500/15 text-sky-700 border-sky-500/30 dark:text-sky-300' },
  DAY: { short: 'DAY', cls: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300' },
  EVENING: { short: 'PM', cls: 'bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300' },
  NIGHT: { short: 'NGT', cls: 'bg-indigo-500/15 text-indigo-700 border-indigo-500/30 dark:text-indigo-300' },
  ON_CALL: { short: 'CALL', cls: 'bg-rose-500/15 text-rose-700 border-rose-500/30 dark:text-rose-300' },
  WEEK_OFF: { short: 'OFF', cls: 'bg-surface-muted text-muted border-border' },
};

function startOfWeekSunday(isoDate: string): Date {
  const d = new Date(`${isoDate}T00:00:00`);
  const diff = d.getDay();
  d.setDate(d.getDate() - diff);
  return d;
}

function addDays(base: Date, days: number): string {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

interface Props {
  employees: HrEmployee[];
  canManage: boolean;
  canPayroll: boolean;
  onHrChanged: () => void;
}

export function HrEnterprisePanel({ employees, canManage, canPayroll, onHrChanged }: Props) {
  const toast = useToast();
  const [subTab, setSubTab] = useState<SubTab>('roster');
  const [loading, setLoading] = useState(false);

  // Roster state
  const [weekStart, setWeekStart] = useState<string>(() =>
    addDays(startOfWeekSunday(new Date().toISOString().slice(0, 10)), 0),
  );
  const [roster, setRoster] = useState<DutyRosterEntry[]>([]);
  const weekDates = useMemo(() => {
    const base = new Date(`${weekStart}T00:00:00`);
    return Array.from({ length: 7 }, (_, i) => {
      const iso = addDays(base, i);
      const dt = new Date(`${iso}T00:00:00`);
      return {
        iso,
        day: dt.toLocaleDateString('en-US', { weekday: 'short' }),
        num: dt.getDate(),
      };
    });
  }, [weekStart]);

  const activeEmployees = useMemo(() => employees.filter((e) => e.status === 'ACTIVE'), [employees]);

  // Holidays state
  const [holidayYear, setHolidayYear] = useState<number>(new Date().getFullYear());
  const [holidays, setHolidays] = useState<HrHoliday[]>([]);
  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const [holForm, setHolForm] = useState({
    holidayDate: new Date().toISOString().slice(0, 10),
    name: '',
    holidayType: 'NATIONAL',
    paidHoliday: true,
    notes: '',
  });

  // Exit F&F state
  const [settlements, setSettlements] = useState<ExitSettlement[]>([]);
  const [showExitModal, setShowExitModal] = useState(false);
  const [exitEmpId, setExitEmpId] = useState('');
  const [exitDate, setExitDate] = useState(new Date().toISOString().slice(0, 10));
  const [exitType, setExitType] = useState('RESIGNATION');
  const [exitPreview, setExitPreview] = useState<ExitSettlementPreview | null>(null);
  const [exitForm, setExitForm] = useState({
    finalMonthSalary: '0',
    unusedLeaveDays: '0',
    leaveEncashmentAmount: '0',
    gratuityAmount: '0',
    otherDues: '0',
    advanceDeduction: '0',
    tdsDeduction: '0',
    otherDeductions: '0',
    paymentMethod: 'BANK_TRANSFER',
    settleImmediately: true,
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (subTab === 'roster') {
        const from = weekDates[0]?.iso;
        const to = weekDates[6]?.iso;
        setRoster(await hrApi.listRoster(from, to));
      } else if (subTab === 'holidays') {
        setHolidays(await hrApi.listHolidays(holidayYear));
      } else if (subTab === 'exit') {
        setSettlements(await hrApi.listExitSettlements());
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to load HR operations data');
    } finally {
      setLoading(false);
    }
  }, [subTab, weekDates, holidayYear, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const rosterLookup = useMemo(() => {
    const m = new Map<string, DutyRosterEntry>();
    for (const r of roster) {
      m.set(`${r.employeeId}:${r.rosterDate}`, r);
    }
    return m;
  }, [roster]);

  const handleCycleCell = async (emp: HrEmployee, isoDate: string) => {
    if (!canManage) return;
    const existing = rosterLookup.get(`${emp.id}:${isoDate}`);
    const curIdx = existing ? SHIFT_CYCLE.indexOf(existing.shiftCode as RosterShiftCode) : -1;
    const nextShift = SHIFT_CYCLE[(curIdx + 1) % SHIFT_CYCLE.length] ?? 'DAY';
    try {
      await hrApi.assignRosterBatch([
        {
          employeeId: emp.id,
          rosterDate: isoDate,
          shiftCode: nextShift,
          wardOrStation: emp.departmentName || emp.departmentCode || 'General',
        },
      ]);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to update shift');
    }
  };

  const handleCopyPrevWeek = async () => {
    try {
      const res = await hrApi.copyPreviousWeekRoster(weekStart);
      toast.success(`Copied ${res.length} shift assignments from previous week`);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to copy previous week roster');
    }
  };

  const handleSyncTodayAttendance = async () => {
    const today = new Date().toISOString().slice(0, 10);
    try {
      const res = await hrApi.syncRosterToAttendance(today);
      toast.success(`Synced ${res.syncedCount} scheduled shifts to today's attendance (${res.skippedExisting} already marked)`);
      onHrChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to sync roster to attendance');
    }
  };

  const handleSaveHoliday = async () => {
    try {
      await hrApi.saveHoliday({
        holidayDate: holForm.holidayDate,
        name: holForm.name.trim(),
        holidayType: holForm.holidayType,
        paidHoliday: holForm.paidHoliday,
        notes: holForm.notes.trim() || undefined,
      });
      toast.success('Holiday saved');
      setShowHolidayModal(false);
      setHolForm((f) => ({ ...f, name: '', notes: '' }));
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to save holiday');
    }
  };

  const handleSeedNepalHolidays = async () => {
    try {
      const res = await hrApi.seedNepalHolidays(holidayYear);
      toast.success(`Loaded ${res.length} Nepal national & festival holidays for ${holidayYear}`);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to seed Nepal holidays');
    }
  };

  const handleLoadExitPreview = async (empIdStr: string, dt: string) => {
    setExitEmpId(empIdStr);
    if (!empIdStr) {
      setExitPreview(null);
      return;
    }
    try {
      const p = await hrApi.previewExitSettlement(Number(empIdStr), dt);
      setExitPreview(p);
      setExitForm((f) => ({
        ...f,
        finalMonthSalary: String(p.finalMonthSalary),
        unusedLeaveDays: String(p.unusedLeaveDays),
        leaveEncashmentAmount: String(p.leaveEncashmentAmount),
        gratuityAmount: String(p.gratuityAmount),
        advanceDeduction: String(p.outstandingAdvance),
        tdsDeduction: String(p.suggestedTds),
      }));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to calculate F&F preview');
    }
  };

  const computedNetFnf = useMemo(() => {
    const gross =
      Number(exitForm.finalMonthSalary || 0) +
      Number(exitForm.leaveEncashmentAmount || 0) +
      Number(exitForm.gratuityAmount || 0) +
      Number(exitForm.otherDues || 0);
    const ded =
      Number(exitForm.advanceDeduction || 0) +
      Number(exitForm.tdsDeduction || 0) +
      Number(exitForm.otherDeductions || 0);
    return Math.max(0, gross - ded);
  }, [exitForm]);

  const handleCreateExit = async () => {
    if (!exitEmpId) return;
    try {
      const saved = await hrApi.createExitSettlement({
        employeeId: Number(exitEmpId),
        exitDate,
        exitType,
        finalMonthSalary: Number(exitForm.finalMonthSalary || 0),
        unusedLeaveDays: Number(exitForm.unusedLeaveDays || 0),
        leaveEncashmentAmount: Number(exitForm.leaveEncashmentAmount || 0),
        gratuityAmount: Number(exitForm.gratuityAmount || 0),
        otherDues: Number(exitForm.otherDues || 0),
        advanceDeduction: Number(exitForm.advanceDeduction || 0),
        tdsDeduction: Number(exitForm.tdsDeduction || 0),
        otherDeductions: Number(exitForm.otherDeductions || 0),
        paymentMethod: exitForm.paymentMethod,
        settleImmediately: exitForm.settleImmediately,
        notes: exitForm.notes.trim() || undefined,
      });
      toast.success(`Saved F&F settlement ${saved.settlementNumber} (${saved.status})`);
      setShowExitModal(false);
      setExitEmpId('');
      setExitPreview(null);
      await loadData();
      onHrChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to save exit settlement');
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-tab pill bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-surface p-1">
          {[
            { key: 'roster' as const, label: '24/7 Duty Roster', icon: CalendarClock },
            { key: 'holidays' as const, label: 'Nepal Holiday Calendar', icon: Calendar },
            { key: 'exit' as const, label: 'Full & Final (F&F) Exit', icon: UserMinus },
          ].map((item) => {
            const Icon = item.icon;
            const active = subTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSubTab(item.key)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-foreground text-surface shadow-sm'
                    : 'text-muted hover:text-foreground hover:bg-surface-muted/60'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
        <Button size="sm" variant="ghost" onClick={() => void loadData()} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </div>

      {/* 1. 24/7 HOSPITAL DUTY ROSTER PLANNER */}
      {subTab === 'roster' && (
        <Card>
          <CardHeader
            title="24/7 Hospital Duty Roster & Shift Grid"
            description="Click any shift cell to cycle Morning (AM) → Day → Evening (PM) → Night (NGT) → On-Call → Week-Off."
            action={
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setWeekStart(addDays(new Date(`${weekStart}T00:00:00`), -7))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <span className="rounded-lg border border-border bg-surface-muted/50 px-2.5 py-1 font-mono text-[11px] font-semibold">
                  {weekDates[0]?.iso} → {weekDates[6]?.iso}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setWeekStart(addDays(new Date(`${weekStart}T00:00:00`), 7))}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
                {canManage && (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => void handleCopyPrevWeek()}>
                      <Copy className="h-3.5 w-3.5" /> Copy Last Week
                    </Button>
                    <Button size="sm" onClick={() => void handleSyncTodayAttendance()}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Sync Today
                    </Button>
                  </>
                )}
                <Button size="sm" variant="ghost" onClick={() => window.print()}>
                  <Printer className="h-3.5 w-3.5" />
                </Button>
              </div>
            }
          />
          <CardBody className="p-0">
            {activeEmployees.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">No active staff available for roster planning.</div>
            ) : (
              <div className="hidden lg:block">
                <table className="w-full table-fixed text-xs">
                  <thead className="border-b border-border bg-surface-muted/50 text-[10px] font-semibold uppercase tracking-wider text-muted">
                    <tr>
                      <th className="w-[23%] px-3 py-2.5 text-left">Staff & Department</th>
                      {weekDates.map((d) => (
                        <th key={d.iso} className="w-[11%] px-1.5 py-2 text-center">
                          <div>{d.day}</div>
                          <div className="font-mono text-[11px] text-foreground">{d.num}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {activeEmployees.map((emp) => (
                      <tr key={emp.id} className="hover:bg-surface-muted/20">
                        <td className="px-3 py-2">
                          <div className="font-semibold text-foreground truncate">{emp.fullName}</div>
                          <div className="truncate text-[10px] text-muted">
                            {emp.designation}
                            {emp.departmentName ? ` · ${emp.departmentName}` : ''}
                          </div>
                        </td>
                        {weekDates.map((d) => {
                          const entry = rosterLookup.get(`${emp.id}:${d.iso}`);
                          const code = entry?.shiftCode ?? '';
                          const style = code ? SHIFT_STYLE[code] : null;
                          return (
                            <td key={d.iso} className="px-1 py-1.5 text-center">
                              <button
                                type="button"
                                disabled={!canManage}
                                onClick={() => void handleCycleCell(emp, d.iso)}
                                className={`w-full rounded-md border px-1.5 py-1.5 font-mono text-[10px] font-bold transition ${
                                  style
                                    ? style.cls
                                    : 'border-dashed border-border/70 text-muted/60 hover:border-foreground/40 hover:text-foreground'
                                }`}
                                title={entry ? `${entry.shiftCode} (click to cycle)` : 'Click to assign shift'}
                              >
                                {style ? style.short : '—'}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Mobile/Tablet Roster Cards */}
            <div className="divide-y divide-border lg:hidden">
              {activeEmployees.map((emp) => (
                <div key={emp.id} className="p-3 space-y-2">
                  <div>
                    <div className="text-xs font-bold">{emp.fullName}</div>
                    <div className="text-[11px] text-muted">{emp.designation}</div>
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {weekDates.map((d) => {
                      const entry = rosterLookup.get(`${emp.id}:${d.iso}`);
                      const style = entry ? SHIFT_STYLE[entry.shiftCode] : null;
                      return (
                        <button
                          key={d.iso}
                          type="button"
                          disabled={!canManage}
                          onClick={() => void handleCycleCell(emp, d.iso)}
                          className={`rounded border py-1 text-center text-[9px] font-bold ${
                            style ? style.cls : 'border-dashed border-border text-muted'
                          }`}
                        >
                          <div>{d.day.slice(0, 2)}</div>
                          <div className="font-mono">{style ? style.short : '·'}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      )}

      {/* 2. NEPAL PUBLIC & CLINIC HOLIDAY CALENDAR */}
      {subTab === 'holidays' && (
        <Card>
          <CardHeader
            title={`Nepal Public & Clinic Holiday Calendar (${holidayYear})`}
            description="Paid national & festival holidays used for accurate leave counting and working-day calculations."
            action={
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={holidayYear}
                  onChange={(e) => setHolidayYear(Number(e.target.value))}
                  className="h-8 rounded-lg border border-border bg-surface px-2.5 font-mono text-xs"
                >
                  {[new Date().getFullYear() - 1, new Date().getFullYear(), new Date().getFullYear() + 1].map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
                {canManage && (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => void handleSeedNepalHolidays()}>
                      <Sparkles className="h-3.5 w-3.5" /> Seed Nepal Holidays
                    </Button>
                    <Button size="sm" onClick={() => setShowHolidayModal(true)}>
                      <Plus className="h-3.5 w-3.5" /> Add Holiday
                    </Button>
                  </>
                )}
              </div>
            }
          />
          <CardBody className="p-0">
            {holidays.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">
                No holidays configured for {holidayYear}. Click <strong>Seed Nepal Holidays</strong> to populate standard national &amp; festival dates.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {holidays.map((h) => (
                  <div key={h.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="rounded-lg border border-border bg-surface-muted/50 px-2 py-1 font-mono font-bold">
                        {h.holidayDate}
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-foreground truncate">{h.name}</div>
                        {h.notes && <div className="text-[11px] text-muted truncate">{h.notes}</div>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge tone={h.holidayType === 'FESTIVAL' ? 'warning' : 'info'}>{h.holidayType}</Badge>
                      {h.paidHoliday && <Badge tone="success">PAID</Badge>}
                      {canManage && (
                        <button
                          type="button"
                          className="text-muted hover:text-rose-600"
                          onClick={async () => {
                            await hrApi.deleteHoliday(h.id);
                            toast.success('Holiday deleted');
                            void loadData();
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* 3. FULL & FINAL (F&F) EXIT SETTLEMENTS */}
      {subTab === 'exit' && (
        <Card>
          <CardHeader
            title="Full & Final (F&F) Exit Settlements"
            description="Auto-calculates final prorated salary, unused leave encashment, 8.33% gratuity (non-SSF), advance recovery & auto-posts GL voucher."
            action={
              canPayroll && (
                <Button size="sm" onClick={() => setShowExitModal(true)}>
                  <Plus className="h-3.5 w-3.5" /> New F&amp;F Settlement
                </Button>
              )
            }
          />
          <CardBody className="p-0">
            {settlements.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">
                No exit settlements recorded yet. Calculate Leave Encashment &amp; Gratuity cleanly when staff resign or retire.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {settlements.map((s) => (
                  <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-primary">{s.settlementNumber}</span>
                        <span className="font-semibold text-foreground">{s.employeeName}</span>
                        <Badge tone={s.status === 'SETTLED' ? 'success' : 'warning'}>{s.status}</Badge>
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted">
                        Exit: {s.exitDate} ({s.exitType}) · Final Sal {formatMoney(s.finalMonthSalary)} · Leave Enc ({s.unusedLeaveDays}d){' '}
                        {formatMoney(s.leaveEncashmentAmount)} · Gratuity {formatMoney(s.gratuityAmount)}
                        {s.advanceDeduction > 0 ? ` · Adv Ded -${formatMoney(s.advanceDeduction)}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right font-mono">
                        <div className="text-sm font-bold">{formatMoney(s.netPayable)}</div>
                        <div className="text-[10px] text-muted">{s.paymentMethod || 'BANK'}</div>
                      </div>
                      {s.status !== 'SETTLED' && canPayroll && (
                        <Button
                          size="sm"
                          onClick={async () => {
                            await hrApi.settleExitSettlement(s.id, s.paymentMethod || 'BANK_TRANSFER');
                            toast.success(`Settled ${s.settlementNumber} & posted GL voucher`);
                            void loadData();
                            onHrChanged();
                          }}
                        >
                          <FileCheck2 className="h-3.5 w-3.5" /> Settle &amp; Post GL
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* ADD HOLIDAY MODAL */}
      <Modal open={showHolidayModal} onClose={() => setShowHolidayModal(false)} title="Add Public / Clinic Holiday">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-semibold text-muted">Date</label>
              <Input
                type="date"
                value={holForm.holidayDate}
                onChange={(e) => setHolForm({ ...holForm, holidayDate: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted">Category</label>
              <select
                value={holForm.holidayType}
                onChange={(e) => setHolForm({ ...holForm, holidayType: e.target.value })}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs"
              >
                <option value="NATIONAL">National Holiday</option>
                <option value="FESTIVAL">Festival (Dashain/Tihar)</option>
                <option value="CLINIC">Clinic Anniversary / Local</option>
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-muted">Holiday Name</label>
            <Input
              value={holForm.name}
              onChange={(e) => setHolForm({ ...holForm, name: e.target.value })}
              placeholder="Vijaya Dashami"
            />
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={holForm.paidHoliday}
              onChange={(e) => setHolForm({ ...holForm, paidHoliday: e.target.checked })}
            />
            Paid Holiday (Nepal Labor Act 2074)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setShowHolidayModal(false)}>Cancel</Button>
            <Button onClick={() => void handleSaveHoliday()} disabled={!holForm.name.trim()}>Save Holiday</Button>
          </div>
        </div>
      </Modal>

      {/* NEW F&F EXIT SETTLEMENT MODAL */}
      <Modal open={showExitModal} onClose={() => setShowExitModal(false)} title="Full & Final (F&F) Exit Settlement" size="lg">
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-1">
              <label className="text-xs font-semibold text-muted">Staff Member</label>
              <select
                value={exitEmpId}
                onChange={(e) => void handleLoadExitPreview(e.target.value, exitDate)}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs"
              >
                <option value="">Select employee…</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} ({e.employeeCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted">Exit Date</label>
              <Input
                type="date"
                value={exitDate}
                onChange={(e) => {
                  setExitDate(e.target.value);
                  if (exitEmpId) void handleLoadExitPreview(exitEmpId, e.target.value);
                }}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted">Exit Type</label>
              <select
                value={exitType}
                onChange={(e) => setExitType(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs"
              >
                <option value="RESIGNATION">Resignation</option>
                <option value="RETIREMENT">Retirement</option>
                <option value="CONTRACT_END">Contract Completion</option>
                <option value="TERMINATION">Termination</option>
              </select>
            </div>
          </div>

          {exitPreview && (
            <div className="rounded-lg border border-border bg-surface-muted/40 p-2.5 text-[11px] text-muted">
              Tenure: <strong className="text-foreground">{exitPreview.completedMonths} months</strong> (joined {exitPreview.joinDate}) ·{' '}
              {exitPreview.ssfEnrolled
                ? 'SSF-enrolled (gratuity covered under 20% employer SSF)'
                : 'Non-SSF (8.33% Labor Act gratuity auto-computed)'}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div>
              <label className="text-[11px] font-semibold text-muted">Final Prorated Sal</label>
              <Input type="number" value={exitForm.finalMonthSalary} onChange={(e) => setExitForm({ ...exitForm, finalMonthSalary: e.target.value })} />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-muted">Leave Encashment</label>
              <Input type="number" value={exitForm.leaveEncashmentAmount} onChange={(e) => setExitForm({ ...exitForm, leaveEncashmentAmount: e.target.value })} />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-muted">Gratuity (8.33%)</label>
              <Input type="number" value={exitForm.gratuityAmount} onChange={(e) => setExitForm({ ...exitForm, gratuityAmount: e.target.value })} />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-muted">Other Dues</label>
              <Input type="number" value={exitForm.otherDues} onChange={(e) => setExitForm({ ...exitForm, otherDues: e.target.value })} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div>
              <label className="text-[11px] font-semibold text-muted">Advance Recovery (-)</label>
              <Input type="number" value={exitForm.advanceDeduction} onChange={(e) => setExitForm({ ...exitForm, advanceDeduction: e.target.value })} />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-muted">F&amp;F TDS (-)</label>
              <Input type="number" value={exitForm.tdsDeduction} onChange={(e) => setExitForm({ ...exitForm, tdsDeduction: e.target.value })} />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-muted">Other Deductions (-)</label>
              <Input type="number" value={exitForm.otherDeductions} onChange={(e) => setExitForm({ ...exitForm, otherDeductions: e.target.value })} />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-muted">Payment Mode</label>
              <select
                value={exitForm.paymentMethod}
                onChange={(e) => setExitForm({ ...exitForm, paymentMethod: e.target.value })}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2 text-xs"
              >
                <option value="BANK_TRANSFER">Bank (1020)</option>
                <option value="CASH">Cash (1010)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-border bg-surface-muted/40 px-3.5 py-2.5">
            <span className="text-xs font-semibold text-muted">Net Full &amp; Final Payable</span>
            <span className="font-mono text-lg font-black text-foreground">{formatMoney(computedNetFnf)}</span>
          </div>

          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={exitForm.settleImmediately}
              onChange={(e) => setExitForm({ ...exitForm, settleImmediately: e.target.checked })}
            />
            Settle immediately, mark employee exited, close recovered advances &amp; auto-post GL voucher (DR 5030 / CR Bank + 1160 + 2110)
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setShowExitModal(false)}>Cancel</Button>
            <Button onClick={() => void handleCreateExit()} disabled={!exitEmpId}>
              {exitForm.settleImmediately ? 'Settle F&F & Post GL' : 'Save Draft'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
