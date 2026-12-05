import PDFDocument from 'pdfkit';
import { config } from '../config';

export interface PdfLine {
  description: string;
  sku?: string;
  quantity: number;
  unitPrice: number;
  discountPercentage?: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
}

export interface PdfDocInput {
  title: string; // "TAX INVOICE", "QUOTATION", "CREDIT NOTE"
  number: string;
  date: string;
  extraHeader?: [string, string][]; // e.g. [["Due date", "2026-12-31"]]
  party: { label: string; name: string; address?: string; gstin?: string; email?: string; phone?: string };
  lines: PdfLine[];
  subtotal: number;
  discountTotal?: number;
  taxTotal: number;
  grandTotal: number;
  terms?: [string, string][];
  notes?: string;
}

const money = (n: number) => 'Rs. ' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
function twoDigits(n: number) {
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ' ' + ONES[n % 10] : ''}`;
}
function threeDigits(n: number) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return [h ? `${ONES[h]} Hundred` : '', r ? twoDigits(r) : ''].filter(Boolean).join(' ');
}
/** Indian numbering: 12,34,567.50 → "Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven Rupees and Fifty Paise Only" */
export function amountInWords(amount: number) {
  const rupees = Math.floor(amount);
  const paise = Math.round((amount - rupees) * 100);
  const parts: string[] = [];
  let n = rupees;
  const crore = Math.floor(n / 1e7); n %= 1e7;
  const lakh = Math.floor(n / 1e5); n %= 1e5;
  const thousand = Math.floor(n / 1e3); n %= 1e3;
  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (n) parts.push(threeDigits(n));
  const words = `${parts.join(' ') || 'Zero'} Rupees`;
  return `${words}${paise ? ` and ${twoDigits(paise)} Paise` : ''} Only`;
}

/** Same state → CGST + SGST; different state → IGST (state = first two GSTIN digits). */
function taxSplit(partyGstin: string | undefined, tax: number): [string, number][] {
  const ours = config.company.gstin.slice(0, 2);
  const theirs = (partyGstin ?? '').slice(0, 2);
  if (ours && theirs && ours !== theirs) return [['IGST', tax]];
  return [['CGST', tax / 2], ['SGST', tax / 2]];
}

export function renderPdf(input: PdfDocInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40, info: { Title: `${input.title} ${input.number}` } });
    const chunks: Buffer[] = [];
    doc.on('data', c => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const c = config.company;
    const left = 40;
    const width = doc.page.width - 80;

    doc.font('Helvetica-Bold').fontSize(16).text(c.name, left, 40);
    doc.font('Helvetica').fontSize(8.5).fillColor('#444').text([c.address, c.gstin ? `GSTIN: ${c.gstin}` : '', [c.email, c.phone].filter(Boolean).join('  |  ')].filter(Boolean).join('\n'), left, 60, { width: width / 2 });
    doc.fillColor('#000').font('Helvetica-Bold').fontSize(14).text(input.title, left, 40, { width, align: 'right' });
    doc.font('Helvetica').fontSize(9).text(`No: ${input.number}\nDate: ${input.date}${(input.extraHeader ?? []).map(([k, v]) => `\n${k}: ${v}`).join('')}`, left, 60, { width, align: 'right' });

    let y = 125;
    doc.moveTo(left, y).lineTo(left + width, y).strokeColor('#ccc').stroke();
    y += 8;
    doc.font('Helvetica-Bold').fontSize(9).text(input.party.label, left, y);
    doc.font('Helvetica').text([input.party.name, input.party.address, input.party.gstin ? `GSTIN: ${input.party.gstin}` : '', [input.party.email, input.party.phone].filter(Boolean).join('  |  ')].filter(Boolean).join('\n'), left, y + 12, { width: width / 2 });
    y = Math.max(doc.y, y + 50) + 12;

    const cols = [
      { h: '#', w: 22, a: 'left' as const },
      { h: 'Item', w: 190, a: 'left' as const },
      { h: 'Qty', w: 40, a: 'right' as const },
      { h: 'Rate', w: 72, a: 'right' as const },
      { h: 'Disc %', w: 40, a: 'right' as const },
      { h: 'GST %', w: 40, a: 'right' as const },
      { h: 'Tax', w: 54, a: 'right' as const },
      { h: 'Amount', w: width - 458, a: 'right' as const },
    ];
    const row = (vals: string[], bold = false) => {
      let x = left;
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5);
      const heights = vals.map((v, i) => doc.heightOfString(v, { width: cols[i].w - 4 }));
      const h = Math.max(...heights) + 6;
      if (y + h > doc.page.height - 120) {
        doc.addPage();
        y = 40;
      }
      vals.forEach((v, i) => {
        doc.text(v, x + 2, y + 3, { width: cols[i].w - 4, align: cols[i].a });
        x += cols[i].w;
      });
      y += h;
      doc.moveTo(left, y).lineTo(left + width, y).strokeColor('#e5e5e5').stroke();
    };
    doc.rect(left, y, width, 16).fill('#f2f4f7').fillColor('#000');
    row(cols.map(c2 => c2.h), true);
    input.lines.forEach((l, i) =>
      row([
        String(i + 1),
        l.sku && l.sku !== '-' ? `${l.description}\n${l.sku}` : l.description,
        l.quantity ? String(l.quantity) : '-',
        money(l.unitPrice),
        l.discountPercentage ? String(l.discountPercentage) : '-',
        String(l.taxRate),
        money(l.taxAmount),
        money(l.lineTotal),
      ]),
    );

    y += 10;
    const totals: [string, number][] = [['Subtotal', input.subtotal]];
    if (input.discountTotal) totals.push(['Discount', -input.discountTotal]);
    totals.push(...taxSplit(input.party.gstin, input.taxTotal));
    for (const [k, v] of totals) {
      doc.font('Helvetica').fontSize(9).text(k, left + width - 220, y, { width: 110 }).text(money(v), left + width - 110, y, { width: 110, align: 'right' });
      y += 14;
    }
    doc.font('Helvetica-Bold').fontSize(11).text('Grand Total', left + width - 220, y + 2, { width: 110 }).text(money(input.grandTotal), left + width - 110, y + 2, { width: 110, align: 'right' });
    y += 22;
    doc.font('Helvetica-Oblique').fontSize(8.5).text(`Amount in words: ${amountInWords(input.grandTotal)}`, left, y, { width });
    y = doc.y + 12;

    if (input.terms?.length) {
      doc.font('Helvetica-Bold').fontSize(9).text('Terms', left, y);
      doc.font('Helvetica').fontSize(8.5).text(input.terms.map(([k, v]) => `${k}: ${v}`).join('\n'), left, doc.y + 2, { width });
      y = doc.y + 10;
    }
    if (input.notes) doc.font('Helvetica').fontSize(8.5).text(input.notes, left, y, { width });

    doc.font('Helvetica').fontSize(8.5).text(`For ${c.name}\n\n\nAuthorised Signatory`, left, doc.page.height - 110, { width, align: 'right' });
    doc.fontSize(7).fillColor('#888').text('This is a computer-generated document.', left, doc.page.height - 50, { width, align: 'center' });
    doc.end();
  });
}

export interface PayslipInput {
  month: string;
  employee: { code: string; name: string; designation: string; department: string; pan: string; uan: string; bankAccount: string; dateOfJoining: string };
  daysInMonth: number;
  paidDays: number;
  lopDays: number;
  earnings: [string, number][];
  deductions: [string, number][];
  netPay: number;
}

export function renderPayslip(p: PayslipInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40, info: { Title: `Payslip ${p.employee.code} ${p.month}` } });
    const chunks: Buffer[] = [];
    doc.on('data', c => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    const c = config.company;
    doc.font('Helvetica-Bold').fontSize(16).text(c.name, { align: 'center' });
    doc.font('Helvetica').fontSize(9).fillColor('#555').text(c.address, { align: 'center' });
    const monthName = new Date(p.month + '-01T00:00:00Z').toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    doc.moveDown(0.6).fillColor('#000').font('Helvetica-Bold').fontSize(12).text(`Payslip for ${monthName}`, { align: 'center' });
    doc.moveDown(0.8);
    const e = p.employee;
    const info: [string, string][] = [
      ['Employee', `${e.name} (${e.code})`], ['Designation', e.designation || '-'],
      ['Department', e.department || '-'], ['Date of joining', e.dateOfJoining],
      ['PAN', e.pan || '-'], ['UAN', e.uan || '-'],
      ['Bank account', e.bankAccount ? `XXXX${e.bankAccount.slice(-4)}` : '-'], ['Paid days', `${p.paidDays} of ${p.daysInMonth} (LOP ${p.lopDays})`],
    ];
    let y = doc.y;
    doc.fontSize(9);
    info.forEach(([k, v], i) => {
      const x = i % 2 === 0 ? 40 : 300;
      if (i % 2 === 0 && i) y += 16;
      doc.font('Helvetica').fillColor('#555').text(k, x, y, { width: 90 });
      doc.font('Helvetica-Bold').fillColor('#000').text(v, x + 90, y, { width: 165 });
    });
    y += 30;
    const rows = Math.max(p.earnings.length, p.deductions.length);
    doc.rect(40, y, 515, 18).fill('#f1f5f9').fillColor('#000').font('Helvetica-Bold');
    doc.text('Earnings', 46, y + 5).text('Amount', 220, y + 5, { width: 70, align: 'right' }).text('Deductions', 306, y + 5).text('Amount', 480, y + 5, { width: 70, align: 'right' });
    y += 22;
    doc.font('Helvetica');
    const m = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    for (let i = 0; i < rows; i++) {
      const er = p.earnings[i];
      const de = p.deductions[i];
      if (er) doc.text(er[0], 46, y).text(m(er[1]), 220, y, { width: 70, align: 'right' });
      if (de) doc.text(de[0], 306, y).text(m(de[1]), 480, y, { width: 70, align: 'right' });
      y += 16;
    }
    const tE = p.earnings.reduce((s, x) => s + x[1], 0);
    const tD = p.deductions.reduce((s, x) => s + x[1], 0);
    doc.moveTo(40, y).lineTo(555, y).stroke('#cbd5e1');
    y += 6;
    doc.font('Helvetica-Bold').text('Gross earnings', 46, y).text(m(tE), 220, y, { width: 70, align: 'right' }).text('Total deductions', 306, y).text(m(tD), 480, y, { width: 70, align: 'right' });
    y += 28;
    doc.rect(40, y, 515, 26).fill('#ecfdf5').fillColor('#065f46').fontSize(11).text(`Net pay: Rs. ${m(p.netPay)}`, 46, y + 8);
    doc.fillColor('#555').font('Helvetica').fontSize(9).text(`(${amountInWords(p.netPay)})`, 46, y + 32);
    doc.fontSize(8).text('This is a computer-generated payslip and does not need a signature.', 40, 780, { align: 'center', width: 515 });
    doc.end();
  });
}
