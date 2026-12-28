import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Volume2, VolumeX, CheckCircle2, XCircle, ShieldAlert, Sun, Moon, Sunrise } from 'lucide-react';
import {
  getHowToSteps,
  getSlotBadgeText,
  getWarningBannerText,
  scheduleToInstructions,
  type DoseAmount,
  type MealTiming,
  type VisualDosageSchedule,
  type VisualForm,
} from './thermalPictograms';

/**
 * Public, mobile-friendly Patient Medication Audio + Visual Guide.
 * Opened directly when a patient scans the QR code on their pharmacy label sticker.
 */
export function MedicationGuidePage() {
  const [params] = useSearchParams();
  const [speaking, setSpeaking] = useState<'ne' | 'en' | null>(null);

  const drugName = params.get('d') || 'Prescribed Medicine';
  const genericName = params.get('g') || '';
  const patientName = params.get('p') || '';
  const clinicName = params.get('h') || 'Hospital Pharmacy';
  const batchNumber = params.get('b') || '';
  const expiryDate = params.get('x') || '';
  const advisoryNote = params.get('w') || '';

  const schedule: VisualDosageSchedule = {
    morning: (params.get('m') as DoseAmount) || '1',
    noon: (params.get('n') as DoseAmount) || '0',
    night: (params.get('e') as DoseAmount) || '1',
    form: (params.get('f') as VisualForm) || 'tablet',
    meal: (params.get('t') as MealTiming) || 'after',
  };

  const instructions = scheduleToInstructions(schedule);
  const [step1, step2] = getHowToSteps(schedule);
  const warningText = getWarningBannerText(schedule, advisoryNote);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speak = (lang: 'ne' | 'en') => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    if (speaking === lang) {
      setSpeaking(null);
      return;
    }

    const text =
      lang === 'ne'
        ? `${drugName}। ${instructions.np}। ${step1} ${step2}`
        : `${drugName}. ${instructions.en}. ${warningText}.`;

    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'ne' ? 'ne-NP' : 'en-US';
    utter.rate = 0.92;
    utter.onend = () => setSpeaking(null);
    utter.onerror = () => setSpeaking(null);
    setSpeaking(lang);
    window.speechSynthesis.speak(utter);
  };

  const slots = [
    { key: 'morning', labelNp: 'बिहान', labelEn: 'Morning', amt: schedule.morning, icon: Sunrise },
    { key: 'noon', labelNp: 'दिउँसो', labelEn: 'Afternoon', amt: schedule.noon, icon: Sun },
    { key: 'night', labelNp: 'बेलुका', labelEn: 'Evening', amt: schedule.night, icon: Moon },
  ] as const;

  return (
    <div className="min-h-screen bg-slate-100 px-3 py-5 text-slate-900 sm:py-8">
      <div className="mx-auto max-w-md overflow-hidden rounded-2xl border-2 border-[#0b4a82] bg-white shadow-xl">
        {/* Clinical Navy Header */}
        <div className="bg-gradient-to-r from-[#0b4a82] to-[#0369a1] px-4 py-3.5 text-white">
          <div className="text-sm font-black uppercase tracking-tight">{clinicName}</div>
          {patientName && (
            <div className="mt-0.5 text-xs text-sky-100">
              Patient: <strong className="text-white">{patientName}</strong>
            </div>
          )}
        </div>

        {/* Drug Title + Warning Pill */}
        <div className="border-b border-sky-200 bg-sky-50 px-4 py-3">
          <h1 className="text-xl font-black tracking-tight text-[#0c4a6e]">{drugName}</h1>
          {genericName && <p className="text-xs italic text-sky-800">{genericName}</p>}
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white">
            <ShieldAlert className="h-3.5 w-3.5" />
            {warningText}
          </div>
        </div>

        <div className="space-y-4 p-4">
          {/* Audio Guide Controls */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => speak('ne')}
              className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold text-white shadow-sm transition ${
                speaking === 'ne' ? 'bg-emerald-600' : 'bg-[#0b4a82] hover:bg-[#093b69]'
              }`}
            >
              {speaking === 'ne' ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              {speaking === 'ne' ? 'रोक्नुहोस्' : 'नेपालीमा सुन्नुहोस्'}
            </button>
            <button
              type="button"
              onClick={() => speak('en')}
              className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                speaking === 'en'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              {speaking === 'en' ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              {speaking === 'en' ? 'Stop' : 'Listen (English)'}
            </button>
          </div>

          {/* Visual 3-Slot Schedule */}
          <div>
            <div className="mb-2 rounded-full bg-[#0b4a82] px-3 py-1 text-center text-xs font-bold text-white">
              {schedule.form === 'topical' ? 'कहिले लगाउने? (When to apply?)' : 'कहिले खाने? (When to take?)'}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {slots.map((s) => {
                const Icon = s.icon;
                const badge = getSlotBadgeText(s.amt, schedule.form);
                return (
                  <div
                    key={s.key}
                    className={`flex flex-col items-center rounded-xl border p-2.5 text-center ${
                      badge.active ? 'border-emerald-300 bg-emerald-50/40' : 'border-slate-200 bg-slate-50/70'
                    }`}
                  >
                    <Icon className={`h-6 w-6 ${s.key === 'night' ? 'text-indigo-900' : 'text-amber-500'}`} />
                    <div className="mt-1 text-sm font-black text-slate-900">{s.labelNp}</div>
                    <div className="text-[11px] text-slate-500">{s.labelEn}</div>
                    <div
                      className={`mt-2 inline-flex w-full items-center justify-center gap-1 rounded-full px-2 py-1 text-xs font-black text-white ${
                        badge.active ? 'bg-emerald-600' : 'bg-red-600'
                      }`}
                    >
                      {badge.active ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                      {badge.text}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2-Step How to Use */}
          <div>
            <div className="mb-2 rounded-full bg-[#0b4a82] px-3 py-1 text-center text-xs font-bold text-white">
              {schedule.form === 'topical' ? 'कसरी लगाउने? (How to apply?)' : 'कसरी प्रयोग गर्ने? (How to use?)'}
            </div>
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-semibold text-slate-800">
              <div className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0b4a82] text-xs font-black text-white">
                  1
                </span>
                <span>{step1}</span>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0b4a82] text-xs font-black text-white">
                  2
                </span>
                <span>{step2}</span>
              </div>
            </div>
          </div>

          {/* Footer Batch / Exp */}
          {(batchNumber || expiryDate || advisoryNote) && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
              <div className="flex flex-wrap justify-between gap-2 font-mono font-bold">
                {batchNumber && <span>Batch: {batchNumber}</span>}
                {expiryDate && <span>Exp: {expiryDate}</span>}
              </div>
              {advisoryNote && <p className="mt-1 font-semibold">{advisoryNote}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default MedicationGuidePage;
