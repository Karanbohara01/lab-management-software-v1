import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Phone, Plus, Save, Trash2 } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Alert } from '@/components/ui/Alert';
import { useToast } from '@/components/ui/toast';
import { useQuery } from '@/hooks/useQuery';
import { useT } from '@/i18n';
import { ApiError } from '@/types/api';
import { invalidateWebsiteContactsCache } from '@/features/marketing/contacts';
import { platformApi, type WebsiteContactsConfig, type WebsiteTeamContact } from './api';

interface EditableContact {
  name: string;
  display: string;
  leader: string;
  badgeLabel: string;
}

function toEditable(cfg: WebsiteContactsConfig) {
  return {
    whatsappDisplay: cfg.whatsappDisplay ?? '',
    phoneDisplay: cfg.phoneDisplay ?? '',
    supportEmail: cfg.supportEmail ?? '',
    officeHours: cfg.officeHours ?? '',
    locationLabel: cfg.locationLabel ?? '',
    teamContacts: (cfg.teamContacts ?? []).map<EditableContact>((c) => ({
      name: c.name ?? '',
      display: c.display ?? '',
      leader: c.leader ?? '',
      badgeLabel: c.badgeLabel ?? (c.leader ? 'Direct' : 'Company'),
    })),
  };
}

/**
 * Super Admin editor for all phone numbers, WhatsApp links, support email, and "More" dropdown
 * team contacts displayed on the public website.
 */
