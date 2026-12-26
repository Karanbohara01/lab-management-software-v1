import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  CalendarClock,
  Clock,
  ExternalLink,
  MessageCircle,
  RefreshCw,
  Stethoscope,
  Users,
} from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { formatMoney } from '@/lib/money';
import { opdApi } from './api';
import type { OpdAnalytics, OpdFollowUpRow } from './types';

function cleanNepalPhone(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('9')) return `977${digits}`;
  if (digits.length >= 11) return digits;
  return null;
}

export function OpdAnalyticsAndFollowUpsPanel() {
  const navigate = useNavigate();
  const [days, setDays] = useState<number>(14);
  const [analytics, setAnalytics] = useState<OpdAnalytics | null>(null);
  const [followUps, setFollowUps] = useState<OpdFollowUpRow[]>([]);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [an, fu] = await Promise.all([opdApi.analytics(days), opdApi.followUps()]);
      setAnalytics(an);
      setFollowUps(fu);
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  const trend = analytics?.dailyTrend ?? [];
  const maxVisits = Math.max(1, ...trend.map((p) => p.visits));
  const hovered = hoverIdx != null && trend[hoverIdx] ? trend[hoverIdx] : null;
  const chartW = 560;
  const chartH = 185;
  const padL = 34;
  const padR = 12;
  const padT = 14;
  const padB = 26;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const stepX = trend.length > 0 ? plotW / trend.length : plotW;

  return (
    <div className="space-y-4">
      {/* KPI & Window Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface p-1">
          {[7, 14, 30].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                days === d ? 'bg-foreground text-surface' : 'text-muted hover:text-foreground'
              }`}
            >
              Last {d}d
            </button>
          ))}
        </div>
        <Button size="sm" variant="ghost" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </div>

      {analytics && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-surface p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
              <Users className="h-3.5 w-3.5" /> OPD Visits ({days}d)
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums">{analytics.totalVisits}</div>
            <div className="text-[11px] text-muted">
              {analytics.completedVisits} completed · {analytics.emergencyVisits} emergency
            </div>
          </div>
          <div className="rounded-xl border border-border bg-surface p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
              <Clock className="h-3.5 w-3.5" /> Avg Wait Time
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-amber-600">
              {analytics.avgWaitMinutes} min
            </div>
            <div className="text-[11px] text-muted">Check-in → Doctor Call</div>
          </div>
          <div className="rounded-xl border border-border bg-surface p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
              <Activity className="h-3.5 w-3.5" /> Avg Consult Duration
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums">
              {analytics.avgConsultMinutes} min
            </div>
            <div className="text-[11px] text-muted">Doctor Call → Visit Complete</div>
          </div>
          <div className="rounded-xl border border-border bg-surface p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
              <BarChart3 className="h-3.5 w-3.5" /> OPD Revenue ({days}d)
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-600">
              {formatMoney(analytics.totalCollected)}
            </div>
            <div className="text-[11px] text-muted">Billed: {formatMoney(analytics.totalNetFees)}</div>
          </div>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader
            title="Daily OPD Footfall & Fee Revenue"
            description={
              hovered
                ? `${hovered.label}: ${hovered.visits} visits · ${formatMoney(hovered.revenue)}`
                : `Hover bars to inspect daily visits and collected OPD revenue`
            }
          />
          <CardBody className="pt-1">
            {trend.length === 0 ? (
              <div className="py-12 text-center text-xs text-muted">No OPD visits in this period.</div>
            ) : (
              <svg viewBox={`0 0 ${chartW} ${chartH}`} className="h-[185px] w-full overflow-visible">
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
                      <text x={padL - 5} y={y + 3} textAnchor="end" className="fill-muted text-[9px] font-mono">
                        {Math.round(maxVisits * t)}
                      </text>
                    </g>
                  );
                })}
                {trend.map((pt, idx) => {
                  const cx = padL + stepX * idx + stepX / 2;
                  const bw = Math.min(22, Math.max(6, stepX * 0.55));
                  const barH = (pt.visits / maxVisits) * plotH;
                  const isHov = hoverIdx === idx;
                  const showLabel = trend.length <= 14 || idx % 3 === 0 || idx === trend.length - 1;
                  return (
                    <g
                      key={pt.date}
                      onMouseEnter={() => setHoverIdx(idx)}
                      onMouseLeave={() => setHoverIdx(null)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={cx - bw / 2}
                        y={padT + plotH - barH}
                        width={bw}
                        height={Math.max(2, barH)}
                        rx={3}
                        className={isHov ? 'fill-primary' : 'fill-slate-800 dark:fill-slate-200'}
                        opacity={isHov ? 1 : 0.8}
                      />
                      {showLabel && (
                        <text
                          x={cx}
                          y={chartH - 7}
                          textAnchor="middle"
                          className={`text-[8.5px] font-mono ${isHov ? 'fill-foreground font-bold' : 'fill-muted'}`}
                        >
                          {pt.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            )}
          </CardBody>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader title="Consultant Workload & Department Mix" description="Visits & net fee contribution" />
          <CardBody className="space-y-3 pt-1">
            {analytics && analytics.doctorWorkload.length > 0 ? (
              analytics.doctorWorkload.slice(0, 6).map((d) => {
                const maxDoc = Math.max(1, analytics.doctorWorkload[0]?.visits ?? 1);
                return (
                  <div key={d.doctorName} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-semibold text-foreground truncate">
                        <Stethoscope className="h-3 w-3 text-muted shrink-0" />
                        <span className="truncate">{d.doctorName}</span>
                      </span>
                      <span className="font-mono text-[11px] shrink-0 ml-2">
                        <strong>{d.visits}</strong> · {formatMoney(d.revenue)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                      <div
                        className="h-full rounded-full bg-foreground/80"
                        style={{ width: `${Math.max(6, (d.visits / maxDoc) * 100)}%` }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-8 text-center text-xs text-muted">No consultant activity yet.</div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Follow-Up Due & WhatsApp Recall Queue */}
      <Card>
        <CardHeader
          title={`OPD Follow-Up Recall Queue (${followUps.length})`}
          description="Patients due for follow-up consultation (past 7 days through next 14 days) — send 1-click bilingual WhatsApp reminder."
        />
        <CardBody className="p-0">
          {followUps.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted">
              <CalendarClock className="mx-auto mb-1.5 h-5 w-5 opacity-40" />
              No follow-up visits due in this window. Set a Follow-Up Date inside Consultation EMR to populate this recall list.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {followUps.map((f) => {
                const waPhone = cleanNepalPhone(f.patientPhone);
                const msg = encodeURIComponent(
                  `Namaste ${f.patientName}, this is a gentle reminder for your OPD follow-up consultation with ${f.doctorName} scheduled for ${f.followUpDate}. नमस्ते ${f.patientName}, तपाईंको ${f.doctorName} सँगको फलो-अप जाँच मिति ${f.followUpDate} मा तय भएको जानकारी गराउँदछौं।`,
                );
                return (
                  <div key={f.visitId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-foreground">{f.patientName}</span>
                        {f.patientMrn && <span className="font-mono text-[10px] text-muted">{f.patientMrn}</span>}
                        <Badge
                          tone={f.daysUntilDue < 0 ? 'danger' : f.daysUntilDue === 0 ? 'warning' : 'info'}
                        >
                          {f.daysUntilDue < 0
                            ? `${Math.abs(f.daysUntilDue)}d overdue`
                            : f.daysUntilDue === 0
                              ? 'Due Today'
                              : `In ${f.daysUntilDue}d`}
                        </Badge>
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted truncate">
                        {f.doctorName} · Due <span className="font-mono">{f.followUpDate}</span>
                        {f.diagnosis ? ` · ${f.diagnosis}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {waPhone && (
                        <a
                          href={`https://wa.me/${waPhone}?text=${msg}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                        >
                          <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                        </a>
                      )}
                      <Button size="sm" variant="secondary" onClick={() => navigate(`/app/opd/visits/${f.visitId}`)}>
                        <ExternalLink className="h-3 w-3" /> Open EMR
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
