import type { HmisMonthlyReport } from './api';

export interface HmisHeaderOverrides {
  reportingTo: string;
  hfCode: string;
  referenceNo: string;
  facilityType: string;
  dispatchedDate: string;
  receivedDate: string;
  preparedBy: string;
  checkedBy: string;
  approvedBy: string;
}

function esc(s: string | number | null | undefined): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Prints the official Nepal Government HMIS 9.4 Monthly Hospital Services Report
 * on a single A4 Landscape sheet matching the standard DoHS / Palika submission table.
 */
export function printHmisGovernmentReport(report: HmisMonthlyReport, meta: HmisHeaderOverrides) {
  const win = window.open('', '_blank', 'width=1200,height=820');
  if (!win) return;

  const ageRowsHtml = report.ageGenderRows
    .map(
      (r) => `
      <tr>
        <td class="ylw left bold">${esc(r.ageGroup)}</td>
        <td class="num">${r.newFemale || ''}</td>
        <td class="num">${r.newMale || ''}</td>
        <td class="num">${r.totalFemale || ''}</td>
        <td class="num">${r.totalMale || ''}</td>
        <td class="gap"></td>
        <td class="num">${r.emergencyFemale || ''}</td>
        <td class="num">${r.emergencyMale || ''}</td>
      </tr>`,
    )
    .join('');

  const impRowsHtml = report.impoverishedCitizenRows
    .map(
      (r) => `
      <tr>
        <td class="ylw left">${esc(r.condition)}</td>
        <td class="num">${r.female || ''}</td>
        <td class="num">${r.male || ''}</td>
      </tr>`,
    )
    .join('');

  const orcRowsHtml = report.orcFchvRows
    .map(
      (r) => `
      <tr>
        <td class="ylw left">${esc(r.category)}</td>
        <td class="num">${r.planned || ''}</td>
        <td class="num">${r.conducted || ''}</td>
        <td class="num">${r.clientsServed || ''}</td>
      </tr>`,
    )
    .join('');

  const refRowsHtml = report.referralRows
    .map(
      (r) => `
      <tr>
        <td class="ylw left bold">${esc(r.gender)}</td>
        <td class="num">${r.referralIn || ''}</td>
        <td class="num">${r.referredOutOpd || ''}</td>
        <td class="num">${r.referredOutIpd || ''}</td>
        <td class="num">${r.referredOutEmergency || ''}</td>
      </tr>`,
    )
    .join('');

  const diagRowsHtml = report.diagnosticServices
    .map(
      (d) => `
      <tr>
        <td class="left">${esc(d.name)}</td>
        <td class="ctr">${esc(d.unit)}</td>
        <td class="num bold">${d.count || ''}</td>
      </tr>`,
    )
    .join('');

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>HMIS Monthly Report - ${esc(report.facilityName)} (${esc(report.fiscalYear)})</title>
  <style>
    @page { size: A4 landscape; margin: 7mm; }
    * { box-sizing: border-box; }
    body { font-family: "Segoe UI", Arial, sans-serif; color: #111827; margin: 0; font-size: 9.5px; line-height: 1.25; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .sheet { display: grid; grid-template-columns: 1.48fr 1fr; gap: 6px; width: 100%; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    th, td { border: 1px solid #334155; padding: 3px 4px; vertical-align: middle; }
    .blu { background: #dbeafe; font-weight: 700; text-align: center; }
    .pch { background: #fed7aa; font-weight: 700; text-align: center; }
    .ylw { background: #fef9c3; }
    .left { text-align: left; }
    .ctr { text-align: center; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .bold { font-weight: 700; }
    .title { font-size: 13px; padding: 5px; }
    .facility { font-size: 11px; padding: 4px; }
    .gap { border-top: none !important; border-bottom: none !important; width: 8px; background: #fff; }
    .sub-grid { display: grid; grid-template-columns: 0.72fr 1.28fr; gap: 6px; margin-top: 6px; }
    .signs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-top: 20px; padding: 0 12px; }
    .sign-line { font-weight: 700; font-size: 10px; border-bottom: 1px solid #334155; padding-bottom: 2px; }
    .sign-name { font-size: 9.5px; margin-top: 3px; color: #334155; }
    @media print { .no-print { display: none !important; } }
    .toolbar { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 8px; }
    .btn { background: #0a487f; color: #fff; border: none; padding: 6px 14px; border-radius: 6px; font-size: 12px; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <div class="toolbar no-print">
    <button class="btn" onclick="window.print()">Print / Save as PDF (A4 Landscape)</button>
  </div>

  <div class="sheet">
    <!-- LEFT PANEL -->
    <div>
      <table>
        <tr><td colspan="8" class="blu title">Health Management Information System</td></tr>
        <tr><td colspan="8" class="blu facility">${esc(report.facilityName)}</td></tr>
        <tr>
          <td class="pch left" style="width:14%">Fiscal Year:</td>
          <td style="width:14%" class="ctr bold">${esc(report.fiscalYear)}</td>
          <td class="pch ctr" style="width:6%">To</td>
          <td colspan="2" class="left">${esc(meta.reportingTo || report.facilityAddress)}</td>
          <td class="pch left" style="width:13%">HF Code:</td>
          <td colspan="2" class="ctr bold">${esc(meta.hfCode)}</td>
        </tr>
        <tr>
          <td class="pch left">Reference No:</td>
          <td class="ctr">${esc(meta.referenceNo)}</td>
          <td colspan="6" class="ctr bold">Subject: Submission of Monthly Report on Hospital Services (${esc(report.fromDate)} to ${esc(report.toDate)})</td>
        </tr>
      </table>

      <table style="margin-top: 5px;">
        <tr>
          <th colspan="5" class="pch">Hospital Services</th>
          <th class="gap"></th>
          <th colspan="2" class="pch">Emergency Services</th>
        </tr>
        <tr>
          <th rowspan="2" class="pch" style="width:18%">Age Group</th>
          <th colspan="2" class="pch">New Clients Served</th>
          <th colspan="2" class="pch">Total Clients Served</th>
          <th class="gap"></th>
          <th colspan="2" class="pch">Total Clients Served</th>
        </tr>
        <tr>
          <th class="pch">Female</th>
          <th class="pch">Male</th>
          <th class="pch">Female</th>
          <th class="pch">Male</th>
          <th class="gap"></th>
          <th class="pch">Female</th>
          <th class="pch">Male</th>
        </tr>
        ${ageRowsHtml}
      </table>

      <div class="sub-grid">
        <div>
          <table>
            <tr>
              <th class="pch" style="width:52%">Free Service Received by Impoverished Citizen</th>
              <th class="pch" style="width:24%">Female</th>
              <th class="pch" style="width:24%">Male</th>
            </tr>
            ${impRowsHtml}
          </table>
        </div>

        <div style="display:flex; flex-direction:column; gap:6px;">
          <table>
            <tr>
              <th class="pch" style="width:40%">ORC Clinics/FCHV</th>
              <th class="pch">Planned/ Total No.</th>
              <th class="pch">Conducted/ Report Received</th>
              <th class="pch">No. of Clients Served</th>
            </tr>
            ${orcRowsHtml}
          </table>

          <table>
            <tr>
              <th rowspan="2" class="pch" style="width:22%">Referrals</th>
              <th rowspan="2" class="pch" style="width:18%">Referral In</th>
              <th colspan="3" class="pch">Referred Out</th>
            </tr>
            <tr>
              <th class="pch">Outpatient</th>
              <th class="pch">In-patient</th>
              <th class="pch">Emergency</th>
            </tr>
            ${refRowsHtml}
          </table>
        </div>
      </div>

      <div class="signs">
        <div>
          <div class="sign-line">Prepared by:</div>
          <div class="sign-name">${esc(meta.preparedBy)}</div>
        </div>
        <div>
          <div class="sign-line">Checked By:</div>
          <div class="sign-name">${esc(meta.checkedBy)}</div>
        </div>
        <div>
          <div class="sign-line">Approved By:</div>
          <div class="sign-name">${esc(meta.approvedBy)}</div>
        </div>
      </div>
    </div>

    <!-- RIGHT PANEL -->
    <div>
      <table>
        <tr>
          <td class="pch left" style="width:55%">FACILITY TYPE</td>
          <td colspan="2" class="left bold">${esc(meta.facilityType || report.facilityType)}</td>
        </tr>
        <tr>
          <td class="pch left">VAT/PAN No.</td>
          <td colspan="2" class="left bold">${esc(report.panNumber)}</td>
        </tr>
        <tr>
          <td class="pch left">Dispatched Date:</td>
          <td colspan="2" class="ctr">${esc(meta.dispatchedDate)}</td>
        </tr>
        <tr>
          <td class="pch left">Received Date:</td>
          <td colspan="2" class="ctr">${esc(meta.receivedDate)}</td>
        </tr>
        <tr>
          <th class="pch">Sanctioned bed</th>
          <th class="pch">Operational In-Patient Bed</th>
          <th class="pch">Emergency Bed</th>
        </tr>
        <tr>
          <td class="ctr bold">${report.sanctionedBeds}</td>
          <td class="ctr bold">${report.operationalIpdBeds}</td>
          <td class="ctr bold">${report.emergencyBeds}</td>
        </tr>
        <tr>
          <td class="pch left">Total Patients Admitted</td>
          <td colspan="2" class="num bold">${report.totalPatientsAdmitted}</td>
        </tr>
        <tr>
          <td class="pch left">Total Inpatient Days</td>
          <td colspan="2" class="num bold">${report.totalInpatientDays}</td>
        </tr>
        <tr>
          <th class="pch left">Diagnostic/Other Services</th>
          <th class="pch" style="width:20%">Unit</th>
          <th class="pch" style="width:25%">Number</th>
        </tr>
        ${diagRowsHtml}
      </table>
    </div>
  </div>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}

export function exportHmisCsv(report: HmisMonthlyReport, meta: HmisHeaderOverrides) {
  const lines: string[] = [];
  const q = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  lines.push(['Health Management Information System (HMIS 9.4)', report.facilityName].map(q).join(','));
  lines.push(['Fiscal Year', report.fiscalYear, 'Period', `${report.fromDate} to ${report.toDate}`, 'HF Code', meta.hfCode, 'PAN', report.panNumber].map(q).join(','));
  lines.push(['Sanctioned Beds', report.sanctionedBeds, 'Operational IPD Beds', report.operationalIpdBeds, 'Emergency Beds', report.emergencyBeds, 'Total Admitted', report.totalPatientsAdmitted, 'Total Inpatient Days', report.totalInpatientDays].map(q).join(','));
  lines.push('');

  lines.push(['Age Group', 'New Female', 'New Male', 'Total Female', 'Total Male', 'Emergency Female', 'Emergency Male'].map(q).join(','));
  for (const r of report.ageGenderRows) {
    lines.push([r.ageGroup, r.newFemale, r.newMale, r.totalFemale, r.totalMale, r.emergencyFemale, r.emergencyMale].map(q).join(','));
  }
  lines.push('');

  lines.push(['Diagnostic / Other Service', 'Unit', 'Number'].map(q).join(','));
  for (const d of report.diagnosticServices) {
    lines.push([d.name, d.unit, d.count].map(q).join(','));
  }
  lines.push('');

  lines.push(['Impoverished Citizen Free Service', 'Female', 'Male'].map(q).join(','));
  for (const r of report.impoverishedCitizenRows) {
    lines.push([r.condition, r.female, r.male].map(q).join(','));
  }
  lines.push('');

  lines.push(['ORC Clinics / FCHV', 'Planned', 'Conducted', 'Clients Served'].map(q).join(','));
  for (const r of report.orcFchvRows) {
    lines.push([r.category, r.planned, r.conducted, r.clientsServed].map(q).join(','));
  }
  lines.push('');

  lines.push(['Referrals', 'Referral In', 'Referred Out OPD', 'Referred Out IPD', 'Referred Out Emergency'].map(q).join(','));
  for (const r of report.referralRows) {
    lines.push([r.gender, r.referralIn, r.referredOutOpd, r.referredOutIpd, r.referredOutEmergency].map(q).join(','));
  }

  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `HMIS-9.4-${report.fromDate}-to-${report.toDate}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
