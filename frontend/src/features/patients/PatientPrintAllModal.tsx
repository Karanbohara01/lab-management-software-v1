import { useEffect, useState } from 'react';
import { CheckSquare, Printer, Square } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { settingsApi } from '@/features/settings/api';
import { opdApi } from '@/features/opd/api';
import { pharmacyApi } from '@/features/pharmacy/api';
import { dermatologyApi } from '@/features/dermatology/api';
import { dentalApi } from '@/features/dental/api';
import { physioApi, type PhysioSession, type PhysioTreatmentPlan, type PhysioVisit } from '@/features/physiotherapy/api';
import { ipdApi } from '@/features/ipd/api';
import { radiologyApi } from '@/features/radiology/api';
import { ordersApi } from '@/features/orders/api';
import { invoicesApi } from '@/features/billing/api';
import { formatMoney } from '@/lib/money';
import type { PatientDetail } from './types';
import { formatAddress, formatDate, formatGender, formatPreciseAge } from './format';

interface PrintAllData {
  clinicName: string;
  clinicAddress: string;
  clinicPhone: string;
  clinicPan: string;
  opdVisits: any[];
  physioVisits: PhysioVisit[];
  physioPlans: PhysioTreatmentPlan[];
  physioSessions: PhysioSession[];
  prescriptions: any[];
  pharmacySales: any[];
  dermVisits: any[];
  dermSessions: any[];
  dermHairTransplants: any[];
  dentalVisits: any[];
  dentalTreatments: any[];
  ipdAdmissions: any[];
  labOrders: any[];
  radiologyOrders: any[];
  invoices: any[];
}

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function PatientPrintAllModal({
  open,
  onClose,
  patient,
}: {
  open: boolean;
  onClose: () => void;
  patient: PatientDetail;
}) {
  const { hasPermission } = useAuth();
  const { hasOpd, hasIpd, hasDermatology, hasDental, hasPhysio, hasRadiology, hasPharmacy } = useModuleAccess();

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<PrintAllData | null>(null);
  const [sections, setSections] = useState({
    demographics: true,
    physiotherapy: true,
    opd: true,
    medications: true,
    specialty: true,
    diagnostics: true,
    ipd: true,
    billing: true,
  });

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    const pid = patient.id;

    Promise.all([
      settingsApi
        .getLaboratory()
        .catch(() => settingsApi.getBranding().catch(() => null)) as Promise<any>,
      hasOpd ? opdApi.visits.byPatient(pid).catch(() => []) : Promise.resolve([]),
      hasPhysio ? physioApi.listVisits().then((r) => r.filter((x) => x.patientId === pid)).catch(() => []) : Promise.resolve([]),
      hasPhysio ? physioApi.listPlans().then((r) => r.filter((x) => x.patientId === pid)).catch(() => []) : Promise.resolve([]),
      hasPhysio ? physioApi.listSessions().then((r) => r.filter((x) => x.patientId === pid)).catch(() => []) : Promise.resolve([]),
      hasPharmacy ? pharmacyApi.prescriptions.getAllByPatient(pid).catch(() => []) : Promise.resolve([]),
      hasPharmacy ? pharmacyApi.dispense.salesByPatient(pid).catch(() => []) : Promise.resolve([]),
      hasDermatology ? dermatologyApi.visits.byPatient(pid).catch(() => []) : Promise.resolve([]),
      hasDermatology ? dermatologyApi.sessions.list({ patientId: pid, size: 50 }).then((r) => r.content ?? []).catch(() => []) : Promise.resolve([]),
      hasDermatology ? dermatologyApi.hairTransplants.byPatient(pid).catch(() => []) : Promise.resolve([]),
      hasDental ? dentalApi.visits.byPatient(pid).catch(() => []) : Promise.resolve([]),
      hasDental ? dentalApi.treatments.list({ patientId: pid, size: 50 }).then((r) => r.content ?? []).catch(() => []) : Promise.resolve([]),
      hasIpd ? ipdApi.admissions.byPatient(pid).catch(() => []) : Promise.resolve([]),
      hasPermission(PERMISSIONS.LAB_ORDER_READ) ? ordersApi.list({ patientId: pid, size: 50 }).then((r) => r.content ?? []).catch(() => []) : Promise.resolve([]),
      hasRadiology ? radiologyApi.orders.byPatient(pid).catch(() => []) : Promise.resolve([]),
      hasPermission(PERMISSIONS.INVOICE_READ) ? invoicesApi.list({ patientId: pid, size: 50 }).then((r) => r.content ?? []).catch(() => []) : Promise.resolve([]),
    ])
      .then(
        ([
          profile,
          opdVisits,
          physioVisits,
          physioPlans,
          physioSessions,
          prescriptions,
          pharmacySales,
          dermVisits,
          dermSessions,
          dermHairTransplants,
          dentalVisits,
          dentalTreatments,
          ipdAdmissions,
          labOrders,
          radiologyOrders,
          invoices,
        ]) => {
          if (cancelled) return;
          setData({
            clinicName: profile?.name || 'Clinical & Hospital Center',
            clinicAddress: [profile?.addressLine, profile?.city].filter(Boolean).join(', '),
            clinicPhone: profile?.phone || '',
            clinicPan: profile?.panNumber || '',
            opdVisits: opdVisits ?? [],
            physioVisits: physioVisits ?? [],
            physioPlans: physioPlans ?? [],
            physioSessions: physioSessions ?? [],
            prescriptions: prescriptions ?? [],
            pharmacySales: pharmacySales ?? [],
            dermVisits: dermVisits ?? [],
            dermSessions: dermSessions ?? [],
            dermHairTransplants: dermHairTransplants ?? [],
            dentalVisits: dentalVisits ?? [],
            dentalTreatments: dentalTreatments ?? [],
            ipdAdmissions: ipdAdmissions ?? [],
            labOrders: labOrders ?? [],
            radiologyOrders: radiologyOrders ?? [],
            invoices: invoices ?? [],
          });
        },
      )
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, patient.id, hasOpd, hasIpd, hasDermatology, hasDental, hasPhysio, hasRadiology, hasPharmacy, hasPermission]);

  const toggle = (key: keyof typeof sections) =>
    setSections((prev) => ({ ...prev, [key]: !prev[key] }));

  const handlePrint = () => {
    if (!data) return;

    const ageStr = patient.dateOfBirth
      ? formatPreciseAge(patient.dateOfBirth, patient.ageYears, patient.minor)
      : patient.approximateAgeYears != null
        ? `~${patient.approximateAgeYears} years`
        : '—';

    const blocks: string[] = [];

    if (sections.demographics) {
      blocks.push(`
        <section>
          <h3>1. Patient Information</h3>
          <div class="grid">
            <div><span class="lbl">Full Name</span><span class="val bold">${esc(patient.fullName)}</span></div>
            <div><span class="lbl">MRN</span><span class="val mono bold">${esc(patient.mrn)}</span></div>
            <div><span class="lbl">Age / Gender</span><span class="val">${esc(ageStr)} · ${esc(formatGender(patient.gender))}</span></div>
            <div><span class="lbl">Phone</span><span class="val mono">${esc(patient.phone || '—')}</span></div>
            <div><span class="lbl">Address</span><span class="val">${esc(formatAddress(patient.address) || '—')}</span></div>
            <div><span class="lbl">Blood Group</span><span class="val">${esc(patient.bloodGroup || '—')}</span></div>
            <div><span class="lbl">Emergency Contact</span><span class="val">${esc(patient.emergencyContact?.name ? `${patient.emergencyContact.name} (${patient.emergencyContact.phone || ''})` : '—')}</span></div>
            <div><span class="lbl">Registered On</span><span class="val">${esc(formatDate(patient.createdAt))}</span></div>
          </div>
          ${patient.notes ? `<div class="note"><strong>Clinical / General Notes:</strong> ${esc(patient.notes)}</div>` : ''}
        </section>
      `);
    }

    if (sections.physiotherapy && (data.physioVisits.length || data.physioPlans.length || data.physioSessions.length)) {
      const visitRows = data.physioVisits
        .map(
          (v) => `<tr>
            <td class="mono">${esc(v.visitDate)}<br/>${esc(v.visitNumber)}</td>
            <td><strong>${esc(v.bodyRegion || 'General')}</strong><br/>${esc(v.diagnosis || v.chiefComplaint || '—')}</td>
            <td>VAS: <strong>${v.vasPainScore != null ? `${v.vasPainScore}/10` : '—'}</strong><br/>MMT: ${esc(v.mmtGrade || '—')}<br/>ROM: ${esc(v.romNotes || '—')}</td>
            <td>${esc(v.homeExercisePlan || '—')}</td>
            <td>${esc(v.doctorName)}</td>
          </tr>`,
        )
        .join('');
      const planRows = data.physioPlans
        .map(
          (p) => `<tr>
            <td class="mono">${esc(p.planNumber)}</td>
            <td><strong>${esc(p.diagnosis)}</strong> (${esc(p.bodyRegion || '—')})<br/>${esc(p.recommendedModalities || '')}</td>
            <td class="mono">${p.completedSessions} / ${p.plannedSessions} (${esc(p.frequency)})</td>
            <td class="mono">${p.baselineVasPain ?? '—'} → ${p.latestVasPain ?? '—'}</td>
            <td>${esc(p.status)}</td>
          </tr>`,
        )
        .join('');
      const sessRows = data.physioSessions
        .map(
          (s) => `<tr>
            <td class="mono">${esc(s.sessionDate)}<br/>${esc(s.sessionNumber)}</td>
            <td>${s.items.map((i) => `${esc(i.modalityName)} (${esc(i.tierCode)})`).join(', ') || 'Physiotherapy Session'}</td>
            <td class="mono">${s.preVasPain ?? '—'} → ${s.postVasPain ?? '—'}</td>
            <td class="right mono">${esc(formatMoney(s.netAmount))}</td>
            <td>${esc(s.paymentStatus)}</td>
          </tr>`,
        )
        .join('');

      blocks.push(`
        <section>
          <h3>Physiotherapy Assessments, Rehab Plans &amp; Therapy Sessions</h3>
          ${data.physioVisits.length ? `<h4>OPD Assessments &amp; Home Exercise</h4><table><thead><tr><th>Date / Visit</th><th>Region &amp; Diagnosis</th><th>VAS / MMT / ROM</th><th>Home Exercise Plan</th><th>Physiotherapist</th></tr></thead><tbody>${visitRows}</tbody></table>` : ''}
          ${data.physioPlans.length ? `<h4>Multi-Session Rehab Plans</h4><table><thead><tr><th>Plan #</th><th>Diagnosis &amp; Protocol</th><th>Progress</th><th>VAS Pain</th><th>Status</th></tr></thead><tbody>${planRows}</tbody></table>` : ''}
          ${data.physioSessions.length ? `<h4>Daily Therapy Sessions (P1–P6 Modalities)</h4><table><thead><tr><th>Date / Session</th><th>Modalities Applied</th><th>Pre→Post VAS</th><th class="right">Net Fee</th><th>Status</th></tr></thead><tbody>${sessRows}</tbody></table>` : ''}
        </section>
      `);
    }

    if (sections.opd && data.opdVisits.length) {
      const rows = data.opdVisits
        .map(
          (v) => `<tr>
            <td class="mono">${esc(v.visitDate || v.createdAt?.slice(0, 10) || '—')}<br/>${esc(v.visitNumber || '')}</td>
            <td>${esc(v.doctorName || '—')}</td>
            <td><strong>${esc(v.diagnosis || '—')}</strong><br/>${esc(v.chiefComplaint || '')}</td>
            <td>${esc(v.treatmentPlan || v.clinicalNotes || v.advice || '—')}</td>
            <td>${esc(v.status || '—')}</td>
          </tr>`,
        )
        .join('');
      blocks.push(`
        <section>
          <h3>OPD Consultations &amp; Clinical Notes</h3>
          <table><thead><tr><th>Date / Visit</th><th>Doctor</th><th>Complaint &amp; Diagnosis</th><th>Plan / Advice</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>
        </section>
      `);
    }

    if (sections.medications && (data.prescriptions.length || data.pharmacySales.length)) {
      const rxRows = data.prescriptions
        .map((rx) => {
          const items = (rx.items ?? [])
            .map((it: any) => `${esc(it.itemName || it.medicineName)} ×${it.quantityPrescribed ?? it.quantity ?? 1} ${it.dosage ? `(${esc(it.dosage)})` : ''} ${it.frequency ? esc(it.frequency) : ''}`)
            .join('<br/>');
          return `<tr>
            <td class="mono">${esc(rx.createdAt?.slice(0, 10) || '—')}<br/>${esc(rx.prescriptionNumber || '')}</td>
            <td>${esc(rx.doctorName || '—')} (${esc(rx.department || 'OPD')})</td>
            <td>${items || '—'}</td>
            <td>${esc(rx.status || '—')}</td>
          </tr>`;
        })
        .join('');
      const saleRows = data.pharmacySales
        .map((s) => {
          const items = (s.items ?? [])
            .map((it: any) => `${esc(it.itemName || it.medicineName)} ×${it.quantity ?? 1}`)
            .join(', ');
          return `<tr>
            <td class="mono">${esc(s.dispensedAt?.slice(0, 10) || s.createdAt?.slice(0, 10) || '—')}<br/>${esc(s.invoiceNumber || '')}</td>
            <td>${items || 'Dispensed Medications'}</td>
            <td class="right mono">${esc(formatMoney(s.netTotal ?? s.totalAmount ?? 0))}</td>
            <td>${esc(s.paymentStatus || 'PAID')}</td>
          </tr>`;
        })
        .join('');

      blocks.push(`
        <section>
          <h3>Medications &amp; Pharmacy History</h3>
          ${data.prescriptions.length ? `<h4>Doctor e-Prescriptions</h4><table><thead><tr><th>Date / Rx #</th><th>Prescriber</th><th>Medications &amp; Dosage</th><th>Status</th></tr></thead><tbody>${rxRows}</tbody></table>` : ''}
          ${data.pharmacySales.length ? `<h4>Dispensed Pharmacy Bills</h4><table><thead><tr><th>Date / Bill #</th><th>Medicines Dispensed</th><th class="right">Amount</th><th>Payment</th></tr></thead><tbody>${saleRows}</tbody></table>` : ''}
        </section>
      `);
    }

    if (
      sections.specialty &&
      (data.dermVisits.length ||
        data.dermSessions.length ||
        data.dermHairTransplants.length ||
        data.dentalVisits.length ||
        data.dentalTreatments.length)
    ) {
      const rows: string[] = [];
      for (const v of data.dermVisits) {
        rows.push(`<tr><td class="mono">${esc(v.visitDate || '—')}</td><td>Dermatology Visit</td><td>${esc(v.diagnosis || v.chiefComplaint || '—')}</td><td>${esc(v.doctorName || '—')}</td><td>${esc(v.status || '—')}</td></tr>`);
      }
      for (const s of data.dermSessions) {
        rows.push(`<tr><td class="mono">${esc(s.sessionDate || s.createdAt?.slice(0, 10) || '—')}</td><td>Derm / Laser Procedure</td><td>${esc(s.procedureName || '—')}</td><td>${esc(s.performedBy || s.doctorName || '—')}</td><td>${esc(s.status || '—')}</td></tr>`);
      }
      for (const ht of data.dermHairTransplants) {
        rows.push(`<tr><td class="mono">${esc(ht.surgeryDate || ht.createdAt?.slice(0, 10) || '—')}</td><td>Hair Transplant</td><td>${esc(ht.technique || 'FUE')} (${esc(ht.graftsPlanned || ht.graftsImplanted || '—')} grafts)</td><td>${esc(ht.surgeonName || '—')}</td><td>${esc(ht.status || '—')}</td></tr>`);
      }
      for (const v of data.dentalVisits) {
        rows.push(`<tr><td class="mono">${esc(v.visitDate || '—')}</td><td>Dental Visit</td><td>${esc(v.diagnosis || v.chiefComplaint || '—')}</td><td>${esc(v.doctorName || '—')}</td><td>${esc(v.status || '—')}</td></tr>`);
      }
      for (const t of data.dentalTreatments) {
        rows.push(`<tr><td class="mono">${esc(t.sessionDate || t.createdAt?.slice(0, 10) || '—')}</td><td>Dental Treatment</td><td>${esc(t.procedureName || '—')} ${t.toothNumbers ? `(Tooth: ${esc(t.toothNumbers)})` : ''}</td><td>${esc(t.dentistName || t.doctorName || '—')}</td><td>${esc(t.status || '—')}</td></tr>`);
      }
      blocks.push(`
        <section>
          <h3>Specialty Treatments (Dermatology &amp; Dental)</h3>
          <table><thead><tr><th>Date</th><th>Department</th><th>Procedure / Diagnosis</th><th>Clinician</th><th>Status</th></tr></thead><tbody>${rows.join('')}</tbody></table>
        </section>
      `);
    }

    if (sections.diagnostics && (data.labOrders.length || data.radiologyOrders.length)) {
      const labRows = data.labOrders
        .map(
          (o) => `<tr>
            <td class="mono">${esc(o.createdAt?.slice(0, 10) || '—')} · ${esc(o.orderNumber || '')}</td>
            <td>Pathology Lab</td>
            <td>${esc((o.testNames ?? []).join(', ') || `${o.itemCount ?? 1} test(s)`)}</td>
            <td>${esc(o.status || '—')}</td>
          </tr>`,
        )
        .join('');
      const radRows = data.radiologyOrders
        .map(
          (r) => `<tr>
            <td class="mono">${esc(r.createdAt?.slice(0, 10) || '—')} · ${esc(r.orderNumber || '')}</td>
            <td>Radiology</td>
            <td>${esc(r.procedureName || r.modality || 'Imaging Study')}</td>
            <td>${esc(r.status || '—')}</td>
          </tr>`,
        )
        .join('');
      blocks.push(`
        <section>
          <h3>Diagnostics (Pathology Lab &amp; Radiology)</h3>
          <table><thead><tr><th>Date / Order #</th><th>Type</th><th>Tests / Studies</th><th>Status</th></tr></thead><tbody>${labRows}${radRows}</tbody></table>
        </section>
      `);
    }

    if (sections.ipd && data.ipdAdmissions.length) {
      const ipdRows = data.ipdAdmissions
        .map(
          (a) => `<tr>
            <td class="mono">${esc(a.admissionNumber || '')}</td>
            <td>${esc(a.wardName || '—')} / Bed ${esc(a.bedNumber || '—')}</td>
            <td>${esc(a.attendingDoctorName || '—')}</td>
            <td>${esc(a.admissionDiagnosis || a.chiefComplaint || '—')}</td>
            <td>${esc(a.status || '—')}</td>
          </tr>`,
        )
        .join('');
      blocks.push(`
        <section>
          <h3>Inpatient (IPD) Admissions</h3>
          <table><thead><tr><th>Admission #</th><th>Ward / Bed</th><th>Attending Doctor</th><th>Diagnosis</th><th>Status</th></tr></thead><tbody>${ipdRows}</tbody></table>
        </section>
      `);
    }

    if (sections.billing && data.invoices.length) {
      const totalBilled = data.invoices.reduce((s, i) => s + Number(i.totalAmount ?? 0), 0);
      const totalPaid = data.invoices.reduce((s, i) => s + Number(i.amountPaid ?? 0), 0);
      const totalBal = data.invoices.reduce((s, i) => s + Number(i.balance ?? 0), 0);
      const invRows = data.invoices
        .map(
          (i) => `<tr>
            <td class="mono">${esc(i.issuedAt?.slice(0, 10) || i.createdAt?.slice(0, 10) || '—')}</td>
            <td class="mono">${esc(i.invoiceNumber || '#' + i.id)}</td>
            <td>${esc(i.sourceModule || 'CLINICAL')}</td>
            <td class="right mono">${esc(formatMoney(i.totalAmount ?? 0))}</td>
            <td class="right mono">${esc(formatMoney(i.amountPaid ?? 0))}</td>
            <td class="right mono">${esc(formatMoney(i.balance ?? 0))}</td>
          </tr>`,
        )
        .join('');
      blocks.push(`
        <section>
          <h3>Billing &amp; Invoice Summary</h3>
          <table>
            <thead><tr><th>Date</th><th>Invoice #</th><th>Department</th><th class="right">Billed</th><th class="right">Paid</th><th class="right">Balance</th></tr></thead>
            <tbody>${invRows}</tbody>
            <tfoot>
              <tr>
                <td colspan="3" class="bold right">Total</td>
                <td class="right mono bold">${esc(formatMoney(totalBilled))}</td>
                <td class="right mono bold">${esc(formatMoney(totalPaid))}</td>
                <td class="right mono bold">${esc(formatMoney(totalBal))}</td>
              </tr>
            </tfoot>
          </table>
        </section>
      `);
    }

    const html = `<!DOCTYPE html>
<html>
<head>
<title>Complete Patient Record — ${esc(patient.fullName)} (${esc(patient.mrn)})</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; font-size: 11px; line-height: 1.45; margin: 0; padding: 0; }
  header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; }
  .clinic h1 { margin: 0; font-size: 17px; letter-spacing: -0.02em; }
  .clinic .sub { color: #475569; font-size: 10px; margin-top: 2px; }
  .doc-meta { text-align: right; font-size: 10px; color: #475569; }
  .doc-meta .title { font-size: 12px; font-weight: 700; color: #0f172a; text-transform: uppercase; letter-spacing: 0.04em; }
  section { margin-bottom: 14px; page-break-inside: avoid; }
  h3 { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #0f172a; background: #f1f5f9; padding: 5px 8px; border-left: 3px solid #0284c7; margin: 0 0 8px; }
  h4 { font-size: 10.5px; color: #334155; margin: 8px 0 4px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px 12px; padding: 4px 2px; }
  .lbl { display: block; font-size: 9px; text-transform: uppercase; color: #64748b; letter-spacing: 0.04em; }
  .val { display: block; font-size: 11px; color: #0f172a; }
  .note { margin-top: 6px; padding: 6px 8px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; font-size: 10.5px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 6px; font-size: 10px; }
  th, td { border: 1px solid #cbd5e1; padding: 5px 6px; text-align: left; vertical-align: top; }
  th { background: #f8fafc; font-weight: 600; color: #334155; font-size: 9.5px; text-transform: uppercase; }
  tfoot td { background: #f1f5f9; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .right { text-align: right; }
  .bold { font-weight: 700; }
  footer { margin-top: 22px; padding-top: 10px; border-top: 1px dashed #94a3b8; display: flex; justify-content: space-between; font-size: 9.5px; color: #64748b; }
</style>
</head>
<body>
  <header>
    <div class="clinic">
      <h1>${esc(data.clinicName)}</h1>
      <div class="sub">${esc([data.clinicAddress, data.clinicPhone ? 'Tel: ' + data.clinicPhone : '', data.clinicPan ? 'PAN: ' + data.clinicPan : ''].filter(Boolean).join(' · '))}</div>
    </div>
    <div class="doc-meta">
      <div class="title">Comprehensive Patient Record</div>
      <div>Printed: ${esc(new Date().toLocaleString())}</div>
      <div class="mono">MRN: ${esc(patient.mrn)}</div>
    </div>
  </header>
  ${blocks.join('')}
  <footer>
    <div>Computer-generated clinical &amp; billing summary · Confidential medical record</div>
    <div>Authorized Clinician / Medical Records Signature: ______________________</div>
  </footer>
</body>
</html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();
    const cleanup = () => {
      window.setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 300);
    };
    iframe.contentWindow.onafterprint = cleanup;
    window.setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      window.setTimeout(cleanup, 60_000);
    }, 120);
  };

  type SectionItem = { key: keyof typeof sections; label: string; count: number; enabled: boolean };
  const allSectionItems: SectionItem[] = data
    ? [
        { key: 'demographics', label: 'Demographics & Contact', count: 1, enabled: true },
        {
          key: 'opd',
          label: 'OPD Consultations & Notes',
          count: data.opdVisits.length,
          enabled: hasOpd,
        },
        {
          key: 'medications',
          label: 'Medications & e-Prescriptions',
          count: data.prescriptions.length + data.pharmacySales.length,
          enabled: hasPharmacy,
        },
        {
          key: 'specialty',
          label: 'Dermatology & Dental Treatments',
          count:
            data.dermVisits.length +
            data.dermSessions.length +
            data.dermHairTransplants.length +
            data.dentalVisits.length +
            data.dentalTreatments.length,
          enabled: hasDermatology || hasDental,
        },
        {
          key: 'physiotherapy',
          label: 'Physiotherapy & Rehab',
          count: data.physioVisits.length + data.physioPlans.length + data.physioSessions.length,
          enabled: hasPhysio,
        },
        {
          key: 'diagnostics',
          label: 'Lab Orders & Radiology',
          count: data.labOrders.length + data.radiologyOrders.length,
          enabled: hasPermission(PERMISSIONS.LAB_ORDER_READ) || hasRadiology,
        },
        {
          key: 'ipd',
          label: 'IPD Admissions',
          count: data.ipdAdmissions.length,
          enabled: hasIpd,
        },
        {
          key: 'billing',
          label: 'Invoices & Billing Summary',
          count: data.invoices.length,
          enabled: hasPermission(PERMISSIONS.INVOICE_READ),
        },
      ]
    : [];
  const sectionItems = allSectionItems.filter((s) => s.enabled);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Print Complete Patient Record · ${patient.fullName}`}
      description={`MRN ${patient.mrn} — consolidated A4 clinical dossier including treatments, medications, diagnostics & billing`}
      size="xl"
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <span className="text-xs text-muted">
            Only checked sections with records will be printed on clean A4 letterhead.
          </span>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button onClick={handlePrint} disabled={loading || !data} className="gap-1.5 px-5">
              <Printer className="h-4 w-4" />
              Print Complete Record (A4)
            </Button>
          </div>
        </div>
      }
    >
      {loading || !data ? (
        <div className="py-10 text-center text-sm text-muted">
          Gathering complete patient history (treatments, medications, assessments &amp; billing)...
        </div>
      ) : (
        <div className="space-y-5">
          {/* Section Toggle Bar */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {sectionItems.map((s) => {
              const checked = sections[s.key];
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => toggle(s.key)}
                  className={`flex items-start gap-2 rounded-lg border p-2.5 text-left text-xs transition cursor-pointer ${
                    checked
                      ? 'border-primary/50 bg-primary/5 text-foreground'
                      : 'border-border/60 bg-surface text-muted opacity-60'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                  ) : (
                    <Square className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
                  )}
                  <div className="min-w-0">
                    <div className="font-medium leading-tight">{s.label}</div>
                    <div className="mt-0.5 font-mono text-[10px] text-muted">{s.count} record(s)</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Live Summary Preview */}
          <div className="max-h-[48vh] overflow-y-auto rounded-xl border border-border/70 bg-surface-muted/20 p-4 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5">
              <div>
                <div className="text-sm font-bold text-foreground">{data.clinicName}</div>
                <div className="text-[11px] text-muted">
                  {[data.clinicAddress, data.clinicPhone, data.clinicPan ? `PAN: ${data.clinicPan}` : '']
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>
              <div className="text-right">
                <div className="font-semibold text-foreground">{patient.fullName}</div>
                <div className="font-mono text-[11px] text-muted">{patient.mrn} · {patient.phone || '—'}</div>
              </div>
            </div>

            {sections.opd && data.opdVisits.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  OPD Consultations ({data.opdVisits.length})
                </div>
                {data.opdVisits.map((v: any) => (
                  <div key={v.id} className="rounded-lg border border-border/60 bg-surface px-3 py-2">
                    <div className="flex justify-between font-medium">
                      <span>{v.visitNumber} · {v.doctorName || 'Doctor'} — {v.diagnosis || v.chiefComplaint || 'Consultation'}</span>
                      <span className="font-mono text-muted">{v.visitDate || v.createdAt?.slice(0, 10)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {sections.specialty &&
              (data.dermVisits.length > 0 ||
                data.dermSessions.length > 0 ||
                data.dermHairTransplants.length > 0 ||
                data.dentalVisits.length > 0 ||
                data.dentalTreatments.length > 0) && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                    Dermatology &amp; Dental Treatments ({data.dermVisits.length + data.dermSessions.length + data.dermHairTransplants.length + data.dentalVisits.length + data.dentalTreatments.length})
                  </div>
                  {data.dermVisits.map((v: any) => (
                    <div key={`dv-${v.id}`} className="rounded-lg border border-border/60 bg-surface px-3 py-2 flex justify-between">
                      <span><strong>Derm Visit:</strong> {v.diagnosis || v.chiefComplaint || '—'} ({v.doctorName})</span>
                      <span className="font-mono text-muted">{v.visitDate}</span>
                    </div>
                  ))}
                  {data.dermSessions.map((s: any) => (
                    <div key={`ds-${s.id}`} className="rounded-lg border border-border/60 bg-surface px-3 py-2 flex justify-between">
                      <span><strong>Laser / Procedure:</strong> {s.procedureName}</span>
                      <span className="font-mono text-muted">{s.status}</span>
                    </div>
                  ))}
                  {data.dermHairTransplants.map((ht: any) => (
                    <div key={`ht-${ht.id}`} className="rounded-lg border border-border/60 bg-surface px-3 py-2 flex justify-between">
                      <span><strong>Hair Transplant:</strong> {ht.technique || 'FUE'} ({ht.graftsPlanned || ht.graftsImplanted || '—'} grafts)</span>
                      <span className="font-mono text-muted">{ht.status}</span>
                    </div>
                  ))}
                  {data.dentalVisits.map((v: any) => (
                    <div key={`dnv-${v.id}`} className="rounded-lg border border-border/60 bg-surface px-3 py-2 flex justify-between">
                      <span><strong>Dental Visit:</strong> {v.diagnosis || v.chiefComplaint || '—'} ({v.doctorName})</span>
                      <span className="font-mono text-muted">{v.visitDate}</span>
                    </div>
                  ))}
                  {data.dentalTreatments.map((t: any) => (
                    <div key={`dnt-${t.id}`} className="rounded-lg border border-border/60 bg-surface px-3 py-2 flex justify-between">
                      <span><strong>Dental Treatment:</strong> {t.procedureName} {t.toothNumbers ? `(Tooth ${t.toothNumbers})` : ''}</span>
                      <span className="font-mono text-muted">{t.status}</span>
                    </div>
                  ))}
                </div>
              )}

            {sections.diagnostics && (data.labOrders.length > 0 || data.radiologyOrders.length > 0) && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  Diagnostics — Lab &amp; Radiology ({data.labOrders.length + data.radiologyOrders.length})
                </div>
                {data.labOrders.map((o: any) => (
                  <div key={`lab-${o.id}`} className="rounded-lg border border-border/60 bg-surface px-3 py-2 flex justify-between">
                    <span><strong className="font-mono">{o.orderNumber}</strong> · {(o.testNames ?? []).join(', ') || `${o.itemCount ?? 1} lab test(s)`}</span>
                    <span className="font-mono text-muted">{o.status}</span>
                  </div>
                ))}
                {data.radiologyOrders.map((r: any) => (
                  <div key={`rad-${r.id}`} className="rounded-lg border border-border/60 bg-surface px-3 py-2 flex justify-between">
                    <span><strong className="font-mono">{r.orderNumber}</strong> · {r.procedureName || r.modality || 'Imaging Study'}</span>
                    <span className="font-mono text-muted">{r.status}</span>
                  </div>
                ))}
              </div>
            )}

            {sections.ipd && data.ipdAdmissions.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  Inpatient (IPD) Admissions ({data.ipdAdmissions.length})
                </div>
                {data.ipdAdmissions.map((a: any) => (
                  <div key={`ipd-${a.id}`} className="rounded-lg border border-border/60 bg-surface px-3 py-2 flex justify-between">
                    <span><strong className="font-mono">{a.admissionNumber}</strong> · {a.wardName} / Bed {a.bedNumber} — {a.admissionDiagnosis || '—'}</span>
                    <span className="font-mono text-muted">{a.status}</span>
                  </div>
                ))}
              </div>
            )}

            {sections.physiotherapy &&
              (data.physioVisits.length > 0 || data.physioPlans.length > 0 || data.physioSessions.length > 0) && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                    Physiotherapy &amp; Rehab ({data.physioVisits.length} visits · {data.physioPlans.length} plans · {data.physioSessions.length} sessions)
                  </div>
                  {data.physioVisits.map((v) => (
                    <div key={v.id} className="rounded-lg border border-border/60 bg-surface px-3 py-2">
                      <div className="flex justify-between font-medium">
                        <span>{v.visitNumber} · {v.bodyRegion || 'OPD Assessment'} — {v.diagnosis || v.chiefComplaint || '—'}</span>
                        <span className="font-mono text-muted">{v.visitDate}</span>
                      </div>
                      {v.homeExercisePlan && (
                        <div className="mt-0.5 text-muted">Home Exercise: {v.homeExercisePlan}</div>
                      )}
                    </div>
                  ))}
                  {data.physioSessions.map((s) => (
                    <div key={s.id} className="rounded-lg border border-border/60 bg-surface px-3 py-2 flex justify-between gap-2">
                      <span>
                        <strong className="font-mono">{s.sessionNumber}</strong>:{' '}
                        {s.items.map((i) => `${i.modalityCode} (${i.tierCode})`).join(', ')}
                      </span>
                      <span className="font-mono font-semibold">{formatMoney(s.netAmount)} ({s.paymentStatus})</span>
                    </div>
                  ))}
                </div>
              )}

            {sections.medications && (data.prescriptions.length > 0 || data.pharmacySales.length > 0) && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  Medications &amp; e-Prescriptions ({data.prescriptions.length} Rx · {data.pharmacySales.length} dispensed)
                </div>
                {data.prescriptions.map((rx: any) => (
                  <div key={rx.id} className="rounded-lg border border-border/60 bg-surface px-3 py-2">
                    <span className="font-mono font-semibold">{rx.prescriptionNumber}</span> · {rx.doctorName}:{' '}
                    {(rx.items ?? []).map((it: any) => it.itemName || it.medicineName).join(', ')}
                  </div>
                ))}
              </div>
            )}

            {sections.billing && data.invoices.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  Billing &amp; Invoices ({data.invoices.length})
                </div>
                <div className="flex flex-wrap gap-4 rounded-lg border border-border/60 bg-surface px-3 py-2">
                  <span>
                    Total Billed:{' '}
                    <strong className="font-mono">
                      {formatMoney(data.invoices.reduce((s, i) => s + Number(i.totalAmount ?? 0), 0))}
                    </strong>
                  </span>
                  <span>
                    Paid:{' '}
                    <strong className="font-mono text-success">
                      {formatMoney(data.invoices.reduce((s, i) => s + Number(i.amountPaid ?? 0), 0))}
                    </strong>
                  </span>
                  <span>
                    Balance:{' '}
                    <strong className="font-mono text-danger">
                      {formatMoney(data.invoices.reduce((s, i) => s + Number(i.balance ?? 0), 0))}
                    </strong>
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
