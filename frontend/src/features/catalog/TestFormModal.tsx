import { useEffect, useMemo, useRef, useState } from 'react';
import {
  useForm,
  useFieldArray,
  type FieldErrors,
  type UseFormRegister,
  type UseFormSetValue,
} from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, GripVertical, Plus, Trash2, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Modal, ModalCancelButton } from '@/components/ui/Modal';
import { useIsDirty } from '@/hooks/useUnsavedChanges';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Checkbox } from '@/components/ui/Checkbox';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { useQuery } from '@/hooks/useQuery';
import type { Department } from '@/features/departments/api';
import { testCatalogApi } from './api';
import { UNIT_OPTIONS } from './analytePresets';
import { ClinicalInterpretationEditor } from './ClinicalInterpretationEditor';
import { parameterMasterApi } from './parameterMaster/api';
import type { ParameterMaster } from './parameterMaster/types';
import {
  AGE_UNIT_LABELS,
  DATA_TYPE_LABELS,
  SPECIMEN_LABELS,
  type TestDetail,
  type TestUpsertPayload,
} from './types';
import { useT, tOpts } from '@/i18n';

const numish = z.preprocess(
  (v) => (v === '' || v == null ? null : v),
  z.coerce.number().nullable(),
);

const intish = z.preprocess(
  (v) => (v === '' || v == null ? null : v),
  z.coerce.number().int().nullable(),
);

const extraRangeSchema = z.object({
  gender: z.enum(['ALL', 'MALE', 'FEMALE']),
  ageLow: intish,
  ageHigh: intish,
  ageUnit: z.enum(['YEARS', 'MONTHS', 'DAYS']),
  low: numish,
  high: numish,
  criticalLow: numish,
  criticalHigh: numish,
});

const paramSchema = z.object({
  parameterId: z.number().int().positive().optional(),
  code: z.string().max(32).optional(),
  name: z.string().min(1, 'Parameter name required').max(160),
  unit: z.string().max(32).optional(),
  dataType: z.enum(['NUMERIC', 'TEXT', 'LONG_TEXT', 'CATEGORICAL', 'POSITIVE_NEGATIVE', 'REACTIVE_NONREACTIVE']),
  groupHeading: z.string().max(120).optional(),
  method: z.string().max(120).optional(),
  decimalPlaces: intish,
  calculationFormula: z.string().max(500).optional(),
  allowedValues: z.string().max(500).optional(),
  absurdLow: numish,
  absurdHigh: numish,
  deltaCheckPercent: numish,
  low: numish,
  high: numish,
  criticalLow: numish,
  criticalHigh: numish,
  normalText: z.string().max(120).optional(),
  ageLow: intish,
  ageHigh: intish,
  ageUnit: z.enum(['YEARS', 'MONTHS', 'DAYS']),
  gender: z.enum(['ALL', 'MALE', 'FEMALE']),
  extraRanges: z.array(extraRangeSchema).optional(),
});

const schema = z.object({
  code: z.string().min(1, 'Code is required').max(32).regex(/^[A-Za-z0-9._-]+$/, 'Letters, digits, . - _ only'),
  name: z.string().min(1, 'Name is required').max(160),
  type: z.enum(['ANALYTE', 'PROFILE']),
  resultMode: z.enum(['PARAMETRIC', 'CULTURE']),
  reportLayout: z.enum(['STANDARD', 'SEMI_QUANT_PROFILE', 'NARRATIVE']),
  cutoffLegendJson: z.string().max(8000).optional(),
  clinicalInterpretation: z.string().max(12000).optional(),
  departmentId: z.string().min(1, 'Select a department'),
  category: z.string().max(80).optional(),
  specimenType: z.string().min(1),
  specimenRequirements: z.string().max(500).optional(),
  method: z.string().max(120).optional(),
  loincCode: z.string().max(20).optional(),
  price: z.coerce.number().min(0, 'Price cannot be negative'),
  commissionCalcType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
  commissionRate: numish.refine((v) => v == null || v >= 0, 'Commission cannot be negative'),
  b2bDiscountMode: z.enum(['INHERIT', 'NONE', 'PERCENT', 'AMOUNT']),
  b2bDiscountValue: numish.refine((v) => v == null || v >= 0, 'B2B discount cannot be negative'),
  turnaroundHours: z.union([z.coerce.number().int().min(0), z.literal('')]).optional(),
  containerType: z.string().max(60).optional(),
  minVolumeMl: numish,
  stabilityNote: z.string().max(300).optional(),
  autoVerifyEnabled: z.boolean(),
  fastingRequired: z.boolean(),
  fastingHours: intish,
  referral: z.boolean(),
  referralLab: z.string().max(160).optional(),
  parameters: z.array(paramSchema),
});

type FormValues = z.input<typeof schema>;
type ParsedValues = z.output<typeof schema>;

const emptyParam: FormValues['parameters'][number] = {
  code: '',
  name: '',
  unit: '',
  dataType: 'NUMERIC',
  groupHeading: '',
  method: '',
  decimalPlaces: '',
  calculationFormula: '',
  allowedValues: '',
  absurdLow: '',
  absurdHigh: '',
  deltaCheckPercent: '',
  low: '',
  high: '',
  criticalLow: '',
  criticalHigh: '',
  normalText: '',
  ageLow: '',
  ageHigh: '',
  ageUnit: 'YEARS',
  gender: 'ALL',
};

const EMPTY: FormValues = {
  code: '',
  name: '',
  type: 'ANALYTE',
  resultMode: 'PARAMETRIC',
  reportLayout: 'STANDARD',
  cutoffLegendJson: '',
  clinicalInterpretation: '',
  departmentId: '',
  category: '',
  specimenType: 'BLOOD_SERUM',
  specimenRequirements: '',
  method: '',
  loincCode: '',
  price: 0,
  commissionCalcType: 'PERCENTAGE',
  commissionRate: '',
  b2bDiscountMode: 'INHERIT',
  b2bDiscountValue: '',
  turnaroundHours: '',
  containerType: '',
  minVolumeMl: '',
  stabilityNote: '',
  autoVerifyEnabled: false,
  fastingRequired: false,
  fastingHours: '',
  referral: false,
  referralLab: '',
  parameters: [],
};

const DATA_TYPE_OPTIONS = Object.entries(DATA_TYPE_LABELS).map(([value, label]) => ({ value, label }));
const AGE_UNIT_OPTIONS = Object.entries(AGE_UNIT_LABELS).map(([value, label]) => ({ value, label }));
const GENDER_OPTIONS = [
  { value: 'ALL', label: 'All patients' },
  { value: 'MALE', label: 'Male' },
  { value: 'FEMALE', label: 'Female' },
];

interface AgeGroupPreset {
  value: string;
  label: string;
  ageLow: string;
  ageHigh: string;
  ageUnit: 'YEARS' | 'MONTHS' | 'DAYS';
}

const AGE_GROUP_PRESETS: AgeGroupPreset[] = [
  { value: 'ALL', label: 'All ages', ageLow: '', ageHigh: '', ageUnit: 'YEARS' },
  { value: 'NEWBORN', label: 'Newborn (0–28 days)', ageLow: '0', ageHigh: '28', ageUnit: 'DAYS' },
  { value: 'INFANT', label: 'Infant (1–11 months)', ageLow: '1', ageHigh: '11', ageUnit: 'MONTHS' },
  { value: 'EARLY_CHILD', label: 'Early Child (1–5 years)', ageLow: '1', ageHigh: '5', ageUnit: 'YEARS' },
  { value: 'CHILD', label: 'Child (6–9 years)', ageLow: '6', ageHigh: '9', ageUnit: 'YEARS' },
  { value: 'ADOLESCENT', label: 'Adolescent (10–15 years)', ageLow: '10', ageHigh: '15', ageUnit: 'YEARS' },
  { value: 'PEDIATRIC', label: 'Pediatric (0–15 years)', ageLow: '0', ageHigh: '15', ageUnit: 'YEARS' },
  { value: 'ADULT', label: 'Adult (16+ years)', ageLow: '16', ageHigh: '120', ageUnit: 'YEARS' },
  { value: 'SENIOR', label: 'Senior (60+ years)', ageLow: '60', ageHigh: '120', ageUnit: 'YEARS' },
  { value: 'CUSTOM', label: 'Other / Custom (writeable)', ageLow: '', ageHigh: '', ageUnit: 'YEARS' },
];

