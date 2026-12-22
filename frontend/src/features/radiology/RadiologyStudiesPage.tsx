import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FaFilm,
  FaMagnifyingGlass,
  FaXRay,
  FaRotate,
  FaEye,
  FaFileWaveform,
  FaXmark,
} from 'react-icons/fa6';
import { useT } from '@/i18n';
import { ErrorState } from '@/components/ui/PageState';
import { ApiError } from '@/types/api';
import { radiologyApi } from './api';
import type { RadiologyStudy } from './types';
import { RadiologyHeader } from './RadiologyHeader';
import { RadiologyStudyViewer } from './RadiologyStudyViewer';

export function RadiologyStudiesPage() {
  const t = useT();
  const navigate = useNavigate();

  const [studies, setStudies] = useState<RadiologyStudy[]>([]);
  const [loading, setLoading] = useState(true);
  // A PACS outage used to log to the console and render "No imaging studies found." — the one
  // message that tells a technologist there is nothing to report on.
  const [error, setError] = useState<string | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [modality, setModality] = useState('ALL');
  const [selectedViewerStudy, setSelectedViewerStudy] = useState<RadiologyStudy | null>(null);

  const loadStudies = async () => {
    setLoading(true);
    setError(undefined);
    try {
      const res = await radiologyApi.studies.list({
        modalityCode: modality === 'ALL' ? undefined : modality,
        search: search.trim() ? search.trim() : undefined,
        size: 50,
      });
      setStudies(res.content || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('Could not load imaging studies.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudies();
  }, [modality, search]);

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col">
      <RadiologyHeader />

      <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto space-y-6">
        {/* Top Filter and Search Bar */}
        <div className="bg-white rounded-2xl p-4 border border-neutral-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="relative flex-1 min-w-[280px] max-w-md">
            <FaMagnifyingGlass className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
            <input
              type="text"
              placeholder={t('Search Accession #, Patient, Technologist...')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs bg-neutral-50 border border-neutral-200 rounded-xl focus:bg-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={modality}
              onChange={(e) => setModality(e.target.value)}
              className="px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-700 focus:outline-none focus:border-cyan-500"
            >
              <option value="ALL">{t('All Modalities')}</option>
              <option value="XRAY">{t('Digital X-Ray (DR)')}</option>
              <option value="USG">{t('Ultrasound & Doppler')}</option>
              <option value="CT">{t('Computed Tomography (CT)')}</option>
              <option value="MRI">{t('Magnetic Resonance (MRI)')}</option>
              <option value="MAMMOGRAPHY">{t('Mammography')}</option>
            </select>

            <button
              type="button"
              onClick={loadStudies}
              className="p-2 text-neutral-600 hover:text-neutral-900 bg-neutral-100 hover:bg-neutral-200 rounded-xl transition-colors"
              title={t('Refresh')}
            >
              <FaRotate />
            </button>
          </div>
        </div>

        {/* Studies Grid Cards */}
        {loading ? (
          <div className="p-16 text-center text-neutral-500 text-xs bg-white rounded-2xl border border-neutral-200">
            <FaRotate className="animate-spin text-lg mx-auto mb-2 text-cyan-600" />
            {t('Loading PACS studies & DICOM series...')}
          </div>
        ) : error ? (
          <div className="bg-white rounded-2xl border border-neutral-200">
            <ErrorState message={error} onRetry={() => void loadStudies()} />
          </div>
        ) : studies.length === 0 ? (
          <div className="p-16 text-center text-neutral-500 text-xs bg-white rounded-2xl border border-neutral-200">
            <FaFilm className="text-3xl text-neutral-300 mx-auto mb-2" />
            {t('No imaging studies found.')}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {studies.map((st) => {
              const primaryImg = st.images && st.images.length > 0 ? st.images[0] : null;
              return (
                <div
                  key={st.id}
                  className="bg-white rounded-2xl border border-neutral-200 shadow-xs overflow-hidden flex flex-col hover:border-cyan-400 hover:shadow-md transition-all group"
                >
                  {/* Thumbnail Banner */}
                  <div className="relative h-48 bg-neutral-950 overflow-hidden flex items-center justify-center">
                    {primaryImg ? (
                      <img
                        src={primaryImg.thumbnailUrl || primaryImg.imageUrl}
                        alt={st.bodyPart}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 opacity-90 group-hover:opacity-100"
                      />
                    ) : (
                      <div className="text-neutral-600 flex flex-col items-center">
                        <FaXRay className="text-3xl mb-1" />
                        <span className="text-[10px]">{t('No Thumbnail')}</span>
                      </div>
                    )}

                    {/* Modality Tag */}
                    <span className="absolute top-3 left-3 px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-black/80 text-cyan-400 border border-cyan-500/40 backdrop-blur-xs">
                      {st.modalityCode}
                    </span>

                    {/* Slices count */}
                    <span className="absolute bottom-3 right-3 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-black/80 text-white border border-neutral-700 backdrop-blur-xs">
                      {t('{n} Slice(s)', { n: st.slicesCount || 1 })}
                    </span>
                  </div>

                  {/* Body Content */}
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3 text-xs">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] font-bold text-cyan-700">
                          {st.accessionNumber}
                        </span>
                        <span className="text-[11px] text-neutral-400">
                          {new Date(st.studyDate).toLocaleDateString()}
                        </span>
                      </div>

                      <h3 className="font-bold text-neutral-900 text-sm mt-1">
                        {st.patientName || t('Patient Study')}
                      </h3>
                      <div className="text-neutral-500 text-[11px]">
                        {st.patientMrn ? `MRN: ${st.patientMrn} • ` : ''}
                        {st.bodyPart} ({st.techniqueProtocol || t('Protocol not recorded')})
                      </div>
                    </div>

                    <div className="pt-3 border-t border-neutral-100 flex items-center justify-between text-[11px]">
                      <span className="text-neutral-500">
                        {t('Tech')}: <strong className="text-neutral-700">{st.technologistName || t('Radiographer')}</strong>
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedViewerStudy(st)}
                          className="px-2.5 py-1.5 bg-neutral-900 hover:bg-black text-white rounded-lg font-semibold flex items-center gap-1 shadow-xs transition-colors"
                        >
                          <FaEye className="text-[10px]" />
                          {t('PACS View')}
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/app/radiology/reporting?orderId=${st.orderId}`)}
                          className="px-2.5 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg font-semibold flex items-center gap-1 shadow-xs transition-colors"
                        >
                          <FaFileWaveform className="text-[10px]" />
                          {t('Report')}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Viewer Modal */}
      {selectedViewerStudy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-hidden">
          <div className="relative w-full max-w-5xl h-[88vh] flex flex-col bg-neutral-950 rounded-2xl overflow-hidden shadow-2xl border border-neutral-800">
            <button
              type="button"
              onClick={() => setSelectedViewerStudy(null)}
              className="absolute top-3 right-3 z-30 p-2 text-neutral-400 hover:text-white bg-neutral-800 hover:bg-neutral-700 rounded-xl transition-colors"
            >
              <FaXmark className="text-sm" />
            </button>
            <RadiologyStudyViewer study={selectedViewerStudy} className="w-full h-full" />
          </div>
        </div>
      )}
    </div>
  );
}
