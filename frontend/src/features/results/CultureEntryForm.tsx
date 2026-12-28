import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { cn } from '@/lib/cn';
import { useQuery } from '@/hooks/useQuery';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { useT, tOpts } from '@/i18n';
import { antibioticsApi } from '@/features/microbiology/api';
import { resultsApi } from './api';
import {
  CULTURE_GROWTH_LABEL,
  SUSCEPTIBILITY_LABEL,
  type CultureGrowth,
  type OrganismSignificance,
  type ResultDetail,
  type Susceptibility,
  type SusceptibilityMethod,
} from './types';

const GROWTH_ORDER: CultureGrowth[] = ['NO_GROWTH', 'NORMAL_FLORA', 'MIXED_FLORA', 'GROWTH'];
const SIR: Susceptibility[] = ['S', 'I', 'R', 'SDD', 'NT'];
const SIGNIFICANCE: OrganismSignificance[] = ['PATHOGEN', 'PROBABLE_PATHOGEN', 'COMMENSAL', 'CONTAMINANT'];

const DEFAULT_RESULT_TEXT: Record<CultureGrowth, string> = {
  NO_GROWTH: 'No growth after 48 hours of aerobic incubation',
  NORMAL_FLORA: 'Normal commensal flora isolated',
  MIXED_FLORA: 'Mixed flora isolated — likely contamination, no significant pathogen',
  GROWTH: '',
};

const QUICK_RESULT_PRESETS: Record<CultureGrowth, string[]> = {
  NO_GROWTH: [
    'No growth after 48 hours of aerobic incubation',
    'Sterile — no bacterial growth seen after 48 hours',
  ],
  NORMAL_FLORA: [
    'Normal commensal flora isolated',
    'Insignificant growth of normal flora',
  ],
  MIXED_FLORA: [
    'Mixed growth of >= 3 organisms — suggests contamination; repeat specimen advised',
  ],
  GROWTH: [
    'Escherichia coli isolated in high count (>10^5 CFU/ml)',
    'Klebsiella pneumoniae isolated in high count (>10^5 CFU/ml)',
    'Pseudomonas aeruginosa isolated in significant count (>10^5 CFU/ml)',
    'Staphylococcus aureus isolated',
  ],
};

const COMMON_ORGANISMS = [
  'Escherichia coli',
  'Klebsiella pneumoniae',
  'Pseudomonas aeruginosa',
  'Proteus mirabilis',
  'Enterococcus faecalis',
  'Staphylococcus aureus',
  'Staphylococcus saprophyticus',
  'Enterobacter cloacae',
  'Acinetobacter baumannii',
  'Citrobacter freundii',
  'Streptococcus agalactiae (GBS)',
  'Salmonella Typhi',
  'Candida albicans',
  'Coagulase-negative Staphylococcus',
];

const SIR_TONE: Record<Susceptibility, string> = {
  S: 'bg-success/15 text-success',
  I: 'bg-warning/15 text-warning',
  R: 'bg-danger/15 text-danger',
  SDD: 'bg-warning/15 text-warning',
  NT: 'bg-surface-muted text-muted',
};

const QUICK_BUCKETS: Array<{
  code: 'S' | 'R' | 'I';
  heading: string;
  placeholder: string;
  headerClass: string;
  chipClass: string;
}> = [
  {
    code: 'S',
    heading: 'Sensitive Antibiotics',
    placeholder: 'Add sensitive antibiotic…',
    headerClass: 'bg-success/10 text-success border-success/20',
    chipClass: 'border-success/25 bg-success/5 text-foreground',
  },
  {
    code: 'R',
    heading: 'Resistant Antibiotics',
    placeholder: 'Add resistant antibiotic…',
    headerClass: 'bg-danger/10 text-danger border-danger/20',
    chipClass: 'border-danger/25 bg-danger/5 text-foreground',
  },
  {
    code: 'I',
    heading: 'Intermediate Antibiotics',
    placeholder: 'Add intermediate antibiotic…',
    headerClass: 'bg-warning/10 text-warning border-warning/20',
    chipClass: 'border-warning/25 bg-warning/5 text-foreground',
  },
];

