import { FaHeartPulse } from 'react-icons/fa6';

export interface WristbandData {
  patientName: string;
  patientCode: string;
  ipdNumber: string;
  gender: string;
  age?: number | string;
  bloodGroup?: string;
  wardName: string;
  bedNumber: string;
  doctorName?: string;
  admittedAt: string;
  emergencyContact?: string;
}

interface IpdWristbandPrintProps {
  data: WristbandData | null;
  onClose: () => void;
}

export function IpdWristbandPrint({ data, onClose }: IpdWristbandPrintProps) {
  if (!data) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-neutral-200">
        <div className="flex items-center justify-between pb-4 border-b border-neutral-100">
          <div>
            <h3 className="text-base font-bold text-neutral-900">Patient Identification Wristband</h3>
            <p className="text-xs text-neutral-500">Thermal Bedhead & Wristband Print Preview</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
            >
              Print Wristband
            </button>
            <button
              onClick={onClose}
              className="px-3 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-medium rounded-lg cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>

        {/* Screen preview container */}
        <div className="py-6 flex justify-center bg-neutral-100 rounded-xl my-4 overflow-x-auto">
          {/* Thermal Band Body */}
          <div
            id="ipd-wristband-print"
            className="w-[380px] bg-white border-2 border-neutral-800 p-4 rounded-xl shadow-md text-neutral-900 flex flex-col justify-between"
            style={{ minHeight: '160px' }}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b-2 border-neutral-800 pb-1.5 mb-2">
              <div className="flex items-center gap-1.5">
                <FaHeartPulse className="text-teal-600 text-base" />
                <span className="text-[11px] font-black tracking-wider uppercase">LIMS INPATIENT WRISTBAND</span>
              </div>
              <span className="text-[10px] font-bold px-1.5 py-0.5 bg-neutral-900 text-white rounded">
                {data.ipdNumber}
              </span>
            </div>

            {/* Patient Main Info */}
            <div className="space-y-1">
              <div className="flex items-baseline justify-between">
                <h2 className="text-base font-extrabold uppercase tracking-tight text-neutral-950">
                  {data.patientName}
                </h2>
                <span className="text-xs font-bold px-1.5 py-0.5 bg-red-100 text-red-800 rounded border border-red-300">
                  {data.bloodGroup || 'O+'}
                </span>
              </div>

              <div className="flex items-center gap-3 text-[11px] font-semibold text-neutral-700">
                <span>MRN: <strong className="text-neutral-950">{data.patientCode || 'N/A'}</strong></span>
                <span>•</span>
                <span>Age/Sex: <strong className="text-neutral-950">{data.age ?? 'N/A'}Y / {data.gender}</strong></span>
              </div>
            </div>

            {/* Ward & Bed Allocation Callout */}
            <div className="my-2 p-2 bg-neutral-100 rounded-lg border border-neutral-300 flex items-center justify-between">
              <div>
                <span className="text-[9px] uppercase tracking-wider text-neutral-500 font-bold block">Assigned Ward</span>
                <span className="text-xs font-black text-neutral-900 uppercase">{data.wardName}</span>
              </div>
              <div className="text-right">
                <span className="text-[9px] uppercase tracking-wider text-neutral-500 font-bold block">Bed Number</span>
                <span className="text-xs font-black text-teal-800 uppercase px-2 py-0.5 bg-teal-100 rounded border border-teal-300">
                  {data.bedNumber}
                </span>
              </div>
            </div>

            {/* Bottom Meta & Barcode Line */}
            <div className="flex items-center justify-between pt-1 border-t border-neutral-200 text-[9px] text-neutral-600">
              <div>
                <span>Admitted: {new Date(data.admittedAt).toLocaleDateString()}</span>
                {data.doctorName && <span className="ml-2 font-medium">Dr: {data.doctorName}</span>}
              </div>
              <div className="font-mono text-[10px] tracking-widest font-bold">
                ||||| | |||| ||| |||||
              </div>
            </div>
          </div>
        </div>

        <p className="text-center text-xs text-neutral-500">
          Standard thermal adhesive label (3.5" × 1.5") or clip-on patient wristband.
        </p>
      </div>
    </div>
  );
}
