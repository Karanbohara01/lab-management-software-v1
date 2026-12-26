import { useState } from 'react';
import { BarChart3, Building2, Users } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { formatMoney } from '@/lib/money';
import type { HrAnalytics } from './types';

function compactNpr(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 10000000) return `${(v / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `${(v / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${(v / 1000).toFixed(0)}k`;
  return v.toFixed(0);
}

export function HrAnalyticsPanel({ analytics }: { analytics: HrAnalytics | null }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (!analytics) return null;

  const trend = analytics.payrollTrend;
  const maxVal = Math.max(1, ...trend.map((t) => Math.max(t.totalCost, t.grossSalary, t.netSalary)));
  const chartW = 540;
  const chartH = 190;
  const padL = 48;
  const padR = 14;
  const padT = 16;
  const padB = 28;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const stepX = trend.length > 0 ? plotW / trend.length : plotW;
  const hovered = hoverIdx != null && trend[hoverIdx] ? trend[hoverIdx] : null;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Monthly Payroll Cost Trend Chart */}
      <Card className="lg:col-span-7">
        <CardHeader
          title="Payroll Cost & Net Disbursement Trend"
          description={
            hovered
              ? `${hovered.periodLabel} (${hovered.headcount} staff) · Total Cost ${formatMoney(hovered.totalCost)} · Net ${formatMoney(hovered.netSalary)}`
              : `Last ${trend.length} payroll runs · Avg monthly salary ${formatMoney(analytics.averageSalary)}`
          }
          action={
            <div className="flex items-center gap-3 text-[10px] font-semibold text-muted">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-slate-800 dark:bg-slate-200" /> Total Cost
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-emerald-500" /> Net Pay
              </span>
            </div>
          }
        />
        <CardBody className="pt-1">
          {trend.length === 0 ? (
            <div className="flex h-[180px] flex-col items-center justify-center gap-1 text-xs text-muted">
              <BarChart3 className="h-5 w-5 opacity-40" />
              <span>Run your first monthly payroll to unlock cost trend analytics.</span>
            </div>
          ) : (
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="h-[190px] w-full overflow-visible">
              {[0, 0.5, 1].map((t) => {
                const y = padT + plotH * (1 - t);
                return (
                  <g key={t}>
                    <line
                      x1={padL}
                      x2={chartW - padR}
                      y1={y}
                      y2={y}
                      stroke="currentColor"
                      strokeOpacity={0.08}
                      strokeDasharray={t === 0 ? undefined : '3 3'}
                    />
                    <text x={padL - 6} y={y + 3} textAnchor="end" className="fill-muted text-[9px] font-mono">
                      {compactNpr(maxVal * t)}
                    </text>
                  </g>
                );
              })}

              {trend.map((pt, idx) => {
                const cx = padL + stepX * idx + stepX / 2;
                const bw = Math.min(20, Math.max(8, stepX * 0.28));
                const costH = (pt.totalCost / maxVal) * plotH;
                const netH = (pt.netSalary / maxVal) * plotH;
                const isHov = hoverIdx === idx;
                return (
                  <g
                    key={pt.periodLabel + idx}
                    onMouseEnter={() => setHoverIdx(idx)}
                    onMouseLeave={() => setHoverIdx(null)}
                    className="cursor-pointer"
                  >
                    {isHov && (
                      <rect
                        x={padL + stepX * idx + 2}
                        y={padT}
                        width={stepX - 4}
                        height={plotH}
                        rx={6}
                        className="fill-surface-muted/70"
                      />
                    )}
                    <rect
                      x={cx - bw - 1.5}
                      y={padT + plotH - costH}
                      width={bw}
                      height={Math.max(2, costH)}
                      rx={3}
                      className="fill-slate-800 dark:fill-slate-200 transition-opacity"
                      opacity={isHov ? 1 : 0.85}
                    />
                    <rect
                      x={cx + 1.5}
                      y={padT + plotH - netH}
                      width={bw}
                      height={Math.max(2, netH)}
                      rx={3}
                      className="fill-emerald-500 transition-opacity"
                      opacity={isHov ? 1 : 0.85}
                    />
                    <text
                      x={cx}
                      y={chartH - 8}
                      textAnchor="middle"
                      className={`text-[9px] font-medium ${isHov ? 'fill-foreground font-bold' : 'fill-muted'}`}
                    >
                      {pt.periodLabel.length > 10 ? pt.periodLabel.slice(0, 10) : pt.periodLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </CardBody>
      </Card>

      {/* Department Headcount & Payroll Share */}
      <Card className="lg:col-span-5">
        <CardHeader
          title="Department Headcount & Salary Share"
          description={`${analytics.activeHeadcount} active staff · ${analytics.employmentMix.map((m) => `${m.count} ${m.employmentType.replace('_', ' ')}`).join(' · ')}`}
        />
        <CardBody className="space-y-2.5 pt-1">
          {analytics.departmentBreakdown.length === 0 ? (
            <div className="flex h-[160px] flex-col items-center justify-center gap-1 text-xs text-muted">
              <Building2 className="h-5 w-5 opacity-40" />
              <span>No active staff assigned to departments yet.</span>
            </div>
          ) : (
            analytics.departmentBreakdown.slice(0, 6).map((d) => (
              <div key={d.department} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-foreground truncate">
                    <Users className="h-3 w-3 text-muted shrink-0" />
                    <span className="truncate">{d.department}</span>
                    <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-muted">
                      {d.headcount}
                    </span>
                  </span>
                  <span className="font-mono font-semibold tabular-nums shrink-0 ml-2">
                    {formatMoney(d.monthlyPayroll)}{' '}
                    <span className="text-[10px] text-muted">({d.percent}%)</span>
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="h-full rounded-full bg-foreground/80"
                    style={{ width: `${Math.min(100, Math.max(4, d.percent))}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </CardBody>
      </Card>
    </div>
  );
}
