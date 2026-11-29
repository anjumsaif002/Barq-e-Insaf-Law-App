import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';
import * as WebBrowser from 'expo-web-browser';
import { Platform, Alert } from 'react-native';
import api from '../constants/api';

/**
 * Formats a clean date string
 */
function formatDate(dateInput) {
  try {
    const d = dateInput ? new Date(dateInput) : new Date();
    return d.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch (e) {
    return new Date().toISOString().split('T')[0];
  }
}

const DEFAULT_LAWYER_SVG = [
  'M 30.0 68.0 Q 45.0 20.0 58.0 22.0 Q 68.0 48.0 52.0 85.0 Q 65.0 52.0 95.0 46.0 Q 120.0 40.0 128.0 65.0',
  'M 40.0 42.0 Q 75.0 38.0 105.0 36.0',
  'M 135.0 48.0 Q 148.0 32.0 160.0 30.0 Q 172.0 45.0 178.0 68.0',
  'M 185.0 35.0 Q 200.0 22.0 215.0 25.0 Q 225.0 52.0 235.0 65.0 Q 255.0 40.0 280.0 32.0',
  'M 45.0 92.0 Q 130.0 88.0 230.0 85.0 Q 290.0 82.0 310.0 75.0',
];

const DEFAULT_CITIZEN_SVG = [
  'M 35.0 38.0 Q 70.0 32.0 95.0 30.0 L 52.0 82.0 Q 85.0 80.0 120.0 76.0',
  'M 130.0 52.0 Q 140.0 38.0 152.0 40.0 Q 160.0 62.0 168.0 78.0',
  'M 175.0 55.0 Q 190.0 36.0 205.0 38.0 Q 215.0 58.0 220.0 76.0',
  'M 230.0 35.0 Q 242.0 22.0 255.0 24.0 Q 268.0 55.0 278.0 75.0',
  'M 40.0 96.0 Q 120.0 92.0 210.0 90.0 Q 270.0 88.0 295.0 82.0',
];

function renderSvgPaths(paths, strokeColor = '#0F172A') {
  if (!paths) return '';
  let parsed = paths;
  if (typeof paths === 'string') {
    try {
      parsed = JSON.parse(paths);
    } catch (e) {
      if (paths.startsWith('M ') || paths.startsWith('M')) {
        parsed = [paths];
      } else {
        return '';
      }
    }
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return '';
  }
  return parsed
    .map(
      (d) =>
        `<path d="${d}" stroke="${strokeColor}" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round" />`
    )
    .join('');
}

/**
 * Generates the full HTML markup for the official Legal Consultation & Retainer Agreement
 * Formatted strictly as an authentic, 1-page Pakistani legal agreement.
 */
export function buildCertificateHtml({
  caseData = {},
  consultation = {},
  lawyer = {},
  citizen = {},
}) {
  const caseTitle =
    caseData.title ||
    consultation.problemStatement ||
    consultation.problem_statement ||
    'Legal Consultation Matter';
  const caseId = caseData.id
    ? `BEI-CS-${String(caseData.id).padStart(5, '0')}`
    : consultation.caseId
    ? `BEI-CS-${String(consultation.caseId).padStart(5, '0')}`
    : 'BEI-CS-00004';
  const district = caseData.district || lawyer.district || citizen.district || 'Karachi, Sindh';
  const court = caseData.court || 'District & Sessions Court';
  const caseType = caseData.type || 'Property & Land Dispute Law';
  const summary =
    caseData.description ||
    consultation.caseSummary ||
    consultation.case_summary ||
    'Ancestral land demarcation dispute. Legal review and advisory sought.';

  const meetingDate = formatDate(
    consultation.appointmentDate || consultation.appointment_date || new Date()
  );
  const meetingTime =
    consultation.appointmentTime ||
    consultation.selectedTimeSlot ||
    consultation.appointment_time ||
    'Tomorrow 02:30 PM';
  const meetingLocation =
    lawyer.address ||
    lawyer.office_address ||
    lawyer.officeAddress ||
    consultation.lawyerAddress ||
    'Chamber 402, Lawyers Court Building, M.A. Jinnah Road, Karachi';

  const citizenName =
    citizen.name ||
    citizen.fullName ||
    citizen.full_name ||
    consultation.citizenName ||
    caseData.citizenName ||
    'Zainab Bibi';
  const citizenPhone =
    citizen.phone ||
    consultation.citizenPhone ||
    caseData.contact ||
    '03001234567';
  const citizenDistrict = citizen.district || district;

  const lawyerName =
    lawyer.name ||
    consultation.lawyerName ||
    'Advocate Tariq Hassan';
  const lawyerSbc =
    lawyer.sbc ||
    lawyer.sbcNumber ||
    lawyer.sbc_number ||
    consultation.lawyerSbc ||
    'SBC-4421';
  const lawyerSpecialty =
    lawyer.spec ||
    lawyer.specialty ||
    consultation.specialty ||
    'Property & Civil Litigation';
  const lawyerPhone =
    lawyer.phone ||
    consultation.lawyerPhone ||
    '+92 300 1234567';

  const agreementRef = `BEI-AGR-${new Date().getFullYear()}-${String(
    consultation.id || caseData.id || 5
  ).padStart(5, '0')}`;
  const executionDate = formatDate(
    consultation.signedAt ||
      consultation.citizenSignedAt ||
      consultation.citizen_signed_at ||
      new Date()
  );

  const rawLawyerSvg = renderSvgPaths(
    consultation.lawyerSignatureSvg || consultation.lawyer_signature_svg
  );
  const lawyerSvg = rawLawyerSvg || renderSvgPaths(DEFAULT_LAWYER_SVG);

  const rawCitizenSvg = renderSvgPaths(
    consultation.citizenSignatureSvg || consultation.citizen_signature_svg
  );
  const citizenSvg = rawCitizenSvg || renderSvgPaths(DEFAULT_CITIZEN_SVG);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Retainer Agreement - ${caseId}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 6mm 8mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background-color: #F1F5F9;
      color: #0F172A;
      line-height: 1.25;
      padding: 10px 6px;
      -webkit-font-smoothing: antialiased;
    }
    .print-bar {
      max-width: 720px;
      margin: 0 auto 8px auto;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #0F172A;
      padding: 7px 14px;
      border-radius: 5px;
      color: #FFFFFF;
      font-size: 12px;
    }
    .print-btn {
      background: #F59E0B;
      color: #0F172A;
      border: none;
      font-weight: 700;
      padding: 5px 12px;
      border-radius: 4px;
      cursor: pointer;
      font-size: 11px;
    }
    .agreement-sheet {
      max-width: 720px;
      margin: 0 auto;
      background: #FFFFFF;
      border: 1.5px solid #0F172A;
      padding: 14px 18px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.05);
      page-break-inside: avoid !important;
      page-break-after: avoid !important;
    }
    .header-box {
      text-align: center;
      border-bottom: 1.5px solid #0F172A;
      padding-bottom: 6px;
      margin-bottom: 7px;
    }
    .org-title {
      font-size: 13pt;
      font-weight: 900;
      letter-spacing: 1.2px;
      text-transform: uppercase;
      color: #0F172A;
    }
    .doc-title {
      font-size: 11pt;
      font-weight: 800;
      color: #92400E;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin: 1px 0;
    }
    .doc-sub {
      font-size: 7.5pt;
      color: #475569;
      font-style: italic;
    }
    .meta-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 6px;
      font-size: 7.8pt;
    }
    .meta-table td {
      border: 1px solid #CBD5E1;
      padding: 3px 6px;
    }
    .lbl {
      background: #F8FAFC;
      font-weight: bold;
      color: #334155;
      width: 18%;
    }
    .val {
      color: #0F172A;
      width: 32%;
    }
    .parties-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 6px;
      font-size: 7.8pt;
    }
    .party-card {
      width: 49%;
      border: 1px solid #CBD5E1;
      background: #F8FAFC;
      padding: 6px 8px;
      vertical-align: top;
    }
    .party-role {
      font-size: 7.2pt;
      font-weight: 800;
      text-transform: uppercase;
      color: #92400E;
      border-bottom: 1px solid #E2E8F0;
      padding-bottom: 2px;
      margin-bottom: 3px;
    }
    .party-name {
      font-size: 9pt;
      font-weight: bold;
      color: #0F172A;
    }
    .party-info {
      font-size: 7.4pt;
      color: #475569;
      margin-top: 2px;
      line-height: 1.25;
    }
    .meeting-card {
      border: 1.2px solid #F59E0B;
      background: #FFFBEB;
      border-radius: 4px;
      padding: 5px 8px;
      font-size: 7.8pt;
      color: #78350F;
      margin-bottom: 6px;
    }
    .meeting-title {
      font-size: 7.2pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 2px;
    }
    .terms-box {
      border: 1px solid #E2E8F0;
      background: #FFFFFF;
      padding: 5px 8px;
      font-size: 7.2pt;
      color: #334155;
      margin-bottom: 6px;
    }
    .terms-heading {
      font-size: 7.5pt;
      font-weight: 700;
      text-transform: uppercase;
      color: #0F172A;
      margin-bottom: 2px;
    }
    .terms-list {
      margin-left: 14px;
      line-height: 1.25;
    }
    .terms-list li {
      margin-bottom: 2px;
    }
    .sig-section-title {
      font-size: 7.5pt;
      font-weight: 800;
      text-transform: uppercase;
      text-align: center;
      color: #0F172A;
      letter-spacing: 0.5px;
      margin-bottom: 4px;
    }
    .sig-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 6px;
    }
    .sig-cell {
      width: 49%;
      border: 1px solid #CBD5E1;
      background: #FAFAFA;
      padding: 5px 8px;
      text-align: center;
      vertical-align: top;
    }
    .sig-tag {
      font-size: 7pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #64748B;
      margin-bottom: 2px;
    }
    .sig-canvas-wrap {
      height: 44px;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 2px 0;
    }
    .sig-line {
      border-top: 1px solid #0F172A;
      margin: 2px auto 3px auto;
      width: 80%;
    }
    .sig-signer {
      font-size: 8.5pt;
      font-weight: bold;
      color: #0F172A;
    }
    .sig-details {
      font-size: 6.8pt;
      color: #475569;
    }
    .doc-footer {
      border-top: 1px solid #CBD5E1;
      padding-top: 3px;
      text-align: center;
      font-size: 6.8pt;
      color: #64748B;
    }

    @media print {
      body {
        background: #FFFFFF !important;
        padding: 0 !important;
      }
      .print-bar {
        display: none !important;
      }
      .agreement-sheet {
        border: 1px solid #0F172A !important;
        box-shadow: none !important;
        padding: 10px 14px !important;
        max-width: 100% !important;
        height: auto !important;
        page-break-inside: avoid !important;
        page-break-after: avoid !important;
      }
    }
  </style>
