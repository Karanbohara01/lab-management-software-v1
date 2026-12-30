import QRCode from 'qrcode';

export interface SpecialtyQrCareCardInput {
  specialty: 'DENTAL' | 'DERMATOLOGY';
  clinicName?: string | null;
  clinicPhone?: string | null;
  patientName: string;
  patientMrn?: string | null;
  patientAgeGender?: string | null;
  doctorName?: string | null;
  visitNumber: string;
  visitDate: string;
  diagnosis?: string | null;
  chiefComplaint?: string | null;
  medicalAlerts?: string | null;
  fitzpatrickLabel?: string | null;
  aftercareNotes?: string | null;
  followUpDate?: string | null;
  portalUrl: string;
}

function esc(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function normalizePortalUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return window.location.origin;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${window.location.origin}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

export async function printSpecialtyQrCareCard(input: SpecialtyQrCareCardInput): Promise<void> {
  const fullUrl = normalizePortalUrl(input.portalUrl);
  const qrDataUrl = await QRCode.toDataURL(fullUrl, {
    width: 240,
    margin: 1,
    color: { dark: '#0f172a', light: '#ffffff' },
  });

  const isDental = input.specialty === 'DENTAL';
  const accent = isDental ? '#0f766e' : '#7c3aed';
  const accentLight = isDental ? '#f0fdfa' : '#f5f3ff';
  const accentBorder = isDental ? '#99f6e4' : '#ddd6fe';
  const cardTitle = isDental
    ? 'Dental Aftercare & Digital Portal Card'
    : 'Dermatology Skincare & Digital Portal Card';
  const subtitle = isDental
    ? 'Scan QR for your Odontogram, Post-Op Instructions, Prescriptions & Invoices'
    : 'Scan QR for your AM/PM Skincare Regimen, Laser Aftercare, Prescriptions & Invoices';

  const defaultGuidance = isDental
    ? [
        'Bite gently on gauze for 30–45 minutes after extraction or surgery; avoid vigorous rinsing for 24 hours.',
        'Brush gently twice daily with a soft-bristle brush; avoid smoking, hot/spicy food, and straws for 48 hours.',
        'Take prescribed antibiotics and analgesics on schedule. Contact the clinic immediately for persistent bleeding or swelling.',
      ]
    : [
        'AM Routine: Gentle cleanser → Prescribed topical serum/treatment → Broad-spectrum SPF 50+ sunscreen (reapply every 3 hours).',
        'PM Routine: Gentle cleanser → Wait 10 minutes → Prescribed night cream/retinoid → Barrier moisturizer.',
        'Avoid harsh scrubs, direct sun exposure, steam/sauna, and picking treated areas for 5–7 days after procedures.',
      ];

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(cardTitle)} — ${esc(input.patientName)}</title>
<style>
  @page { size: A5 landscape; margin: 10mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
    color: #0f172a;
    background: #ffffff;
    font-size: 11px;
    line-height: 1.45;
  }
  .card {
    border: 1.5px solid #cbd5e1;
    border-radius: 10px;
    overflow: hidden;
    max-width: 190mm;
    margin: 0 auto;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 16px;
    background: ${accentLight};
    border-bottom: 1.5px solid ${accentBorder};
  }
  .clinic-name {
    font-size: 15px;
    font-weight: 800;
    color: #0f172a;
    margin: 0;
  }
  .card-title {
    font-size: 11px;
    font-weight: 700;
    color: ${accent};
    text-transform: uppercase;
    letter-spacing: 0.06em;
    margin-top: 2px;
  }
  .visit-pill {
    text-align: right;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11px;
    color: #334155;
  }
  .body {
    display: grid;
    grid-template-columns: 1fr 148px;
    gap: 16px;
    padding: 14px 16px;
  }
  .patient-box {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px 14px;
    padding: 8px 10px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    margin-bottom: 10px;
  }
  .field-label {
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #64748b;
    font-weight: 700;
  }
  .field-val {
    font-size: 11.5px;
    font-weight: 600;
    color: #0f172a;
  }
  .alert-box {
    margin-bottom: 10px;
    padding: 6px 10px;
    background: #fff1f2;
    border: 1px solid #fecdd3;
    border-radius: 6px;
    color: #9f1239;
    font-size: 10.5px;
    font-weight: 600;
  }
  .section-title {
    font-size: 10px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: ${accent};
    margin: 0 0 5px 0;
  }
  .guidance-list {
    margin: 0;
    padding-left: 16px;
    color: #334155;
    font-size: 10.5px;
  }
  .guidance-list li {
    margin-bottom: 4px;
  }
  .custom-notes {
    margin-top: 8px;
    padding: 7px 10px;
    border-left: 3px solid ${accent};
    background: #f8fafc;
    font-size: 10.5px;
    white-space: pre-wrap;
  }
  .qr-panel {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 10px;
    border: 1px solid ${accentBorder};
    border-radius: 8px;
    background: ${accentLight};
  }
  .qr-panel img {
    width: 120px;
    height: 120px;
    border-radius: 6px;
    background: #ffffff;
    padding: 4px;
    border: 1px solid #e2e8f0;
  }
  .qr-caption {
    margin-top: 6px;
    font-size: 9.5px;
    font-weight: 700;
    color: ${accent};
  }
  .qr-sub {
    margin-top: 3px;
    font-size: 8.5px;
    color: #475569;
    line-height: 1.3;
  }
  .footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 16px;
    border-top: 1px solid #e2e8f0;
    background: #f8fafc;
    font-size: 9.5px;
    color: #475569;
  }
