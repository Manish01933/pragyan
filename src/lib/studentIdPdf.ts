import type { StudentRegistration } from '../types/classroom';

const A4_PX_W = 1240;
const A4_PX_H = 1754;
const A4_PT_W = 595.28;
const A4_PT_H = 841.89;

const FONT_SANS = '"Inter", "Noto Sans Devanagari", "Noto Sans Gurmukhi", "Segoe UI", system-ui, sans-serif';
const FONT_DISPLAY = '"Plus Jakarta Sans", "Inter", "Noto Sans Devanagari", system-ui, sans-serif';

export interface GeneratedPdfResult {
  blob: Blob;
  url: string;
  filename: string;
  previewDataUrl: string;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['—'];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function formatReadableDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function formatReadableTime(ms: number): string {
  const dt = new Date(ms);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawFieldBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  labelEn: string,
  labelHi: string,
  value: string,
  accentColor = '#0f172a'
) {
  drawRoundedRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.font = `700 21px ${FONT_SANS}`;
  ctx.fillText(`${labelEn}  (${labelHi})`, x + 22, y + 34);

  ctx.fillStyle = accentColor;
  ctx.font = `800 30px ${FONT_DISPLAY}`;
  const lines = wrapCanvasText(ctx, value || '—', w - 44).slice(0, 2);
  lines.forEach((line, idx) => {
    ctx.fillText(line, x + 22, y + 76 + idx * 36);
  });
}

function drawSectionHeading(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  numberLabel: string,
  title: string
) {
  drawRoundedRect(ctx, x, y, 42, 42, 10);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.fillStyle = '#fbbf24';
  ctx.font = `800 24px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.fillText(numberLabel, x + 21, y + 30);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#0f172a';
  ctx.font = `800 28px ${FONT_DISPLAY}`;
  ctx.fillText(title, x + 58, y + 31);

  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y + 54);
  ctx.lineTo(x + w, y + 54);
  ctx.stroke();
}

export function renderStudentIdFormCanvas(
  reg: StudentRegistration,
  pageInfo?: { pageNumber: number; totalPages: number }
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = A4_PX_W;
  canvas.height = A4_PX_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas for PDF rendering.');
  }

  // Crisp pure white A4 paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, A4_PX_W, A4_PX_H);

  // Subtle outer certificate border
  drawRoundedRect(ctx, 36, 36, A4_PX_W - 72, A4_PX_H - 72, 20);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 5;
  ctx.stroke();

  drawRoundedRect(ctx, 48, 48, A4_PX_W - 96, A4_PX_H - 96, 14);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Official Top Header Banner
  const headerGrad = ctx.createLinearGradient(52, 52, A4_PX_W - 52, 250);
  headerGrad.addColorStop(0, '#0f172a');
  headerGrad.addColorStop(1, '#1e293b');
  drawRoundedRect(ctx, 56, 56, A4_PX_W - 112, 208, 12);
  ctx.fillStyle = headerGrad;
  ctx.fill();

  // Gold accent bottom line on header
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(56, 256, A4_PX_W - 112, 8);

  // Crest Monogram
  drawRoundedRect(ctx, 92, 96, 122, 122, 22);
  ctx.fillStyle = '#f59e0b';
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = `900 54px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.fillText('GG', 153, 174);
  ctx.textAlign = 'left';

  // Brand Title
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 52px ${FONT_DISPLAY}`;
  ctx.fillText('GURUGYAN AI', 244, 142);

  ctx.fillStyle = '#fbbf24';
  ctx.font = `700 22px ${FONT_SANS}`;
  ctx.fillText('SMART BANO, SEEKHTE RAHO!  ·  PERSONAL AI TUTOR', 244, 178);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = `600 22px ${FONT_SANS}`;
  ctx.fillText('OFFICIAL STUDENT ID REGISTRATION FORM', 244, 218);

  // Verified Badge on right of header
  drawRoundedRect(ctx, A4_PX_W - 290, 98, 200, 114, 14);
  ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#fde68a';
  ctx.font = `700 18px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.fillText('STUDENT ID NO.', A4_PX_W - 190, 134);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 22px ${FONT_DISPLAY}`;
  ctx.fillText(reg.studentIdCode, A4_PX_W - 190, 172);
  ctx.fillStyle = '#34d399';
  ctx.font = `700 17px ${FONT_SANS}`;
  ctx.fillText(reg.syncedToCloud ? '● VERIFIED RECORD' : '● LOCAL DRAFT', A4_PX_W - 190, 198);
  ctx.textAlign = 'left';

  // Meta Info Strip (Date, Time, Class)
  drawRoundedRect(ctx, 84, 294, A4_PX_W - 168, 72, 12);
  ctx.fillStyle = '#fffbeb';
  ctx.fill();
  ctx.strokeStyle = '#fcd34d';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#78350f';
  ctx.font = `700 22px ${FONT_SANS}`;
  ctx.fillText(`Registration Date: ${formatReadableDate(reg.registrationDate)} (${reg.registrationDate})`, 112, 338);
  ctx.textAlign = 'right';
  const timeStr = formatReadableTime(reg.createdAtMs);
  ctx.fillText(timeStr ? `Time: ${timeStr}` : `Class: ${reg.className}`, A4_PX_W - 112, 338);
  ctx.textAlign = 'left';

  // Section 1: Student Details
  const contentX = 84;
  const contentW = A4_PX_W - 168;
  const halfW = (contentW - 24) / 2;

  drawSectionHeading(ctx, contentX, 404, contentW, '1', 'Student Personal Details  (छात्र विवरण)');
  drawFieldBox(ctx, contentX, 478, contentW, 118, 'Student Full Name', 'छात्र का नाम', reg.studentName, '#0f172a');
  drawFieldBox(ctx, contentX, 616, halfW, 112, 'Class / Grade', 'कक्षा', reg.className, '#0369a1');
  drawFieldBox(ctx, contentX + halfW + 24, 616, halfW, 112, 'Age', 'उम्र', `${reg.age} Years`, '#0f172a');
  drawFieldBox(ctx, contentX, 748, contentW, 124, 'School / College Name', 'स्कूल का नाम', reg.schoolName, '#0f172a');

  // Section 2: Parents & Contact Details
  drawSectionHeading(ctx, contentX, 916, contentW, '2', 'Parents & Contact Details  (अभिभावक व मोबाइल नंबर)');
  drawFieldBox(ctx, contentX, 990, halfW, 118, "Father's Name", 'पिता का नाम', reg.fatherName);
  drawFieldBox(ctx, contentX + halfW + 24, 990, halfW, 118, "Mother's Name", 'माता का नाम', reg.motherName);
  drawFieldBox(ctx, contentX, 1128, contentW, 112, 'Mobile Number', 'मोबाइल नंबर', reg.mobileNo, '#065f46');

  // Section 3: Location Details
  drawSectionHeading(ctx, contentX, 1280, contentW, '3', 'Residential Location  (शहर व राज्य)');
  drawFieldBox(ctx, contentX, 1354, halfW, 112, 'City / Town', 'शहर', reg.city);
  drawFieldBox(ctx, contentX + halfW + 24, 1354, halfW, 112, 'State', 'राज्य', reg.state);

  // Digital Student ID Card Cutout Strip at bottom
  const cardY = 1502;
  drawRoundedRect(ctx, contentX, cardY, contentW, 138, 16);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Avatar Initial Circle
  const initial = (reg.studentName.trim()[0] || 'S').toUpperCase();
  ctx.beginPath();
  ctx.arc(contentX + 74, cardY + 69, 44, 0, Math.PI * 2);
  ctx.fillStyle = '#f59e0b';
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = `900 46px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.fillText(initial, contentX + 74, cardY + 86);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#fbbf24';
  ctx.font = `700 18px ${FONT_SANS}`;
  ctx.fillText('GURUGYAN AI · DIGITAL STUDENT IDENTITY CARD', contentX + 144, cardY + 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 32px ${FONT_DISPLAY}`;
  ctx.fillText(reg.studentName.slice(0, 32), contentX + 144, cardY + 82);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `600 20px ${FONT_SANS}`;
  ctx.fillText(`${reg.className}  ·  ${reg.city}, ${reg.state}  ·  Ph: ${reg.mobileNo}`, contentX + 144, cardY + 114);

  // Footer
  ctx.fillStyle = '#64748b';
  ctx.font = `600 19px ${FONT_SANS}`;
  ctx.fillText('Generated electronically by GuruGyan AI Admin Portal · Official Record', contentX, 1684);
  if (pageInfo) {
    ctx.textAlign = 'right';
    ctx.fillText(`Page ${pageInfo.pageNumber} of ${pageInfo.totalPages}`, A4_PX_W - 84, 1684);
    ctx.textAlign = 'left';
  }

  return canvas;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function buildMultiPageJpegPdf(pages: Array<{ jpegBytes: Uint8Array; width: number; height: number }>): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;
  const offsets: number[] = [0]; // object 0 placeholder

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    offset += bytes.length;
  };
  const pushStr = (s: string) => pushBytes(encoder.encode(s));
  const startObj = (objNum: number) => {
    offsets[objNum] = offset;
    pushStr(`${objNum} 0 obj\n`);
  };
  const endObj = () => pushStr('\nendobj\n');

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // Object numbering:
  // 1: Catalog
  // 2: Pages
  // For each page i (0..N-1):
  //   imgObj = 3 + i*3
  //   contentObj = 4 + i*3
  //   pageObj = 5 + i*3
  const pageObjIds = pages.map((_, i) => 5 + i * 3);

  startObj(1);
  pushStr('<< /Type /Catalog /Pages 2 0 R >>');
  endObj();

  startObj(2);
  pushStr(`<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`);
  endObj();

  pages.forEach((pg, i) => {
    const imgObj = 3 + i * 3;
    const contentObj = 4 + i * 3;
    const pageObj = 5 + i * 3;
    const imgName = `/Im${i + 1}`;

    startObj(imgObj);
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${pg.width} /Height ${pg.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.jpegBytes.length} >>\nstream\n`
    );
    pushBytes(pg.jpegBytes);
    pushStr('\nendstream');
    endObj();

    const contentStream = `q\n${A4_PT_W.toFixed(2)} 0 0 ${A4_PT_H.toFixed(2)} 0 0 cm\n${imgName} Do\nQ`;
    startObj(contentObj);
    pushStr(`<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream`);
    endObj();

    startObj(pageObj);
    pushStr(
      `<< /Type /Page /Parent 2 0 R /Resources << /XObject << ${imgName} ${imgObj} 0 R >> >> /MediaBox [0 0 ${A4_PT_W.toFixed(2)} ${A4_PT_H.toFixed(2)}] /Contents ${contentObj} 0 R >>`
    );
    endObj();
  });

  const totalObjects = offsets.length;
  const xrefOffset = offset;
  pushStr(`xref\n0 ${totalObjects}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < totalObjects; i++) {
    const padded = String(offsets[i]).padStart(10, '0');
    pushStr(`${padded} 00000 n \n`);
  }

  pushStr(`trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  const blobParts: BlobPart[] = chunks.map(
    (c) => c.buffer.slice(c.byteOffset, c.byteOffset + c.byteLength) as ArrayBuffer
  );
  return new Blob(blobParts, { type: 'application/pdf' });
}

