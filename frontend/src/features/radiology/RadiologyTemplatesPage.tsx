import { useState, useEffect } from 'react';
import {
  FaSliders,
  FaCirclePlus,
  FaRotate,
} from 'react-icons/fa6';
import { useT } from '@/i18n';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Button } from '@/components/ui/Button';
import { ApiError } from '@/types/api';
import { radiologyApi } from './api';
import type { RadiologyTemplate, CreateTemplateRequest } from './types';
import { RadiologyHeader } from './RadiologyHeader';

export function RadiologyTemplatesPage() {
  const t = useT();
  const [templates, setTemplates] = useState<RadiologyTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedModality, setSelectedModality] = useState('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newTemplate, setNewTemplate] = useState<CreateTemplateRequest>({
    templateName: '',
    modalityCode: 'XRAY',
    bodyPart: 'CHEST',
    clinicalHistoryTemplate: '',
    techniqueTemplate: '',
    findingsTemplate: '',
    impressionTemplate: '',
    recommendationsTemplate: '',
  });

  const loadTemplates = async () => {
    setLoading(true);
    try {
      const res = await radiologyApi.templates.list(
        selectedModality === 'ALL' ? undefined : selectedModality
      );
      setTemplates(res || []);
    } catch (err) {
      console.error('Failed to load templates:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTemplates();
  }, [selectedModality]);

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTemplate.templateName || !newTemplate.findingsTemplate || !newTemplate.impressionTemplate) {
      alert(t('Please fill Template Name, Findings, and Impression.'));
      return;
    }

    try {
      await radiologyApi.templates.create(newTemplate);
      setIsModalOpen(false);
      setNewTemplate({
        templateName: '',
        modalityCode: 'XRAY',
        bodyPart: 'CHEST',
        clinicalHistoryTemplate: '',
        techniqueTemplate: '',
        findingsTemplate: '',
        impressionTemplate: '',
        recommendationsTemplate: '',
      });
      loadTemplates();
    } catch (err) {
      console.error('Error creating template:', err);
      alert(err instanceof ApiError ? err.message : t('Failed to save template.'));
    }
  };

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col">
      <RadiologyHeader />

      <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto space-y-6">
        <div className="bg-white rounded-2xl p-4 border border-neutral-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-neutral-600">{t('Filter Modality')}:</span>
            <select
              value={selectedModality}
              onChange={(e) => setSelectedModality(e.target.value)}
              className="px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-700 focus:outline-none focus:border-cyan-500"
            >
              <option value="ALL">{t('All Modalities')}</option>
              <option value="XRAY">{t('Digital X-Ray (DR)')}</option>
              <option value="USG">{t('Ultrasound (USG)')}</option>
              <option value="CT">{t('CT Scan')}</option>
              <option value="MRI">MRI</option>
              <option value="MAMMOGRAPHY">{t('Mammography')}</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-2 transition-colors"
          >
            <FaCirclePlus />
            {t('New Reporting Template')}
          </button>
        </div>

        {/* Templates List */}
        {loading ? (
          <div className="p-16 text-center text-neutral-500 text-xs bg-white rounded-2xl border border-neutral-200">
            <FaRotate className="animate-spin text-lg mx-auto mb-2 text-cyan-600" />
            {t('Loading clinical templates...')}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="bg-white rounded-2xl border border-neutral-200 p-5 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-100 text-cyan-800 uppercase">
                      {tpl.modalityCode} • {tpl.bodyPart}
                    </span>
                    <h3 className="font-bold text-neutral-900 text-sm mt-1">{tpl.templateName}</h3>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div>
                    <span className="font-semibold text-neutral-500 block">{t('Findings Template')}:</span>
                    <p className="text-neutral-700 bg-neutral-50 p-2.5 rounded-xl border border-neutral-100 font-mono text-[11px] whitespace-pre-line line-clamp-4">
                      {tpl.findingsTemplate}
                    </p>
                  </div>
                  <div>
                    <span className="font-semibold text-neutral-500 block">{t('Impression Template')}:</span>
                    <p className="text-neutral-900 font-bold bg-neutral-100 p-2 rounded-xl text-[11px]">
                      {tpl.impressionTemplate}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Modal */}
      <Modal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={t('Create New Diagnostic Template')}
        description={t('Create a structured reporting macro for rapid radiologist interpretation.')}
        icon={<FaSliders className="h-4 w-4" />}
        size="lg"
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setIsModalOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button type="submit" form="rad-template-form">
              {t('Save Template')}
            </Button>
          </>
        }
      >
        <form id="rad-template-form" onSubmit={handleCreateTemplate} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Input
                label={`${t('Template Name')} *`}
                required
                value={newTemplate.templateName}
                onChange={(e) => setNewTemplate({ ...newTemplate, templateName: e.target.value })}
                placeholder={t('e.g. Normal NCCT Brain / Head')}
              />
            </div>
            <Select
              label={t('Modality')}
              value={newTemplate.modalityCode}
              onChange={(e) => setNewTemplate({ ...newTemplate, modalityCode: e.target.value })}
              options={[
                { value: 'XRAY', label: t('X-Ray (DR)') },
                { value: 'USG', label: t('Ultrasound (USG)') },
                { value: 'CT', label: t('CT Scan') },
                { value: 'MRI', label: 'MRI' },
                { value: 'MAMMOGRAPHY', label: t('Mammography') },
              ]}
            />
            <Input
              label={t('Body Part')}
              required
              value={newTemplate.bodyPart}
              onChange={(e) => setNewTemplate({ ...newTemplate, bodyPart: e.target.value })}
              placeholder={t('e.g. BRAIN_HEAD')}
            />
          </div>

          <Input
            label={t('Technique / Protocol')}
            value={newTemplate.techniqueTemplate || ''}
            onChange={(e) => setNewTemplate({ ...newTemplate, techniqueTemplate: e.target.value })}
            placeholder={t('e.g. Non-contrast axial CT brain from skull base to vertex.')}
          />

          <Textarea
            label={`${t('Findings Template')} *`}
            rows={5}
            required
            value={newTemplate.findingsTemplate}
            onChange={(e) => setNewTemplate({ ...newTemplate, findingsTemplate: e.target.value })}
            placeholder={t('Normal anatomical findings...')}
            className="font-mono text-xs"
          />

          <Textarea
            label={`${t('Impression Template')} *`}
            rows={2}
            required
            value={newTemplate.impressionTemplate}
            onChange={(e) => setNewTemplate({ ...newTemplate, impressionTemplate: e.target.value })}
            placeholder={t('Normal study conclusion...')}
            className="font-medium"
          />
        </form>
      </Modal>
    </div>
  );
}