function detectAgePreset(ageLow: unknown, ageHigh: unknown, ageUnit: unknown): string {
  const lo = ageLow === null || ageLow === undefined || ageLow === '' ? '' : String(ageLow);
  const hi = ageHigh === null || ageHigh === undefined || ageHigh === '' ? '' : String(ageHigh);
  const unit = (ageUnit as string) || 'YEARS';
  if (lo === '' && hi === '') return 'ALL';
  const match = AGE_GROUP_PRESETS.find(
    (p) => p.value !== 'CUSTOM' && p.ageLow === lo && p.ageHigh === hi && p.ageUnit === unit,
  );
  return match ? match.value : 'CUSTOM';
}

type RangeEditorMode = 'DEFAULT' | 'MATRIX' | 'CUSTOM';

interface MatrixBandDef {
  key: 'NEONATE' | 'INFANT' | 'CHILD' | 'ADULT';
  label: string;
  sublabel: string;
  ageLow: string;
  ageHigh: string;
  ageUnit: 'DAYS' | 'MONTHS' | 'YEARS';
}

const MATRIX_BANDS: MatrixBandDef[] = [
  { key: 'NEONATE', label: 'Neonate', sublabel: '0–28 days', ageLow: '0', ageHigh: '28', ageUnit: 'DAYS' },
  { key: 'INFANT', label: 'Infant', sublabel: '1–11 months', ageLow: '1', ageHigh: '11', ageUnit: 'MONTHS' },
  { key: 'CHILD', label: 'Child', sublabel: '1–15 yrs', ageLow: '1', ageHigh: '15', ageUnit: 'YEARS' },
  { key: 'ADULT', label: 'Adult', sublabel: '16 yrs and above', ageLow: '16', ageHigh: '120', ageUnit: 'YEARS' },
];

interface MatrixCell {
  maleMin: string;
  maleMax: string;
  femaleMin: string;
  femaleMax: string;
}

interface MatrixState {
  bands: Record<MatrixBandDef['key'], MatrixCell>;
  panicMin: string;
  panicMax: string;
}

function emptyMatrix(): MatrixState {
  return {
    bands: {
      NEONATE: { maleMin: '', maleMax: '', femaleMin: '', femaleMax: '' },
      INFANT: { maleMin: '', maleMax: '', femaleMin: '', femaleMax: '' },
      CHILD: { maleMin: '', maleMax: '', femaleMin: '', femaleMax: '' },
      ADULT: { maleMin: '', maleMax: '', femaleMin: '', femaleMax: '' },
    },
    panicMin: '',
    panicMax: '',
  };
}

function strNum(v: unknown): string {
  return v === null || v === undefined || v === '' ? '' : String(v);
}

function buildMatrixFromParam(param: FormValues['parameters'][number] | undefined): MatrixState {
  const m = emptyMatrix();
  if (!param) return m;
  const allRows = [
    {
      gender: param.gender,
      ageLow: param.ageLow,
      ageHigh: param.ageHigh,
      ageUnit: param.ageUnit,
      low: param.low,
      high: param.high,
      criticalLow: param.criticalLow,
      criticalHigh: param.criticalHigh,
    },
    ...(param.extraRanges ?? []),
  ];
  for (const r of allRows) {
    if (!m.panicMin && strNum(r.criticalLow)) m.panicMin = strNum(r.criticalLow);
    if (!m.panicMax && strNum(r.criticalHigh)) m.panicMax = strNum(r.criticalHigh);
    const lo = strNum(r.ageLow);
    const hi = strNum(r.ageHigh);
    const unit = r.ageUnit || 'YEARS';
    const band = MATRIX_BANDS.find((b) => b.ageLow === lo && b.ageHigh === hi && b.ageUnit === unit);
    if (!band) continue;
    const cell = m.bands[band.key];
    if (r.gender === 'MALE' || r.gender === 'ALL') {
      cell.maleMin = strNum(r.low);
      cell.maleMax = strNum(r.high);
    }
    if (r.gender === 'FEMALE' || r.gender === 'ALL') {
      cell.femaleMin = strNum(r.low);
      cell.femaleMax = strNum(r.high);
    }
  }
  return m;
}