interface EditSusc {
  antibioticId: number | null;
  antibioticName: string;
  interpretation: Susceptibility;
  mic: string;
  zone: string;
  method: SusceptibilityMethod | '';
}

interface EditIsolate {
  organismName: string;
  colonyCount: string;
  significance: OrganismSignificance;
  note: string;
  susceptibilities: EditSusc[];
}

function blankSusc(interpretation: Susceptibility = 'S'): EditSusc {
  return { antibioticId: null, antibioticName: '', interpretation, mic: '', zone: '', method: '' };
}

function blankIsolate(): EditIsolate {
  return { organismName: '', colonyCount: '', significance: 'PATHOGEN', note: '', susceptibilities: [] };
}

function formatAbLabel(s: { antibioticName: string; zone?: string | null; mic?: string | null }): string {
  if (s.zone?.trim()) return `${s.antibioticName} (${s.zone.trim()} mm)`;
  if (s.mic?.trim()) return `${s.antibioticName} (MIC ${s.mic.trim()})`;
  return s.antibioticName;
}

const ORGANISM_HINT_REGEX =
  /\b(escherichia|e\.\s*coli|klebsiella|pseudomonas|staphylococ|streptococ|enterococ|enterobacter|proteus|salmonella|candida|acinetobacter|citrobacter|cfu\/ml|high count|heavy growth|moderate growth|significant growth)\b/i;
const NEGATIVE_CULTURE_REGEX = /^\s*(no\s+(organism|growth|bacterial|pathogen)|sterile|normal\s+commensal|mixed\s+flora)/i;

function detectOrganismInText(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed || NEGATIVE_CULTURE_REGEX.test(trimmed)) return null;
  if (!ORGANISM_HINT_REGEX.test(trimmed)) return null;
  const lower = trimmed.toLowerCase();
  const matched = COMMON_ORGANISMS.find((o) => lower.includes(o.toLowerCase()));
  if (matched) return matched;
  if (/\be\.\s*coli\b/i.test(trimmed)) return 'Escherichia coli';
  return '';
}

