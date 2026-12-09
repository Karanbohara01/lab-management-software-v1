import { useMemo, useState } from 'react';
import { Layers, Plus, Trash2, Edit2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { Modal } from '@/components/ui/Modal';
import { Alert } from '@/components/ui/Alert';
import { LoadingState, ErrorState, EmptyState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { formatMoney } from '@/lib/money';
import { useT } from '@/i18n';
import { doctorsApi } from '@/features/doctors/api';
import { departmentsApi } from '@/features/departments/api';
import { testCatalogApi } from '@/features/catalog/api';
import { commissionApi } from './api';
import type { CommissionCalcType, CommissionRuleRow } from './types';

export function CommissionRulesTab({ canManage }: { canManage: boolean }) {
  const t = useT();
  const toast = useToast();

  const rulesQ = useQuery(() => commissionApi.listRules(), []);
  const doctorsQ = useQuery(() => doctorsApi.list({ activeOnly: false, page: 0, size: 100 }), []);
  const deptsQ = useQuery(() => departmentsApi.list(false), []);
  const [testSearch, setTestSearch] = useState('');
  const testsQ = useQuery(
    () => testCatalogApi.list({ query: testSearch || undefined, activeOnly: true, page: 0, size: 60 }),
    [testSearch],
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CommissionRuleRow | null>(null);
  const [doctorId, setDoctorId] = useState('');
  const [scopeMode, setScopeMode] = useState<'department' | 'test'>('department');
  const [departmentId, setDepartmentId] = useState('');
  const [labTestId, setLabTestId] = useState('');
  const [calcType, setCalcType] = useState<CommissionCalcType>('PERCENTAGE');
  const [rateValue, setRateValue] = useState('');
  const [appliesToReferralTests, setAppliesToReferralTests] = useState(false);
  const [active, setActive] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const doctorOptions = useMemo(
    () => [
      { value: '', label: t('All Doctors (Organization Default)'), description: t('Applies to every referring doctor unless overridden') },
      ...(doctorsQ.data?.content ?? []).map((d) => ({
        value: String(d.id),
        label: d.fullName,
        description: [d.specialization, d.nmcNumber ? `NMC ${d.nmcNumber}` : null].filter(Boolean).join(' · '),
        badge: d.commissionRate != null ? `${d.commissionRate}%` : undefined,
      })),
    ],
    [doctorsQ.data, t],
  );

  const deptOptions = useMemo(
    () =>
      (deptsQ.data ?? []).map((d) => ({
        value: String(d.id),
        label: d.name,
        description: d.code,
      })),
    [deptsQ.data],
  );

  const testOptions = useMemo(() => {
    const list: { value: string; label: string; description?: string; badge?: string }[] = (testsQ.data?.content ?? []).map((x) => ({
      value: String(x.id),
      label: `${x.code} — ${x.name}`,
      description: `${x.departmentName} · ${formatMoney(x.price)}`,
      badge: x.type,
    }));
    if (editing?.labTestId && !list.some((o) => o.value === String(editing.labTestId))) {
      list.unshift({
        value: String(editing.labTestId),
        label: `${editing.labTestCode ?? ''} — ${editing.labTestName ?? `Test #${editing.labTestId}`}`,
        description: t('Currently assigned'),
        badge: 'CURRENT',
      });
    }
    return list;
  }, [testsQ.data, editing, t]);

  const openCreate = () => {
    setEditing(null);
    setDoctorId('');
    setScopeMode('department');
    setDepartmentId('');
    setLabTestId('');
    setCalcType('PERCENTAGE');
    setRateValue('15');
    setAppliesToReferralTests(false);
    setActive(true);
    setNotes('');
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (r: CommissionRuleRow) => {
    setEditing(r);
    setDoctorId(r.doctorId ? String(r.doctorId) : '');
    setScopeMode(r.labTestId ? 'test' : 'department');
    setDepartmentId(r.departmentId ? String(r.departmentId) : '');
    setLabTestId(r.labTestId ? String(r.labTestId) : '');
    setCalcType(r.calcType);
    setRateValue(String(r.rateValue));
    setAppliesToReferralTests(r.appliesToReferralTests);
    setActive(r.active);
    setNotes(r.notes ?? '');
    setError(null);
    setModalOpen(true);
  };

  const saveRule = async () => {
    const numVal = Number(rateValue);
    if (!Number.isFinite(numVal) || numVal < 0) {
      setError(t('Rate value must be 0 or greater'));
      return;
    }
    if (calcType === 'PERCENTAGE' && numVal > 100) {
      setError(t('Percentage rate cannot exceed 100%'));
      return;
    }
    if (scopeMode === 'department' && !departmentId) {
      setError(t('Please select a department'));
      return;
    }
    if (scopeMode === 'test' && !labTestId) {
      setError(t('Please select a lab test'));
      return;
    }
    setSaving(true);
    setError(null);
    const payload = {
      doctorId: doctorId ? Number(doctorId) : null,
      departmentId: scopeMode === 'department' && departmentId ? Number(departmentId) : null,
      labTestId: scopeMode === 'test' && labTestId ? Number(labTestId) : null,
      calcType,
      rateValue: numVal,
      appliesToReferralTests,
      active,
      notes: notes.trim() || undefined,
    };
    try {
      if (editing) {
        await commissionApi.updateRule(editing.id, payload);
        toast.success(t('Commission rule updated'));
      } else {
        await commissionApi.createRule(payload);
        toast.success(t('Commission rule created'));
      }
      setModalOpen(false);
      rulesQ.refetch();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('Unable to save rule'));
    } finally {
      setSaving(false);
    }
  };

  const removeRule = async (r: CommissionRuleRow) => {
    try {
      await commissionApi.deleteRule(r.id);
      toast.success(t('Rule deleted'));
      rulesQ.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to delete rule'));
    }
  };

  const priorityLabel = (r: CommissionRuleRow): string => {
    if (r.doctorId && r.labTestId) return 'P1 · Doctor + Test';
    if (r.doctorId && r.departmentId) return 'P2 · Doctor + Dept';
    if (!r.doctorId && r.labTestId) return 'P3 · Org + Test';
    return 'P4 · Org + Dept';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-muted/40 px-4 py-3 text-xs text-muted">
        <div className="flex items-start gap-2">
          <Layers className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
          <div>
            <p className="font-semibold text-foreground">{t('Tiered Rule Resolution Precedence')}</p>
            <p>
              <strong>P1</strong> Doctor + Specific Test → <strong>P2</strong> Doctor + Department → <strong>P3</strong>{' '}
              Org Default + Test → <strong>P4</strong> Org Default + Department → <strong>P5</strong> Doctor&apos;s Default %.
              Set rate to <strong>0</strong> to explicitly exclude a department or test (e.g. Histopathology or outsourced panels).
            </p>
          </div>
        </div>
        {canManage && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden />
            {t('Add Commission Rule')}
          </Button>
        )}
      </div>

      <Card>
        {rulesQ.loading && !rulesQ.data ? (
          <LoadingState />
        ) : rulesQ.error ? (
          <ErrorState message={rulesQ.error} onRetry={rulesQ.refetch} />
        ) : rulesQ.data && rulesQ.data.length === 0 ? (
          <EmptyState
            title={t('No tiered commission rules yet')}
            message={t(
              'All referred orders currently use each doctor’s flat default %. Add test-wise or department-wise % or fixed NPR rules here.',
            )}
            action={canManage ? <Button onClick={openCreate}>{t('Add Commission Rule')}</Button> : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-label uppercase text-muted">
                  <th className="px-4 py-2.5">{t('Priority')}</th>
                  <th className="px-4 py-2.5">{t('Doctor Scope')}</th>
                  <th className="px-4 py-2.5">{t('Target (Dept / Test)')}</th>
                  <th className="px-4 py-2.5">{t('Rate / Fixed Fee')}</th>
                  <th className="px-4 py-2.5">{t('Outsourced')}</th>
                  <th className="px-4 py-2.5">{t('Status')}</th>
                  {canManage && <th className="px-4 py-2.5 text-right">{t('Actions')}</th>}
                </tr>
              </thead>
              <tbody>
                {rulesQ.data?.map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-2.5">
                      <Badge tone={r.doctorId ? 'info' : 'neutral'}>{priorityLabel(r)}</Badge>
                    </td>
                    <td className="px-4 py-2.5 font-medium text-foreground">
                      {r.doctorName ?? <span className="text-muted">{t('All Doctors (Org Default)')}</span>}
                    </td>
                    <td className="px-4 py-2.5">
                      {r.labTestId ? (
                        <div>
                          <span className="font-mono text-xs text-primary">{r.labTestCode}</span>{' '}
                          <span className="font-medium">{r.labTestName}</span>
                        </div>
                      ) : (
                        <span className="font-medium">{r.departmentName}</span>
                      )}
                      {r.notes && <p className="text-xs text-muted">{r.notes}</p>}
                    </td>
                    <td className="px-4 py-2.5 font-semibold">
                      {r.rateValue === 0 ? (
                        <Badge tone="danger">0% (Excluded)</Badge>
                      ) : r.calcType === 'FIXED_AMOUNT' ? (
                        <Badge tone="success">{formatMoney(r.rateValue)} / test</Badge>
                      ) : (
                        <span>{r.rateValue}%</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted">
                      {r.appliesToReferralTests || r.labTestId ? t('Included') : t('Excluded')}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone={r.active ? 'success' : 'neutral'}>{t(r.active ? 'Active' : 'Inactive')}</Badge>
                    </td>
                    {canManage && (
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button variant="secondary" size="sm" onClick={() => openEdit(r)}>
                            <Edit2 className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => removeRule(r)}>
                            <Trash2 className="h-3.5 w-3.5 text-danger" aria-hidden />
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t('Edit Commission Rule') : t('New Tiered Commission Rule')}
        description={t('Configure percentage or fixed NPR referral rules by doctor, department, or specific lab test.')}
        icon={<Layers className="h-4 w-4" />}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button onClick={saveRule} loading={saving}>
              {editing ? t('Save Rule') : t('Create Rule')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {error && <Alert tone="danger">{error}</Alert>}

          <Combobox
            label={t('Doctor (leave as All Doctors for org-wide rule)')}
            options={doctorOptions}
            value={doctorId}
            onChange={setDoctorId}
            clearable={false}
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setScopeMode('department')}
              className={`rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
                scopeMode === 'department'
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border bg-surface text-muted hover:text-foreground'
              }`}
            >
              {t('Department-Wide Rule')}
            </button>
            <button
              type="button"
              onClick={() => setScopeMode('test')}
              className={`rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
                scopeMode === 'test'
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border bg-surface text-muted hover:text-foreground'
              }`}
            >
              {t('Specific Lab Test Rule')}
            </button>
          </div>

          {scopeMode === 'department' ? (
            <Combobox
              label={t('Department')}
              placeholder={t('Select department…')}
              options={deptOptions}
              value={departmentId}
              onChange={setDepartmentId}
              clearable={false}
            />
          ) : (
            <Combobox
              label={t('Lab Test')}
              placeholder={t('Search test by code or name…')}
              options={testOptions}
              value={labTestId}
              onChange={setLabTestId}
              onSearchChange={setTestSearch}
              loading={testsQ.loading}
              clearable={false}
            />
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label={t('Calculation Type')}
              options={[
                { value: 'PERCENTAGE', label: t('Percentage (%) of net taxable') },
                { value: 'FIXED_AMOUNT', label: t('Fixed Amount (NPR per test)') },
              ]}
              value={calcType}
              onChange={(e) => setCalcType(e.target.value as CommissionCalcType)}
            />
            <Input
              label={calcType === 'PERCENTAGE' ? t('Rate (%)') : t('Fixed Amount (NPR)')}
              type="number"
              step="any"
              min={0}
              max={calcType === 'PERCENTAGE' ? 100 : undefined}
              value={rateValue}
              onChange={(e) => setRateValue(e.target.value)}
              hint={t('Enter 0 to exclude this target from commission')}
            />
          </div>

          <Input
            label={t('Notes (optional)')}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Biochemistry high-margin tier / Exclude Histopathology"
          />

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-border accent-primary"
                checked={appliesToReferralTests}
                onChange={(e) => setAppliesToReferralTests(e.target.checked)}
              />
              <span>{t('Also apply this rule to outsourced / referral tests')}</span>
            </label>
            {editing && (
              <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-border accent-primary"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                />
                <span>{t('Rule is active')}</span>
              </label>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
