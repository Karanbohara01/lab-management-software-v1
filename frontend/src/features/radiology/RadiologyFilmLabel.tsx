import { useEffect, useState } from 'react';
import { FaXRay, FaPrint, FaXmark } from 'react-icons/fa6';
import { settingsApi, type LaboratoryProfile } from '@/features/settings/api';
import { PrintPortal } from '@/components/ui/PrintPortal';
import type { RadiologyOrder, RadiologyOrderItem } from './types';

interface RadiologyFilmLabelProps {
  order: RadiologyOrder;
  item?: RadiologyOrderItem;
  accessionNumber?: string;
  onClose: () => void;
}

export function RadiologyFilmLabelModal({ order, item, accessionNumber, onClose }: RadiologyFilmLabelProps) {
  const [profile, setProfile] = useState<LaboratoryProfile | null>(null);

  useEffect(() => {
    settingsApi
      .getLaboratory()
      .then(setProfile)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handlePrint = () => {
    window.print();
  };

  const hospitalName = (profile?.name || 'HOSPITAL IMAGING CENTER').toUpperCase();
  const accNo = accessionNumber || `ACC-${order.orderNumber.replace('RAD-', '')}`;
  const procedure = item ? item.procedureName : (order.items[0]?.procedureName || 'Radiology Scan');
  const modality = item ? item.modalityCode : (order.items[0]?.modalityCode || 'XRAY');

  const labelCard = (
    <div className="w-full max-w-[340px] border-2 border-dashed border-neutral-400 p-4 rounded-xl bg-white shadow-sm font-mono text-neutral-900">
      <div className="border-b-2 border-neutral-900 pb-2 mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-black uppercase tracking-wider truncate">{hospitalName}</div>
          <div className="text-[10px] text-neutral-600">DEPARTMENT OF RADIODIAGNOSIS</div>
        </div>
        <div className="px-1.5 py-0.5 rounded bg-black text-white text-[10px] font-bold shrink-0">
          {modality}
        </div>
      </div>

      <div className="space-y-1 text-xs">
        <div className="flex justify-between gap-2">
          <span className="font-semibold text-neutral-600 shrink-0">Patient:</span>
          <span className="font-bold text-neutral-900 truncate">{order.patientName}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="font-semibold text-neutral-600 shrink-0">MRN / ID:</span>
          <span className="font-bold">{order.patientMrn || 'N/A'}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="font-semibold text-neutral-600 shrink-0">Age / Gender:</span>
          <span>{order.patientAgeGender || 'Adult'}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="font-semibold text-neutral-600 shrink-0">Accession #:</span>
          <span className="font-bold text-cyan-900">{accNo}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="font-semibold text-neutral-600 shrink-0">Procedure:</span>
          <span className="font-bold text-[11px] text-right truncate">{procedure}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="font-semibold text-neutral-600 shrink-0">Date:</span>
          <span>{new Date().toLocaleDateString()}</span>
        </div>
        {order.referringDoctorName && (
          <div className="flex justify-between gap-2">
            <span className="font-semibold text-neutral-600 shrink-0">Ref By:</span>
            <span className="truncate text-right">{order.referringDoctorName}</span>
          </div>
        )}
      </div>

      {/* Barcode Mock Visual */}
      <div className="mt-3 pt-2 border-t border-neutral-300 flex flex-col items-center">
        <div className="h-9 w-full flex items-center justify-center gap-[2px]">
          {Array.from({ length: 48 }).map((_, idx) => (
            <div
              key={idx}
              className="h-full bg-black"
              style={{
                width: idx % 3 === 0 ? '3px' : idx % 5 === 0 ? '1px' : '2px',
                opacity: idx % 7 === 0 ? 0.3 : 1,
              }}
            />
          ))}
        </div>
        <div className="text-[10px] tracking-widest font-mono mt-1 font-bold">{accNo}</div>
      </div>
    </div>
  );

  return (
    <>
      <div
        data-print-hide
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4"
        onClick={onClose}
      >
        <div
          className="bg-surface text-foreground rounded-2xl shadow-2xl max-w-md w-full max-h-[92vh] flex flex-col border border-border overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="shrink-0 p-4 border-b border-border flex items-center justify-between bg-surface">
            <div className="flex items-center gap-2 min-w-0">
              <FaXRay className="text-cyan-600 shrink-0" />
              <h3 className="font-bold text-foreground text-sm truncate">Thermal Film Jacket / Envelope Label</h3>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-muted hover:text-foreground hover:bg-surface-muted transition-colors cursor-pointer shrink-0"
            >
              <FaXmark />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex flex-col items-center">
            {labelCard}

            <p className="text-xs text-muted-foreground mt-4 text-center">
              Standard size: 100mm x 50mm (or 4x2 inch) thermal barcode printer stock.
            </p>
          </div>

          <div className="shrink-0 p-4 bg-surface-muted/40 border-t border-border flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-foreground bg-surface border border-border rounded-xl hover:bg-surface-muted transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-700 rounded-xl shadow-sm flex items-center gap-2 transition-colors cursor-pointer"
            >
              <FaPrint />
              Print Thermal Label
            </button>
          </div>
        </div>
      </div>

      <PrintPortal>
        <div id="radiology-film-label-print" className="p-4 flex justify-center">
          {labelCard}
        </div>
      </PrintPortal>
    </>
  );
}