/** One collapsible parameter editor row. Collapsed shows a summary; expanded groups fields by purpose. */
function ParameterRow({
  index,
  total,
  register,
  errors,
  param,
  setValue,
  onRemove,
  onMoveUp,
  onMoveDown,
  isDragging,
  dropPosition,
  isRecentlyMoved,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  presetsByName,
}: {
  index: number;
  total: number;
  register: UseFormRegister<FormValues>;
  errors: FieldErrors<FormValues>;
  param: FormValues['parameters'][number] | undefined;
  setValue: UseFormSetValue<FormValues>;
  onRemove: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  isDragging: boolean;
  dropPosition: 'above' | 'below' | null;
  isRecentlyMoved: boolean;
  onDragStart: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  presetsByName: Map<string, ParameterMaster>;
}) {
  const t = useT();
  const name = param?.name?.trim();

  const applyPreset = (typed: string) => {
    const preset = presetsByName.get(typed.trim().toLowerCase());
    if (!preset) return;
    const empty = (v: unknown) => v === '' || v == null;
    const put = (key: keyof FormValues['parameters'][number], value: string | number) =>
      setValue(`parameters.${index}.${key}` as 'parameters.0.name', String(value) as never, {
        shouldDirty: true,
      });
    put('name', preset.name);
    if (empty(param?.code) && preset.code) put('code', preset.code);
    if (empty(param?.unit) && preset.unit) put('unit', preset.unit);
    if (empty(param?.decimalPlaces) && preset.decimalPlaces != null) put('decimalPlaces', preset.decimalPlaces);
    if (empty(param?.groupHeading) && preset.groupHeading) put('groupHeading', preset.groupHeading);
    if (empty(param?.method) && preset.method) put('method', preset.method);
    if (empty(param?.allowedValues) && preset.allowedValues) put('allowedValues', preset.allowedValues);
    if (empty(param?.low) && preset.lowValue != null) put('low', preset.lowValue);
    if (empty(param?.high) && preset.highValue != null) put('high', preset.highValue);
    if (empty(param?.criticalLow) && preset.criticalLow != null) put('criticalLow', preset.criticalLow);
    if (empty(param?.criticalHigh) && preset.criticalHigh != null) put('criticalHigh', preset.criticalHigh);
  };
  const [open, setOpen] = useState(() => !name);
  const dataType = param?.dataType ?? 'NUMERIC';
  const isNumeric = dataType === 'NUMERIC';
  const isCategorical = dataType === 'CATEGORICAL';
  const isLongText = dataType === 'LONG_TEXT';
  const isCalc = !!param?.calculationFormula?.trim();
  const bandActive =
    (!!param?.gender && param.gender !== 'ALL') ||
    (param?.ageLow !== '' && param?.ageLow != null) ||
    (param?.ageHigh !== '' && param?.ageHigh != null);
  const [showBand, setShowBand] = useState(bandActive);
  const extraRanges = param?.extraRanges ?? [];
  const [rangeMode, setRangeMode] = useState<RangeEditorMode>(() =>
    extraRanges.length > 0 ? 'CUSTOM' : bandActive ? 'CUSTOM' : 'DEFAULT',
  );
  const [matrix, setMatrix] = useState<MatrixState>(() => buildMatrixFromParam(param));
  const [primaryCustomAge, setPrimaryCustomAge] = useState(
    () => detectAgePreset(param?.ageLow, param?.ageHigh, param?.ageUnit) === 'CUSTOM',
  );
  const [customExtraIdx, setCustomExtraIdx] = useState<Record<number, boolean>>({});
  const err = errors.parameters?.[index];
  const field = (k: keyof FormValues['parameters'][number]) => `parameters.${index}.${k}` as const;

  const syncMatrixToForm = (next: MatrixState) => {
    setMatrix(next);
    const rows: NonNullable<FormValues['parameters'][number]['extraRanges']> = [];
    for (const band of MATRIX_BANDS) {
      const c = next.bands[band.key];
      const hasMale = c.maleMin.trim() !== '' || c.maleMax.trim() !== '';
      const hasFemale = c.femaleMin.trim() !== '' || c.femaleMax.trim() !== '';
      if (hasMale && hasFemale && c.maleMin === c.femaleMin && c.maleMax === c.femaleMax) {
        rows.push({
          gender: 'ALL',
          ageLow: band.ageLow,
          ageHigh: band.ageHigh,
          ageUnit: band.ageUnit,
          low: c.maleMin,
          high: c.maleMax,
          criticalLow: next.panicMin,
          criticalHigh: next.panicMax,
        });
      } else {
        if (hasMale) {
          rows.push({
            gender: 'MALE',
            ageLow: band.ageLow,
            ageHigh: band.ageHigh,
            ageUnit: band.ageUnit,
            low: c.maleMin,
            high: c.maleMax,
            criticalLow: next.panicMin,
            criticalHigh: next.panicMax,
          });
        }
        if (hasFemale) {
          rows.push({
            gender: 'FEMALE',
            ageLow: band.ageLow,
            ageHigh: band.ageHigh,
            ageUnit: band.ageUnit,
            low: c.femaleMin,
            high: c.femaleMax,
            criticalLow: next.panicMin,
            criticalHigh: next.panicMax,
          });
        }
      }
    }
    const first = rows[0];
    if (first) {
      setValue(field('gender'), first.gender, { shouldDirty: true });
      setValue(field('ageLow'), first.ageLow, { shouldDirty: true });
      setValue(field('ageHigh'), first.ageHigh, { shouldDirty: true });
      setValue(field('ageUnit'), first.ageUnit, { shouldDirty: true });
      setValue(field('low'), first.low, { shouldDirty: true });
      setValue(field('high'), first.high, { shouldDirty: true });
      setValue(field('criticalLow'), first.criticalLow, { shouldDirty: true });
      setValue(field('criticalHigh'), first.criticalHigh, { shouldDirty: true });
      setValue(`parameters.${index}.extraRanges`, rows.slice(1), { shouldDirty: true });
    } else {
      setValue(field('low'), '', { shouldDirty: true });
      setValue(field('high'), '', { shouldDirty: true });
      setValue(field('criticalLow'), next.panicMin, { shouldDirty: true });
      setValue(field('criticalHigh'), next.panicMax, { shouldDirty: true });
      setValue(`parameters.${index}.extraRanges`, [], { shouldDirty: true });
    }
  };

  const updateMatrixCell = (bandKey: MatrixBandDef['key'], patch: Partial<MatrixCell>) => {
    syncMatrixToForm({
      ...matrix,
      bands: { ...matrix.bands, [bandKey]: { ...matrix.bands[bandKey], ...patch } },
    });
  };

  const copyMaleToFemale = () => {
    const nextBands = { ...matrix.bands };
    for (const band of MATRIX_BANDS) {
      const c = nextBands[band.key];
      nextBands[band.key] = { ...c, femaleMin: c.maleMin, femaleMax: c.maleMax };
    }
    syncMatrixToForm({ ...matrix, bands: nextBands });
  };

  const updateExtraRange = (rIdx: number, patch: Partial<NonNullable<FormValues['parameters'][number]['extraRanges']>[number]>) => {
    const next = extraRanges.map((row, idx) => (idx === rIdx ? { ...row, ...patch } : row));
    setValue(`parameters.${index}.extraRanges`, next, { shouldDirty: true });
  };

  const addExtraRange = () => {
    const next = [
      ...extraRanges,
      { gender: 'ALL' as const, ageLow: '', ageHigh: '', ageUnit: 'YEARS' as const, low: '', high: '', criticalLow: '', criticalHigh: '' },
    ];
    setValue(`parameters.${index}.extraRanges`, next, { shouldDirty: true });
  };

  const removeExtraRange = (rIdx: number) => {
    const next = extraRanges.filter((_, idx) => idx !== rIdx);
    setValue(`parameters.${index}.extraRanges`, next, { shouldDirty: true });
  };

  const groupHeading = param?.groupHeading?.trim();

  const summary = [
    t(DATA_TYPE_LABELS[dataType]),
    param?.unit || null,
    isNumeric && !isCalc && (param?.low !== '' || param?.high !== '')
      ? `${param?.low || '…'}–${param?.high || '…'}`
      : null,
  ]
    .filter(Boolean)
    .join('  ·  ');

  const handleHeaderKeyDown = (e: React.KeyboardEvent) => {
    if (e.altKey && e.key === 'ArrowUp' && index > 0) {
      e.preventDefault();
      onMoveUp();
    } else if (e.altKey && e.key === 'ArrowDown' && index < total - 1) {
      e.preventDefault();
      onMoveDown();
    }
  };

  return (
    <li
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={cn(
        'rounded-lg border border-border bg-surface transition-all duration-200',
        isDragging && 'opacity-50 ring-1 ring-primary/40',
        isRecentlyMoved && 'ring-2 ring-primary/50 bg-primary/5',
        dropPosition === 'above' && 'border-t-2 border-t-primary',
        dropPosition === 'below' && 'border-b-2 border-b-primary',
      )}
    >
      <div
        draggable={total > 1}
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(index));
          onDragStart();
        }}
        onDragEnd={onDragEnd}
        onKeyDown={handleHeaderKeyDown}
        className="flex items-center gap-1.5 px-2.5 py-2"
      >
        {total > 1 && (
          <span
            className="cursor-grab rounded p-0.5 text-muted hover:bg-surface-muted hover:text-foreground active:cursor-grabbing"
            title={t('Drag to reorder')}
            aria-hidden
          >
            <GripVertical className="h-4 w-4" />
          </span>
        )}
        <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded bg-surface-muted px-1 font-mono text-[11px] font-semibold text-muted tabular-nums">
          {index + 1}
        </span>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
          aria-expanded={open}
        >
          <ChevronRight
            className={cn('h-4 w-4 shrink-0 text-muted transition-transform', open && 'rotate-90')}
            aria-hidden
          />
          <span className="shrink-0 text-sm font-medium text-foreground">
            {name || t('Parameter {n}', { n: index + 1 })}
          </span>
          {groupHeading && (
            <Badge tone="neutral" variant="subtle">
              {groupHeading}
            </Badge>
          )}
          {isCalc && <Badge tone="info">{t('calculated')}</Badge>}
          {!open && summary && <span className="truncate text-xs text-muted">{summary}</span>}
        </button>
        {total > 1 && (
          <div className="inline-flex shrink-0 items-center rounded-md border border-border/80 bg-surface-muted/40">
            <button
              type="button"
              onClick={onMoveUp}
              disabled={index === 0}
              title={t('Move parameter up (Alt+Up)')}
              aria-label={t('Move parameter {n} up', { n: index + 1 })}
              className="rounded-l-md p-1 text-muted transition-colors hover:bg-surface-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ArrowUp className="h-3.5 w-3.5" aria-hidden />
            </button>
            <span className="h-3.5 w-px bg-border/80" aria-hidden />
            <button
              type="button"
              onClick={onMoveDown}
              disabled={index === total - 1}
              title={t('Move parameter down (Alt+Down)')}
              aria-label={t('Move parameter {n} down', { n: index + 1 })}
              className="rounded-r-md p-1 text-muted transition-colors hover:bg-surface-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ArrowDown className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={onRemove}
          className="rounded p-1 text-muted hover:bg-danger/10 hover:text-danger"
          aria-label={t('Remove parameter {n}', { n: index + 1 })}
        >
          <Trash2 className="h-4 w-4" aria-hidden />
        </button>
      </div>

      {open && (
        <div className="space-y-4 border-t border-border px-3 py-3">
          <div className="grid gap-3 sm:grid-cols-4">
            <Input
              label={t('Name')}
              list="lab-analyte-options"
              placeholder={t('Type or pick…')}
              error={err?.name?.message}
              {...register(field('name'), {
                onChange: (e) => applyPreset(e.target.value),
              })}
            />
            <Input label={t('Code')} hint={t('Used in formulas')} {...register(field('code'))} />
            <Input label={t('Unit')} list="lab-unit-options" placeholder={t('Type or pick…')} {...register(field('unit'))} />
            <Select label={t('Type')} options={tOpts(DATA_TYPE_OPTIONS)} {...register(field('dataType'))} />
          </div>

          {isNumeric && isCalc && (
            <p className="rounded-md bg-primary/5 px-3 py-2 text-xs text-muted">
              {t(
                'Calculated parameter — its value comes from the formula in Advanced; no manual entry or reference range.',
              )}
            </p>
          )}

          {isNumeric && !isCalc && (
            <fieldset className="rounded-md border border-border p-3">
              <legend className="px-1 text-label uppercase text-muted">
                {t('Reference ranges')}
              </legend>
              <div className="mb-3 flex flex-wrap items-center gap-1.5">
                {([
                  { id: 'DEFAULT', label: 'Default range' },
                  { id: 'MATRIX', label: 'Age & Sex Matrix' },
                  { id: 'CUSTOM', label: 'Custom / Special ranges' },
                ] as const).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      if (tab.id === 'MATRIX') {
                        setMatrix(buildMatrixFromParam(param));
                      } else if (tab.id === 'CUSTOM') {
                        setShowBand(true);
                      }
                      setRangeMode(tab.id);
                    }}
                    className={cn(
                      'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                      rangeMode === tab.id
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-surface text-muted hover:bg-surface-muted hover:text-foreground',
                    )}
                  >
                    {t(tab.label)}
                  </button>
                ))}
              </div>

              {rangeMode === 'MATRIX' ? (
                <div className="space-y-3">
                  <div className="overflow-x-auto rounded-md border border-border">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-border bg-surface-muted/60 text-muted">
                          <th className="px-2.5 py-1.5 text-left font-semibold" rowSpan={2}>{t('Age group')}</th>
                          <th className="border-l border-border px-2 py-1 text-center font-semibold" colSpan={2}>{t('Male')}</th>
                          <th className="border-l border-border px-2 py-1 text-center font-semibold" colSpan={2}>{t('Female')}</th>
                        </tr>
                        <tr className="border-b border-border bg-surface-muted/40 text-[11px] text-muted">
                          <th className="border-l border-border px-2 py-1 text-center font-medium">{t('Min')}</th>
                          <th className="px-2 py-1 text-center font-medium">{t('Max')}</th>
                          <th className="border-l border-border px-2 py-1 text-center font-medium">{t('Min')}</th>
                          <th className="px-2 py-1 text-center font-medium">{t('Max')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {MATRIX_BANDS.map((band) => {
                          const cell = matrix.bands[band.key];
                          return (
                            <tr key={band.key}>
                              <td className="px-2.5 py-1.5 align-middle">
                                <div className="font-medium text-foreground">{t(band.label)}</div>
                                <div className="text-[11px] text-muted">{t(band.sublabel)}</div>
                              </td>
                              <td className="border-l border-border p-1.5">
                                <input
                                  type="number"
                                  step="any"
                                  placeholder={t('Min')}
                                  value={cell.maleMin}
                                  onChange={(e) => updateMatrixCell(band.key, { maleMin: e.target.value })}
                                  className="w-full min-w-[72px] rounded border border-input bg-surface px-2 py-1 text-xs text-foreground focus:border-primary focus:outline-none"
                                />
                              </td>
                              <td className="p-1.5">
                                <input
                                  type="number"
                                  step="any"
                                  placeholder={t('Max')}
                                  value={cell.maleMax}
                                  onChange={(e) => updateMatrixCell(band.key, { maleMax: e.target.value })}
                                  className="w-full min-w-[72px] rounded border border-input bg-surface px-2 py-1 text-xs text-foreground focus:border-primary focus:outline-none"
                                />
                              </td>
                              <td className="border-l border-border p-1.5">
                                <input
                                  type="number"
                                  step="any"
                                  placeholder={t('Min')}
                                  value={cell.femaleMin}
                                  onChange={(e) => updateMatrixCell(band.key, { femaleMin: e.target.value })}
                                  className="w-full min-w-[72px] rounded border border-input bg-surface px-2 py-1 text-xs text-foreground focus:border-primary focus:outline-none"
                                />
                              </td>
                              <td className="p-1.5">
                                <input
                                  type="number"
                                  step="any"
                                  placeholder={t('Max')}
                                  value={cell.femaleMax}
                                  onChange={(e) => updateMatrixCell(band.key, { femaleMax: e.target.value })}
                                  className="w-full min-w-[72px] rounded border border-input bg-surface px-2 py-1 text-xs text-foreground focus:border-primary focus:outline-none"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div>
                        <div className="text-xs font-semibold text-danger">{t('Panic / Critical values')}</div>
                        <div className="text-[11px] text-muted">{t('Applies to all')}</div>
                      </div>
                      <input
                        type="number"
                        step="any"
                        placeholder={t('Critical Min')}
                        value={matrix.panicMin}
                        onChange={(e) => syncMatrixToForm({ ...matrix, panicMin: e.target.value })}
                        className="w-28 rounded border border-input bg-surface px-2 py-1 text-xs text-foreground focus:border-primary focus:outline-none"
                      />
                      <input
                        type="number"
                        step="any"
                        placeholder={t('Critical Max')}
                        value={matrix.panicMax}
                        onChange={(e) => syncMatrixToForm({ ...matrix, panicMax: e.target.value })}
                        className="w-28 rounded border border-input bg-surface px-2 py-1 text-xs text-foreground focus:border-primary focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={copyMaleToFemale}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      {t('Copy male values to female')}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-4">
                    <Input label={t('Normal low')} type="number" step="any" {...register(field('low'))} />
                    <Input label={t('Normal high')} type="number" step="any" {...register(field('high'))} />
                    <Input label={t('Critical low')} type="number" step="any" {...register(field('criticalLow'))} />
                    <Input label={t('Critical high')} type="number" step="any" {...register(field('criticalHigh'))} />
                  </div>
                  {rangeMode === 'CUSTOM' && (showBand || extraRanges.length > 0) && (
                    <div className="mt-3 space-y-2">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Select label={t('Applies to (Gender)')} options={tOpts(GENDER_OPTIONS)} {...register(field('gender'))} />
                        <Select
                          label={t('Age group')}
                          value={primaryCustomAge ? 'CUSTOM' : detectAgePreset(param?.ageLow, param?.ageHigh, param?.ageUnit)}
                          options={AGE_GROUP_PRESETS.map((p) => ({ value: p.value, label: t(p.label) }))}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === 'CUSTOM') {
                              setPrimaryCustomAge(true);
                              return;
                            }
                            setPrimaryCustomAge(false);
                            const preset = AGE_GROUP_PRESETS.find((p) => p.value === val);
                            if (preset) {
                              setValue(field('ageLow'), preset.ageLow, { shouldDirty: true });
                              setValue(field('ageHigh'), preset.ageHigh, { shouldDirty: true });
                              setValue(field('ageUnit'), preset.ageUnit, { shouldDirty: true });
                            }
                          }}
                        />
                      </div>
                      {(primaryCustomAge || detectAgePreset(param?.ageLow, param?.ageHigh, param?.ageUnit) === 'CUSTOM') && (
                        <div className="grid gap-3 sm:grid-cols-3">
                          <Input label={t('Age from')} type="number" min={0} {...register(field('ageLow'))} />
                          <Input label={t('Age to')} type="number" min={0} {...register(field('ageHigh'))} />
                          <Select label={t('Age unit')} options={tOpts(AGE_UNIT_OPTIONS)} {...register(field('ageUnit'))} />
                        </div>
                      )}
                    </div>
                  )}

                  {rangeMode === 'CUSTOM' && extraRanges.map((er, rIdx) => {
                const presetVal = customExtraIdx[rIdx]
                  ? 'CUSTOM'
                  : detectAgePreset(er.ageLow, er.ageHigh, er.ageUnit);
                return (
                  <div key={rIdx} className="mt-3 rounded-md border border-border/80 bg-surface-muted/30 p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                        {t('Additional range #{n}', { n: rIdx + 2 })}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeExtraRange(rIdx)}
                        className="rounded p-1 text-muted hover:bg-danger/10 hover:text-danger"
                        title={t('Remove range')}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Select
                        label={t('Applies to (Gender)')}
                        value={er.gender}
                        options={tOpts(GENDER_OPTIONS)}
                        onChange={(e) => updateExtraRange(rIdx, { gender: e.target.value as 'ALL' | 'MALE' | 'FEMALE' })}
                      />
                      <Select
                        label={t('Age group')}
                        value={presetVal}
                        options={AGE_GROUP_PRESETS.map((p) => ({ value: p.value, label: t(p.label) }))}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === 'CUSTOM') {
                            setCustomExtraIdx((prev) => ({ ...prev, [rIdx]: true }));
                            return;
                          }
                          setCustomExtraIdx((prev) => ({ ...prev, [rIdx]: false }));
                          const preset = AGE_GROUP_PRESETS.find((p) => p.value === val);
                          if (preset) {
                            updateExtraRange(rIdx, {
                              ageLow: preset.ageLow,
                              ageHigh: preset.ageHigh,
                              ageUnit: preset.ageUnit,
                            });
                          }
                        }}
                      />
                    </div>
                    {presetVal === 'CUSTOM' && (
                      <div className="grid gap-3 sm:grid-cols-3">
                        <Input
                          label={t('Age from')}
                          type="number"
                          min={0}
                          value={er.ageLow == null ? '' : String(er.ageLow)}
                          onChange={(e) => updateExtraRange(rIdx, { ageLow: e.target.value })}
                        />
                        <Input
                          label={t('Age to')}
                          type="number"
                          min={0}
                          value={er.ageHigh == null ? '' : String(er.ageHigh)}
                          onChange={(e) => updateExtraRange(rIdx, { ageHigh: e.target.value })}
                        />
                        <Select
                          label={t('Age unit')}
                          value={er.ageUnit}
                          options={tOpts(AGE_UNIT_OPTIONS)}
                          onChange={(e) => updateExtraRange(rIdx, { ageUnit: e.target.value as 'YEARS' | 'MONTHS' | 'DAYS' })}
                        />
                      </div>
                    )}
                    <div className="grid gap-3 sm:grid-cols-4">
                      <Input
                        label={t('Normal low')}
                        type="number"
                        step="any"
                        value={er.low == null ? '' : String(er.low)}
                        onChange={(e) => updateExtraRange(rIdx, { low: e.target.value })}
                      />
                      <Input
                        label={t('Normal high')}
                        type="number"
                        step="any"
                        value={er.high == null ? '' : String(er.high)}
                        onChange={(e) => updateExtraRange(rIdx, { high: e.target.value })}
                      />
                      <Input
                        label={t('Critical low')}
                        type="number"
                        step="any"
                        value={er.criticalLow == null ? '' : String(er.criticalLow)}
                        onChange={(e) => updateExtraRange(rIdx, { criticalLow: e.target.value })}
                      />
                      <Input
                        label={t('Critical high')}
                        type="number"
                        step="any"
                        value={er.criticalHigh == null ? '' : String(er.criticalHigh)}
                        onChange={(e) => updateExtraRange(rIdx, { criticalHigh: e.target.value })}
                      />
                    </div>
                  </div>
                );
              })}

                  {rangeMode === 'CUSTOM' && (
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setShowBand(true);
                          addExtraRange();
                        }}
                        className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden />
                        {t('Add another age / sex-specific range')}
                      </button>
                    </div>
                  )}
                </>
              )}
            </fieldset>
          )}

          {isCategorical && (
            <Input
              label={t('Allowed values')}
              placeholder="Nil | Trace | 1+ | 2+ | 3+"
              hint={t('Separate the options with a vertical bar ( | )')}
              {...register(field('allowedValues'))}
            />
          )}

          {!isNumeric && !isCategorical && !isLongText && (
            <Input
              label={t('Normal / expected result')}
              placeholder="e.g. Negative, Nil, Clear"
              {...register(field('normalText'))}
            />
          )}

          {isLongText && (
            <p className="rounded-md bg-primary/5 px-3 py-2 text-xs text-muted">
              {t('Narrative section — typed as a paragraph on the result screen and printed as written, under its own heading. No reference range, no abnormal flag, no delta check.')}
            </p>
          )}

          <details className="group rounded-md border border-border px-3 py-2">
            <summary className="cursor-pointer list-none text-label uppercase text-muted">
              <ChevronRight className="mr-1 inline h-3 w-3 transition-transform group-open:rotate-90" aria-hidden />
              {t('Advanced — grouping, formula, plausibility, delta')}
            </summary>
            <div className="mt-3 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label={t('Group heading')} placeholder="e.g. Differential count" {...register(field('groupHeading'))} />
                <Input label={t('Method / analyzer')} {...register(field('method'))} />
              </div>
              {isNumeric && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input label={t('Decimal places')} type="number" min={0} {...register(field('decimalPlaces'))} />
                  <Input
                    label={t('Formula')}
                    placeholder="e.g. TC - HDL - TG/5"
                    hint={t('Arithmetic over other parameter codes')}
                    {...register(field('calculationFormula'))}
                  />
                  <Input
                    label={t('Plausible min')}
                    type="number"
                    step="any"
                    hint={t('Reject values below this')}
                    {...register(field('absurdLow'))}
                  />
                  <Input
                    label={t('Plausible max')}
                    type="number"
                    step="any"
                    hint={t('Reject values above this')}
                    {...register(field('absurdHigh'))}
                  />
                  <Input
                    label={t('Delta check %')}
                    type="number"
                    step="any"
                    hint={t('Flag if change vs the previous result exceeds this')}
                    {...register(field('deltaCheckPercent'))}
                  />
                </div>
              )}
            </div>
          </details>
        </div>
      )}
    </li>
  );
}

