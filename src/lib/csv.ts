const escape = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  // Guard against spreadsheet formula injection from free-text fields.
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers, ...rows].map((r) => r.map(escape).join(',')).join('\r\n') + '\r\n';
}
