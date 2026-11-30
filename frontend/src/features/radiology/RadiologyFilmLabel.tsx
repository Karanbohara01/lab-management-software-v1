import { useRef } from 'react';
import { FaXRay, FaPrint, FaXmark } from 'react-icons/fa6';
import type { RadiologyOrder, RadiologyOrderItem } from './types';

interface RadiologyFilmLabelProps {
  order: RadiologyOrder;
  item?: RadiologyOrderItem;
  accessionNumber?: string;
  onClose: () => void;
}

export function RadiologyFilmLabelModal({ order, item, accessionNumber, onClose }: RadiologyFilmLabelProps) {
  const printRef = useRef<HTMLDivElement>(null);

  const handlePrint = () => {
    window.print();
  };

  const accNo = accessionNumber || `ACC-${order.orderNumber.replace('RAD-', '')}`;
  const procedure = item ? item.procedureName : (order.items[0]?.procedureName || 'Radiology Scan');
  const modality = item ? item.modalityCode : (order.items[0]?.modalityCode || 'XRAY');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-neutral-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="p-4 border-b border-neutral-200 flex items-center justify-between bg-neutral-50/80">
          <div className="flex items-center gap-2">
            <FaXRay className="text-cyan-600" />
            <h3 className="font-bold text-neutral-800 text-sm">Thermal Film Jacket / Envelope Label</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200/50 transition-colors"
          >
            <FaXmark />
          </button>
        </div>

        <div className="p-6 flex flex-col items-center">
          {/* Label Preview Card */}
          <div
            id="radiology-film-label-print"
            ref={printRef}
            className="w-full max-w-[340px] border-2 border-dashed border-neutral-400 p-4 rounded-xl bg-white shadow-sm font-mono text-neutral-900"
          >
            <div className="border-b-2 border-neutral-900 pb-2 mb-2 flex items-center justify-between">
              <div>
                <div className="text-xs font-black uppercase tracking-wider">HOSPITAL IMAGING CENTER</div>
                <div className="text-[10px] text-neutral-600">DEPARTMENT OF RADIODIAGNOSIS</div>
              </div>
              <div className="px-1.5 py-0.5 rounded bg-black text-white text-[10px] font-bold">
                {modality}
              </div>
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="font-semibold text-neutral-600">Patient:</span>
                <span className="font-bold text-neutral-900 truncate max-w-[200px]">{order.patientName}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-neutral-600">MRN / ID:</span>
                <span className="font-bold">{order.patientMrn || 'N/A'}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-neutral-600">Age / Gender:</span>
                <span>{order.patientAgeGender || 'Adult'}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-neutral-600">Accession #:</span>
                <span className="font-bold text-cyan-900">{accNo}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-neutral-600">Procedure:</span>
                <span className="font-bold text-[11px] text-right truncate max-w-[190px]">{procedure}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-neutral-600">Date:</span>
                <span>{new Date().toLocaleDateString()}</span>
              </div>
              {order.referringDoctorName && (
                <div className="flex justify-between">
                  <span className="font-semibold text-neutral-600">Ref By:</span>
                  <span className="truncate max-w-[180px]">{order.referringDoctorName}</span>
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

          <p className="text-xs text-neutral-500 mt-4 text-center">
            Standard size: 100mm x 50mm (or 4x2 inch) thermal barcode printer stock.
          </p>
        </div>

        <div className="p-4 bg-neutral-50 border-t border-neutral-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-neutral-700 bg-white border border-neutral-300 rounded-xl hover:bg-neutral-100 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="px-4 py-2 text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-700 rounded-xl shadow-sm flex items-center gap-2 transition-colors"
          >
            <FaPrint />
            Print Thermal Label
          </button>
        </div>
      </div>
    </div>
  );
}
