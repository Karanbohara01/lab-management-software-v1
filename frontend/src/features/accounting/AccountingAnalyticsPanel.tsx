import { useState } from 'react';
import { ArrowUpRight, BarChart3, Landmark, PieChart, TrendingUp } from 'lucide-react';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/cn';
import type { AccountingAnalytics } from './types';

function compactNpr(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(v / 1_000).toFixed(0)}k`;
  return String(Math.round(v));
}

export function AccountingAnalyticsPanel({
  analytics,
  months,
  onMonthsChange,
  onDrillAccount,
}: {
  analytics: AccountingAnalytics | null;
  months: number;
  onMonthsChange: (m: number) => void;
  onDrillAccount: (accountId: number) => void;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!analytics) return null;

  const trend = analytics.monthlyTrend;
  const activeIdx = hoverIdx !== null && trend[hoverIdx] ? hoverIdx : Math.max(0, trend.length - 1);
  const activePt = trend[activeIdx];

  // SVG dimensions for Monthly Income vs Expense grouped bar + Net Profit trend line
  const W = 640;
  const H = 210;
  const padL = 46;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxVal = Math.max(1000, ...trend.flatMap((p) => [p.income, p.expense, Math.abs(p.netProfit)]));
  const stepX = plotW / Math.max(1, trend.length);
  const barW = Math.min(22, Math.max(10, stepX * 0.28));

  const yFor = (val: number) => padT + plotH - (Math.max(0, val) / maxVal) * plotH;
  const netPts = trend
    .map((p, i) => `${(padL + (i + 0.5) * stepX).toFixed(1)},${yFor(Math.max(0, p.netProfit)).toFixed(1)}`)
    .join(' ');

  const maxLiq = Math.max(1, ...analytics.liquidityAccounts.map((l) => Math.abs(l.balance)));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* 1. Monthly Income vs Expense & Net Profit Trend Chart */}
        <div className="xl:col-span-8 rounded-xl border border-border bg-surface p-4 shadow-card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-muted text-muted-foreground">
                <BarChart3 className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Income vs Expense Trend · FY {analytics.fiscalYearCode}
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Hover any month to inspect exact revenue, expense, and net profit margin
                </p>
              </div>
            </div>

            <div className="inline-flex rounded-lg border border-border bg-surface-subtle p-0.5 text-[11px]">
              {[3, 6, 12].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onMonthsChange(m)}
                  className={cn(
                    'rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer',
                    months === m ? 'bg-surface text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {m}M
                </button>
              ))}
            </div>
          </div>

          {/* Hover Scrub Summary Strip */}
          {activePt && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-subtle px-3 py-2 text-xs">
              <span className="font-semibold text-foreground">{activePt.label}</span>
              <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-emerald-500" />
                  <span className="font-sans text-[11px] text-muted-foreground">Income:</span>
                  <strong className="text-emerald-600 dark:text-emerald-400">{formatMoney(activePt.income)}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-rose-500" />
                  <span className="font-sans text-[11px] text-muted-foreground">Expense:</span>
                  <strong className="text-rose-600 dark:text-rose-400">{formatMoney(activePt.expense)}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-3 bg-primary inline-block" />
                  <span className="font-sans text-[11px] text-muted-foreground">Net:</span>
                  <strong className={activePt.netProfit >= 0 ? 'text-foreground' : 'text-rose-600'}>
                    {formatMoney(activePt.netProfit)}
                  </strong>
                </span>
              </div>
            </div>
          )}

          <div className="w-full overflow-hidden">
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-52 select-none" onMouseLeave={() => setHoverIdx(null)}>
              {/* Horizontal grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const y = padT + plotH * (1 - frac);
                return (
                  <g key={frac}>
                    <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="currentColor" className="text-border" strokeDasharray={frac === 0 ? undefined : '3 3'} strokeWidth={1} />
                    <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="9.5" fill="currentColor" className="text-muted-foreground font-mono">
                      {compactNpr(maxVal * frac)}
                    </text>
                  </g>
                );
              })}

              {/* Grouped Bars per Month */}
              {trend.map((p, i) => {
                const cx = padL + (i + 0.5) * stepX;
                const incY = yFor(p.income);
                const expY = yFor(p.expense);
                const incH = Math.max(0, padT + plotH - incY);
                const expH = Math.max(0, padT + plotH - expY);
                const isHover = activeIdx === i;
                return (
                  <g key={p.monthKey} onMouseEnter={() => setHoverIdx(i)} className="cursor-pointer">
                    <rect
                      x={padL + i * stepX}
                      y={padT}
                      width={stepX}
                      height={plotH}
                      fill="currentColor"
                      className={isHover ? 'text-primary/5' : 'text-transparent'}
                    />
                    <rect
                      x={cx - barW - 1.5}
                      y={incY}
                      width={barW}
                      height={incH}
                      rx={3}
                      className={isHover ? 'fill-emerald-500' : 'fill-emerald-500/80'}
                    />
                    <rect
                      x={cx + 1.5}
                      y={expY}
                      width={barW}
                      height={expH}
                      rx={3}
                      className={isHover ? 'fill-rose-500' : 'fill-rose-500/75'}
                    />
                    <text
                      x={cx}
                      y={H - 10}
                      textAnchor="middle"
                      fontSize="10"
                      fill="currentColor"
                      className={isHover ? 'text-foreground font-semibold' : 'text-muted-foreground'}
                    >
                      {p.label}
                    </text>
                  </g>
                );
              })}

              {/* Net Profit Overlay Line */}
              {trend.length > 1 && (
                <polyline
                  fill="none"
                  stroke="currentColor"
                  className="text-primary"
                  strokeWidth={2}
                  strokeLinejoin="round"
                  points={netPts}
                />
              )}
              {trend.map((p, i) => {
                const cx = padL + (i + 0.5) * stepX;
                const cy = yFor(Math.max(0, p.netProfit));
                return (
                  <circle
                    key={`dot-${p.monthKey}`}
                    cx={cx}
                    cy={cy}
                    r={activeIdx === i ? 4 : 2.5}
                    className="fill-primary stroke-surface"
                    strokeWidth={1.5}
                  />
                );
              })}
            </svg>
          </div>
        </div>

        {/* 2. Cash, Bank & Digital Wallet Liquidity Mix */}
        <div className="xl:col-span-4 rounded-xl border border-border bg-surface p-4 shadow-card flex flex-col justify-between space-y-3">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-muted text-muted-foreground">
                  <Landmark className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Cash, Bank &amp; Wallets</h3>
                  <p className="text-[11px] text-muted-foreground">Click any account to open its book</p>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {analytics.liquidityAccounts.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">No cash or bank accounts active.</p>
              ) : (
                analytics.liquidityAccounts.map((acc) => {
                  const pct = Math.max(4, Math.round((Math.abs(acc.balance) / maxLiq) * 100));
                  const barTone =
                    acc.subType === 'BANK'
                      ? 'bg-sky-500'
                      : acc.subType === 'WALLET'
                        ? 'bg-indigo-500'
                        : 'bg-emerald-500';
                  return (
                    <button
                      key={acc.accountId}
                      type="button"
                      onClick={() => onDrillAccount(acc.accountId)}
                      className="w-full text-left group rounded-lg border border-border/70 bg-surface-subtle/50 p-2.5 hover:border-primary/40 transition-colors cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-foreground truncate flex items-center gap-1">
                          <span className="font-mono text-[10px] text-muted-foreground">{acc.code}</span>
                          <span className="truncate">{acc.name}</span>
                          <ArrowUpRight className="h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 shrink-0" />
                        </span>
                        <span
                          className={cn(
                            'font-mono font-bold tabular-nums shrink-0',
                            acc.balance < 0 ? 'text-rose-600' : 'text-foreground',
                          )}
                        >
                          {formatMoney(acc.balance)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
                        <div className={cn('h-full rounded-full', barTone)} style={{ width: `${pct}%` }} />
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-border pt-2.5 text-xs">
            <span className="font-medium text-muted-foreground">Total Liquid Balance</span>
            <span className="font-mono font-bold text-foreground tabular-nums">
              {formatMoney(analytics.totalCashAndBank)}
            </span>
          </div>
        </div>
      </div>

      {/* 3. Revenue Mix & Expense Categories (Drill-down clickable!) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-surface p-4 shadow-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-semibold text-foreground">Top Revenue Streams (FY {analytics.fiscalYearCode})</h3>
            </div>
            <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {formatMoney(analytics.ytdIncome)}
            </span>
          </div>
          {analytics.incomeBreakdown.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">No revenue posted in current fiscal year.</p>
          ) : (
            <div className="space-y-2">
              {analytics.incomeBreakdown.map((item) => (
                <button
                  key={item.accountId}
                  type="button"
                  onClick={() => onDrillAccount(item.accountId)}
                  className="w-full text-left group space-y-1 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-foreground group-hover:text-primary font-medium">
                      <span className="font-mono text-[10px] text-muted-foreground mr-1.5">{item.code}</span>
                      {item.name}
                    </span>
                    <span className="shrink-0 font-mono tabular-nums text-foreground font-semibold">
                      {formatMoney(item.amount)}{' '}
                      <span className="text-[10px] text-muted-foreground font-normal">({item.percent}%)</span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
                    <div className="h-full rounded-full bg-emerald-500/85" style={{ width: `${Math.max(3, item.percent)}%` }} />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-surface p-4 shadow-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PieChart className="h-4 w-4 text-rose-600" />
              <h3 className="text-sm font-semibold text-foreground">Top Expense Heads (FY {analytics.fiscalYearCode})</h3>
            </div>
            <span className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400 tabular-nums">
              {formatMoney(analytics.ytdExpense)}
            </span>
          </div>
          {analytics.expenseBreakdown.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">No expenses posted in current fiscal year.</p>
          ) : (
            <div className="space-y-2">
              {analytics.expenseBreakdown.map((item) => (
                <button
                  key={item.accountId}
                  type="button"
                  onClick={() => onDrillAccount(item.accountId)}
                  className="w-full text-left group space-y-1 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-foreground group-hover:text-primary font-medium">
                      <span className="font-mono text-[10px] text-muted-foreground mr-1.5">{item.code}</span>
                      {item.name}
                    </span>
                    <span className="shrink-0 font-mono tabular-nums text-foreground font-semibold">
                      {formatMoney(item.amount)}{' '}
                      <span className="text-[10px] text-muted-foreground font-normal">({item.percent}%)</span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
                    <div className="h-full rounded-full bg-rose-500/80" style={{ width: `${Math.max(3, item.percent)}%` }} />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