export function generateStudentIdPdf(reg: StudentRegistration): GeneratedPdfResult {
  const canvas = renderStudentIdFormCanvas(reg);
  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.9);
  const jpegBytes = dataUrlToUint8Array(jpegDataUrl);
  const blob = buildMultiPageJpegPdf([
    { jpegBytes, width: canvas.width, height: canvas.height },
  ]);
  const url = URL.createObjectURL(blob);
  const safeName = reg.studentName.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 32) || 'Student';
  return {
    blob,
    url,
    filename: `GuruGyan_StudentID_${safeName}_${reg.registrationDate}.pdf`,
    previewDataUrl: jpegDataUrl,
  };
}

export function generateDateBatchPdf(
  dateLabel: string,
  registrations: StudentRegistration[]
): GeneratedPdfResult {
  const pages = registrations.map((reg, idx) => {
    const canvas = renderStudentIdFormCanvas(reg, {
      pageNumber: idx + 1,
      totalPages: registrations.length,
    });
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    return {
      dataUrl,
      jpegBytes: dataUrlToUint8Array(dataUrl),
      width: canvas.width,
      height: canvas.height,
    };
  });
  const blob = buildMultiPageJpegPdf(
    pages.map((p) => ({ jpegBytes: p.jpegBytes, width: p.width, height: p.height }))
  );
  const url = URL.createObjectURL(blob);
  const safeDate = dateLabel.replace(/[^0-9\-a-zA-Z]+/g, '_');
  return {
    blob,
    url,
    filename: `GuruGyan_Student_Forms_${safeDate}_${registrations.length}students.pdf`,
    previewDataUrl: pages[0]?.dataUrl || '',
  };
}

export function downloadPdfBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}
