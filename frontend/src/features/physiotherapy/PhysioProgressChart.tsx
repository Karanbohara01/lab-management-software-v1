import { useState } from 'react';
import { TrendingDown, Activity } from 'lucide-react';
import type { PhysioSession } from './api';

export interface VasDataPoint {
  label: string;
  date: string;
  preVas: number | null;
  postVas: number | null;
  romProgress: string | null;
  sessionNumber?: string;
}

export function extractVasSeries(
  sessions: PhysioSession[],
  baselineVas?: number | null,
  startDate?: string | null,
): VasDataPoint[] {
  const ordered = [...sessions]
    .filter((s) => s.status !== 'CANCELLED' && (s.preVasPain != null || s.postVasPain != null))
    .sort((a, b) => {
      const idxA = a.sessionIndex ?? 9999;
      const idxB = b.sessionIndex ?? 9999;
      if (idxA !== idxB) return idxA - idxB;
      return a.sessionDate.localeCompare(b.sessionDate) || a.id - b.id;
    });

  const pts: VasDataPoint[] = [];
  const firstOrdered = ordered[0];
  if (baselineVas != null && (!firstOrdered || firstOrdered.preVasPain !== baselineVas)) {
    pts.push({
      label: 'Base',
      date: startDate || 'Baseline',
      preVas: baselineVas,
      postVas: baselineVas,
      romProgress: 'Initial baseline assessment',
    });
  }

  ordered.forEach((s, i) => {
    pts.push({
      label: s.sessionIndex != null ? `S${s.sessionIndex}` : `S${i + 1}`,
      date: s.sessionDate,
      preVas: s.preVasPain,
      postVas: s.postVasPain ?? s.preVasPain,
      romProgress: s.romProgress,
      sessionNumber: s.sessionNumber,
    });
  });

  return pts;
}

