import { useEffect, useState } from 'react';
import { FileText, Syringe, Trash2, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import anteriorImg from '@/assets/physio-body-anterior.webp';
import posteriorImg from '@/assets/physio-body-posterior.webp';

export type BedsideMarkerKind = 'IV_CANNULA' | 'WOUND' | 'DRAIN' | 'PRESSURE_ULCER';

export interface BedsideBodyMarker {
  id: string;
  view: 'anterior' | 'posterior';
  x: number; // percentage 0..100
  y: number; // percentage 0..100
  kind: BedsideMarkerKind;
  siteLabel: string;
  note: string;
  loggedDate: string;
}

const MARKER_META: Record<
  BedsideMarkerKind,
  { label: string; short: string; color: string; pill: string; defaultNote: string }
> = {
  IV_CANNULA: {
    label: 'IV Cannula / Line',
    short: 'IV Line',
    color: '#2563eb',
    pill: 'border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300',
    defaultNote: '20G patent, clean & dry, no phlebitis',
  },
  WOUND: {
    label: 'Surgical Wound',
    short: 'Wound',
    color: '#e11d48',
    pill: 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300',
    defaultNote: 'Dressing clean, dry & intact',
  },
  DRAIN: {
    label: 'Drain / Catheter',
    short: 'Drain',
    color: '#d97706',
    pill: 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300',
    defaultNote: 'Drain patent, serosanguinous output monitored',
  },
  PRESSURE_ULCER: {
    label: 'Pressure Area',
    short: 'Pressure',
    color: '#7c3aed',
    pill: 'border-purple-500/40 bg-purple-500/10 text-purple-700 dark:text-purple-300',
    defaultNote: 'Skin intact / 2-hourly repositioning active',
  },
};

function inferRegionName(view: 'anterior' | 'posterior', x: number, y: number): string {
  const side = view === 'anterior' ? (x < 44 ? 'Right' : x > 56 ? 'Left' : 'Central') : x < 44 ? 'Left' : x > 56 ? 'Right' : 'Central';
  if (y < 14) return view === 'anterior' ? 'Head / Face' : 'Occiput';
  if (y < 20) return `${side} Neck / Subclavian`;
  if (y < 34) {
    if (x < 33 || x > 67) return `${side} Upper Arm`;
    return view === 'anterior' ? `${side} Chest` : `${side} Scapula / Upper Back`;
  }
  if (y < 48) {
    if (x < 30 || x > 70) return `${side} Forearm / ACF`;
    return view === 'anterior' ? `${side} Abdomen` : `${side} Lumbar / Flank`;
  }
  if (y < 57) {
    if (x < 28 || x > 72) return `${side} Dorsum Hand / Wrist`;
    return view === 'anterior' ? 'Pelvis / Suprapubic' : 'Sacrum / Gluteal';
  }
  if (y < 76) return `${side} Thigh`;
  if (y < 91) return `${side} Lower Leg / Shin`;
  return view === 'anterior' ? `${side} Foot / Ankle` : `${side} Heel`;
}

export function IpdBedsideBodyMap({
  admissionId,
  onLogToNursingNote,
}: {
  admissionId: number;
  onLogToNursingNote?: (summaryText: string) => void;
}) {
  const storageKey = `ipd-bodymap-v1-${admissionId}`;
  const [view, setView] = useState<'anterior' | 'posterior'>('anterior');
  const [activeKind, setActiveKind] = useState<BedsideMarkerKind>('IV_CANNULA');
  const [markers, setMarkers] = useState<BedsideBodyMarker[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as BedsideBodyMarker[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      setMarkers(raw ? (JSON.parse(raw) as BedsideBodyMarker[]) : []);
    } catch {
      setMarkers([]);
    }
  }, [storageKey]);

  const persist = (next: BedsideBodyMarker[]) => {
    setMarkers(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const handleMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    const region = inferRegionName(view, x, y);
    const today = new Date().toISOString().slice(0, 10);
    const nextMarker: BedsideBodyMarker = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      view,
      x,
      y,
      kind: activeKind,
      siteLabel: region,
      note: MARKER_META[activeKind].defaultNote,
      loggedDate: today,
    };
    persist([...markers, nextMarker]);
  };

  const removeMarker = (id: string) => {
    persist(markers.filter((m) => m.id !== id));
  };

  const updateMarkerNote = (id: string, note: string) => {
    persist(markers.map((m) => (m.id === id ? { ...m, note } : m)));
  };

  const visibleMarkers = markers.filter((m) => m.view === view);

  const buildNursingSummary = () =>
    markers
      .map(
        (m, idx) =>
          `${idx + 1}. [${MARKER_META[m.kind].short}] ${m.siteLabel} (${m.view}, logged ${m.loggedDate}): ${m.note}`,
      )
      .join('\n');

  return (
    <section className="rounded-xl border border-border bg-surface p-4 lg:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Syringe className="h-4 w-4 text-primary" aria-hidden />
            Bedside IV Cannula, Wound &amp; Drain Map
          </h3>
          <p className="text-xs text-muted-foreground">
            Click anywhere on the anterior or posterior anatomy to mark active IV lines, surgical wounds, drains, or pressure areas. Click any pin to remove.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {markers.length > 0 && onLogToNursingNote && (
            <button
              type="button"
              onClick={() => onLogToNursingNote(buildNursingSummary())}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border bg-surface hover:bg-surface-muted text-foreground text-xs font-medium cursor-pointer transition-colors"
            >
              <FileText className="h-3.5 w-3.5 text-primary" />
              Log to Nursing Note
            </button>
          )}
          {markers.length > 0 && (
            <button
              type="button"
              onClick={() => persist([])}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-border bg-surface hover:bg-surface-muted text-muted-foreground hover:text-foreground text-xs font-medium cursor-pointer transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear all
            </button>
          )}
        </div>
      </div>

      {/* Marker Type Selector + View Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(Object.keys(MARKER_META) as BedsideMarkerKind[]).map((kind) => {
            const meta = MARKER_META[kind];
            const active = activeKind === kind;
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveKind(kind)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  active
                    ? meta.pill
                    : 'border-border bg-surface text-muted-foreground hover:text-foreground',
                )}
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: meta.color }} aria-hidden />
                {meta.label}
              </button>
            );
          })}
        </div>

        <div className="inline-flex rounded-lg border border-border bg-surface-muted/50 p-0.5 text-xs">
          {(['anterior', 'posterior'] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={cn(
                'rounded-md px-3 py-1 font-medium capitalize transition-colors cursor-pointer',
                view === v ? 'bg-surface text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {v} ({markers.filter((m) => m.view === v).length})
            </button>
          ))}
        </div>
      </div>

      {/* Split Layout: Interactive Anatomy Canvas + Active Sites List */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12 items-start">
        <div className="md:col-span-5 flex justify-center">
          <div
            role="button"
            tabIndex={0}
            aria-label={`Interactive ${view} patient body map — click to mark ${MARKER_META[activeKind].label}`}
            onClick={handleMapClick}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                const today = new Date().toISOString().slice(0, 10);
                persist([
                  ...markers,
                  {
                    id: `${Date.now()}`,
                    view,
                    x: 50,
                    y: 42,
                    kind: activeKind,
                    siteLabel: inferRegionName(view, 50, 42),
                    note: MARKER_META[activeKind].defaultNote,
                    loggedDate: today,
                  },
                ]);
              }
            }}
            className="relative w-full max-w-[230px] cursor-crosshair overflow-hidden rounded-xl border border-border bg-slate-950/90 select-none"
          >
            <img
              src={view === 'anterior' ? anteriorImg : posteriorImg}
              alt={`${view} anatomy`}
              className="block w-full h-auto object-contain opacity-95 pointer-events-none"
              draggable={false}
            />
            {visibleMarkers.map((m, idx) => {
              const meta = MARKER_META[m.kind];
              return (
                <button
                  key={m.id}
                  type="button"
                  title={`${meta.short} · ${m.siteLabel} — click to remove`}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    removeMarker(m.id);
                  }}
                  style={{ left: `${m.x}%`, top: `${m.y}%`, backgroundColor: meta.color }}
                  className="group absolute -translate-x-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-[10px] font-bold text-white shadow-md transition-transform hover:scale-115 cursor-pointer"
                >
                  <span className="group-hover:hidden">{idx + 1}</span>
                  <X className="hidden h-3 w-3 group-hover:block" />
                </button>
              );
            })}
          </div>
        </div>

        <div className="md:col-span-7 space-y-2.5">
          <div className="text-xs font-semibold text-foreground">
            Active Marked Sites ({markers.length})
          </div>
          {markers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface-muted/30 p-6 text-center text-xs text-muted-foreground">
              No active IV cannulas, wounds, drains, or pressure areas marked yet. Select a marker type above and click on the body diagram.
            </div>
          ) : (
            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {markers.map((m, idx) => {
                const meta = MARKER_META[m.kind];
                return (
                  <div
                    key={m.id}
                    className="rounded-lg border border-border bg-surface-muted/30 p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                          style={{ backgroundColor: meta.color }}
                        >
                          {idx + 1}
                        </span>
                        <span className="text-xs font-semibold text-foreground truncate">{m.siteLabel}</span>
                        <span className={cn('rounded-md border px-1.5 py-0.5 text-[10px] font-semibold', meta.pill)}>
                          {meta.short}
                        </span>
                        <span className="text-[10px] capitalize text-muted-foreground">({m.view})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeMarker(m.id)}
                        aria-label={`Remove ${m.siteLabel}`}
                        className="rounded p-1 text-muted-foreground hover:bg-surface-muted hover:text-rose-600 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={m.note}
                      onChange={(e) => updateMarkerNote(m.id, e.target.value)}
                      className="w-full rounded-md border border-border bg-surface px-2.5 py-1 text-xs text-foreground focus:border-primary focus:outline-none"
                      placeholder="Gauge, dressing status, drainage color..."
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
