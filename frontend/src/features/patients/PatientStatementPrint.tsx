import { PrintPortal } from '@/components/ui/PrintPortal';
import { formatMoney } from '@/lib/money';
import type { InvoiceListItem } from '@/features/billing/types';
import type { IpdAdmission } from '@/features/ipd/types';
import type { RadiologyOrder } from '@/features/radiology/types';
import type { SaleReceipt } from '@/features/pharmacy/types';
import { formatDate } from './format';
import type { PatientDetail } from './types';

export interface StatementProfile {
  name: string;
  addressLine?: string | null;
  city?: string | null;
  phone?: string | null;
  email?: string | null;
  panNumber?: string | null;
  logoDataUri?: string | null;
}

interface PatientStatementPrintProps {
  patient?: PatientDetail | null;
  labProfile?: StatementProfile | null;
  labInvoices: InvoiceListItem[];
  ipdAdmissions: IpdAdmission[];
  radOrders: RadiologyOrder[];
  pharmSales: SaleReceipt[];
  showIpd?: boolean;
  showRadiology?: boolean;
  showPharmacy?: boolean;
}

const TH = 'border border-gray-400 bg-gray-100 px-2 py-1 text-left font-semibold text-gray-900';
const THR = `${TH} text-right`;
const TD = 'border border-gray-300 px-2 py-1 align-top text-gray-900';
const TDR = `${TD} text-right tabular-nums`;

function ipdNetBillable(a: IpdAdmission): number {
  return Math.max(0, (a.runningChargesTotal || 0) - (a.discountAmount || 0));
}

function ipdPaid(a: IpdAdmission): number {
  return a.totalDepositsPaid ?? a.initialDepositAmount ?? 0;
}

