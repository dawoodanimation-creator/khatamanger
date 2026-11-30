import type { Customer } from '../models/customer';
import type { Language, ProfileSettings } from '../models/ledger';
import type { HistoryEntry } from './balance';
import { localDate } from './dates';
import { formatMoney } from './numberFormat';
import type { NumberFormatMode } from './uiPrefs';

function base64ToUint8Array(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Wrap one or more JPEG page canvases (A4 595.28 x 841.89 pt) into a valid PDF 1.4 Blob.
 * Zero external dependencies; preserves exact browser text shaping (including Urdu Nastaliq).
 */
function buildPdfFromJpegPages(pages: Array<{ bytes: Uint8Array; width: number; height: number }>): Blob {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let byteLen = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    byteLen += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    byteLen += b.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // Object 1: Catalog, Object 2: Pages, then 3 objs per page (Page, Content, Image)
  const pageCount = pages.length;
  const pageObjNums: number[] = [];
  for (let i = 0; i < pageCount; i++) {
    pageObjNums.push(3 + i * 3);
  }

  offsets.push(byteLen);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets.push(byteLen);
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map(n => `${n} 0 R`).join(' ')}] /Count ${pageCount} >>\nendobj\n`);

  const A4_W = 595.28;
  const A4_H = 841.89;

  for (let i = 0; i < pageCount; i++) {
    const { bytes, width, height } = pages[i];
    const pageNum = 3 + i * 3;
    const contentNum = pageNum + 1;
    const imgNum = pageNum + 2;

    offsets.push(byteLen);
    pushStr(
      `${pageNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_W} ${A4_H}] /Resources << /XObject << /Im0 ${imgNum} 0 R >> >> /Contents ${contentNum} 0 R >>\nendobj\n`
    );

    const streamCmd = `q\n${A4_W} 0 0 ${A4_H} 0 0 cm\n/Im0 Do\nQ\n`;
    offsets.push(byteLen);
    pushStr(`${contentNum} 0 obj\n<< /Length ${streamCmd.length} >>\nstream\n${streamCmd}endstream\nendobj\n`);

    offsets.push(byteLen);
    pushStr(
      `${imgNum} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`
    );
    pushBytes(bytes);
    pushStr('\nendstream\nendobj\n');
  }

  const xrefOffset = byteLen;
  const totalObjs = 2 + pageCount * 3;
  pushStr(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= totalObjs; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const merged = new Uint8Array(byteLen);
  let cursor = 0;
  for (const c of chunks) {
    merged.set(c, cursor);
    cursor += c.length;
  }
  return new Blob([merged], { type: 'application/pdf' });
}

function loadOptionalImage(src?: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function generateStatementPdfBlob(opts: {
  customer: Customer;
  history: HistoryEntry[];
  currentBalance: number;
  currencyLabel: string;
  numberFormat: NumberFormatMode;
  language: Language;
  profile?: ProfileSettings;
}): Promise<Blob> {
  const { customer, history, currentBalance, currencyLabel, numberFormat, language, profile } = opts;
  const isUrdu = language === 'ur';

  // A4 at ~150 DPI
  const W = 1240;
  const H = 1754;
  const PAD = 72;
  const ROWS_PER_PAGE = 22;

  const qrImg = await loadOptionalImage(profile?.paymentQrDataUrl);
  const chunks: HistoryEntry[][] = [];
  if (history.length === 0) {
    chunks.push([]);
  } else {
    for (let i = 0; i < history.length; i += ROWS_PER_PAGE) {
      chunks.push(history.slice(i, i + ROWS_PER_PAGE));
    }
  }

  const firstDate = history.length > 0 ? localDate(history[0].transaction.date, language) : '-';
  const lastDate = history.length > 0 ? localDate(history[history.length - 1].transaction.date, language) : '-';

  const renderedPages: Array<{ bytes: Uint8Array; width: number; height: number }> = [];

  for (let p = 0; p < chunks.length; p++) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    let y = PAD;

    // Header band
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(PAD, y, W - PAD * 2, 108);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(profile?.shopName?.trim() || 'Khata Manager', PAD + 28, y + 48);
    ctx.font = '20px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#d1fae5';
    const subShop = [profile?.ownerName, profile?.phone].filter(Boolean).join(' • ') || (isUrdu ? 'حساب کی تفصیل' : 'Account Statement');
    ctx.fillText(subShop, PAD + 28, y + 84);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px Inter, system-ui, sans-serif';
    ctx.fillText(isUrdu ? 'اسٹیٹمنٹ' : 'STATEMENT', W - PAD - 28, y + 48);
    ctx.font = '18px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#d1fae5';
    ctx.fillText(`${p + 1} / ${chunks.length}`, W - PAD - 28, y + 84);

    y += 140;

    // Customer & Closing Balance summary box
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.fillRect(PAD, y, W - PAD * 2, 136);
    ctx.strokeRect(PAD, y, W - PAD * 2, 136);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 28px Inter, system-ui, sans-serif';
    ctx.fillText(customer.name, PAD + 24, y + 44);
    ctx.fillStyle = '#475569';
    ctx.font = '20px Inter, system-ui, sans-serif';
    ctx.fillText(customer.phone, PAD + 24, y + 78);
    ctx.fillText(`${isUrdu ? 'مدت' : 'Period'}: ${firstDate} — ${lastDate}`, PAD + 24, y + 112);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#475569';
    ctx.font = '20px Inter, system-ui, sans-serif';
    ctx.fillText(isUrdu ? 'موجودہ بقایا' : 'Closing Balance', W - PAD - 24, y + 40);
    ctx.fillStyle = currentBalance > 0 ? '#b91c1c' : currentBalance < 0 ? '#15803d' : '#0f172a';
    ctx.font = 'bold 34px Inter, system-ui, sans-serif';
    ctx.fillText(formatMoney(currentBalance, currencyLabel, numberFormat), W - PAD - 24, y + 86);
    ctx.fillStyle = '#475569';
    ctx.font = '18px Inter, system-ui, sans-serif';
    const rel = currentBalance > 0 ? (isUrdu ? 'گاہک کے ذمے' : 'Customer owes you') : currentBalance < 0 ? (isUrdu ? 'آپ کے ذمے' : 'You owe customer') : (isUrdu ? 'حساب برابر' : 'Settled');
    ctx.fillText(rel, W - PAD - 24, y + 116);

    y += 166;

    // Table header
    ctx.fillStyle = '#eef2f6';
    ctx.fillRect(PAD, y, W - PAD * 2, 46);
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 19px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(isUrdu ? 'تاریخ' : 'Date', PAD + 16, y + 30);
    ctx.fillText(isUrdu ? 'تفصیل' : 'Details', PAD + 210, y + 30);
    ctx.textAlign = 'right';
    ctx.fillText(isUrdu ? 'رقم' : 'Amount', W - PAD - 240, y + 30);
    ctx.fillText(isUrdu ? 'بقایا' : 'Balance', W - PAD - 16, y + 30);
    y += 46;

    const rows = chunks[p];
    if (rows.length === 0) {
      ctx.fillStyle = '#64748b';
      ctx.font = '22px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isUrdu ? 'کوئی لین دین نہیں' : 'No transactions recorded', W / 2, y + 60);
      y += 100;
    } else {
      for (let r = 0; r < rows.length; r++) {
        const entry = rows[r];
        const tx = entry.transaction;
        const isCredit = tx.kind === 'credit';
        if (r % 2 === 1) {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(PAD, y, W - PAD * 2, 48);
        }
        ctx.strokeStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(PAD, y + 48);
        ctx.lineTo(W - PAD, y + 48);
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = '#0f172a';
        ctx.font = '19px Inter, system-ui, sans-serif';
        ctx.fillText(localDate(tx.date, language), PAD + 16, y + 31);

        const kindLabel = isCredit ? (isUrdu ? 'ادھار دیا' : 'Udhaar Diya') : (isUrdu ? 'ادائیگی ملی' : 'Payment Mili');
        const detail = [kindLabel, tx.category, tx.paymentMethod, tx.note].filter(Boolean).join(' · ');
        const clipped = detail.length > 38 ? `${detail.slice(0, 35)}...` : detail;
        ctx.fillText(clipped, PAD + 210, y + 31);

        ctx.textAlign = 'right';
        ctx.fillStyle = isCredit ? '#b91c1c' : '#15803d';
        ctx.font = 'bold 19px Inter, system-ui, sans-serif';
        ctx.fillText(`${isCredit ? '+' : '-'} ${formatMoney(tx.amountPaisa, currencyLabel, numberFormat)}`, W - PAD - 240, y + 31);

        ctx.fillStyle = '#334155';
        ctx.font = '19px Inter, system-ui, sans-serif';
        ctx.fillText(formatMoney(entry.balancePaisa, currencyLabel, numberFormat), W - PAD - 16, y + 31);

        y += 48;
      }
    }

    // Payment footer on last page
    if (p === chunks.length - 1 && (profile?.paymentNumber || qrImg)) {
      const fy = H - PAD - 150;
      ctx.fillStyle = '#f0fdf4';
      ctx.strokeStyle = '#bbf7d0';
      ctx.fillRect(PAD, fy, W - PAD * 2, 130);
      ctx.strokeRect(PAD, fy, W - PAD * 2, 130);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#166534';
      ctx.font = 'bold 22px Inter, system-ui, sans-serif';
      ctx.fillText(isUrdu ? 'ادائیگی کی تفصیلات' : 'Payment Details', PAD + 24, fy + 44);
      ctx.fillStyle = '#0f172a';
      ctx.font = '22px Inter, system-ui, sans-serif';
      if (profile?.paymentNumber) {
        ctx.fillText(`JazzCash / Easypaisa: ${profile.paymentNumber}`, PAD + 24, fy + 84);
      }
      if (qrImg) {
        ctx.drawImage(qrImg, W - PAD - 122, fy + 15, 100, 100);
      }
    }

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const b64 = dataUrl.split(',')[1] ?? '';
    renderedPages.push({ bytes: base64ToUint8Array(b64), width: W, height: H });
  }

  return buildPdfFromJpegPages(renderedPages);
}