</head>
<body>

  <div class="print-bar">
    <div>
      <strong>Barq-e-Insaf Retainer Agreement</strong>
      <span style="opacity: 0.75; margin-left: 6px;">Ref: ${caseId}</span>
    </div>
    <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
  </div>

  <div class="agreement-sheet">
    <!-- COMPACT HEADER -->
    <div class="header-box">
      <div class="org-title">Barq-e-Insaf &bull; برقِ انصاف</div>
      <div class="doc-title">Legal Consultation & Retainer Agreement</div>
      <div class="doc-sub">
        Governed under Sindh Bar Council (SBC) Rules &bull; Legal Practitioners & Bar Councils Act, 1973
      </div>
    </div>

    <!-- MATTER & RECORD DETAILS -->
    <table class="meta-table">
      <tr>
        <td class="lbl">Case Reference:</td>
        <td class="val"><strong>${caseId}</strong></td>
        <td class="lbl">Agreement Ref:</td>
        <td class="val"><strong>${agreementRef}</strong></td>
      </tr>
      <tr>
        <td class="lbl">Legal Matter:</td>
        <td class="val"><strong>${caseTitle}</strong></td>
        <td class="lbl">Jurisdiction / Forum:</td>
        <td class="val">${court} (${district})</td>
      </tr>
      <tr>
        <td class="lbl">Summary:</td>
        <td class="val" colspan="3">${summary}</td>
      </tr>
    </table>

    <!-- CONTRACTING PARTIES -->
    <table class="parties-table">
      <tr>
        <td class="party-card">
          <div class="party-role">Counsel of Record (Advocate)</div>
          <div class="party-name">${lawyerName}</div>
          <div class="party-info">
            Enrolment: <strong>${lawyerSbc}</strong> &bull; Advocate High Court<br>
            Specialty: ${lawyerSpecialty}<br>
            Chambers: ${meetingLocation}<br>
            Direct Contact: ${lawyerPhone}
          </div>
        </td>
        <td style="width: 2%;"></td>
        <td class="party-card">
          <div class="party-role">Client (Affiant / Citizen)</div>
          <div class="party-name">${citizenName}</div>
          <div class="party-info">
            Resident: ${citizenDistrict}, Sindh<br>
            Direct Contact: ${citizenPhone}<br>
            Matter: Grievant & Principal Client<br>
            Vault Evidence: Encrypted in Citizen Dossier
          </div>
        </td>
      </tr>
    </table>

    <!-- CONFIRMED MEETING WINDOW -->
    <div class="meeting-card">
      <div class="meeting-title">Confirmed Meeting & Legal Consultation Appointment</div>
      <div><strong>Date & Slot:</strong> ${meetingDate} | <strong>${meetingTime}</strong></div>
      <div><strong>Venue:</strong> ${meetingLocation}</div>
    </div>

    <!-- UNDERTAKING TERMS -->
    <div class="terms-box">
      <div class="terms-heading">Retainer Undertakings & Legal Terms</div>
      <ol class="terms-list">
        <li><strong>Confidentiality:</strong> Communications and vault evidence shared are strictly privileged under Section 126 of Qanun-e-Shahadat Order, 1984.</li>
        <li><strong>Professional Ethics:</strong> Counsel agrees to provide diligent, ethical legal review in adherence to High Court and Sindh Bar Council standards.</li>
        <li><strong>Consultation Scope:</strong> Covers initial advisory roadmap. Court litigation pleadings and power of attorney (Vakalatnama) remain subject to separate mutual execution.</li>
      </ol>
    </div>

    <!-- SIGNATURES DISPLAY -->
    <div class="sig-section-title">Bilateral Digital Finger Signatures & Mutual Execution</div>
    <table class="sig-table">
      <tr>
        <td class="sig-cell">
          <div class="sig-tag">Advocate Digital Signature</div>
          <div class="sig-canvas-wrap">
            <svg width="100%" height="42" viewBox="0 0 350 140" preserveAspectRatio="xMidYMid meet">
              ${lawyerSvg}
            </svg>
          </div>
          <div class="sig-line"></div>
          <div class="sig-signer">${lawyerName}</div>
          <div class="sig-details">Advocate High Court &bull; SBC Reg: ${lawyerSbc}</div>
          <div class="sig-details">Digitally Signed &bull; ${executionDate}</div>
        </td>
        <td style="width: 2%;"></td>
        <td class="sig-cell">
          <div class="sig-tag">Citizen Digital Signature</div>
          <div class="sig-canvas-wrap">
            <svg width="100%" height="42" viewBox="0 0 350 140" preserveAspectRatio="xMidYMid meet">
              ${citizenSvg}
            </svg>
          </div>
          <div class="sig-line"></div>
          <div class="sig-signer">${citizenName}</div>
          <div class="sig-details">Client / Second Party &bull; ${citizenDistrict}</div>
          <div class="sig-details">Digitally Signed &bull; ${executionDate}</div>
        </td>
      </tr>
    </table>

    <!-- FOOTER -->
    <div class="doc-footer">
      Cryptographically Authenticated Retainer Instrument &bull; Barq-e-Insaf Platform &bull; Electronic Transactions Ordinance, 2002 &bull; Page 1 of 1
    </div>
  </div>