export function CultureEntryForm({
  result,
  editable,
  onSaved,
  saveRef,
  onDirtyChange,
}: {
  result: ResultDetail;
  editable: boolean;
  onSaved: () => void;
  /** Lets ResultEntryPage's sticky Save (Ctrl+S) button trigger saving this culture form. */
  saveRef?: MutableRefObject<(() => Promise<void>) | null>;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const toast = useToast();
  const t = useT();
  const antibiotics = useQuery(() => antibioticsApi.list(true), []);
  const [growth, setGrowth] = useState<CultureGrowth>(result.culture?.growth ?? 'NO_GROWTH');
  const [resultText, setResultText] = useState(
    result.culture?.resultText ?? (result.culture ? '' : DEFAULT_RESULT_TEXT.NO_GROWTH),
  );
  const [comment, setComment] = useState(result.comment ?? '');
  const [isolates, setIsolates] = useState<EditIsolate[]>([]);
  const [abViewMode, setAbViewMode] = useState<'quick' | 'detailed'>('quick');
  const [quickDrafts, setQuickDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const baseline = useRef<string | null>(null);

  useEffect(() => {
    const growthInit = result.culture?.growth ?? 'NO_GROWTH';
    const resultTextInit =
      result.culture?.resultText ??
      (result.culture ? result.culture.growthDescription : DEFAULT_RESULT_TEXT[growthInit]);
    const commentInit = result.comment ?? '';
    const isolatesInit: EditIsolate[] = (result.culture?.isolates ?? []).map((i) => ({
      organismName: i.organismName,
      colonyCount: i.colonyCount ?? '',
      significance: i.significance,
      note: i.note ?? '',
      susceptibilities: i.susceptibilities.map((s) => ({
        antibioticId: s.antibioticId,
        antibioticName: s.antibioticName,
        interpretation: s.interpretation,
        mic: s.mic ?? '',
        zone: s.zone ?? '',
        method: s.method ?? '',
      })),
    }));
    const hasDetailedFields = isolatesInit.some((iso) =>
      iso.susceptibilities.some((s) => s.zone || s.mic || s.interpretation === 'SDD' || s.interpretation === 'NT'),
    );
    setGrowth(growthInit);
    setResultText(resultTextInit);
    setComment(commentInit);
    setIsolates(isolatesInit);
    setAbViewMode(hasDetailedFields ? 'detailed' : 'quick');
    baseline.current = JSON.stringify({
      growth: growthInit,
      resultText: resultTextInit,
      comment: commentInit,
      isolates: isolatesInit,
    });
  }, [result]);

  const snapshot = useMemo(
    () => JSON.stringify({ growth, resultText, comment, isolates }),
    [growth, resultText, comment, isolates],
  );
  const isDirty = editable && baseline.current !== null && snapshot !== baseline.current;
  const { dialog: unsavedDialog } = useUnsavedChanges(isDirty);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const abOptions = useMemo(
    () =>
      tOpts([
        { value: '', label: 'Select antibiotic…' },
        ...(antibiotics.data ?? []).map((a) => ({
          value: String(a.id),
          label: a.drugClass ? `${a.name} — ${a.drugClass}` : a.name,
        })),
      ]),
    [antibiotics.data],
  );

  const patchIsolate = (idx: number, patch: Partial<EditIsolate>) =>
    setIsolates((prev) => prev.map((iso, i) => (i === idx ? { ...iso, ...patch } : iso)));

  const detectedOrganism = useMemo(
    () => (growth !== 'GROWTH' ? detectOrganismInText(resultText) : null),
    [growth, resultText],
  );

  const switchToGrowthWithAst = () => {
    setGrowth('GROWTH');
    setIsolates((prev) => {
      if (prev.length > 0) return prev;
      const first = blankIsolate();
      if (detectedOrganism) first.organismName = detectedOrganism;
      return [first];
    });
  };

  const handleGrowthSelect = (next: CultureGrowth) => {
    const trimmed = resultText.trim();
    const isDefault =
      !trimmed || Object.values(DEFAULT_RESULT_TEXT).some((def) => def && def === trimmed);
    setGrowth(next);
    if (isDefault) {
      setResultText(DEFAULT_RESULT_TEXT[next]);
    }
    if (next === 'GROWTH' && isolates.length === 0) {
      setIsolates([blankIsolate()]);
    }
  };

  const addQuickAntibiotic = (isoIdx: number, interpretation: 'S' | 'R' | 'I') => {
    const key = `${isoIdx}-${interpretation}`;
    const raw = (quickDrafts[key] ?? '').trim();
    if (!raw) return;
    const match = antibiotics.data?.find((a) => a.name.toLowerCase() === raw.toLowerCase());
    const name = match ? match.name : raw;
    setIsolates((prev) =>
      prev.map((iso, idx) => {
        if (idx !== isoIdx) return iso;
        const already = iso.susceptibilities.some(
          (s) => s.antibioticName.trim().toLowerCase() === name.toLowerCase() && s.interpretation === interpretation,
        );
        if (already) return iso;
        return {
          ...iso,
          susceptibilities: [
            ...iso.susceptibilities,
            {
              antibioticId: match?.id ?? null,
              antibioticName: name,
              interpretation,
              mic: '',
              zone: '',
              method: '',
            },
          ],
        };
      }),
    );
    setQuickDrafts((prev) => ({ ...prev, [key]: '' }));
  };

  const editorRef = useRef<HTMLDivElement>(null);

  const handleSuscKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const inputs = Array.from(
      editorRef.current?.querySelectorAll<HTMLInputElement>('[data-susc-input]') ?? [],
    );
    const index = inputs.indexOf(e.currentTarget);
    if (index < 0) return;
    const target = inputs[e.key === 'ArrowUp' ? index - 1 : index + 1];
    if (!target) return;
    e.preventDefault();
    target.focus();
    target.select();
  };

  const patchSusc = (iso: number, s: number, patch: Partial<EditSusc>) =>
    setIsolates((prev) =>
      prev.map((it, i) =>
        i === iso
          ? { ...it, susceptibilities: it.susceptibilities.map((su, j) => (j === s ? { ...su, ...patch } : su)) }
          : it,
      ),
    );

  const save = useCallback(async () => {
    const cleanResultText = resultText.trim();
    // Keep any isolate that either has an organism name OR has antibiotics entered (using resultText as fallback name).
    const activeIsolates = isolates
      .map((iso) => {
        const cleanSuscs = iso.susceptibilities.filter(
          (s) => s.antibioticId != null || s.antibioticName.trim(),
        );
        const orgName =
          iso.organismName.trim() ||
          (cleanSuscs.length > 0 && cleanResultText ? cleanResultText.slice(0, 160) : '');
        return { ...iso, organismName: orgName, susceptibilities: cleanSuscs };
      })
      .filter((i) => i.organismName.trim());

    if (growth === 'GROWTH' && activeIsolates.length === 0 && !cleanResultText) {
      toast.error(
        t('Write the culture result or record at least one isolate, or change the outcome to no growth / normal flora / mixed flora.'),
      );
      return;
    }

    setSaving(true);
    try {
      const body = {
        growth,
        resultText: cleanResultText || null,
        comment: comment.trim() || null,
        isolates:
          growth === 'GROWTH'
            ? activeIsolates.map((i) => ({
                organismName: i.organismName.trim(),
                colonyCount: i.colonyCount.trim() || null,
                significance: i.significance,
                note: i.note.trim() || null,
                susceptibilities: i.susceptibilities.map((s) => ({
                  antibioticId: s.antibioticId,
                  antibioticName: s.antibioticName.trim() || null,
                  interpretation: s.interpretation,
                  mic: s.mic.trim() || null,
                  zone: s.zone.trim() || null,
                  method: s.method || null,
                })),
              }))
            : [],
      };
      await resultsApi.saveCulture(result.id, body);
      toast.success(t('Culture result saved'));
      onSaved();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to save culture result'));
    } finally {
      setSaving(false);
    }
  }, [growth, resultText, comment, isolates, result.id, toast, t, onSaved]);

  useEffect(() => {
    if (!saveRef) return;
    saveRef.current = editable ? save : null;
    return () => {
      saveRef.current = null;
    };
  }, [saveRef, editable, save]);

  // ---- read-only view ------------------------------------------------
  if (!editable) {
    const c = result.culture;
    return (
      <Card>
        <CardHeader title={t('Culture & sensitivity')} />
        <CardBody className="space-y-4">
          {!c ? (
            <p className="text-sm text-muted">{t('No culture result entered yet.')}</p>
          ) : (
            <>
              <div className="rounded-lg border border-border bg-surface-muted/30 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted">{t('Result')}</span>
                  <Badge tone={c.growth === 'GROWTH' ? 'warning' : 'success'}>
                    {t(CULTURE_GROWTH_LABEL[c.growth])}
                  </Badge>
                </div>
                <p className="mt-1.5 whitespace-pre-line text-sm font-medium text-foreground">
                  {c.resultText?.trim() || c.growthDescription}
                </p>
              </div>

              {c.isolates.map((iso) => {
                const sensitive = iso.susceptibilities.filter((s) => s.interpretation === 'S').map(formatAbLabel);
                const resistant = iso.susceptibilities.filter((s) => s.interpretation === 'R').map(formatAbLabel);
                const intermediate = [
                  ...iso.susceptibilities.filter((s) => s.interpretation === 'I').map(formatAbLabel),
                  ...iso.susceptibilities
                    .filter((s) => s.interpretation === 'SDD')
                    .map((s) => `${formatAbLabel(s)} (SDD)`),
                ];
                const rowCount = Math.max(sensitive.length, resistant.length, intermediate.length);
                return (
                  <div key={iso.sequenceNo} className="rounded-lg border border-border p-3.5 space-y-2.5">
                    <p className="text-sm font-medium">
                      {c.isolates.length > 1 ? `${iso.sequenceNo}. ` : ''}
                      <span className="italic">{iso.organismName}</span>
                      {iso.colonyCount ? <span className="text-muted"> — {iso.colonyCount}</span> : null}
                      <span className="ml-2 inline-block align-middle">
                        <Badge tone="neutral">{iso.significance.replace('_', ' ').toLowerCase()}</Badge>
                      </span>
                    </p>
                    {rowCount > 0 && (
                      <div className="overflow-x-auto rounded-md border border-border">
                        <table className="w-full table-fixed border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-border bg-surface-muted/50 text-left text-xs font-semibold">
                              <th scope="col" className="border-r border-border px-3 py-2 text-success">
                                {t('Sensitive Antibiotics')}
                              </th>
                              <th scope="col" className="border-r border-border px-3 py-2 text-danger">
                                {t('Resistant Antibiotics')}
                              </th>
                              <th scope="col" className="px-3 py-2 text-warning">
                                {t('Intermediate Antibiotics')}
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {Array.from({ length: rowCount }).map((_, ri) => (
                              <tr key={ri} className="border-t border-border">
                                <td className="border-r border-border px-3 py-1.5 align-top">{sensitive[ri] ?? ''}</td>
                                <td className="border-r border-border px-3 py-1.5 align-top">{resistant[ri] ?? ''}</td>
                                <td className="px-3 py-1.5 align-top">{intermediate[ri] ?? ''}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {iso.note && <p className="text-xs text-muted">{iso.note}</p>}
                  </div>
                );
              })}

              {result.comment && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t('Comment / interpretation')}</p>
                  <p className="mt-1 whitespace-pre-line text-sm text-muted">{result.comment}</p>
                </div>
              )}
            </>
          )}
        </CardBody>
      </Card>
    );
  }

  // ---- editor ------------------------------------------------------
  const firstIsolate = isolates[0];
  const canFillFromIsolate = growth === 'GROWTH' && Boolean(firstIsolate?.organismName.trim());

  return (
    <Card>
      <CardHeader title={t('Culture & sensitivity')} />
      <CardBody className="space-y-4">
        <div ref={editorRef} className="space-y-4">
          {/* Shared datalist for typing or picking any antibiotic in both Quick and Detailed modes */}
          <datalist id="culture-antibiotics">
            {(antibiotics.data ?? []).map((a) => (
              <option key={a.id} value={a.name} />
            ))}
          </datalist>

          <div>
            <p className="mb-1.5 text-sm font-medium text-foreground">{t('Growth outcome')}</p>
            <div className="flex flex-wrap gap-2">
              {GROWTH_ORDER.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => handleGrowthSelect(g)}
                  className={cn(
                    'rounded-md border px-3 py-1.5 text-sm transition-colors',
                    growth === g
                      ? 'border-primary bg-primary/10 font-medium text-primary'
                      : 'border-input hover:bg-surface-muted',
                  )}
                >
                  {g === 'GROWTH' ? t('Growth (Organism + AST)') : t(CULTURE_GROWTH_LABEL[g])}
                </button>
              ))}
            </div>
            {growth !== 'GROWTH' && (
              <p className="mt-1.5 text-xs text-muted">
                {t('To enter an isolated organism and Antibiotic Susceptibility (AST), select')}{' '}
                <button
                  type="button"
                  onClick={switchToGrowthWithAst}
                  className="font-semibold text-primary underline-offset-2 hover:underline"
                >
                  {t('Growth (Organism + AST)')}
                </button>
                .
              </p>
            )}
          </div>

          {/* Direct Result input — always available for every growth outcome */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="culture-result-text" className="text-sm font-medium text-foreground">
                {t('Result')}
              </label>
              {canFillFromIsolate && firstIsolate && (
                <button
                  type="button"
                  onClick={() => {
                    const composed = firstIsolate.colonyCount.trim()
                      ? `${firstIsolate.organismName.trim()} isolated in high count (${firstIsolate.colonyCount.trim()})`
                      : `${firstIsolate.organismName.trim()} isolated`;
                    setResultText(composed);
                  }}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {t('Fill from isolate')}
                </button>
              )}
            </div>
            <Textarea
              id="culture-result-text"
              rows={2}
              placeholder={
                growth === 'GROWTH'
                  ? 'e.g. Escherichia coli isolated in high count (>10^5 CFU/ml)'
                  : DEFAULT_RESULT_TEXT[growth]
              }
              value={resultText}
              onChange={(e) => setResultText(e.target.value)}
            />
            {detectedOrganism !== null && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
                <span className="font-medium text-foreground">
                  {t('Organism detected in result text — AST table is hidden while "{mode}" is selected.', {
                    mode: t(CULTURE_GROWTH_LABEL[growth]),
                  })}
                </span>
                <Button type="button" size="sm" onClick={switchToGrowthWithAst}>
                  {t('Switch to Growth & Open AST')}
                </Button>
              </div>
            )}
            {QUICK_RESULT_PRESETS[growth].length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] text-muted">{t('Quick insert')}:</span>
                {QUICK_RESULT_PRESETS[growth].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setResultText(preset)}
                    className="rounded-full border border-border bg-surface-muted/50 px-2.5 py-0.5 text-[11px] text-muted transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-foreground"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            )}
          </div>

          {growth === 'GROWTH' && (
            <div className="space-y-3">
              {/* Organism names (COMMON_ORGANISMS) are clinical/lab terminology — never translated. */}
              <datalist id="culture-organisms">
                {COMMON_ORGANISMS.map((o) => (
                  <option key={o} value={o} />
                ))}
              </datalist>

              {isolates.map((iso, idx) => (
                <div key={idx} className="rounded-lg border border-border p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-label uppercase text-muted">{t('Isolate {n}', { n: idx + 1 })}</span>
                    {isolates.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setIsolates((p) => p.filter((_, i) => i !== idx))}
                        className="rounded p-1 text-muted hover:text-danger"
                        aria-label={t('Remove isolate {n}', { n: idx + 1 })}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    )}
                  </div>

                  {/* Organism name, colony count and significance are clinical findings, not UI copy. */}
                  <div className="grid gap-3 sm:grid-cols-4">
                    <Input
                      label={t('Organism')}
                      placeholder="e.g. Escherichia coli"
                      list="culture-organisms"
                      className="sm:col-span-2"
                      value={iso.organismName}
                      onChange={(e) => patchIsolate(idx, { organismName: e.target.value })}
                    />
                    <Input
                      label={t('Colony count')}
                      placeholder=">10^5 CFU/ml"
                      value={iso.colonyCount}
                      onChange={(e) => patchIsolate(idx, { colonyCount: e.target.value })}
                    />
                    <Select
                      label={t('Significance')}
                      options={SIGNIFICANCE.map((s) => ({ value: s, label: s.replace('_', ' ').toLowerCase() }))}
                      value={iso.significance}
                      onChange={(e) => patchIsolate(idx, { significance: e.target.value as OrganismSignificance })}
                    />
                  </div>

                  {/* Antibiotic Susceptibility header + mode toggle */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <p className="text-label uppercase text-muted">{t('Antibiotic susceptibility')}</p>
                    <div className="inline-flex rounded-md border border-border bg-surface-muted/40 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setAbViewMode('quick')}
                        className={cn(
                          'rounded px-2.5 py-1 font-medium transition-colors',
                          abViewMode === 'quick'
                            ? 'bg-surface text-foreground shadow-sm'
                            : 'text-muted hover:text-foreground',
                        )}
                      >
                        {t('Quick S / R / I')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAbViewMode('detailed')}
                        className={cn(
                          'rounded px-2.5 py-1 font-medium transition-colors',
                          abViewMode === 'detailed'
                            ? 'bg-surface text-foreground shadow-sm'
                            : 'text-muted hover:text-foreground',
                        )}
                      >
                        {t('Detailed (Zone / MIC)')}
                      </button>
                    </div>
                  </div>

                  {abViewMode === 'quick' ? (
                    <div className="grid gap-2.5 md:grid-cols-3">
                      {QUICK_BUCKETS.map((bucket) => {
                        const key = `${idx}-${bucket.code}`;
                        const items = iso.susceptibilities
                          .map((s, si) => ({ s, si }))
                          .filter(({ s }) => s.interpretation === bucket.code && s.antibioticName.trim());
                        return (
                          <div
                            key={bucket.code}
                            className="flex flex-col rounded-lg border border-border bg-surface overflow-hidden"
                          >
                            <div
                              className={cn(
                                'flex items-center justify-between border-b px-3 py-2 text-xs font-semibold',
                                bucket.headerClass,
                              )}
                            >
                              <span>{t(bucket.heading)}</span>
                              <span className="tabular-nums opacity-80">{items.length}</span>
                            </div>
                            <div className="flex-1 space-y-1.5 p-2.5">
                              {items.length === 0 ? (
                                <p className="py-1 text-xs text-muted/80">{t('None added')}</p>
                              ) : (
                                <ul className="space-y-1">
                                  {items.map(({ s, si }) => (
                                    <li
                                      key={si}
                                      className={cn(
                                        'flex items-center justify-between gap-2 rounded-md border px-2.5 py-1 text-xs font-medium',
                                        bucket.chipClass,
                                      )}
                                    >
                                      <span className="truncate">{formatAbLabel(s)}</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          patchIsolate(idx, {
                                            susceptibilities: iso.susceptibilities.filter((_, j) => j !== si),
                                          })
                                        }
                                        className="shrink-0 rounded p-0.5 text-muted hover:text-danger"
                                        aria-label={t('Remove {drug}', { drug: s.antibioticName })}
                                      >
                                        <X className="h-3.5 w-3.5" aria-hidden />
                                      </button>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                            <div className="flex items-center gap-1 border-t border-border bg-surface-muted/30 p-2">
                              <input
                                type="text"
                                list="culture-antibiotics"
                                aria-label={t(bucket.heading)}
                                placeholder={t(bucket.placeholder)}
                                value={quickDrafts[key] ?? ''}
                                onChange={(e) => setQuickDrafts((prev) => ({ ...prev, [key]: e.target.value }))}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    addQuickAntibiotic(idx, bucket.code);
                                  }
                                }}
                                className="h-8 min-w-0 flex-1 rounded-md border border-input bg-surface px-2 text-xs text-foreground placeholder:text-muted focus:border-primary focus:outline-none focus:ring-1 focus:ring-ring"
                              />
                              <button
                                type="button"
                                onClick={() => addQuickAntibiotic(idx, bucket.code)}
                                aria-label={t('Add to {group}', { group: bucket.heading })}
                                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-input bg-surface text-foreground transition-colors hover:border-primary/50 hover:bg-primary/5 hover:text-primary"
                              >
                                <Plus className="h-3.5 w-3.5" aria-hidden />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[36rem] text-sm">
                          <thead className="text-left text-xs uppercase text-muted">
                            <tr>
                              <th scope="col" className="py-1 pr-2">{t('Antibiotic')}</th>
                              <th scope="col" className="py-1 pr-2">S / I / R</th>
                              <th scope="col" className="py-1 pr-2">{t('Zone (mm)')}</th>
                              <th scope="col" className="py-1 pr-2">MIC</th>
                              <th scope="col" className="py-1" />
                            </tr>
                          </thead>
                          <tbody>
                            {iso.susceptibilities.map((s, si) => (
                              <tr key={si} className="border-t border-border">
                                <td className="py-1 pr-2">
                                  {s.antibioticId != null || !s.antibioticName ? (
                                    <Select
                                      options={abOptions}
                                      value={s.antibioticId ? String(s.antibioticId) : ''}
                                      onChange={(e) => {
                                        const id = e.target.value ? Number(e.target.value) : null;
                                        const name = antibiotics.data?.find((a) => a.id === id)?.name ?? '';
                                        patchSusc(idx, si, { antibioticId: id, antibioticName: name });
                                      }}
                                    />
                                  ) : (
                                    <input
                                      list="culture-antibiotics"
                                      aria-label={t('Antibiotic')}
                                      className="h-9 w-full rounded-md border border-input bg-surface px-2.5 text-sm"
                                      value={s.antibioticName}
                                      onChange={(e) => {
                                        const raw = e.target.value;
                                        const match = antibiotics.data?.find(
                                          (a) => a.name.toLowerCase() === raw.trim().toLowerCase(),
                                        );
                                        patchSusc(idx, si, {
                                          antibioticId: match?.id ?? null,
                                          antibioticName: raw,
                                        });
                                      }}
                                    />
                                  )}
                                </td>
                                <td className="py-1 pr-2">
                                  <div className="flex gap-1">
                                    {SIR.map((v) => (
                                      <button
                                        key={v}
                                        type="button"
                                        title={SUSCEPTIBILITY_LABEL[v]}
                                        onClick={() => patchSusc(idx, si, { interpretation: v })}
                                        className={cn(
                                          'h-8 w-9 rounded text-xs font-semibold',
                                          s.interpretation === v
                                            ? SIR_TONE[v] + ' ring-2 ring-ring'
                                            : 'bg-surface-muted text-muted hover:bg-surface',
                                        )}
                                      >
                                        {v}
                                      </button>
                                    ))}
                                  </div>
                                </td>
                                <td className="py-1 pr-2">
                                  <input
                                    data-susc-input
                                    aria-label={t('Zone in mm for {drug}', { drug: s.antibioticName || `#${si + 1}` })}
                                    onKeyDown={handleSuscKeyDown}
                                    className="h-8 w-20 rounded border border-input bg-surface px-2"
                                    value={s.zone}
                                    onChange={(e) => patchSusc(idx, si, { zone: e.target.value })}
                                  />
                                </td>
                                <td className="py-1 pr-2">
                                  <input
                                    data-susc-input
                                    aria-label={t('MIC for {drug}', { drug: s.antibioticName || `#${si + 1}` })}
                                    onKeyDown={handleSuscKeyDown}
                                    className="h-8 w-24 rounded border border-input bg-surface px-2"
                                    value={s.mic}
                                    onChange={(e) => patchSusc(idx, si, { mic: e.target.value })}
                                  />
                                </td>
                                <td className="py-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      patchIsolate(idx, {
                                        susceptibilities: iso.susceptibilities.filter((_, j) => j !== si),
                                      })
                                    }
                                    className="rounded p-1 text-muted hover:text-danger"
                                    aria-label={t('Remove antibiotic')}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          patchIsolate(idx, { susceptibilities: [...iso.susceptibilities, blankSusc()] })
                        }
                        className="mt-1.5 text-sm font-medium text-primary hover:underline"
                      >
                        + {t('Add antibiotic')}
                      </button>
                    </div>
                  )}

                  <Input
                    label={t('Isolate note')}
                    value={iso.note}
                    onChange={(e) => patchIsolate(idx, { note: e.target.value })}
                  />
                </div>
              ))}

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsolates((p) => [...p, blankIsolate()])}
              >
                <Plus className="h-4 w-4" aria-hidden />
                {t('Add isolate')}
              </Button>
            </div>
          )}

          <Textarea
            label={t('Comment / interpretation')}
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />

          <Button onClick={save} loading={saving}>
            {t('Save culture result')}
          </Button>
        </div>
      </CardBody>
      {unsavedDialog}
    </Card>
  );
}
