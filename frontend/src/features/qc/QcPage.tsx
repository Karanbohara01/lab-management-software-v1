import { useEffect, useMemo, useState } from 'react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Alert } from '@/components/ui/Alert';
import { LoadingState } from '@/components/ui/PageState';
import { useToast } from '@/components/ui/toast';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { ApiError } from '@/types/api';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useListParams } from '@/hooks/useListParams';
import { PathologyHeader } from '@/features/pathology/PathologyHeader';
import {
  FlatApproveStampIcon,
  FlatCatalogFlaskIcon,
  FlatCriticalAlertIcon,
  FlatQcChartIcon,
} from '@/features/pathology/PathologyFlatIcons';
import {
  PathologyAnimatedAnalyzerWave,
  PathologyKpiCard,
  PathologyKpiGrid,
  PathologyPageMotion,
} from '@/features/pathology/PathologyUi';
import { qcApi } from './api';
import type { LeveyJennings, QcControlState, QcMaterial } from './types';
import { QcMaterialModal } from './QcMaterialModal';
import { LeveyJenningsChart } from './LeveyJenningsChart';
import { useT, getLocale, LOCALE_TAG } from '@/i18n';

const STATE_TONE: Record<QcControlState, 'success' | 'warning' | 'danger' | 'neutral'> = {
  IN_CONTROL: 'success',
  WARNING: 'warning',
  OUT_OF_CONTROL: 'danger',
  NOT_ESTABLISHED: 'neutral',
  NOT_CONFIGURED: 'neutral',
};

/** Lives in the URL so a selected QC material and its chart can be linked to. */
const QC_PARAMS = { material: 0 };