export function WebsiteContactsCard() {
  const t = useT();
  const toast = useToast();
  const { data, loading, refetch } = useQuery(() => platformApi.contacts().catch(() => null), []);

  const [whatsappDisplay, setWhatsappDisplay] = useState('');
  const [phoneDisplay, setPhoneDisplay] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [officeHours, setOfficeHours] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [teamContacts, setTeamContacts] = useState<EditableContact[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    const next = toEditable(data);
    setWhatsappDisplay(next.whatsappDisplay);
    setPhoneDisplay(next.phoneDisplay);
    setSupportEmail(next.supportEmail);
    setOfficeHours(next.officeHours);
    setLocationLabel(next.locationLabel);
    setTeamContacts(next.teamContacts);
  }, [data]);

  if (loading && !data) {
    return <div className="mb-6 h-48 animate-pulse rounded-xl border border-border bg-surface-muted" />;
  }
  if (!data) return null;

  const isDirty =
    JSON.stringify({
      whatsappDisplay,
      phoneDisplay,
      supportEmail,
      officeHours,
      locationLabel,
      teamContacts,
    }) !== JSON.stringify(toEditable(data));

  const updateRow = (index: number, patch: Partial<EditableContact>) =>
    setTeamContacts((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const addRow = () =>
    setTeamContacts((prev) => [...prev, { name: '', display: '', leader: '', badgeLabel: 'Direct' }]);

  const removeRow = (index: number) =>
    setTeamContacts((prev) => prev.filter((_, i) => i !== index));

  const moveRow = (index: number, delta: number) =>
    setTeamContacts((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });

  const handleSave = async () => {
    setFormError(null);
    if (!whatsappDisplay.trim() || !phoneDisplay.trim() || !supportEmail.trim()) {
      setFormError(t('Primary WhatsApp, primary phone, and support email are required.'));
      return;
    }
    const invalidRow = teamContacts.find((r) => !r.name.trim() || !r.display.trim());
    if (invalidRow) {
      setFormError(t('Every team contact needs both a name and a phone number.'));
      return;
    }

    setSaving(true);
    try {
      const payload: WebsiteContactsConfig = {
        whatsappDisplay: whatsappDisplay.trim(),
        phoneDisplay: phoneDisplay.trim(),
        supportEmail: supportEmail.trim(),
        officeHours: officeHours.trim() || null,
        locationLabel: locationLabel.trim() || null,
        teamContacts: teamContacts.map<WebsiteTeamContact>((c) => ({
          name: c.name.trim(),
          display: c.display.trim(),
          leader: c.leader.trim() || null,
          badgeLabel: c.badgeLabel.trim() || null,
        })),
      };
      await platformApi.updateContacts(payload);
      invalidateWebsiteContactsCache();
      toast.success(t('Website contact numbers updated'));
      refetch();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : t('Unable to save website contacts.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="mb-6">
      <CardHeader
        title={t('Website contact numbers & WhatsApp')}
        description={t(
          'Controls the phone numbers, WhatsApp chat link, support email, and "More" team contacts shown in the public website top bar and footer.',
        )}
      />
      <CardBody className="space-y-5">
        {formError && <Alert tone="danger">{formError}</Alert>}

        {/* Primary top-bar & footer channels */}
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <Input
            label={t('Primary WhatsApp number *')}
            placeholder="+977 974-7214634"
            value={whatsappDisplay}
            onChange={(e) => setWhatsappDisplay(e.target.value)}
            hint={t('Used in top strip, floating button, footer & demo CTA.')}
          />
          <Input
            label={t('Primary call number *')}
            placeholder="+977 970-6127862"
            value={phoneDisplay}
            onChange={(e) => setPhoneDisplay(e.target.value)}
            hint={t('Shown in the top navbar strip and footer.')}
          />
          <Input
            label={t('Support email *')}
            type="email"
            placeholder="support@limssoftwarenepal.com"
            value={supportEmail}
            onChange={(e) => setSupportEmail(e.target.value)}
          />
          <Input
            label={t('Office hours')}
            placeholder="Office: 9:00 AM – 6:00 PM NPT"
            value={officeHours}
            onChange={(e) => setOfficeHours(e.target.value)}
          />
          <Input
            label={t('Location label')}
            placeholder="Kathmandu, Nepal"
            value={locationLabel}
            onChange={(e) => setLocationLabel(e.target.value)}
          />
        </div>

        {/* "More" dropdown team contacts */}
        <div className="space-y-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <Phone className="h-4 w-4 text-primary" aria-hidden />
                {t('"More" dropdown team contacts')}
              </h3>
              <p className="text-xs text-muted">
                {t('Direct WhatsApp & call lines shown when visitors click "More" in the top bar.')}
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={teamContacts.length >= 12}
              onClick={addRow}
            >
              <Plus className="mr-1 h-3.5 w-3.5" aria-hidden />
              {t('Add contact')}
            </Button>
          </div>

          {teamContacts.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted">
              {t('No dropdown contacts configured yet.')}
            </p>
          ) : (
            <div className="space-y-2.5">
              {teamContacts.map((row, idx) => (
                <div
                  key={idx}
                  className="space-y-2.5 rounded-xl border border-border bg-surface-muted/25 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary/10 px-1.5 text-[11px] font-bold text-primary">
                        {idx + 1}
                      </span>
                      <span>{row.name.trim() || t('New contact')}</span>
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveRow(idx, -1)}
                        disabled={idx === 0}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-foreground disabled:opacity-30 cursor-pointer"
                        aria-label={t('Move up')}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveRow(idx, 1)}
                        disabled={idx === teamContacts.length - 1}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-foreground disabled:opacity-30 cursor-pointer"
                        aria-label={t('Move down')}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeRow(idx)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-danger/10 hover:text-danger cursor-pointer"
                        aria-label={t('Remove contact')}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    <Input
                      label={t('Name *')}
                      placeholder={t('e.g. Mr. Karan')}
                      value={row.name}
                      onChange={(e) => updateRow(idx, { name: e.target.value })}
                    />
                    <Input
                      label={t('Phone number *')}
                      placeholder="+977 970-6127862"
                      value={row.display}
                      onChange={(e) => updateRow(idx, { display: e.target.value })}
                    />
                    <Input
                      label={t('Badge')}
                      placeholder={t('Direct / Company')}
                      value={row.badgeLabel}
                      onChange={(e) => updateRow(idx, { badgeLabel: e.target.value })}
                    />
                    <Input
                      label={t('Leader photo first name')}
                      placeholder={t('e.g. Karan (optional)')}
                      value={row.leader}
                      onChange={(e) => updateRow(idx, { leader: e.target.value })}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
          <Button type="button" onClick={handleSave} loading={saving} disabled={!isDirty}>
            <Save className="mr-1.5 h-4 w-4" aria-hidden />
            {t('Save contact numbers')}
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
