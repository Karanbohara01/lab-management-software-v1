import { useEffect, useRef, useState } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowDown, ArrowUp, GripVertical, ListPlus, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Checkbox } from '@/components/ui/Checkbox';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { ANALYTE_PRESETS, findAnalytePreset, UNIT_OPTIONS } from '../analytePresets';
import { DATA_TYPE_LABELS, SPECIMEN_LABELS } from '../types';
import { masterCatalogAdminApi } from './api';
import type { MasterTestDetail } from './types';
import { useT, tOpts } from '@/i18n';

const numish = z.preprocess(
  (v) => (v === '' || v == null ? null : v),
  z.coerce.number().nullable(),
);

const intish = z.preprocess(
  (v) => (v === '' || v == null ? null : v),
  z.coerce.number().int().nullable(),
);

const paramSchema = z.object({
  code: z.string().max(32).optional(),
  name: z.string().min(1, 'Required').max(160),
  unit: z.string().max(32).optional(),
  dataType: z.enum(['NUMERIC', 'TEXT', 'LONG_TEXT', 'CATEGORICAL', 'POSITIVE_NEGATIVE', 'REACTIVE_NONREACTIVE']),
  decimalPlaces: intish,
  groupHeading: z.string().max(120).optional(),
  low: numish,
  high: numish,
  criticalLow: numish,
  criticalHigh: numish,
});
type ParamFormValues = z.infer<typeof paramSchema>;

const schema = z.object({
  code: z.string().min(1, 'Required').max(32),
  name: z.string().min(1, 'Required').max(160),
  departmentName: z.string().min(1, 'Required').max(120),
  category: z.string().max(80).optional(),
  specimenType: z.string().min(1),
  suggestedPrice: z.coerce.number().min(0),
  turnaroundHours: intish,
  displayOrder: z.coerce.number().int().default(0),
  reportLayout: z.enum(['STANDARD', 'SEMI_QUANT_PROFILE', 'NARRATIVE']),
  active: z.boolean(),
  parameters: z.array(paramSchema),
});
type FormValues = z.infer<typeof schema>;

const SPECIMEN_OPTIONS = Object.entries(SPECIMEN_LABELS).map(([value, label]) => ({ value, label }));
const DATA_TYPE_OPTIONS = Object.entries(DATA_TYPE_LABELS).map(([value, label]) => ({ value, label }));

/** Common department names — just a suggestion list (free text is still fine); a clinic without
 * a matching department gets one auto-created on import, so consistent naming here means fewer
 * near-duplicate departments ("Hematology" vs "Haematology") across imports. */
const DEPARTMENT_SUGGESTIONS = [
  'Hematology',
  'Biochemistry',
  'Clinical Pathology',
  'Microbiology',
  'Serology & Immunology',
  'Endocrinology',
  'Histopathology',
  'Cytology',
  'Molecular Diagnostics',
  'Coagulation',
];

const EMPTY_PARAM: ParamFormValues = {
  code: '',
  name: '',
  unit: '',
  dataType: 'NUMERIC',
  decimalPlaces: null,
  groupHeading: '',
  low: null,
  high: null,
  criticalLow: null,
  criticalHigh: null,
};

function presetToParam(name: string): ParamFormValues {
  const preset = findAnalytePreset(name);
  if (!preset) return { ...EMPTY_PARAM, name };
  return {
    code: preset.code ?? '',
    name: preset.name,
    unit: preset.unit ?? '',
    dataType: 'NUMERIC',
    decimalPlaces: preset.decimalPlaces ?? null,
    groupHeading: preset.group ?? '',
    low: preset.low ?? null,
    high: preset.high ?? null,
    criticalLow: preset.criticalLow ?? null,
    criticalHigh: preset.criticalHigh ?? null,
  };
}