export function QcPage() {
  const t = useT();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canManage = hasPermission(PERMISSIONS.TEST_CATALOG_WRITE);
  const canRun = hasPermission(PERMISSIONS.RESULT_ENTER);

  const materials = useQuery(() => qcApi.materials(), []);
  // In the URL so a Levey-Jennings view can be linked to — "the QC for this material" is exactly
  // the thing a supervisor pastes to a colleague. 0 means "none chosen yet", which falls back to
  // the first material below.
  const { params, set } = useListParams(QC_PARAMS);
  const selectedId = params.material || null;
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<QcMaterial | null>(null);

  const selected = useMemo(
    () => materials.data?.find((m) => m.id === selectedId) ?? materials.data?.[0] ?? null,
    [materials.data, selectedId],
  );

  const [paramId, setParamId] = useState<number | null>(null);
  const [value, setValue] = useState('');
  const [analyzer, setAnalyzer] = useState('');
  const [shift, setShift] = useState('');
  const [busy, setBusy] = useState(false);
  const [acceptTarget, setAcceptTarget] = useState<
    { id: number; parameterName: string; rules: string | null } | null
  >(null);
  const [lj, setLj] = useState<LeveyJennings | null>(null);
  // Groups levels recorded together as one analytical run, so a genuine Westgard R-4s check
  // (two different control levels exceeding a combined 4 SD range in the SAME run) is possible —
  // see WestgardEvaluator. Switching the selected material/level while staying on the same
  // parameter keeps this id (that's the normal "Level 1 then Level 2" workflow); switching to a
  // different parameter starts a fresh one, since R-4s only compares within one parameter.
  const [runGroupId, setRunGroupId] = useState<string>(() => crypto.randomUUID());
  useEffect(() => {
    setRunGroupId(crypto.randomUUID());
  }, [paramId]);

  const status = useQuery(
    () => (selected ? qcApi.status(selected.testId) : Promise.resolve(null)),
    [selected?.testId],
  );
  const runs = useQuery(
    () => (selected ? qcApi.runs(selected.testId, 40) : Promise.resolve([])),
    [selected?.testId, busy],
  );

  useEffect(() => {
    setParamId(selected?.targets[0]?.parameterId ?? null);
  }, [selected?.id]);

  useEffect(() => {
    if (selected && paramId) {
      qcApi.leveyJennings(selected.id, paramId).then(setLj).catch(() => setLj(null));
    } else {
      setLj(null);
    }
  }, [selected?.id, paramId, busy]);

  const record = async () => {
    if (!selected || !paramId || value === '') return;
    setBusy(true);
    try {
      const run = await qcApi.recordRun({
        materialId: selected.id,
        parameterId: paramId,
        value: Number(value),
        analyzer: analyzer || undefined,
        shift: shift || undefined,
        runGroupId,
      });
      if (run.status === 'REJECTED') toast.error(t('QC REJECTED — {rules}', { rules: run.violatedRules ?? '' }));
      else if (run.status === 'WARNING') toast.error(t('QC warning — {rules}', { rules: run.violatedRules ?? '' }));
      else toast.success(t('QC in control'));
      setValue('');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t('Unable to record QC'));
    } finally {
      setBusy(false);
    }
  };

  /**
   * Accepting a run overrules Westgard — the control failed and the bench is choosing to report
   * against it anyway. Every other override in the module (approving an incomplete result,
   * amending a finalised report) is confirmed and carries a documented reason; this one used to
   * fire straight off a text link with nothing recorded, even though the endpoint has always taken
   * a comment.
   */
  const acceptRun = async (reason?: string) => {
    if (acceptTarget == null) return;
    try {
      await qcApi.acceptRun(acceptTarget.id, reason);
      toast.success(t('Run accepted — the override is on the record'));
      setBusy((b) => !b);
    } catch (e) {
      // Thrown back so ConfirmDialog stays open rather than closing as though it had gone through.
      const message = e instanceof ApiError ? e.message : t('Failed');
      toast.error(message);
      throw e;
    }
  };

  if (materials.loading && !materials.data) return <LoadingState label={t('Loading QC…')} />;

  const materialList = materials.data ?? [];
  const runsCount = (runs.data ?? []).length;
  const currentState = status.data?.state ?? 'NOT_ESTABLISHED';

  return (
    <PathologyPageMotion>
      <PathologyHeader
        rightSlot={
          canManage ? (
            <Button
              size="sm"
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
              className="h-8 gap-1.5 text-xs font-semibold"
            >
              <FlatQcChartIcon className="h-4 w-4" />
              {t('New material')}
            </Button>
          ) : undefined
        }
      />

      <PathologyKpiGrid className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <PathologyKpiCard
          label={t('QC materials')}
          numericValue={materialList.length}
          subtitle={t('Configured controls')}
          icon={<FlatCatalogFlaskIcon className="h-5 w-5" />}
          tone="primary"
        />
        <PathologyKpiCard
          label={t('Control status')}
          value={currentState.replace(/_/g, ' ')}
          subtitle={selected ? `${selected.testCode} · ${selected.level.replace('_', ' ')}` : t('Select material')}
          icon={
            currentState === 'OUT_OF_CONTROL' ? (
              <FlatCriticalAlertIcon className="h-5 w-5" />
            ) : (
              <FlatApproveStampIcon className="h-5 w-5" />
            )
          }
          tone={STATE_TONE[currentState]}
          highlight
        />
        <PathologyKpiCard
          label={t('Recent runs')}
          numericValue={runsCount}
          subtitle={t('Last 40 analyzer runs')}
          icon={<FlatQcChartIcon className="h-5 w-5" />}
          tone="primary"
        />
        <PathologyKpiCard
          label={t('Live analyzer feed')}
          value={<PathologyAnimatedAnalyzerWave className="h-7 w-28" />}
          subtitle={t('Westgard 1-3s / 2-2s check')}
          icon={<FlatQcChartIcon className="h-5 w-5" />}
          tone="neutral"
        />
      </PathologyKpiGrid>

      <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        <Card>
          <CardHeader title={t('Materials')} />
          <CardBody className="space-y-1">
            {(materials.data ?? []).length === 0 && <p className="text-sm text-muted">{t('No QC materials yet.')}</p>}
            {(materials.data ?? []).map((m) => (
              <button
                key={m.id}
                onClick={() => set({ material: m.id })}
                className={`block w-full rounded-md px-2 py-1.5 text-left text-sm ${
                  selected?.id === m.id ? 'bg-primary/10 text-primary' : 'hover:bg-surface-muted'
                }`}
              >
                <span className="font-medium">{m.name}</span>
                <span className="ml-1 text-xs text-muted">
                  {m.level.replace('_', ' ')} · {m.testCode}
                </span>
              </button>
            ))}
          </CardBody>
        </Card>

        {selected && (
          <div className="min-w-0 space-y-4">
            <Card>
              <CardHeader
                title={`${selected.name} · ${selected.testCode}`}
                action={
                  <div className="flex items-center gap-2">
                    {status.data && (
                      <Badge tone={STATE_TONE[status.data.state]}>{status.data.state.replace(/_/g, ' ')}</Badge>
                    )}
                    {canManage && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditing(selected);
                          setModalOpen(true);
                        }}
                      >
                        {t('Edit')}
                      </Button>
                    )}
                  </div>
                }
              />
              <CardBody className="space-y-3">
                {status.data && status.data.messages.length > 0 && (
                  <Alert tone={status.data.state === 'OUT_OF_CONTROL' ? 'danger' : 'warning'}>
                    <ul className="list-disc pl-4">
                      {status.data.messages.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                  </Alert>
                )}
                <div className="flex flex-wrap items-end gap-2">
                  <Select
                    label={t('Parameter')}
                    className="w-44"
                    options={selected.targets.map((tg) => ({
                      value: String(tg.parameterId),
                      label: `${tg.parameterName} (${tg.targetMean}±${tg.targetSd})`,
                    }))}
                    value={paramId ? String(paramId) : ''}
                    onChange={(e) => setParamId(Number(e.target.value))}
                  />
                  <Input label={t('Value')} type="number" step="any" className="w-28" value={value} onChange={(e) => setValue(e.target.value)} />
                  <Input label={t('Analyzer')} className="w-32" value={analyzer} onChange={(e) => setAnalyzer(e.target.value)} />
                  <Input label={t('Shift')} className="w-24" value={shift} onChange={(e) => setShift(e.target.value)} />
                  {canRun && (
                    <Button onClick={record} loading={busy} disabled={!paramId || value === ''}>
                      {t('Record QC')}
                    </Button>
                  )}
                </div>
                {canRun && (
                  <p className="text-xs text-muted">
                    {t('Switching levels above for this same parameter counts as the same run (needed for the R-4s check). ')}
                    <button
                      type="button"
                      className="font-medium text-primary hover:underline"
                      onClick={() => setRunGroupId(crypto.randomUUID())}
                    >
                      {t('Starting a different run? Click here first.')}
                    </button>
                  </p>
                )}
              </CardBody>
            </Card>

            {lj && lj.points.length > 0 && (
              <Card>
                <CardHeader title={t('Levey-Jennings')} />
                <CardBody>
                  <LeveyJenningsChart data={lj} />
                </CardBody>
              </Card>
            )}

            <Card>
              <CardHeader title={t('Recent QC runs')} />
              <CardBody>
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase text-muted">
                    <tr>
                      <th scope="col" className="py-1">{t('When')}</th>
                      <th scope="col" className="py-1">{t('Parameter')}</th>
                      <th scope="col" className="py-1">{t('Value')}</th>
                      <th scope="col" className="py-1">{t('z')}</th>
                      <th scope="col" className="py-1">{t('Status')}</th>
                      <th scope="col" className="py-1" />
                    </tr>
                  </thead>
                  <tbody>
                    {(runs.data ?? []).map((r) => (
                      <tr key={r.id} className="border-t border-border">
                        <td className="py-1 text-muted">{new Date(r.runAt).toLocaleString(LOCALE_TAG[getLocale()])}</td>
                        <td className="py-1">{r.parameterName}</td>
                        <td className="py-1 font-medium">{r.value}</td>
                        <td className="py-1">{r.zScore ?? '—'}</td>
                        <td className="py-1">
                          <Badge
                            tone={r.status === 'REJECTED' ? 'danger' : r.status === 'WARNING' ? 'warning' : 'success'}
                          >
                            {r.status.replace('_', ' ')}
                          </Badge>
                          {r.violatedRules && <span className="ml-1 text-xs text-muted">{r.violatedRules}</span>}
                          {r.accepted && <span className="ml-1 text-xs text-muted">{t('(accepted)')}</span>}
                        </td>
                        <td className="py-1">
                          {r.status === 'REJECTED' && !r.accepted && hasPermission(PERMISSIONS.RESULT_VERIFY) && (
                            <button
                              className="text-xs text-primary hover:underline"
                              onClick={() => setAcceptTarget({ id: r.id, parameterName: r.parameterName, rules: r.violatedRules })}
                            >
                              {t('Accept')}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardBody>
            </Card>
          </div>
        )}
      </div>

      <QcMaterialModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        material={editing}
        onSaved={materials.refetch}
      />

      <ConfirmDialog
        open={acceptTarget !== null}
        onClose={() => setAcceptTarget(null)}
        onConfirm={acceptRun}
        title={t('Accept a failed control?')}
        message={t(
          'The control for {parameter} failed {rules}. Accepting it releases patient results against a control the lab has already judged out of limits. The reason is recorded in the audit trail.',
          {
            parameter: acceptTarget?.parameterName ?? '',
            rules: acceptTarget?.rules ? `(${acceptTarget.rules})` : '',
          },
        )}
        confirmLabel={t('Accept the run')}
        reason="required"
        tone="danger"
      />
    </PathologyPageMotion>
  );
}