function buildPayload(v: ParsedValues, memberIds: number[]): TestUpsertPayload {
  return {
    code: v.code.trim().toUpperCase(),
    name: v.name.trim(),
    type: v.type,
    resultMode: v.resultMode,
    reportLayout: v.reportLayout,
    cutoffLegendJson: v.cutoffLegendJson?.trim() || undefined,
    clinicalInterpretation: v.clinicalInterpretation?.trim() || undefined,
    departmentId: Number(v.departmentId),
    category: v.category || undefined,
    specimenType: v.specimenType as TestUpsertPayload['specimenType'],
    specimenRequirements: v.specimenRequirements || undefined,
    method: v.method || undefined,
    loincCode: v.loincCode || undefined,
    price: v.price.toFixed(2),
    commissionCalcType: v.commissionRate != null ? v.commissionCalcType : null,
    commissionRate: v.commissionRate,
    b2bDiscountType: v.b2bDiscountMode === 'INHERIT' ? null : v.b2bDiscountMode,
    b2bDiscountValue:
      v.b2bDiscountMode === 'INHERIT'
        ? null
        : v.b2bDiscountMode === 'NONE'
          ? 0
          : (v.b2bDiscountValue ?? 0),
    turnaroundHours: v.turnaroundHours === '' || v.turnaroundHours == null ? null : Number(v.turnaroundHours),
    specimenHandling: {
      containerType: v.containerType || null,
      minVolumeMl: v.minVolumeMl,
      stabilityNote: v.stabilityNote || null,
      fastingRequired: v.fastingRequired,
      fastingHours: v.fastingHours,
      referral: v.referral,
      referralLab: v.referralLab || null,
    },
    autoVerifyEnabled: v.autoVerifyEnabled,
    memberTestIds: v.type === 'PROFILE' ? memberIds : [],
    parameters:
      v.type === 'PROFILE' || v.resultMode === 'CULTURE'
        ? []
        : v.parameters.map((p, index) => {
            const isNumeric = p.dataType === 'NUMERIC';
            // A narrative section is never range-compared. Converting a text parameter leaves its
            // old normalText behind in form state, and persisting that would flag every paragraph.
            const isLong = p.dataType === 'LONG_TEXT';
            const hasRange =
              (isNumeric && (p.low != null || p.high != null || p.criticalLow != null || p.criticalHigh != null)) ||
              (!isNumeric && !isLong && !!p.normalText);
            return {
              id: p.parameterId,
              code: p.code || undefined,
              name: p.name.trim(),
              unit: p.unit || undefined,
              dataType: p.dataType,
              displayOrder: index + 1,
              decimalPlaces: p.decimalPlaces,
              calculationFormula: p.calculationFormula || undefined,
              allowedValues: p.allowedValues || undefined,
              absurdLow: p.absurdLow,
              absurdHigh: p.absurdHigh,
              method: p.method || undefined,
              groupHeading: p.groupHeading || undefined,
              deltaCheckPercent: p.deltaCheckPercent,
              referenceRanges: [
                ...(hasRange
                  ? [
                      {
                        appliesToGender: p.gender,
                        ageLow: p.ageLow,
                        ageHigh: p.ageHigh,
                        ageUnit: p.ageUnit,
                        appliesToPregnant: false,
                        effectiveFrom: null,
                        source: null,
                        lowValue: isNumeric ? p.low : null,
                        highValue: isNumeric ? p.high : null,
                        normalText: isNumeric ? null : p.normalText || null,
                        criticalLow: isNumeric ? p.criticalLow : null,
                        criticalHigh: isNumeric ? p.criticalHigh : null,
                      },
                    ]
                  : []),
                ...(isNumeric && !isLong
                  ? (p.extraRanges ?? [])
                      .filter((er) => er.low != null || er.high != null || er.criticalLow != null || er.criticalHigh != null)
                      .map((er) => ({
                        appliesToGender: er.gender,
                        ageLow: er.ageLow,
                        ageHigh: er.ageHigh,
                        ageUnit: er.ageUnit,
                        appliesToPregnant: false,
                        effectiveFrom: null,
                        source: null,
                        lowValue: er.low,
                        highValue: er.high,
                        normalText: null,
                        criticalLow: er.criticalLow,
                        criticalHigh: er.criticalHigh,
                      }))
                  : []),
              ],
            };
          }),
  };
}

