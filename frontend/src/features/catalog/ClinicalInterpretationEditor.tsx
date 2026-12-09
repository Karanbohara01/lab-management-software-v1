import { useMemo, useState } from 'react';
import { BookOpen, Eye, FileText, Plus, Sparkles, Table2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { useT } from '@/i18n';
import {
  CLINICAL_INTERPRETATION_PRESETS,
  matchInterpretationPreset,
  parseStructuredInterpretation,
  serializeStructuredInterpretation,
} from './clinicalInterpretationPresets';

/**
 * Dedicated structured Clinical Interpretation editor for the Test Catalog.
 * Lets labs load NABL / ISO 15189 clinical interpretation presets in 1 click, manage clean
 * 2-column (Category / Range -> Clinical Significance) rows + clinical notes without knowing
 * pipe syntax, switch to raw text for bulk pasting, and preview exactly how it prints on reports.
 */
export function ClinicalInterpretationEditor({
  value,
  onChange,
  testCode,
  testName,
  isSemiQuant = false,
}: {
  value: string;
  onChange: (next: string) => void;
  testCode?: string;
  testName?: string;
  isSemiQuant?: boolean;
}) {
  const t = useT();
  const [mode, setMode] = useState<'structured' | 'raw' | 'preview'>('structured');
  const [selectedPresetId, setSelectedPresetId] = useState('');

  const parsed = useMemo(() => parseStructuredInterpretation(value), [value]);
  const suggestedPreset = useMemo(() => matchInterpretationPreset(testCode, testName), [testCode, testName]);
  const isEmpty = !value.trim();

  const updateRows = (nextRows: Array<{ left: string; right: string }>) => {
    onChange(serializeStructuredInterpretation({ rows: nextRows, notes: parsed.notes }));
  };

  const updateNotes = (nextNotes: string) => {
    onChange(serializeStructuredInterpretation({ rows: parsed.rows, notes: nextNotes }));
  };

  const applyPreset = (presetId: string) => {
    const preset = CLINICAL_INTERPRETATION_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    onChange(preset.content);
    setSelectedPresetId('');
  };

  return (
    <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
      {/* Header & Mode Switcher */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <BookOpen className="h-4 w-4 text-primary" aria-hidden />
            {t('Clinical Interpretation (Printed on Diagnostic Report)')}
          </h4>
          <p className="mt-0.5 text-xs text-muted">
            {t('Add clinical ranges, diagnostic cut-offs, disease associations, or physician guidance printed below the test results.')}
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-border bg-surface-muted/40 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode('structured')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-colors ${
              mode === 'structured' ? 'bg-surface text-foreground shadow-sm' : 'text-muted hover:text-foreground'
            }`}
          >
            <Table2 className="h-3 w-3" aria-hidden />
            {t('Structured')}
          </button>
          <button
            type="button"
            onClick={() => setMode('raw')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-colors ${
              mode === 'raw' ? 'bg-surface text-foreground shadow-sm' : 'text-muted hover:text-foreground'
            }`}
          >
            <FileText className="h-3 w-3" aria-hidden />
            {t('Raw Text')}
          </button>
          <button
            type="button"
            onClick={() => setMode('preview')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-colors ${
              mode === 'preview' ? 'bg-surface text-foreground shadow-sm' : 'text-muted hover:text-foreground'
            }`}
          >
            <Eye className="h-3 w-3" aria-hidden />
            {t('Report Preview')}
          </button>
        </div>
      </div>

      {/* Standard Clinical Preset Loader Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/20 bg-primary/[0.04] px-3 py-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden />
          <span>{t('Standard clinical library:')}</span>
        </div>

        {isEmpty && suggestedPreset && (
          <Button
            type="button"
            size="sm"
            onClick={() => applyPreset(suggestedPreset.id)}
          >
            {t('Load {name}', { name: suggestedPreset.label })}
          </Button>
        )}

        <div className="min-w-[210px] flex-1 sm:max-w-xs">
          <Select
            size="sm"
            value={selectedPresetId}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedPresetId(id);
              if (id) applyPreset(id);
            }}
            options={[
              { value: '', label: t('Choose a standard template…') },
              ...CLINICAL_INTERPRETATION_PRESETS.map((p) => ({
                value: p.id,
                label: `${p.category} · ${p.label}`,
              })),
            ]}
          />
        </div>

        {!isEmpty && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => onChange('')}
            className="text-muted hover:text-danger"
          >
            {t('Clear')}
          </Button>
        )}
      </div>

      {/* MODE 1: Structured Table + Clinical Notes */}
      {mode === 'structured' && (
        <div className="space-y-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                {isSemiQuant
                  ? t('Antigen / Marker Disease Association Rows')
                  : t('Diagnostic Cut-Off / Interpretation Rows')}
              </span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => updateRows([...parsed.rows, { left: '', right: '' }])}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                {t('Add Row')}
              </Button>
            </div>

            {parsed.rows.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-3 py-3 text-center text-xs text-muted">
                {t('No interpretation rows yet — click "Add Row" or pick a standard template above.')}
              </p>
            ) : (
              <div className="space-y-2">
                {parsed.rows.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid gap-2 rounded-lg border border-border bg-surface-muted/20 p-2 sm:grid-cols-[13rem_1fr_auto]"
                  >
                    <Input
                      inputSize="sm"
                      placeholder={isSemiQuant ? t('e.g. dsDNA') : t('e.g. Prediabetes (5.7–6.4%)')}
                      value={row.left}
                      onChange={(e) => {
                        const next = parsed.rows.map((r, i) => (i === idx ? { ...r, left: e.target.value } : r));
                        updateRows(next);
                      }}
                    />
                    <Input
                      inputSize="sm"
                      placeholder={
                        isSemiQuant
                          ? t('e.g. SLE (Systemic Lupus Erythematosus)')
                          : t('e.g. Increased risk of diabetes; lifestyle counseling recommended')
                      }
                      value={row.right}
                      onChange={(e) => {
                        const next = parsed.rows.map((r, i) => (i === idx ? { ...r, right: e.target.value } : r));
                        updateRows(next);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => updateRows(parsed.rows.filter((_, i) => i !== idx))}
                      className="self-center rounded p-1.5 text-muted hover:bg-surface-muted hover:text-danger"
                      aria-label={t('Remove interpretation row')}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Textarea
            label={t('Additional clinical notes / limitations (printed below table)')}
            rows={2}
            placeholder={t('e.g. Note: Correlate clinically with patient history and serial measurements.')}
            value={parsed.notes}
            onChange={(e) => updateNotes(e.target.value)}
          />
        </div>
      )}

      {/* MODE 2: Raw Text */}
      {mode === 'raw' && (
        <div className="space-y-1.5">
          <Textarea
            label={t('Clinical interpretation text ("Category | Significance" one per line, or plain notes)')}
            rows={6}
            placeholder={'Normal (ADA) | HbA1c < 5.7%\nPrediabetes | HbA1c 5.7% - 6.4%\nDiabetes | HbA1c >= 6.5%\nNote: Correlate clinically.'}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      )}

      {/* MODE 3: Report Print Preview */}
      {mode === 'preview' && (
        <div className="rounded-lg border border-gray-300 bg-white p-3 text-[11px] text-gray-900">
          {isEmpty ? (
            <p className="text-center text-xs text-gray-500 py-3">
              {t('Nothing configured yet — this test will print without an interpretation block.')}
            </p>
          ) : (
            <>
              <div className="mb-1.5 font-bold uppercase tracking-wide text-slate-800">
                {isSemiQuant
                  ? t('Clinical Interpretation & Disease Association')
                  : t('Clinical Interpretation')}
              </div>
              {parsed.rows.length > 0 && (
                <table className="w-full border-collapse text-[10.5px]">
                  <thead>
                    <tr className="border-b border-gray-300 bg-gray-50 text-left text-gray-700">
                      <th className="w-44 px-2 py-1">
                        {isSemiQuant ? t('Antigen / Marker') : t('Category / Parameter')}
                      </th>
                      <th className="px-2 py-1">
                        {isSemiQuant ? t('Associated Clinical Condition / Notes') : t('Clinical Significance')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsed.rows.map((r, i) => (
                      <tr key={i} className="border-b border-gray-200 last:border-b-0">
                        <td className="px-2 py-1 font-semibold text-gray-900 align-top">{r.left}</td>
                        <td className="px-2 py-1 text-gray-700 align-top">{r.right}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {parsed.notes.trim() && (
                <div className="mt-1.5 space-y-0.5 text-[10.5px] leading-snug text-gray-700">
                  {parsed.notes
                    .split(/\r?\n/)
                    .filter((l) => l.trim())
                    .map((line, i) => (
                      <p key={i}>{line}</p>
                    ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