export function PatientStatementPrint({
  patient,
  labProfile,
  labInvoices,
  ipdAdmissions,
  radOrders,
  pharmSales,
  showIpd = true,
  showRadiology = true,
  showPharmacy = true,
}: PatientStatementPrintProps) {
  const hasExtraDepts = showIpd || showRadiology || showPharmacy;
  const clinicName = labProfile?.name || (hasExtraDepts ? 'Hospital & Clinical Diagnostic Center' : 'Pathology & Diagnostic Laboratory');
  const addressParts = [labProfile?.addressLine, labProfile?.city].filter(Boolean).join(', ');
  const contactParts = [
    labProfile?.phone ? `Tel: ${labProfile.phone}` : null,
    labProfile?.email ?? null,
    labProfile?.panNumber ? `PAN: ${labProfile.panNumber}` : null,
  ]
    .filter(Boolean)
    .join('  ·  ');

  const activeLabInvoices = labInvoices.filter((i) => i.status !== 'CANCELLED');
  const labBilled = activeLabInvoices.reduce((s, i) => s + (i.totalAmount || 0), 0);
  const labDue = activeLabInvoices.reduce((s, i) => s + (i.balance > 0 ? i.balance : 0), 0);
  const labPaid = activeLabInvoices.reduce((s, i) => s + Math.max(0, (i.totalAmount || 0) - (i.balance || 0)), 0);

  const ipdBilled = ipdAdmissions.reduce((s, a) => s + ipdNetBillable(a), 0);
  const ipdPaidTotal = ipdAdmissions.reduce((s, a) => s + ipdPaid(a), 0);
  const ipdDue = ipdAdmissions.reduce((s, a) => s + Math.max(0, ipdNetBillable(a) - ipdPaid(a)), 0);

  const directRadOrders = radOrders.filter((o) => o.status !== 'CANCELLED' && o.paymentStatus !== 'BILLED_TO_IPD');
  const ipdRadCount = radOrders.filter((o) => o.paymentStatus === 'BILLED_TO_IPD').length;
  const radBilled = directRadOrders.reduce((s, o) => s + (o.totalAmount || 0), 0);
  const radPaid = directRadOrders.reduce((s, o) => s + Math.min(o.totalAmount || 0, o.paidAmount || 0), 0);
  const radDue = directRadOrders.reduce((s, o) => s + Math.max(0, (o.totalAmount || 0) - (o.paidAmount || 0)), 0);

  const directPharmSales = pharmSales.filter((s) => s.status !== 'BILLED_TO_IPD');
  const ipdPharmCount = pharmSales.filter((s) => s.status === 'BILLED_TO_IPD').length;
  const pharmBilled = directPharmSales.reduce((s, sale) => s + (sale.netTotal || 0), 0);
  const pharmPaid = directPharmSales.reduce((s, sale) => s + Math.min(sale.netTotal || 0, sale.paidAmount || 0), 0);
  const pharmDue = directPharmSales.reduce((s, sale) => s + Math.max(0, (sale.netTotal || 0) - (sale.paidAmount || 0)), 0);

  const grandBilled = labBilled + ipdBilled + radBilled + pharmBilled;
  const grandPaid = labPaid + ipdPaidTotal + radPaid + pharmPaid;
  const grandDue = labDue + ipdDue + radDue + pharmDue;

  const fallbackName =
    patient?.fullName ??
    labInvoices[0]?.patientName ??
    ipdAdmissions[0]?.patientName ??
    radOrders[0]?.patientName ??
    pharmSales[0]?.customerName ??
    '—';
  const fallbackMrn =
    patient?.mrn ?? labInvoices[0]?.patientMrn ?? ipdAdmissions[0]?.patientMrn ?? radOrders[0]?.patientMrn ?? '—';

  return (
    <PrintPortal>
      <style>
        {'@media print { @page { size: A4; margin: 12mm; } }'}
      </style>
      <div id="patient-statement-print" className="mx-auto max-w-[800px] bg-white p-6 text-[10px] leading-snug text-black">
        {/* Letterhead */}
        <header className="flex items-start justify-between gap-4 border-b-2 border-gray-800 pb-3">
          <div className="flex items-start gap-3">
            {labProfile?.logoDataUri && (
              <img src={labProfile.logoDataUri} alt="" className="h-12 w-12 object-contain" />
            )}
            <div>
              <h1 className="text-[15px] font-bold uppercase tracking-wide text-black">{clinicName}</h1>
              {addressParts && <p className="text-[9px] text-gray-700">{addressParts}</p>}
              {contactParts && <p className="text-[8.5px] text-gray-600">{contactParts}</p>}
            </div>
          </div>
          <div className="text-right shrink-0">
            <span className="inline-block border border-gray-900 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
              CONSOLIDATED PATIENT STATEMENT
            </span>
            <p className="mt-1 text-[8.5px] text-gray-600">
              Generated: {new Date().toLocaleString()}
            </p>
          </div>
        </header>

        {/* Patient Demographics Strip */}
        <section className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded border border-gray-300 bg-gray-50 px-3 py-2 text-[9px]">
          <div>
            <span className="block text-[8px] uppercase text-gray-500">Patient Name</span>
            <strong className="text-[10px]">{fallbackName}</strong>
          </div>
          <div>
            <span className="block text-[8px] uppercase text-gray-500">MRN / Hospital ID</span>
            <strong className="font-mono text-[10px]">{fallbackMrn}</strong>
          </div>
          <div>
            <span className="block text-[8px] uppercase text-gray-500">Age / Gender</span>
            <strong>
              {patient
                ? `${patient.ageYears != null ? `${patient.ageYears}Y` : '—'} / ${patient.gender}`
                : ipdAdmissions[0]?.patientAgeGender || radOrders[0]?.patientAgeGender || '—'}
            </strong>
          </div>
          <div>
            <span className="block text-[8px] uppercase text-gray-500">Phone / Payer</span>
            <strong>
              {patient?.phone || ipdAdmissions[0]?.patientPhone || radOrders[0]?.patientPhone || '—'}
              {patient?.payer?.type ? ` · ${patient.payer.type}` : ''}
            </strong>
          </div>
        </section>

        {/* Department Summary */}
        <section className="mt-4">
          <h2 className="mb-1.5 border-b border-gray-400 pb-0.5 text-[11px] font-bold uppercase tracking-wide text-gray-900">
            {hasExtraDepts ? 'Account Summary Across Departments' : 'Laboratory Account Summary'}
          </h2>
          <table className="w-full border-collapse text-[9.5px]">
            <thead>
              <tr>
                <th className={TH}>Department</th>
                <th className={THR}>Records</th>
                <th className={THR}>Billed / Net (NPR)</th>
                <th className={THR}>Paid / Deposits (NPR)</th>
                <th className={THR}>Balance Due (NPR)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className={`${TD} font-medium`}>Laboratory &amp; Pathology</td>
                <td className={TDR}>{activeLabInvoices.length}</td>
                <td className={TDR}>{formatMoney(labBilled)}</td>
                <td className={TDR}>{formatMoney(labPaid)}</td>
                <td className={TDR}>{formatMoney(labDue)}</td>
              </tr>
              {showIpd && (
                <tr>
                  <td className={`${TD} font-medium`}>Inpatient (IPD Folio)</td>
                  <td className={TDR}>{ipdAdmissions.length}</td>
                  <td className={TDR}>{formatMoney(ipdBilled)}</td>
                  <td className={TDR}>{formatMoney(ipdPaidTotal)}</td>
                  <td className={TDR}>{formatMoney(ipdDue)}</td>
                </tr>
              )}
              {showRadiology && (
                <tr>
                  <td className={`${TD} font-medium`}>
                    Radiology &amp; Imaging
                    {ipdRadCount > 0 && (
                      <span className="block text-[8px] font-normal text-gray-500">
                        +{ipdRadCount} scan(s) billed inside IPD Folio
                      </span>
                    )}
                  </td>
                  <td className={TDR}>{directRadOrders.length}</td>
                  <td className={TDR}>{formatMoney(radBilled)}</td>
                  <td className={TDR}>{formatMoney(radPaid)}</td>
                  <td className={TDR}>{formatMoney(radDue)}</td>
                </tr>
              )}
              {showPharmacy && (
                <tr>
                  <td className={`${TD} font-medium`}>
                    Pharmacy POS
                    {ipdPharmCount > 0 && (
                      <span className="block text-[8px] font-normal text-gray-500">
                        +{ipdPharmCount} bill(s) posted to IPD Folio
                      </span>
                    )}
                  </td>
                  <td className={TDR}>{directPharmSales.length}</td>
                  <td className={TDR}>{formatMoney(pharmBilled)}</td>
                  <td className={TDR}>{formatMoney(pharmPaid)}</td>
                  <td className={TDR}>{formatMoney(pharmDue)}</td>
                </tr>
              )}
              {hasExtraDepts && (
                <tr className="bg-gray-100 font-bold text-black">
                  <td className={TD}>GRAND COMBINED TOTAL</td>
                  <td className={TDR}>
                    {activeLabInvoices.length + ipdAdmissions.length + directRadOrders.length + directPharmSales.length}
                  </td>
                  <td className={TDR}>{formatMoney(grandBilled)}</td>
                  <td className={TDR}>{formatMoney(grandPaid)}</td>
                  <td className={TDR}>{formatMoney(grandDue)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </section>

        {/* Itemized IPD */}
        {showIpd && ipdAdmissions.length > 0 && (
          <section className="mt-4">
            <h2 className="mb-1 border-b border-gray-400 pb-0.5 text-[10.5px] font-bold uppercase tracking-wide text-gray-900">
              Inpatient (IPD) Stays
            </h2>
            <table className="w-full border-collapse text-[9px]">
              <thead>
                <tr>
                  <th className={TH}>IPD / Bill #</th>
                  <th className={TH}>Ward &amp; Bed</th>
                  <th className={TH}>Admitted</th>
                  <th className={THR}>Net Billable</th>
                  <th className={THR}>Paid / Deposits</th>
                  <th className={THR}>Due</th>
                </tr>
              </thead>
              <tbody>
                {ipdAdmissions.map((a) => {
                  const net = ipdNetBillable(a);
                  const paid = ipdPaid(a);
                  const due = Math.max(0, net - paid);
                  return (
                    <tr key={a.id}>
                      <td className={`${TD} font-mono`}>{a.finalBillNumber || a.admissionNumber}</td>
                      <td className={TD}>
                        {a.wardName} · Bed {a.bedNumber}
                      </td>
                      <td className={TD}>{formatDate(a.admissionDate)}</td>
                      <td className={TDR}>{formatMoney(net)}</td>
                      <td className={TDR}>{formatMoney(paid)}</td>
                      <td className={`${TDR} font-semibold`}>{formatMoney(due)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        )}

        {/* Itemized Laboratory */}
        {labInvoices.length > 0 && (
          <section className="mt-4">
            <h2 className="mb-1 border-b border-gray-400 pb-0.5 text-[10.5px] font-bold uppercase tracking-wide text-gray-900">
              Laboratory &amp; Pathology Invoices
            </h2>
            <table className="w-full border-collapse text-[9px]">
              <thead>
                <tr>
                  <th className={TH}>Invoice #</th>
                  <th className={TH}>Order #</th>
                  <th className={TH}>Date</th>
                  <th className={TH}>Status</th>
                  <th className={THR}>Total</th>
                  <th className={THR}>Due</th>
                </tr>
              </thead>
              <tbody>
                {labInvoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className={`${TD} font-mono`}>{inv.invoiceNumber || 'Draft'}</td>
                    <td className={`${TD} font-mono`}>{inv.orderNumber}</td>
                    <td className={TD}>{formatDate(inv.createdAt)}</td>
                    <td className={TD}>
                      {inv.status}
                      {inv.status === 'ISSUED' ? ` (${inv.paymentStatus})` : ''}
                    </td>
                    <td className={TDR}>{formatMoney(inv.totalAmount)}</td>
                    <td className={`${TDR} font-semibold`}>{formatMoney(Math.max(0, inv.balance))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* Itemized Radiology */}
        {showRadiology && radOrders.length > 0 && (
          <section className="mt-4">
            <h2 className="mb-1 border-b border-gray-400 pb-0.5 text-[10.5px] font-bold uppercase tracking-wide text-gray-900">
              Radiology &amp; Imaging Orders
            </h2>
            <table className="w-full border-collapse text-[9px]">
              <thead>
                <tr>
                  <th className={TH}>Order #</th>
                  <th className={TH}>Procedures</th>
                  <th className={TH}>Date</th>
                  <th className={THR}>Total</th>
                  <th className={THR}>Paid</th>
                  <th className={THR}>Due</th>
                </tr>
              </thead>
              <tbody>
                {radOrders.map((o) => {
                  const isIpd = o.paymentStatus === 'BILLED_TO_IPD';
                  const due = isIpd || o.status === 'CANCELLED' ? 0 : Math.max(0, (o.totalAmount || 0) - (o.paidAmount || 0));
                  return (
                    <tr key={o.id}>
                      <td className={`${TD} font-mono`}>{o.orderNumber}</td>
                      <td className={TD}>
                        {o.items?.map((it) => it.procedureName).join(', ') || 'Imaging Order'}
                      </td>
                      <td className={TD}>{formatDate(o.createdAt)}</td>
                      <td className={TDR}>{formatMoney(o.totalAmount)}</td>
                      <td className={TDR}>{formatMoney(o.paidAmount ?? 0)}</td>
                      <td className={`${TDR} font-semibold`}>{isIpd ? 'In IPD Folio' : formatMoney(due)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        )}

        {/* Itemized Pharmacy */}
        {showPharmacy && pharmSales.length > 0 && (
          <section className="mt-4">
            <h2 className="mb-1 border-b border-gray-400 pb-0.5 text-[10.5px] font-bold uppercase tracking-wide text-gray-900">
              Pharmacy POS Bills
            </h2>
            <table className="w-full border-collapse text-[9px]">
              <thead>
                <tr>
                  <th className={TH}>Pharmacy Bill #</th>
                  <th className={TH}>Date</th>
                  <th className={TH}>Mode</th>
                  <th className={THR}>Net Total</th>
                  <th className={THR}>Paid</th>
                  <th className={THR}>Due</th>
                </tr>
              </thead>
              <tbody>
                {pharmSales.map((s) => {
                  const isIpd = s.status === 'BILLED_TO_IPD';
                  const due = isIpd ? 0 : Math.max(0, (s.netTotal || 0) - (s.paidAmount || 0));
                  return (
                    <tr key={s.id}>
                      <td className={`${TD} font-mono`}>{s.invoiceNumber}</td>
                      <td className={TD}>{formatDate(s.createdAt)}</td>
                      <td className={TD}>{s.paymentMethod}</td>
                      <td className={TDR}>{formatMoney(s.netTotal)}</td>
                      <td className={TDR}>{formatMoney(s.paidAmount ?? 0)}</td>
                      <td className={`${TDR} font-semibold`}>{isIpd ? 'In IPD Folio' : formatMoney(due)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        )}

        {/* Signatories */}
        <footer className="mt-10 grid grid-cols-3 gap-8 pt-6 text-center text-[9px] text-gray-700">
          <div className="border-t border-gray-400 pt-1">Patient / Attendant Signature</div>
          <div className="border-t border-gray-400 pt-1">Billing Officer</div>
          <div className="border-t border-gray-400 pt-1">Authorized Signatory</div>
        </footer>
      </div>
    </PrintPortal>
  );
}
