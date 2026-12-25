import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Checkbox } from '@/components/ui/Checkbox';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useScrollToTopOnError } from '@/hooks/useScrollToTopOnError';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { useBackTarget } from '@/lib/navigation';
import { publishBranding } from '@/hooks/useBranding';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { brandingOf, settingsApi, type LaboratoryProfile } from './api';
import { PaymentCredentialsCard } from './PaymentCredentialsCard';
import { IrdCredentialsCard } from './IrdCredentialsCard';
import { SmsCredentialsCard } from './SmsCredentialsCard';
import { WhatsAppCredentialsCard } from './WhatsAppCredentialsCard';
import { ReportSignatoriesCard } from './ReportSignatoriesCard';
import { useT, useTRich } from '@/i18n';

const MAX_LOGO_BYTES = 400_000;

export function LaboratorySettingsPage() {
  const t = useT();
  const tRich = useTRich();
  const toast = useToast();
  const { user, hasPermission } = useAuth();
  const { hasAnyHospitalModule } = useModuleAccess();
  const canWrite = hasPermission(PERMISSIONS.SETTINGS_WRITE);
  const fileRef = useRef<HTMLInputElement>(null);

  const { back } = useBackTarget();
  const { data, loading, error, refetch } = useQuery(() => settingsApi.getLaboratory(), []);
  const [form, setForm] = useState<LaboratoryProfile | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  useScrollToTopOnError(formError);

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  // Edits live in plain state, so "unsaved" is the form differing from what the server returned.
  const isDirty = !!form && !!data && JSON.stringify(form) !== JSON.stringify(data);
  const { dialog: unsavedDialog } = useUnsavedChanges(isDirty);

  if (loading && !form) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (!form) return null;

  const set = <K extends keyof LaboratoryProfile>(key: K, value: LaboratoryProfile[K]) =>
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));

  const onLogo = (file: File) => {
    if (file.size > MAX_LOGO_BYTES) {
      setFormError(t('Logo must be under 400 KB.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => set('logoDataUri', String(reader.result));
    reader.readAsDataURL(file);
  };

  const save = async () => {
    setSaving(true);
    setFormError(null);
    try {
      const saved = await settingsApi.updateLaboratory({ ...form, name: form.name.trim() });
      if (user) publishBranding(user.id, brandingOf(saved)); // the sidebar follows at once
      toast.success(t(hasAnyHospitalModule ? 'Hospital profile saved' : 'Laboratory profile saved'));
      refetch();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : t('Unable to save'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {unsavedDialog}
      <SectionWorkspaceHeader
        section="operations"
        active="control"
        back={back}
        title={t(hasAnyHospitalModule ? 'Hospital & Clinic profile' : 'Laboratory profile')}
        description={t(
          hasAnyHospitalModule
            ? 'Identity and letterhead used on bills, prescriptions, and clinical reports.'
            : 'Identity and letterhead used on generated reports.',
        )}
        actions={
          canWrite ? (
            <Button onClick={save} loading={saving}>
              {t('Save profile')}
            </Button>
          ) : undefined
        }
      />

      {formError && (
        <div className="mb-4">
          <Alert tone="danger">{formError}</Alert>
        </div>
      )}
      {!canWrite && (
        <div className="mb-4">
          <Alert tone="info">{t('You have read-only access to settings.')}</Alert>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader title={t('Report letterhead')} />
            <CardBody className="space-y-4">
              <Input
                label={t(hasAnyHospitalModule ? 'Hospital / Clinic name' : 'Laboratory name')}
                value={form.name}
                disabled={!canWrite}
                onChange={(e) => set('name', e.target.value)}
              />
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <Input label={t('Address')} value={form.addressLine ?? ''} disabled={!canWrite} onChange={(e) => set('addressLine', e.target.value)} />
                <Input label={t('City')} value={form.city ?? ''} disabled={!canWrite} onChange={(e) => set('city', e.target.value)} />
                <Input label={t('PAN / VAT number')} value={form.panNumber ?? ''} disabled={!canWrite} onChange={(e) => set('panNumber', e.target.value)} />
                <Input
                  label={t('Accreditation number')}
                  placeholder={t('e.g. NABL / ISO 15189 certificate no.')}
                  value={form.accreditationNumber ?? ''}
                  disabled={!canWrite}
                  onChange={(e) => set('accreditationNumber', e.target.value)}
                />
                <Input label={t('Phone')} value={form.phone ?? ''} disabled={!canWrite} onChange={(e) => set('phone', e.target.value)} />
                <Input label={t('Email')} type="email" value={form.email ?? ''} disabled={!canWrite} onChange={(e) => set('email', e.target.value)} />
              </div>
              <Textarea
                label={t('Report footer / disclaimer')}
                value={form.reportFooter ?? ''}
                disabled={!canWrite}
                onChange={(e) => set('reportFooter', e.target.value)}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Billing')} />
            <CardBody className="space-y-3">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Input
                  label={t('Fiscal year')}
                  hint={t("Computed automatically from today's Bikram Sambat date")}
                  value={form.fiscalYear}
                  disabled
                  readOnly
                />
                <Input
                  label={t('Invoice prefix')}
                  value={form.invoicePrefix}
                  disabled={!canWrite}
                  onChange={(e) => set('invoicePrefix', e.target.value)}
                />
                <Input
                  label={t('Default tax rate %')}
                  type="number"
                  step="any"
                  min={0}
                  value={form.defaultTaxRate}
                  disabled={!canWrite}
                  onChange={(e) => set('defaultTaxRate', Number(e.target.value) || 0)}
                />
                <Input
                  label={t('Expiry alert (days)')}
                  type="number"
                  min={1}
                  hint={t('Flag stock expiring within this many days')}
                  value={form.inventoryExpiryAlertDays}
                  disabled={!canWrite}
                  onChange={(e) => set('inventoryExpiryAlertDays', Number(e.target.value) || 30)}
                />
              </div>
              <p className="text-xs text-muted">
                {tRich('Invoice numbers are issued per fiscal year as {code}. The fiscal year rolls over automatically at the Shrawan 1 boundary — nothing to change by hand.', {
                  code: (
                    <code className="font-mono">
                      {form.invoicePrefix}-{form.fiscalYear}-000001
                    </code>
                  ),
                })}
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Operations')} />
            <CardBody>
              <Checkbox
                label={t('Require payment before sample collection')}
                hint={t('Self-pay patients must have their order paid in full before a sample can be collected — collectors can still override with a documented reason. Insurance / SSF / corporate patients are always exempt (billed on account).')}
                checked={form.requirePaymentBeforeCollection}
                disabled={!canWrite}
                onChange={(e) => set('requirePaymentBeforeCollection', e.target.checked)}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title={t('Print & letterhead')}
              description={t("Turn off if you print on pre-printed letterhead stationery — the logo/name/address block above won't repeat digitally, but everything below it (bill number, patient details, line items) still prints.")}
            />
            <CardBody className="space-y-3">
              <Checkbox
                label={t('Print letterhead on reports')}
                checked={form.printReportLetterhead}
                disabled={!canWrite}
                onChange={(e) => set('printReportLetterhead', e.target.checked)}
              />
              <Checkbox
                label={t('Print letterhead on invoices')}
                checked={form.printInvoiceLetterhead}
                disabled={!canWrite}
                onChange={(e) => set('printInvoiceLetterhead', e.target.checked)}
              />
            </CardBody>
          </Card>

          <PaymentCredentialsCard canWrite={canWrite} />
          <IrdCredentialsCard canWrite={canWrite} />
          <SmsCredentialsCard canWrite={canWrite} />
          <WhatsAppCredentialsCard canWrite={canWrite} />
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title={t('Subscription & billing')} description={t('View invoices and pay online.')} />
            <CardBody>
              <Link to="/app/settings/billing">
                <Button variant="secondary" size="sm" className="w-full">
                  {t('View subscription & billing')}
                </Button>
              </Link>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Logo')} />
            <CardBody className="space-y-3">
              <div className="flex h-28 items-center justify-center rounded-md border border-dashed border-border bg-surface-muted">
                {form.logoDataUri ? (
                  <img src={form.logoDataUri} alt={t('Current logo')} className="max-h-24 max-w-[80%] object-contain" />
                ) : (
                  <span className="text-sm text-muted">{t('No logo')}</span>
                )}
              </div>
              {canWrite && (
                <div className="flex gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/svg+xml"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && onLogo(e.target.files[0])}
                  />
                  <Button variant="secondary" size="sm" className="flex-1" onClick={() => fileRef.current?.click()}>
                    {t('Upload')}
                  </Button>
                  {form.logoDataUri && (
                    <Button variant="ghost" size="sm" onClick={() => set('logoDataUri', null)}>
                      {t('Remove')}
                    </Button>
                  )}
                </div>
              )}
              <p className="text-xs text-muted">{t('PNG, JPEG or SVG, under 400 KB. Shown on generated report letterheads.')}</p>
            </CardBody>
          </Card>

          <ReportSignatoriesCard canWrite={canWrite} />

          <Card>
            <CardHeader title={t('Letterhead preview')} />
            <CardBody className="space-y-1 text-sm">
              {form.logoDataUri && (
                <img src={form.logoDataUri} alt="" className="mb-2 h-10 max-w-[60%] object-contain" />
              )}
              <p className="font-semibold text-foreground">{form.name || t('Laboratory name')}</p>
              <p className="text-muted">{[form.addressLine, form.city].filter(Boolean).join(', ') || '—'}</p>
              <p className="text-muted">{[form.phone, form.email].filter(Boolean).join(' · ') || '—'}</p>
              {form.panNumber && <p className="text-muted">{t('PAN: {pan}', { pan: form.panNumber })}</p>}
              {form.accreditationNumber && <p className="text-muted">{t('Accreditation: {value}', { value: form.accreditationNumber })}</p>}
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
