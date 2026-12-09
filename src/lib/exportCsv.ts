import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { listSales, SaleFilters } from './api';
import { toCsv } from './csv';
import { methodLabel } from './types';

/** Exports every transaction matching the filters (paged) and opens the share sheet. */
export async function exportTransactionsCsv(filters: SaleFilters, employeeName: (id: string) => string, currency: string) {
  const rows = [];
  for (let page = 0; page < 100; page++) {
    const batch = await listSales(filters, page, 500);
    rows.push(...batch);
    if (batch.length < 500) break;
  }
  const csv = toCsv(
    ['Ref', 'Business date', 'Created at', 'Employee', 'Services', 'Gross', 'Discount', 'Corrections', 'Net', 'Paid', 'Refunded', 'Balance due', 'Methods', 'Status', 'Late entry', 'Note', 'Currency'],
    rows.map((r) => [
      r.ref_no, r.business_date, r.created_at, employeeName(r.employee_id), r.services, r.gross, r.discount, r.corrections,
      r.net, r.paid, r.refunded, r.balance_due, r.methods.split(',').filter(Boolean).map(methodLabel).join(' + '),
      r.status, r.after_close ? 'yes' : '', r.note ?? '', currency,
    ]),
  );
  const name = `transactions_${filters.from ?? 'all'}_${filters.to ?? 'all'}.csv`;
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(csv);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Export transactions', UTI: 'public.comma-separated-values-text' });
  return rows.length;
}