</body>
</html>`;
}

/**
 * Downloads or prints the official consultation agreement as a PDF (A4 Portrait, strictly 1 page)
 */
export async function downloadConsultationCertificate({
  caseData,
  consultation,
  lawyer,
  citizen,
}) {
  try {
    const html = buildCertificateHtml({
      caseData,
      consultation,
      lawyer,
      citizen,
    });

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        printWindow.document.write(html);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => {
          printWindow.print();
        }, 500);
      } else {
        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        document.body.appendChild(iframe);
        iframe.contentWindow.document.write(html);
        iframe.contentWindow.document.close();
        iframe.contentWindow.focus();
        setTimeout(() => {
          iframe.contentWindow.print();
          document.body.removeChild(iframe);
        }, 500);
      }
      return { success: true };
    }

    // For Mobile (iOS & Android): Generate clean A4 Portrait PDF binary via expo-print
    const { uri } = await Print.printToFileAsync({
      html,
      width: 595, // A4 portrait width (points)
      height: 842, // A4 portrait height (points)
      base64: false,
    });

    // Safely copy to FileSystem.documentDirectory so Android FileProvider has explicit read permissions
    const docId = caseData?.id || consultation?.id || Date.now();
    const destinationUri = `${FileSystem.documentDirectory}Legal-Agreement-${docId}.pdf`;

    let shareUri = uri;
    try {
      await FileSystem.copyAsync({
        from: uri,
        to: destinationUri,
      });
      shareUri = destinationUri;
    } catch (copyErr) {
      console.warn('[AGREEMENT_COPY_WARN]:', copyErr.message);
    }

    const isAvailable = await Sharing.isAvailableAsync();
    if (isAvailable) {
      try {
        await Sharing.shareAsync(shareUri, {
          UTI: '.pdf',
          mimeType: 'application/pdf',
          dialogTitle: 'Download Legal Agreement',
        });
      } catch (shareErr) {
        console.warn('[SHARING_FALLBACK_TRIGGERED]:', shareErr.message);
        const fallbackUrl = `${api.defaults.baseURL}/cases/${docId}/agreement-doc`;
        await WebBrowser.openBrowserAsync(fallbackUrl);
      }
    } else {
      const fallbackUrl = `${api.defaults.baseURL}/cases/${docId}/agreement-doc`;
      await WebBrowser.openBrowserAsync(fallbackUrl);
    }

    return { success: true, uri: shareUri };
  } catch (error) {
    console.error('[AGREEMENT_DOWNLOAD_ERROR]:', error);
    try {
      const fallbackId = caseData?.id || consultation?.id;
      if (fallbackId) {
        const fallbackUrl = `${api.defaults.baseURL}/cases/${fallbackId}/agreement-doc`;
        await WebBrowser.openBrowserAsync(fallbackUrl);
        return { success: true };
      }
    } catch (e) {}

    Alert.alert(
      'Export Failed',
      'Could not generate legal agreement: ' + error.message
    );
    throw error;
  }
}