/** Pure SVG string for embedding inside A4 printed Rehab Discharge Summary */
export function buildVasTrendSvgForPrint(points: VasDataPoint[]): string {
  if (points.length < 2) return '';
  const W = 520;
  const H = 138;
  const padL = 34;
  const padR = 16;
  const padT = 14;
  const padB = 26;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const xAt = (i: number) => padL + (i / (points.length - 1)) * innerW;
  const yAt = (v: number) => padT + innerH - (Math.max(0, Math.min(10, v)) / 10) * innerH;

  const postCoords = points
    .map((p, i) => (p.postVas != null ? { x: xAt(i), y: yAt(p.postVas), v: p.postVas, lbl: p.label } : null))
    .filter(Boolean) as { x: number; y: number; v: number; lbl: string }[];

  const preCoords = points
    .map((p, i) => (p.preVas != null ? { x: xAt(i), y: yAt(p.preVas), v: p.preVas } : null))
    .filter(Boolean) as { x: number; y: number; v: number }[];

  if (postCoords.length < 2) return '';

  const firstPost = postCoords[0];
  const lastPost = postCoords[postCoords.length - 1];
  if (!firstPost || !lastPost) return '';

  const postLine = postCoords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const preLine = preCoords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaPath = `${postLine} L ${lastPost.x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${firstPost.x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;

  const gridLines = [0, 2, 4, 6, 8, 10]
    .map((g) => {
      const y = yAt(g).toFixed(1);
      return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e2e8f0" stroke-width="0.8"/>
              <text x="${padL - 6}" y="${(Number(y) + 3).toFixed(1)}" text-anchor="end" font-size="8.5" fill="#64748b">${g}</text>`;
    })
    .join('');

  const xLabels = points
    .map((p, i) => `<text x="${xAt(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="8.5" fill="#475569">${p.label}</text>`)
    .join('');

  const dots = postCoords
    .map(
      (c) => `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3.5" fill="#10b981" stroke="#ffffff" stroke-width="1.4"/>
              <text x="${c.x.toFixed(1)}" y="${(c.y - 6).toFixed(1)}" text-anchor="middle" font-size="8" font-weight="700" fill="#047857">${c.v}</text>`,
    )
    .join('');

  return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="135" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="vasPrintArea" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#10b981" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="#10b981" stop-opacity="0.02"/>
      </linearGradient>
    </defs>
    ${gridLines}
    <path d="${areaPath}" fill="url(#vasPrintArea)"/>
    ${preCoords.length >= 2 ? `<path d="${preLine}" fill="none" stroke="#f59e0b" stroke-width="1.4" stroke-dasharray="4 3"/>` : ''}
    <path d="${postLine}" fill="none" stroke="#10b981" stroke-width="2.2"/>
    ${dots}
    ${xLabels}
  </svg>`;
}

export function PhysioProgressChart({
  sessions,
  baselineVas,
  startDate,
  title = 'VAS Pain & Functional Recovery Curve',
}: {
  sessions: PhysioSession[];
  baselineVas?: number | null;
  startDate?: string | null;
  title?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const points = extractVasSeries(sessions, baselineVas, startDate);

  if (points.length === 0) {
    return (
      <div className="rounded-xl border border-border/70 bg-surface-muted/20 p-4 text-xs text-muted">
        Log sessions with Pre/Post VAS pain scores to see the recovery trend chart.
      </div>
    );
  }

  const firstPt = points[0];
  const lastPt = points[points.length - 1];
  const firstVas = firstPt?.preVas ?? firstPt?.postVas ?? 0;
  const lastVas = lastPt?.postVas ?? lastPt?.preVas ?? firstVas;
  const drop = firstVas - lastVas;
  const dropPct = firstVas > 0 ? Math.round((drop / firstVas) * 100) : 0;

  const W = 560;
  const H = 176;
  const padL = 34;
  const padR = 18;
  const padT = 18;
  const padB = 30;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const xAt = (i: number) =>
    points.length === 1 ? padL + innerW / 2 : padL + (i / (points.length - 1)) * innerW;
  const yAt = (v: number) => padT + innerH - (Math.max(0, Math.min(10, v)) / 10) * innerH;

  const postCoords = points.map((p, i) => ({
    x: xAt(i),
    y: yAt(p.postVas ?? p.preVas ?? 0),
    v: p.postVas ?? p.preVas ?? 0,
    i,
  }));
  const preCoords = points
    .map((p, i) => (p.preVas != null ? { x: xAt(i), y: yAt(p.preVas), v: p.preVas, i } : null))
    .filter(Boolean) as { x: number; y: number; v: number; i: number }[];

  const firstPostCoord = postCoords[0];
  const lastPostCoord = postCoords[postCoords.length - 1];
  const postLine = postCoords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const preLine = preCoords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaPath =
    postCoords.length >= 2 && firstPostCoord && lastPostCoord
      ? `${postLine} L ${lastPostCoord.x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${firstPostCoord.x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : '';

  const hovered = hoveredIdx != null ? points[hoveredIdx] : null;

  return (
    <div className="rounded-xl border border-border/70 bg-surface-muted/15 p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-emerald-500" />
          <span className="text-xs font-bold text-foreground">{title}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 text-muted">
            <span className="h-0.5 w-3 border-t-2 border-dashed border-amber-400" />
            Pre-Session
          </span>
          <span className="inline-flex items-center gap-1 text-muted">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Post-Session
          </span>
          {drop > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/12 px-2 py-0.5 font-mono text-[10.5px] font-bold text-emerald-500">
              <TrendingDown className="h-3 w-3" />
              ↓ {dropPct}% ({firstVas} → {lastVas}/10)
            </span>
          ) : (
            <span className="rounded-full border border-border bg-surface px-2 py-0.5 font-mono text-[10.5px] font-semibold text-muted">
              VAS {firstVas} → {lastVas}/10
            </span>
          )}
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-44 select-none overflow-visible">
        <defs>
          <linearGradient id="physioVasGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines (VAS 0..10) */}
        {[0, 2, 4, 6, 8, 10].map((g) => {
          const y = yAt(g);
          return (
            <g key={g}>
              <line
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                stroke="currentColor"
                strokeOpacity="0.1"
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                fontSize="10"
                fill="currentColor"
                fillOpacity="0.5"
                className="font-mono"
              >
                {g}
              </text>
            </g>
          );
        })}

        {/* Area fill under Post-VAS */}
        {areaPath && <path d={areaPath} fill="url(#physioVasGrad)" />}

        {/* Pre-session dashed amber curve */}
        {preCoords.length >= 2 && (
          <path
            d={preLine}
            fill="none"
            stroke="#f59e0b"
            strokeOpacity="0.85"
            strokeWidth="1.8"
            strokeDasharray="5 4"
          />
        )}

        {/* Post-session glowing emerald curve */}
        {postCoords.length >= 2 && (
          <path d={postLine} fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        )}

        {/* Interactive nodes */}
        {postCoords.map((c) => {
          const pt = points[c.i];
          if (!pt) return null;
          const isHov = hoveredIdx === c.i;
          return (
            <g
              key={c.i}
              onMouseEnter={() => setHoveredIdx(c.i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <circle cx={c.x} cy={c.y} r={14} fill="transparent" />
              {isHov && (
                <circle cx={c.x} cy={c.y} r={9} fill="#10b981" fillOpacity="0.22" />
              )}
              <circle
                cx={c.x}
                cy={c.y}
                r={isHov ? 5.5 : 4.2}
                fill="#10b981"
                stroke="#ffffff"
                strokeWidth="1.6"
              />
              <text
                x={c.x}
                y={c.y - 9}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#10b981"
                className="font-mono"
              >
                {c.v}
              </text>
              <text
                x={c.x}
                y={H - 8}
                textAnchor="middle"
                fontSize="10"
                fill="currentColor"
                fillOpacity="0.6"
                className="font-mono"
              >
                {pt.label}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Hover detail bar */}
      <div className="flex items-center justify-between gap-2 border-t border-border/50 pt-2 text-[11px]">
        {hovered ? (
          <div className="flex flex-wrap items-center gap-2 text-foreground">
            <span className="font-mono font-semibold text-primary">{hovered.label}</span>
            <span className="text-muted">({hovered.date})</span>
            <span>
              VAS: <strong>{hovered.preVas ?? '—'}</strong> → <strong className="text-emerald-500">{hovered.postVas ?? '—'}</strong>/10
            </span>
            {hovered.romProgress && <span className="text-muted">· ROM: {hovered.romProgress}</span>}
          </div>
        ) : (
          <span className="text-muted">Hover any session point to inspect date, Pre/Post VAS &amp; ROM progress.</span>
        )}
      </div>
    </div>
  );
}