</style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div>
        <h1 class="clinic-name">${esc(input.clinicName || 'Specialty Care Clinic')}</h1>
        <div class="card-title">${esc(cardTitle)}</div>
      </div>
      <div class="visit-pill">
        <div><strong>${esc(input.visitNumber)}</strong></div>
        <div>${esc(input.visitDate)}</div>
      </div>
    </div>

    <div class="body">
      <div>
        <div class="patient-box">
          <div>
            <div class="field-label">Patient</div>
            <div class="field-val">${esc(input.patientName)}</div>
          </div>
          <div>
            <div class="field-label">MRN / Age</div>
            <div class="field-val">${esc(input.patientMrn || 'Walk-In')}${input.patientAgeGender ? ` · ${esc(input.patientAgeGender)}` : ''}</div>
          </div>
          <div>
            <div class="field-label">Attending Specialist</div>
            <div class="field-val">${esc(input.doctorName || '—')}</div>
          </div>
          <div>
            <div class="field-label">${isDental ? 'Clinical Impression' : 'Diagnosis / Phototype'}</div>
            <div class="field-val">${esc(input.diagnosis || input.chiefComplaint || 'Routine Specialty Consult')}${input.fitzpatrickLabel ? ` · Fitz ${esc(input.fitzpatrickLabel)}` : ''}</div>
          </div>
        </div>

        ${input.medicalAlerts ? `<div class="alert-box">Medical Alert: ${esc(input.medicalAlerts)}</div>` : ''}

        <div class="section-title">${isDental ? 'Post-Visit Oral Care & Instructions' : 'Daily Skincare Regimen & Aftercare'}</div>
        <ul class="guidance-list">
          ${defaultGuidance.map((item) => `<li>${esc(item)}</li>`).join('')}
        </ul>

        ${input.aftercareNotes ? `<div class="custom-notes"><strong>Doctor's Notes:</strong> ${esc(input.aftercareNotes)}</div>` : ''}
      </div>

      <div class="qr-panel">
        <img src="${qrDataUrl}" alt="Patient Portal QR Code" />
        <div class="qr-caption">Patient Care Portal</div>
        <div class="qr-sub">${esc(subtitle)}</div>
      </div>
    </div>

    <div class="footer">
      <div>${input.followUpDate ? `<strong>Next Follow-Up:</strong> ${esc(input.followUpDate)}` : 'Keep this card for your next follow-up visit.'}</div>
      <div>${input.clinicPhone ? `Helpline: ${esc(input.clinicPhone)}` : 'Digital Care Card · No Login Required'}</div>
    </div>
  </div>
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

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  }, 250);
}