export function MasterTestFormModal({
  open,
  onClose,
  test,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  test: MasterTestDetail | null;
  onSaved: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const isEdit = !!test;
  const [presetPanelOpen, setPresetPanelOpen] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      code: '',
      name: '',
      departmentName: '',
      specimenType: 'BLOOD_SERUM',
      suggestedPrice: 0,
      displayOrder: 0,
      reportLayout: 'STANDARD',
      active: true,
      parameters: [],
    },
  });
  const { fields, append, remove, move } = useFieldArray({ control, name: 'parameters' });
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [recentlyMovedId, setRecentlyMovedId] = useState<string | null>(null);
  const moveTimerRef = useRef<number | null>(null);
  const addedNames = new Set(fields.map((f) => f.name.trim().toLowerCase()));

  useEffect(() => {
    return () => {
      if (moveTimerRef.current != null) window.clearTimeout(moveTimerRef.current);
    };
  }, []);

  const reorderParameter = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= fields.length || to >= fields.length) return;
    const movedId = fields[from]?.id ?? null;
    move(from, to);
    setRecentlyMovedId(movedId);
    if (moveTimerRef.current != null) window.clearTimeout(moveTimerRef.current);
    moveTimerRef.current = window.setTimeout(() => setRecentlyMovedId(null), 650);
  };

  useEffect(() => {
    if (!open) return;
    setPresetPanelOpen(false);
    if (test) {
      reset({
        code: test.code,
        name: test.name,
        departmentName: test.departmentName,
        category: test.category ?? '',
        specimenType: test.specimenType,
        suggestedPrice: test.suggestedPrice,
        turnaroundHours: test.turnaroundHours ?? null,
        displayOrder: test.displayOrder,
        reportLayout: test.reportLayout ?? 'STANDARD',
        active: test.active,
        parameters: test.parameters.map((p) => ({
          code: p.code ?? '',
          name: p.name,
          unit: p.unit ?? '',
          dataType: p.dataType,
          decimalPlaces: p.decimalPlaces,
          groupHeading: p.groupHeading ?? '',
          low: p.referenceRanges[0]?.lowValue ?? null,
          high: p.referenceRanges[0]?.highValue ?? null,
          criticalLow: p.referenceRanges[0]?.criticalLow ?? null,
          criticalHigh: p.referenceRanges[0]?.criticalHigh ?? null,
        })),
      });
    } else {
      reset({
        code: '',
        name: '',
        departmentName: '',
        category: '',
        specimenType: 'BLOOD_SERUM',
        suggestedPrice: 0,
        turnaroundHours: null,
        displayOrder: 0,
        reportLayout: 'STANDARD',
        active: true,
        parameters: [],
      });
    }
  }, [open, test, reset]);

  /** Typing/picking a known analyte name (via the datalist) fills in its unit/range for free. */
  const applyPresetToRow = (index: number, typed: string) => {
    const preset = findAnalytePreset(typed);
    if (!preset) return;
    const current = fields[index];
    const empty = (v: unknown) => v === '' || v == null;
    const put = (key: keyof ParamFormValues, value: string | number) =>
      setValue(`parameters.${index}.${key}` as 'parameters.0.name', String(value) as never, { shouldDirty: true });
    if (empty(current?.code) && preset.code) put('code', preset.code);
    if (empty(current?.unit) && preset.unit) put('unit', preset.unit);
    if (empty(current?.decimalPlaces) && preset.decimalPlaces != null) put('decimalPlaces', preset.decimalPlaces);
    if (empty(current?.groupHeading) && preset.group) put('groupHeading', preset.group);
    if (empty(current?.low) && preset.low != null) put('low', preset.low);
    if (empty(current?.high) && preset.high != null) put('high', preset.high);
    if (empty(current?.criticalLow) && preset.criticalLow != null) put('criticalLow', preset.criticalLow);
    if (empty(current?.criticalHigh) && preset.criticalHigh != null) put('criticalHigh', preset.criticalHigh);
  };

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      code: values.code.trim().toUpperCase(),
      name: values.name.trim(),
      departmentName: values.departmentName.trim(),
      category: values.category || undefined,
      specimenType: values.specimenType as MasterTestDetail['specimenType'],
      suggestedPrice: values.suggestedPrice,
      turnaroundHours: values.turnaroundHours ?? undefined,
      displayOrder: values.displayOrder,
      reportLayout: values.reportLayout,
      active: values.active,
      parameters: values.parameters.map((p, i) => ({
        code: p.code || null,
        name: p.name.trim(),
        unit: p.unit || null,
        dataType: p.dataType,
        displayOrder: i + 1,
        decimalPlaces: p.decimalPlaces,
        groupHeading: p.groupHeading || null,
        referenceRanges:
          p.low != null || p.high != null || p.criticalLow != null || p.criticalHigh != null
            ? [
                {
                  appliesToGender: 'ALL' as const,
                  lowValue: p.low,
                  highValue: p.high,
                  criticalLow: p.criticalLow,
                  criticalHigh: p.criticalHigh,
                  normalText: null,
                },
              ]
            : [],
      })),
    };

    try {
      if (isEdit) {
        await masterCatalogAdminApi.update(test!.id, payload);
        toast.success(t('Master test updated'));
      } else {
        await masterCatalogAdminApi.create(payload);
        toast.success(t('Master test created'));
      }
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to save'));
    }
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? t('Edit {code}', { code: test?.code ?? '' }) : t('New master test')}
      description={t("Curated for every clinic to import — not tied to any one clinic's own catalog.")}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button onClick={onSubmit} loading={isSubmitting}>
            {t('Save')}
          </Button>
        </>
      }
    >
      <form className="space-y-5" onSubmit={onSubmit} noValidate>
        <datalist id="master-unit-options">
          {UNIT_OPTIONS.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
        <datalist id="master-analyte-options">
          {ANALYTE_PRESETS.map((p) => (
            <option key={p.code} value={p.name} />
          ))}
        </datalist>
        <datalist id="master-department-options">
          {DEPARTMENT_SUGGESTIONS.map((d) => (
            <option key={d} value={d} />
          ))}
        </datalist>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Input
            label={t('Code')}
            placeholder={t('e.g. CBC, LFT, TSH')}
            hint={t('Unique across the master catalogue — uppercased automatically')}
            error={errors.code?.message}
            {...register('code')}
          />
          <Input label={t('Name')} className="col-span-2" error={errors.name?.message} {...register('name')} />
          <Input
            label={t('Department')}
            list="master-department-options"
            hint={t('Auto-created per clinic if missing')}
            error={errors.departmentName?.message}
            {...register('departmentName')}
          />
          <Input
            label={t('Category')}
            placeholder={t('e.g. Renal panel, Diabetes workup')}
            hint={t("Carried into each clinic's own copy when imported")}
            {...register('category')}
          />
          <Select label={t('Specimen type')} options={tOpts(SPECIMEN_OPTIONS)} {...register('specimenType')} />
          <Input label={t('Suggested price')} type="number" step="0.01" {...register('suggestedPrice')} />
          <Input
            label={t('Turnaround (hrs)')}
            type="number"
            hint={t("Carried into each clinic's copy when imported — leave blank for no turnaround deadline")}
            {...register('turnaroundHours')}
          />
          <Input
            label={t('Display order')}
            type="number"
            hint={t('Where this test sorts when clinics browse the catalogue')}
            {...register('displayOrder')}
          />
          <Select
            label={t('Report layout')}
            options={[
              { value: 'STANDARD', label: t('Standard clinical table') },
              { value: 'SEMI_QUANT_PROFILE', label: t('Semi-Quantitative / Line-Blot profile') },
              { value: 'NARRATIVE', label: t('Narrative / descriptive (section heading + paragraph)') },
            ]}
            {...register('reportLayout')}
          />
        </div>
        <Checkbox label={t('Active (visible to clinics for import)')} {...register('active')} />

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold text-foreground">{t('Parameters')}</p>
            <div className="flex gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setPresetPanelOpen((v) => !v)}>
                <ListPlus className="h-4 w-4" aria-hidden />
                {t('Add from presets')}
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={() => append({ ...EMPTY_PARAM })}>
                <Plus className="h-4 w-4" aria-hidden />
                {t('Blank parameter')}
              </Button>
            </div>
          </div>

          {presetPanelOpen && (
            <div className="mb-3 rounded-md border border-border bg-surface-muted/60 p-3">
              <p className="mb-2 text-xs text-muted">
                {t(
                  'Click any analyte to add it with its typical unit and reference range pre-filled — everything stays editable afterward. Click several in a row to build up a multi-parameter test quickly.',
                )}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {ANALYTE_PRESETS.map((p) => {
                  const already = addedNames.has(p.name.toLowerCase());
                  return (
                    <button
                      key={p.code}
                      type="button"
                      disabled={already}
                      onClick={() => append(presetToParam(p.name))}
                      className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-foreground hover:border-primary hover:bg-primary/5 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {fields.length === 0 ? (
            <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-sm text-muted">
              {t('No parameters yet — add from presets above, or add a blank one.')}
            </p>
          ) : (
            <div className="space-y-2">
              {fields.map((field, i) => (
                <div
                  key={field.id}
                  onDragOver={(e) => {
                    if (dragIndex == null) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverIndex !== i) setDragOverIndex(i);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIndex != null && dragIndex !== i) {
                      reorderParameter(dragIndex, i);
                    }
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={cn(
                    'rounded-md border border-border p-2.5 transition-all duration-200',
                    dragIndex === i && 'opacity-50 ring-1 ring-primary/40',
                    recentlyMovedId === field.id && 'ring-2 ring-primary/50 bg-primary/5',
                    dragIndex != null && dragOverIndex === i && dragIndex > i && 'border-t-2 border-t-primary',
                    dragIndex != null && dragOverIndex === i && dragIndex < i && 'border-b-2 border-b-primary',
                  )}
                >
                  <div
                    draggable={fields.length > 1}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', String(i));
                      setDragIndex(i);
                      setDragOverIndex(i);
                    }}
                    onDragEnd={() => {
                      setDragIndex(null);
                      setDragOverIndex(null);
                    }}
                    className="mb-2 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-1.5">
                      {fields.length > 1 && (
                        <span
                          className="cursor-grab rounded p-0.5 text-muted hover:bg-surface-muted hover:text-foreground active:cursor-grabbing"
                          title={t('Drag to reorder')}
                          aria-hidden
                        >
                          <GripVertical className="h-4 w-4" />
                        </span>
                      )}
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded bg-surface-muted px-1 font-mono text-[11px] font-semibold text-muted tabular-nums">
                        {i + 1}
                      </span>
                      <span className="text-xs font-medium text-muted">
                        {t('Parameter {n}', { n: i + 1 })}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      {fields.length > 1 && (
                        <div className="inline-flex items-center rounded-md border border-border/80 bg-surface-muted/40">
                          <button
                            type="button"
                            onClick={() => reorderParameter(i, i - 1)}
                            disabled={i === 0}
                            title={t('Move parameter up')}
                            aria-label={t('Move parameter {n} up', { n: i + 1 })}
                            className="rounded-l-md p-1 text-muted transition-colors hover:bg-surface-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                          </button>
                          <span className="h-3.5 w-px bg-border/80" aria-hidden />
                          <button
                            type="button"
                            onClick={() => reorderParameter(i, i + 1)}
                            disabled={i === fields.length - 1}
                            title={t('Move parameter down')}
                            aria-label={t('Move parameter {n} down', { n: i + 1 })}
                            className="rounded-r-md p-1 text-muted transition-colors hover:bg-surface-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                          </button>
                        </div>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => remove(i)}
                        aria-label={t('Remove parameter')}
                      >
                        <Trash2 className="h-4 w-4 text-danger" aria-hidden />
                      </Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    <Input placeholder={t('Code')} {...register(`parameters.${i}.code`)} />
                    <Input
                      placeholder={t('Name')}
                      className="col-span-2"
                      list="master-analyte-options"
                      error={errors.parameters?.[i]?.name?.message}
                      {...register(`parameters.${i}.name`, { onChange: (e) => applyPresetToRow(i, e.target.value) })}
                    />
                    <Input placeholder={t('Unit')} list="master-unit-options" {...register(`parameters.${i}.unit`)} />
                    <Select options={tOpts(DATA_TYPE_OPTIONS)} {...register(`parameters.${i}.dataType`)} />
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                    <Input placeholder={t('Decimal places')} type="number" {...register(`parameters.${i}.decimalPlaces`)} />
                    <Input placeholder={t('Low')} type="number" step="any" {...register(`parameters.${i}.low`)} />
                    <Input placeholder={t('High')} type="number" step="any" {...register(`parameters.${i}.high`)} />
                    <Input placeholder={t('Critical low')} type="number" step="any" {...register(`parameters.${i}.criticalLow`)} />
                    <Input placeholder={t('Critical high')} type="number" step="any" {...register(`parameters.${i}.criticalHigh`)} />
                  </div>
                </div>
              ))}
            </div>
          )}
          {errors.parameters && !Array.isArray(errors.parameters) && (
            <div className="mt-2">
              <Alert tone="danger">{errors.parameters.message}</Alert>
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}