export function TestFormModal({
  open,
  onClose,
  test,
  departments,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  test: TestDetail | null;
  departments: Department[];
  onSaved: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const [memberIds, setMemberIds] = useState<number[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const allTests = useQuery(() => testCatalogApi.list({ activeOnly: true, size: 500 }), [open]);
  const parameterPresets = useQuery(() => parameterMasterApi.list({ activeOnly: true, size: 500 }), [open]);
  const presetsByName = useMemo(
    () => new Map((parameterPresets.data?.content ?? []).map((p) => [p.name.toLowerCase(), p])),
    [parameterPresets.data],
  );

  const {
    register,
    handleSubmit,
    reset,
    watch,
    control,
    setValue,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY });

  const { fields, append, remove, move } = useFieldArray({ control, name: 'parameters' });
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [recentlyMovedId, setRecentlyMovedId] = useState<string | null>(null);
  const moveTimerRef = useRef<number | null>(null);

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

  const moveMember = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= memberIds.length || to >= memberIds.length) return;
    setMemberIds((ids) => {
      const next = [...ids];
      const [item] = next.splice(from, 1);
      if (item !== undefined) next.splice(to, 0, item);
      return next;
    });
  };

  useEffect(() => {
    if (!open) return;
    if (test) {
      setMemberIds(test.members.map((m) => m.id));
      reset({
        code: test.code,
        name: test.name,
        type: test.type,
        resultMode: test.resultMode ?? 'PARAMETRIC',
        reportLayout: test.reportLayout ?? 'STANDARD',
        cutoffLegendJson: test.cutoffLegendJson ?? '',
        clinicalInterpretation: test.clinicalInterpretation ?? '',
        departmentId: String(test.departmentId),
        category: test.category ?? '',
        specimenType: test.specimenType,
        specimenRequirements: test.specimenRequirements ?? '',
        method: test.method ?? '',
        loincCode: test.loincCode ?? '',
        price: test.price,
        commissionCalcType: test.commissionCalcType ?? 'PERCENTAGE',
        commissionRate: test.commissionRate ?? '',
        b2bDiscountMode: test.b2bDiscountType ?? 'INHERIT',
        b2bDiscountValue:
          test.b2bDiscountType && test.b2bDiscountType !== 'NONE' && test.b2bDiscountValue != null
            ? test.b2bDiscountValue
            : '',
        turnaroundHours: test.turnaroundHours ?? '',
        containerType: test.specimenHandling.containerType ?? '',
        minVolumeMl: test.specimenHandling.minVolumeMl ?? '',
        stabilityNote: test.specimenHandling.stabilityNote ?? '',
        autoVerifyEnabled: test.autoVerifyEnabled,
        fastingRequired: test.specimenHandling.fastingRequired,
        fastingHours: test.specimenHandling.fastingHours ?? '',
        referral: test.specimenHandling.referral,
        referralLab: test.specimenHandling.referralLab ?? '',
        parameters: test.parameters.map((p) => {
          const r = p.referenceRanges[0];
          return {
            parameterId: p.id,
            code: p.code ?? '',
            name: p.name,
            unit: p.unit ?? '',
            dataType: p.dataType,
            groupHeading: p.groupHeading ?? '',
            method: p.method ?? '',
            decimalPlaces: p.decimalPlaces ?? '',
            calculationFormula: p.calculationFormula ?? '',
            allowedValues: p.allowedValues ?? '',
            absurdLow: p.absurdLow ?? '',
            absurdHigh: p.absurdHigh ?? '',
            deltaCheckPercent: p.deltaCheckPercent ?? '',
            low: r?.lowValue ?? '',
            high: r?.highValue ?? '',
            criticalLow: r?.criticalLow ?? '',
            criticalHigh: r?.criticalHigh ?? '',
            normalText: r?.normalText ?? '',
            ageLow: r?.ageLow ?? '',
            ageHigh: r?.ageHigh ?? '',
            ageUnit: r?.ageUnit ?? 'YEARS',
            gender: r?.appliesToGender ?? 'ALL',
            extraRanges: p.referenceRanges.slice(1).map((er) => ({
              gender: er.appliesToGender ?? 'ALL',
              ageLow: er.ageLow ?? '',
              ageHigh: er.ageHigh ?? '',
              ageUnit: er.ageUnit ?? 'YEARS',
              low: er.lowValue ?? '',
              high: er.highValue ?? '',
              criticalLow: er.criticalLow ?? '',
              criticalHigh: er.criticalHigh ?? '',
            })),
          };
        }),
      });
    } else {
      setMemberIds([]);
      reset(EMPTY);
    }
  }, [open, test, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const parsed = values as ParsedValues;
    if (parsed.type === 'PROFILE' && memberIds.length === 0) {
      setError('root', { message: t('Add at least one member test to the profile.') });
      return;
    }
    try {
      const payload = buildPayload(parsed, memberIds);
      if (test) {
        const { code: _code, ...rest } = payload;
        await testCatalogApi.update(test.id, rest);
        toast.success(t('Test updated'));
      } else {
        await testCatalogApi.create(payload);
        toast.success(t('Test added to catalog'));
      }
      onSaved();
      onClose();
    } catch (err) {
      setError('root', { message: err instanceof ApiError ? err.message : t('Unable to save test') });
    }
  });

  // The profile's member tests live outside react-hook-form, so they need their own comparison.
  const memberBaseline = useMemo(() => (test ? test.members.map((m) => m.id) : []), [test]);
  const membersChanged = useIsDirty(memberIds, memberBaseline);

  const deptOptions = departments.map((d) => ({ value: String(d.id), label: `${d.name} (${d.code})` }));
  const specimenOptions = Object.entries(SPECIMEN_LABELS).map(([value, label]) => ({ value, label }));
  const params = watch('parameters');
  const type = watch('type');
  const resultMode = watch('resultMode');
  const reportLayout = watch('reportLayout');
  const watchedCode = watch('code');
  const watchedName = watch('name');
  const watchedInterpretation = watch('clinicalInterpretation') ?? '';
  const isCulture = resultMode === 'CULTURE';
  const fasting = watch('fastingRequired');
  const referral = watch('referral');
  const b2bDiscountMode = watch('b2bDiscountMode');

  const memberOptions = useMemo(
    () =>
      (allTests.data?.content ?? [])
        .filter((tst) => tst.type === 'ANALYTE' && tst.id !== test?.id)
        .filter((tst) =>
          memberSearch
            ? `${tst.code} ${tst.name}`.toLowerCase().includes(memberSearch.toLowerCase())
            : true,
        ),
    [allTests.data, memberSearch, test?.id],
  );
  const selectedMembers = useMemo(() => {
    const byId = new Map<number, { id: number; code: string; name: string }>();
    for (const m of test?.members ?? []) byId.set(m.id, m);
    for (const tst of allTests.data?.content ?? []) byId.set(tst.id, tst);
    return memberIds
      .map((id) => byId.get(id))
      .filter((m): m is { id: number; code: string; name: string } => m != null);
  }, [allTests.data, memberIds, test?.members]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={test ? t('Edit test · {code}', { code: test.code }) : t('New test')}
      size="xl"
      confirmClose={(isDirty || membersChanged) && !isSubmitting}
      footer={
        <>
          <ModalCancelButton />
          <Button type="submit" form="test-form" loading={isSubmitting}>
            {test ? t('Save changes') : t('Add test')}
          </Button>
        </>
      }
    >
      <form id="test-form" onSubmit={onSubmit} className="space-y-5" noValidate>
        <datalist id="lab-unit-options">
          {UNIT_OPTIONS.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
        <datalist id="lab-analyte-options">
          {(parameterPresets.data?.content ?? []).map((p) => (
            <option key={p.id} value={p.name} />
          ))}
        </datalist>
        {errors.root && <Alert tone="danger">{errors.root.message}</Alert>}

        <h3 className="text-label uppercase text-muted">{t('Test details')}</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={t('Code')}
            placeholder={t('e.g. CBC, LFT, TSH')}
            hint={t("Unique — letters, digits, . - _ only. Can't be changed later.")}
            disabled={!!test}
            error={errors.code?.message}
            {...register('code')}
          />
          <Input label={t('Test name')} data-autofocus error={errors.name?.message} {...register('name')} />
          <Select
            label={t('Type')}
            options={[
              { value: 'ANALYTE', label: t('Analyte — measured test with parameters') },
              { value: 'PROFILE', label: t('Profile / panel — bundle of member tests') },
            ]}
            {...register('type')}
          />
          {type === 'ANALYTE' && (
            <Select
              label={t('Result entry')}
              options={[
                { value: 'PARAMETRIC', label: t('Parametric — one value per parameter') },
                { value: 'CULTURE', label: t('Culture — microbiology growth + sensitivity') },
              ]}
              {...register('resultMode')}
            />
          )}
          {type === 'ANALYTE' && !isCulture && (
            <div>
              <Select
                label={t('Report layout')}
                options={[
                  { value: 'STANDARD', label: t('Standard clinical table') },
                  { value: 'SEMI_QUANT_PROFILE', label: t('Semi-Quantitative / Line-Blot profile (intensity bar + legend)') },
                  { value: 'NARRATIVE', label: t('Narrative / descriptive (section heading + paragraph)') },
                ]}
                {...register('reportLayout')}
              />
              {reportLayout === 'NARRATIVE' && (
                <p className="mt-1 text-xs text-muted">
                  {t('For smears, marrow and other descriptive work: each parameter prints as a heading with its text beneath, and no result, unit, reference or status columns.')}
                </p>
              )}
            </div>
          )}
          <Select label={t('Department')} options={deptOptions} placeholder={t('Select…')} error={errors.departmentId?.message} {...register('departmentId')} />
          <Input
            label={t('Category')}
            placeholder={t('e.g. Renal panel, Diabetes workup')}
            hint={t('Optional grouping label for your own reference')}
            {...register('category')}
          />
          <Select label={t('Specimen type')} options={tOpts(specimenOptions)} {...register('specimenType')} />
          <Input label={t('Method')} placeholder={t('e.g. ELISA, Flow cytometry, Automated analyser')} {...register('method')} />
          <Input
            label={t('LOINC code')}
            placeholder={t('e.g. 2345-7')}
            hint={t('Standard lab-test identifier (loinc.org) — optional')}
            {...register('loincCode')}
          />
          <Input label={t('Price (NPR)')} type="number" step="0.01" min={0} error={errors.price?.message} {...register('price')} />
          <Input
            label={t('Turnaround (hours)')}
            type="number"
            min={0}
            hint={t('Leave blank for no turnaround deadline on results')}
            {...register('turnaroundHours')}
          />
          <Select
            label={t('Referral commission type')}
            options={[
              { value: 'PERCENTAGE', label: t('Percentage (%) of net bill') },
              { value: 'FIXED_AMOUNT', label: t('Fixed amount (NPR per test)') },
            ]}
            {...register('commissionCalcType')}
          />
          <Input
            label={t('Referral commission rate')}
            type="number"
            step="any"
            min={0}
            placeholder={t('e.g. 10 (or 0 to exclude)')}
            hint={t('Test-catalog commission rate. Overrides department & doctor defaults; leave blank to defer.')}
            error={errors.commissionRate?.message}
            {...register('commissionRate')}
          />
          <Select
            label={t('Default B2B discount')}
            options={[
              { value: 'INHERIT', label: t("Use client's default discount %") },
              { value: 'PERCENT', label: t('Percentage (%) off contract rate') },
              { value: 'AMOUNT', label: t('Fixed amount (NPR) off contract rate') },
              { value: 'NONE', label: t('No B2B discount (0% — net equals contract)') },
            ]}
            {...register('b2bDiscountMode')}
          />
          <Input
            label={
              b2bDiscountMode === 'AMOUNT'
                ? t('Default B2B discount (NPR)')
                : t('Default B2B discount (%)')
            }
            type="number"
            step="any"
            min={0}
            max={b2bDiscountMode === 'PERCENT' ? 100 : undefined}
            disabled={b2bDiscountMode === 'INHERIT' || b2bDiscountMode === 'NONE'}
            placeholder={
              b2bDiscountMode === 'AMOUNT'
                ? t('e.g. 100')
                : b2bDiscountMode === 'PERCENT'
                  ? t('e.g. 15')
                  : t('Not applicable')
            }
            hint={t(
              'Deducted from billed contract price when debiting B2B client ledgers. Can still be overridden per client.',
            )}
            error={errors.b2bDiscountValue?.message}
            {...register('b2bDiscountValue')}
          />
        </div>

        <ClinicalInterpretationEditor
          value={watchedInterpretation}
          onChange={(next) => setValue('clinicalInterpretation', next, { shouldDirty: true })}
          testCode={watchedCode}
          testName={watchedName}
          isSemiQuant={reportLayout === 'SEMI_QUANT_PROFILE'}
        />

        <details className="rounded-md border border-border p-3" open={reportLayout === 'SEMI_QUANT_PROFILE'}>
          <summary className="cursor-pointer text-sm font-semibold text-foreground">
            {t('Semi-quantitative cut-off legend JSON (for line-blot / intensity bar panels)')}
          </summary>
          <div className="mt-3 space-y-3">
            {reportLayout === 'SEMI_QUANT_PROFILE' && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded bg-surface-muted/40 px-3 py-2 text-xs text-muted">
                <span>
                  {t('Semi-quantitative panels automatically render a visual intensity bar (o / (+) / + / ++ / +++) beside each parameter.')}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setValue(
                      'cutoffLegendJson',
                      JSON.stringify(
                        [
                          { max: 10, range: '0 – 10', symbol: 'o', label: 'Negative' },
                          { min: 11, max: 15, range: '11 – 15', symbol: '(+)', label: 'Borderline' },
                          { min: 16, max: 30, range: '16 – 30', symbol: '+', label: 'Positive' },
                          { min: 31, max: 50, range: '31 – 50', symbol: '++', label: 'Positive' },
                          { min: 51, range: '> 50', symbol: '+++', label: 'Strong Positive' },
                        ],
                        null,
                        2,
                      ),
                      { shouldDirty: true },
                    )
                  }
                >
                  {t('Load Standard Line-Blot Cut-Offs')}
                </Button>
              </div>
            )}
            <Textarea
              label={t('Reference cut-off legend (JSON)')}
              rows={4}
              placeholder='[{"max":10,"range":"0 - 10","symbol":"o","label":"Negative"},{"min":11,"max":15,"range":"11 - 15","symbol":"(+)","label":"Borderline"},{"min":16,"max":30,"range":"16 - 30","symbol":"+","label":"Positive"}]'
              {...register('cutoffLegendJson')}
            />
          </div>
        </details>

        <details className="rounded-md border border-border p-3">
          <summary className="cursor-pointer text-sm font-semibold text-foreground">{t('Specimen & handling')}</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <Input label={t('Container / tube')} placeholder="e.g. Lavender EDTA" {...register('containerType')} />
            <Input label={t('Min volume (mL)')} type="number" step="any" {...register('minVolumeMl')} />
            <Input label={t('Stability')} placeholder="e.g. 24h at 2–8°C" {...register('stabilityNote')} />
            <Checkbox label={t('Fasting required')} {...register('fastingRequired')} />
            {fasting && <Input label={t('Fasting hours')} type="number" min={0} {...register('fastingHours')} />}
            <Checkbox label={t('Send-away (referral) test')} {...register('referral')} />
            {referral && <Input label={t('Reference laboratory')} {...register('referralLab')} />}
          </div>
          <Textarea label={t('Specimen requirements / instructions')} className="mt-3" {...register('specimenRequirements')} />
          <Checkbox
            className="mt-3"
            label={t('Auto-verify normal results')}
            hint={t('A fully-normal, in-range result with no delta breach is verified automatically')}
            {...register('autoVerifyEnabled')}
          />
        </details>

        {type === 'PROFILE' ? (
          <div>
            <h3 className="mb-2 text-label uppercase text-muted">{t('Member tests')}</h3>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {selectedMembers.map((m, idx) => (
                <Badge key={m.id} tone="info">
                  <span className="font-mono text-[10px] opacity-70">{idx + 1}.</span>
                  {m.code}
                  {selectedMembers.length > 1 && (
                    <>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveMember(idx, idx - 1)}
                        aria-label={t('Move {code} earlier', { code: m.code })}
                        className="disabled:opacity-30"
                      >
                        <ChevronLeft className="h-3 w-3" aria-hidden />
                      </button>
                      <button
                        type="button"
                        disabled={idx === selectedMembers.length - 1}
                        onClick={() => moveMember(idx, idx + 1)}
                        aria-label={t('Move {code} later', { code: m.code })}
                        className="disabled:opacity-30"
                      >
                        <ChevronRight className="h-3 w-3" aria-hidden />
                      </button>
                    </>
                  )}
                  <button type="button" onClick={() => setMemberIds((ids) => ids.filter((i) => i !== m.id))} aria-label={t('Remove {code}', { code: m.code })}>
                    <X className="h-3 w-3" aria-hidden />
                  </button>
                </Badge>
              ))}
              {selectedMembers.length === 0 && <span className="text-sm text-muted">{t('No member tests yet.')}</span>}
            </div>
            <Input placeholder={t('Search tests to add…')} value={memberSearch} onChange={(e) => setMemberSearch(e.target.value)} />
            {memberSearch && (
              <ul className="mt-1 max-h-48 overflow-y-auto rounded-md border border-border">
                {memberOptions.map((tst) => (
                  <li key={tst.id}>
                    <button
                      type="button"
                      disabled={memberIds.includes(tst.id)}
                      onClick={() => {
                        setMemberIds((ids) => [...ids, tst.id]);
                        setMemberSearch('');
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-surface-muted disabled:opacity-40"
                    >
                      <span className="font-mono text-xs text-muted">{tst.code}</span>
                      {tst.name}
                      <span className="ml-auto text-xs text-muted">{tst.departmentName}</span>
                    </button>
                  </li>
                ))}
                {memberOptions.length === 0 && <li className="px-3 py-2 text-sm text-muted">{t('No matching analyte tests.')}</li>}
              </ul>
            )}
            <p className="mt-2 text-xs text-muted">
              {t('Ordering this profile bills the price above and produces results for each member test.')}
            </p>
          </div>
        ) : isCulture ? (
          <Alert tone="info" title={t('Culture & sensitivity test')}>
            {t(
              'Results are entered as a growth outcome plus, when organisms are isolated, an antibiotic susceptibility panel per isolate — configured on the result screen, not here. No parameters are needed.',
            )}
          </Alert>
        ) : (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <div>
                <h3 className="text-label uppercase text-muted">{t('Parameters')}</h3>
                <p className="text-xs text-muted">
                  {fields.length === 0
                    ? t('A test can report a single value or several parameters.')
                    : fields.length === 1
                      ? t('{count} parameter — click a row to expand.', { count: fields.length })
                      : t('{count} parameters — click to expand, drag or use arrows to reorder.', {
                          count: fields.length,
                        })}
                </p>
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={() => append(emptyParam)}>
                <Plus className="h-4 w-4" aria-hidden />
                {t('Add parameter')}
              </Button>
            </div>

            {fields.length === 0 ? (
              <button
                type="button"
                onClick={() => append(emptyParam)}
                className="w-full rounded-md border border-dashed border-border px-3 py-6 text-center text-sm text-muted hover:border-primary hover:text-primary"
              >
                {t('+ Add the first parameter')}
              </button>
            ) : (
              <ul className="space-y-2">
                {fields.map((field, index) => (
                  <ParameterRow
                    key={field.id}
                    index={index}
                    total={fields.length}
                    register={register}
                    errors={errors}
                    param={params?.[index]}
                    setValue={setValue}
                    onRemove={() => remove(index)}
                    onMoveUp={() => reorderParameter(index, index - 1)}
                    onMoveDown={() => reorderParameter(index, index + 1)}
                    isDragging={dragIndex === index}
                    dropPosition={
                      dragIndex != null && dragOverIndex === index && dragIndex !== index
                        ? dragIndex > index
                          ? 'above'
                          : 'below'
                        : null
                    }
                    isRecentlyMoved={recentlyMovedId === field.id}
                    onDragStart={() => {
                      setDragIndex(index);
                      setDragOverIndex(index);
                    }}
                    onDragOver={(e) => {
                      if (dragIndex == null) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverIndex !== index) setDragOverIndex(index);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragIndex != null && dragIndex !== index) {
                        reorderParameter(dragIndex, index);
                      }
                      setDragIndex(null);
                      setDragOverIndex(null);
                    }}
                    onDragEnd={() => {
                      setDragIndex(null);
                      setDragOverIndex(null);
                    }}
                    presetsByName={presetsByName}
                  />
                ))}
              </ul>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
}
