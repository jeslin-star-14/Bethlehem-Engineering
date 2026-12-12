import { BRAND_CONFIG } from '../config/brand';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function twoDigitsToWords(n: number): string {
  const ones = [
    '',
    'One',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  if (n < 20) return ones[n] || '';
  return `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ''}`;
}

export function numberToIndianWords(num: number): string {
  const n = Math.max(0, Math.floor(num));
  if (n === 0) return 'Rupees Zero Only';
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = Math.floor((n % 1000) / 100);
  const rest = n % 100;
  if (crore) parts.push(`${numberToIndianWords(crore).replace(/^Rupees | Only$/g, '')} Crore`);
  if (lakh) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred) parts.push(`${twoDigitsToWords(hundred)} Hundred`);
  if (rest) parts.push(`${parts.length ? 'and ' : ''}${twoDigitsToWords(rest)}`);
  return `Rupees ${parts.join(' ')} Only`;
}

export interface FeeReceiptDocInput {
  date_time: string;
  receipt_no: string;
  title: string;
  amount_inr: number;
  status: string;
}

export function buildFeeReceiptHtml(
  tx: FeeReceiptDocInput,
  student: { name: string; regNo: string; department: string },
  origin: string
): string {
  const logoSrc = `${origin}/college-logo.png`;
  const amountFormatted = `${tx.amount_inr.toLocaleString('en-IN')}.00`;
  const amountWords = numberToIndianWords(tx.amount_inr);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Fee Receipt - ${escapeHtml(tx.receipt_no)}</title>
<style>
  @page { size: A4 portrait; margin: 12mm; }
  body { font-family: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111827; margin: 0; padding: 12mm 0; background: #e5e7eb; }
  .sheet { width: 210mm; min-height: 297mm; max-width: 100%; margin: 0 auto; background: #ffffff; border: 1px solid #94a3b8; padding: 14mm 16mm; box-sizing: border-box; display: flex; flex-direction: column; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.1); page-break-inside: avoid; }
  .header { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #1b365d; padding-bottom: 12px; }
  .header img { width: 58px; height: 58px; object-fit: contain; flex-shrink: 0; }
  .header-text { flex: 1; text-align: center; padding-right: 58px; }
  .header-text h1 { margin: 0; font-size: 18px; font-weight: 700; color: #1b365d; text-transform: uppercase; letter-spacing: 0.03em; }
  .header-text p { margin: 3px 0 0; font-size: 11.5px; color: #475569; font-weight: 500; }
  .title-band { text-align: center; font-size: 13px; font-weight: 700; letter-spacing: 0.09em; text-transform: uppercase; color: #1b365d; background: #f8fafc; border-bottom: 1px solid #cbd5e1; padding: 7px 10px; margin-bottom: 18px; }
  table.grid-info { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-bottom: 20px; }
  table.grid-info td { border: 1px solid #cbd5e1; padding: 8px 10px; vertical-align: middle; }
  .lbl { width: 17%; background: #f8fafc; color: #475563; font-weight: 600; font-size: 12px; }
  .val { width: 33%; color: #0f172a; font-weight: 600; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .paid-txt { color: #15803d; font-weight: 700; text-transform: uppercase; font-size: 12px; }
  table.ledger { width: 100%; border-collapse: collapse; font-size: 13px; }
  table.ledger th, table.ledger td { border: 1px solid #cbd5e1; padding: 10px 12px; text-align: left; }
  table.ledger th { background: #f1f5f9; color: #1e293b; font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; border-top: 1.5px solid #1b365d; border-bottom: 1.5px solid #1b365d; }
  table.ledger th.sno, table.ledger td.sno { width: 54px; text-align: center; }
  table.ledger th.num, table.ledger td.num { width: 165px; text-align: right; font-variant-numeric: tabular-nums; }
  .item-row td { height: 42px; vertical-align: middle; }
  .words-row td { background: #ffffff; font-size: 12.5px; color: #334155; }
  .net-row td { background: #f8fafc; font-weight: 700; color: #1b365d; font-size: 13.5px; }
  .footer-note { margin-top: auto; border-top: 1px dashed #cbd5e1; padding-top: 10px; display: flex; justify-content: space-between; font-size: 11.5px; color: #64748b; }
  @media print { body { margin: 0; padding: 0; background: #ffffff; } .sheet { box-shadow: none; width: 100%; min-height: 271mm; border: 1px solid #94a3b8; page-break-after: avoid; } }
</style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <img src="${escapeHtml(logoSrc)}" alt="College Crest" />
      <div class="header-text">
        <h1>${escapeHtml(BRAND_CONFIG.institutionName)} College of ${escapeHtml(BRAND_CONFIG.institutionSubtitle)}</h1>
        <p>Office of Accounts &amp; Finance · Institutional Fee Ledger</p>
      </div>
    </div>
    <div class="title-band">Fee Payment Receipt</div>
    <table class="grid-info">
      <tr>
        <td class="lbl">Receipt No.</td>
        <td class="val mono">${escapeHtml(tx.receipt_no)}</td>
        <td class="lbl">Date &amp; Time</td>
        <td class="val">${escapeHtml(tx.date_time)}</td>
      </tr>
      <tr>
        <td class="lbl">Student Name</td>
        <td class="val">${escapeHtml(student.name)}</td>
        <td class="lbl">Register No.</td>
        <td class="val mono">${escapeHtml(student.regNo)}</td>
      </tr>
      <tr>
        <td class="lbl">Department</td>
        <td class="val">${escapeHtml(student.department)}</td>
        <td class="lbl">Payment Status</td>
        <td class="val paid-txt">${escapeHtml(tx.status)}</td>
      </tr>
    </table>
    <table class="ledger">
      <thead>
        <tr>
          <th class="sno">S.No.</th>
          <th>Fee Particulars</th>
          <th class="num">Amount (INR)</th>
        </tr>
      </thead>
      <tbody>
        <tr class="item-row">
          <td class="sno">1</td>
          <td>${escapeHtml(tx.title)}</td>
          <td class="num">₹${amountFormatted}</td>
        </tr>
        <tr class="words-row">
          <td colspan="3"><strong>Amount in Words:</strong> ${escapeHtml(amountWords)}</td>
        </tr>
        <tr class="net-row">
          <td colspan="2">Total Amount Paid</td>
          <td class="num">₹${amountFormatted}</td>
        </tr>
      </tbody>
    </table>
    <div class="footer-note">
      <span>Computer-generated official receipt. Verified against institutional fee records.</span>
      <span class="mono">Ref: ${escapeHtml(tx.receipt_no)}</span>
    </div>
  </div>
</body>
</html>`;
}

export function downloadFeeReceiptHtml(
  tx: FeeReceiptDocInput,
  student: { name: string; regNo: string; department: string }
): void {
  const html = buildFeeReceiptHtml(tx, student, window.location.origin);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeNo = (tx.receipt_no || 'receipt').replace(/[^a-zA-Z0-9_-]+/g, '-');
  link.href = url;
  link.download = `FeeReceipt_${safeNo}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
