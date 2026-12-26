import { useEffect, useState } from 'react';
import { Check, Copy, MessageCircle, Phone, Smartphone } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';
import { useBranding } from '@/hooks/useBranding';
import { dentalApi } from './api';
import type { DentalRecallChannel, DentalRecallType } from './types';

export interface RecallTarget {
  patientId?: number | null;
  patientName: string;
  patientPhone?: string | null;
  visitId?: number | null;
  labCaseId?: number | null;
  recallType: DentalRecallType;
  doctorName?: string | null;
  dateLabel?: string | null;
  itemDetail?: string | null;
}

function normalizeNepalPhone(raw?: string | null): string {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('977')) return digits;
  if (digits.startsWith('0') && digits.length === 11) return `977${digits.slice(1)}`;
  if (digits.length === 10) return `977${digits}`;
  return digits;
}

function buildTemplate(target: RecallTarget, lang: 'EN' | 'NE', clinicName: string): string {
  const name = target.patientName || 'Patient';
  const doc = target.doctorName || 'our Dental Team';
  const dt = target.dateLabel || 'your upcoming appointment';
  const item = target.itemDetail || 'dental prosthesis';

  if (lang === 'NE') {
    switch (target.recallType) {
      case 'LAB_READY':
        return `नमस्ते ${name} ज्यू, ${clinicName} बाट सूचित गरिन्छ कि तपाईंको ${item} डेन्टल ल्याबबाट तयार भएर आइसकेको छ। कृपया फिटिङको लागि ${doc} सँग समय मिलाउन सम्पर्क गर्नुहोस्। धन्यवाद!`;
      case 'SIX_MONTH_RECALL':
        return `नमस्ते ${name} ज्यू, तपाईंको ६ महिने नियमित दाँत परीक्षण तथा स्केलिङको समय भएको छ। ${clinicName} मा ${doc} सँग अपोइन्टमेन्ट बुक गर्न यो नम्बरमा रिप्लाई गर्नुहोस्। धन्यवाद!`;
      case 'ORTHO_ADJUSTMENT':
        return `नमस्ते ${name} ज्यू, ${clinicName} मा तपाईंको ब्रेसेस / एलाइनर फलो-अप (${dt}) नजिकिँदै छ। कृपया समयमै उपस्थित भइदिनुहोला। - ${doc}`;
      default:
        return `नमस्ते ${name} ज्यू, ${clinicName} मा ${doc} सँगको तपाईंको डेन्टल फलो-अप मिति ${dt} मा तोकिएको छ। कृपया समयमै उपस्थित भइदिनुहोला। धन्यवाद!`;
    }
  }

  switch (target.recallType) {
    case 'LAB_READY':
      return `Namaste ${name}, your ${item} has arrived from our dental laboratory and passed quality check at ${clinicName}. Please reply to schedule your seating appointment with ${doc}.`;
    case 'SIX_MONTH_RECALL':
      return `Namaste ${name}, it is time for your 6-month preventive dental checkup and ultrasonic scaling at ${clinicName}. Reply here to reserve a convenient slot with ${doc}.`;
    case 'ORTHO_ADJUSTMENT':
      return `Namaste ${name}, friendly reminder for your upcoming orthodontic / aligner adjustment on ${dt} with ${doc} at ${clinicName}. Please bring your trays/elastics.`;
    default:
      return `Namaste ${name}, friendly reminder for your dental follow-up scheduled on ${dt} with ${doc} at ${clinicName}. Reply to confirm or reschedule.`;
  }
}

export function DentalRecallModal({
  target,
  onClose,
  onSent,
}: {
  target: RecallTarget | null;
  onClose: () => void;
  onSent?: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const { branding } = useBranding();
  const clinicName = branding?.name || 'Dental & Oral Surgery Department';

  const [lang, setLang] = useState<'EN' | 'NE'>('EN');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!target) return;
    setPhone(target.patientPhone ?? '');
    setMessage(buildTemplate(target, lang, clinicName));
    setCopied(false);
  }, [target, lang, clinicName]);

  if (!target) return null;

  const logAndDispatch = async (channel: DentalRecallChannel) => {
    if (!message.trim()) {
      toast.error(t('Please enter a reminder message'));
      return;
    }
    const cleanWa = normalizeNepalPhone(phone);
    if (channel === 'WHATSAPP' && !cleanWa) {
      toast.error(t('Enter a valid 10-digit mobile number for WhatsApp'));
      return;
    }

    setSaving(true);
    try {
      await dentalApi.recalls.create({
        patientId: target.patientId ?? null,
        patientName: target.patientName,
        patientPhone: phone.trim() || null,
        visitId: target.visitId ?? null,
        labCaseId: target.labCaseId ?? null,
        recallType: target.recallType,
        channel,
        language: lang,
        messageBody: message.trim(),
      });

      if (channel === 'WHATSAPP') {
        const url = `https://wa.me/${cleanWa}?text=${encodeURIComponent(message.trim())}`;
        window.open(url, '_blank', 'noopener,noreferrer');
        toast.success(t('WhatsApp opened & reminder logged'));
      } else if (channel === 'SMS') {
        const smsNum = phone.replace(/\s+/g, '');
        window.open(`sms:${smsNum}?body=${encodeURIComponent(message.trim())}`, '_self');
        toast.success(t('SMS composer opened & reminder logged'));
      } else {
        toast.success(t('Phone call reminder logged'));
      }
      onSent?.();
      onClose();
    } catch {
      toast.error(t('Failed to log reminder'));
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      toast.success(t('Message copied'));
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error(t('Copy failed'));
    }
  };

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={t('WhatsApp & SMS Patient Reminder')}
      size="md"
    >
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-subtle p-3">
          <div>
            <p className="font-semibold text-foreground">{target.patientName}</p>
            <p className="text-[11px] text-muted-foreground">
              {target.recallType === 'LAB_READY'
                ? t('Prosthesis Ready at Clinic')
                : target.recallType === 'ORTHO_ADJUSTMENT'
                  ? t('Orthodontic Adjustment Recall')
                  : t('Follow-Up Recall Reminder')}
              {target.dateLabel ? ` · ${target.dateLabel}` : ''}
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
            {(['EN', 'NE'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                  lang === code ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {code === 'EN' ? 'English' : 'नेपाली'}
              </button>
            ))}
          </div>
        </div>

        <Input
          label={t('Patient Mobile Number (Nepal +977 auto-formatted)')}
          placeholder="98XXXXXXXX"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="font-semibold text-foreground">{t('Message Preview')}</label>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? t('Copied') : t('Copy text')}
            </button>
          </div>
          <textarea
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full rounded-lg border border-input bg-surface p-2.5 text-xs leading-relaxed text-foreground focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
          <Button type="button" variant="secondary" size="sm" onClick={() => logAndDispatch('PHONE')} disabled={saving}>
            <Phone className="h-3.5 w-3.5" />
            {t('Log Call')}
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => logAndDispatch('SMS')} disabled={saving}>
            <Smartphone className="h-3.5 w-3.5" />
            {t('Send SMS')}
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={() => logAndDispatch('WHATSAPP')} disabled={saving}>
            <MessageCircle className="h-3.5 w-3.5" />
            {t('Send via WhatsApp')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
