import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { isArabic, tr } from '@/i18n';
import { listSales, SaleFilters } from './api';
import { longDate } from './dates';
import { Kpis, EmployeePerformance } from './reports';
import { methodLabel, SaleLedgerRow } from './types';

/** A4 portrait in PDF points. */
const A4 = { width: 595, height: 842 };
const STATUS_LABEL: Record<string, string> = { paid: 'Paid', partial: 'Part paid', unpaid: 'Unpaid', refunded: 'Refunded', cancelled: 'Cancelled' };

type Money = (v: number | null | undefined) => string;
export type PdfTable = { title: string; headers: string[]; rows: (string | number)[][]; widths?: number[]; right?: number[] };
export type PdfReport = { shopName: string; logoUrl?: string | null; title: string; period: string; summary?: [string, string][]; tables: PdfTable[]; footnote?: string };

const esc = (v: unknown) => tr(String(v ?? '')).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

export function periodLabel(from?: string, to?: string) {
  if (!from && !to) return 'All dates';
  if (from === to && from) return longDate(from);
  return `${from ? longDate(from) : '…'} to ${to ? longDate(to) : '…'}`;
}

/** Builds the HTML for an A4 report: tables use fixed widths and wrap, header rows repeat on every page. */
export function reportHtml(r: PdfReport) {
  const summary = r.summary?.length
    ? `<table class="sum"><tbody>${chunk(r.summary, 2).map((pair) => `<tr>${pair.map(([k, v]) => `<td class="k">${esc(k)}</td><td class="v">${esc(v)}</td>`).join('')}${pair.length < 2 ? '<td></td><td></td>' : ''}</tr>`).join('')}</tbody></table>`
    : '';
  const tables = r.tables.map((t) => {
    const right = new Set(t.right ?? []);
    const cols = t.widths ? `<colgroup>${t.widths.map((w) => `<col style="width:${w}%">`).join('')}</colgroup>` : '';
    const body = t.rows.length
      ? t.rows.map((row) => `<tr>${row.map((c, i) => `<td${right.has(i) ? ' class="r"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')
      : `<tr><td colspan="${t.headers.length}" class="empty">Nothing in this period</td></tr>`;
    return `<h2>${esc(t.title)}</h2><table class="grid">${cols}<thead><tr>${t.headers.map((h, i) => `<th${right.has(i) ? ' class="r"' : ''}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>`;
  }).join('');
  return `<!doctype html><html dir="${isArabic() ? 'rtl' : 'ltr'}" lang="${isArabic() ? 'ar' : 'en'}"><head><meta charset="utf-8"><style>
@page { size: A4 portrait; margin: 14mm 12mm 16mm; }
* { box-sizing: border-box; }
body { font-family: -apple-system, Roboto, 'Helvetica Neue', Arial, sans-serif; color: #0F172A; font-size: 9pt; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.head { background: #0A1E52; color: #fff; padding: 10px 14px; border-bottom: 3px solid #D4A53C; border-radius: 6px; display: flex; align-items: center; gap: 12px; }
.head .logo { width: 46px; height: 46px; border-radius: 8px; object-fit: cover; background: #fff; flex: none; }
.head .shop { font-size: 15pt; font-weight: 800; }
.head .title { font-size: 11pt; color: #D4A53C; font-weight: 700; margin-top: 2px; }
.head .period { font-size: 9pt; color: #C9D3E8; margin-top: 2px; }
h2 { font-size: 11pt; color: #0A1E52; margin: 14px 0 6px; padding-inline-start: 7px; border-inline-start: 4px solid #D4A53C; page-break-after: avoid; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.sum { margin-top: 10px; }
.sum td { padding: 5px 7px; border: 1px solid #E8E3D6; }
.sum .k { color: #475569; background: #F6EED5; width: 25%; }
.sum .v { font-weight: 700; width: 25%; }
.grid th { background: #0A1E52; color: #fff; font-weight: 700; text-align: start; padding: 5px 5px; font-size: 8.5pt; }
.grid td { padding: 4px 5px; font-size: 8.5pt; border-bottom: 1px solid #E8E3D6; vertical-align: top; word-wrap: break-word; overflow-wrap: anywhere; }
.grid tbody tr:nth-child(even) td { background: #FAF8F3; }
.grid thead { display: table-header-group; }
.grid tr { page-break-inside: avoid; break-inside: avoid; }
.r { text-align: end !important; white-space: nowrap; }
.empty { color: #94A3B8; text-align: center; padding: 10px; }
.foot { margin-top: 14px; font-size: 8pt; color: #64748B; display: flex; justify-content: space-between; }
</style></head><body>
<div class="head">${r.logoUrl ? `<img class="logo" src="${esc(r.logoUrl)}" alt="">` : ''}<div><div class="shop">${esc(r.shopName)}</div><div class="title">${esc(r.title)}</div><div class="period">${esc(r.period)}</div></div></div>
${summary}${tables}
<div class="foot"><span>${esc(r.footnote ?? '')}</span><span>${esc(tr('Generated {when}', { when: new Date().toLocaleString() }))} · ${esc('Using the SalonDesk platform')} · ${esc(tr('Powered by'))} MHK Digital Solutions</span></div>
</body></html>`;
}

function chunk<T>(a: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n));
  return out;
}

/** Renders the report to an A4 PDF and opens the share sheet. */
export async function sharePdf(report: PdfReport, fileName: string) {
  if (Platform.OS === 'web') {
    // Web app (iPhone Safari): open the browser print sheet, which can save as PDF or share.
    await Print.printAsync({ html: reportHtml(report) });
    return;
  }
  const { uri } = await Print.printToFileAsync({ html: reportHtml(report), ...A4 });
  const safe = fileName.replace(/[^A-Za-z0-9_.-]+/g, '_');
  const target = new File(Paths.cache, safe.endsWith('.pdf') ? safe : `${safe}.pdf`);
  if (target.exists) target.delete();
  new File(uri).move(target);
  await Sharing.shareAsync(target.uri, { mimeType: 'application/pdf', dialogTitle: report.title, UTI: 'com.adobe.pdf' });
}

async function fetchAllSales(filters: SaleFilters) {
  const rows: SaleLedgerRow[] = [];
  for (let page = 0; page < 100; page++) {
    const batch = await listSales(filters, page, 500);
    rows.push(...batch);
    if (batch.length < 500) break;
  }
  return rows;
}

function transactionsTable(rows: SaleLedgerRow[], employeeName: (id: string) => string, money: Money): PdfTable {
  return {
    title: tr('Transactions ({n})', { n: rows.length }),
    headers: ['Ref', 'Date', 'Staff', 'Services', 'Payment', 'Status', 'Net', 'Paid'],
    widths: [7, 11, 13, 23, 11, 9, 13, 13],
    right: [6, 7],
    rows: rows.map((r) => [
      `#${r.ref_no}`, r.business_date, employeeName(r.employee_id), r.services ?? '',
      r.methods.split(',').filter(Boolean).map(methodLabel).join(' + ') || '-',
      tr(STATUS_LABEL[r.status] ?? r.status) + (r.after_close ? tr(' (late)') : ''), money(r.net), money(r.paid),
    ]),
  };
}

/** Transactions list as an A4 PDF. Returns the number of transactions. */
export async function exportTransactionsPdf(opts: {
  filters: SaleFilters; employeeName: (id: string) => string; money: Money; shopName: string; logoUrl?: string | null; title: string;
}) {
  const rows = await fetchAllSales(opts.filters);
  const sum = (f: (r: SaleLedgerRow) => number) => rows.reduce((a, r) => a + Math.round(Number(f(r) || 0) * 100), 0) / 100;
  await sharePdf({
    shopName: opts.shopName,
    logoUrl: opts.logoUrl,
    title: opts.title,
    period: periodLabel(opts.filters.from, opts.filters.to),
    summary: [
      ['Transactions', String(rows.length)], ['Net sales', opts.money(sum((r) => r.net))],
      ['Paid', opts.money(sum((r) => r.paid))], ['Balance due', opts.money(sum((r) => r.balance_due))],
    ],
    tables: [transactionsTable(rows, opts.employeeName, opts.money)],
  }, `${opts.title}_${opts.filters.from ?? 'all'}_${opts.filters.to ?? 'all'}`);
  return rows.length;
}

/** Full sales report for a period: summary, payment mix, staff, services and every transaction. */
export async function exportSalesReportPdf(opts: {
  from: string; to: string; label: string; k: Kpis; perf: EmployeePerformance[]; services: { name: string; q: number; r: number }[];
  employeeName: (id: string) => string; money: Money; shopName: string; logoUrl?: string | null;
}) {
  const { k, money } = opts;
  const rows = await fetchAllSales({ from: opts.from, to: opts.to });
  await sharePdf({
    shopName: opts.shopName,
    logoUrl: opts.logoUrl,
    title: `${tr('Sales report')} · ${tr(opts.label)}`,
    period: periodLabel(opts.from, opts.to),
    summary: [
      ['Net sales', money(k.netSales)], ['Gross sales', money(k.grossSales)],
      ['Discounts', money(k.discounts)], ['Refunds', money(k.refunds)],
      ['Collected', money(k.collected)], ['Outstanding', money(k.outstanding)],
      ['Transactions', String(k.transactions)], ['Customers', String(k.customers)],
      ['Services', String(k.services)], ['Average bill', money(k.averageBill)],
    ],
    tables: [
      { title: 'Payments by method', headers: ['Method', 'Amount'], widths: [60, 40], right: [1],
        rows: [['Cash', money(k.cash)], ['Card', money(k.card)], ['Digital (wallet + bank)', money(k.digital)], ['Other', money(k.other)], ['Total collected', money(k.collected)]] },
      { title: 'Staff performance', headers: ['Staff', 'Bills', 'Customers', 'Services', 'Net sales', 'Avg bill'], widths: [30, 10, 13, 12, 18, 17], right: [1, 2, 3, 4, 5],
        rows: opts.perf.map((p) => [opts.employeeName(p.employee_id), p.transactions, p.customers, p.services, money(p.netSales), money(p.averageBill)]) },
      { title: 'Services', headers: ['Service', 'Quantity', 'Revenue'], widths: [56, 18, 26], right: [1, 2],
        rows: opts.services.map((s) => [s.name, s.q, money(s.r)]) },
      transactionsTable(rows, opts.employeeName, money),
    ],
  }, `sales-report_${opts.from}_${opts.to}`);
  return rows.length;
}
