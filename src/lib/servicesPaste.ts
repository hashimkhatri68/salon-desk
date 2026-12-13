/**
 * Turns a pasted price list into services, one per line. Accepts the usual ways people
 * write a price list, e.g. "Haircut - 40", "Haircut: QAR 40", "Haircut ...... 40 QR",
 * "40 Haircut", "قص شعر ٤٠ ريال", "Colour 100-150" (takes the lowest price).
 */
export interface PastedService { name: string; price: number | null }

const DIGITS: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9', '٫': '.',
};
const CURRENCY = /(\bqar\b|\bqr\b|\bsar\b|\baed\b|\briyals?\b|\brials?\b|ر\.?\s?ق\.?|ريالا?ت?|ريال|﷼|\$)/gi;
const NUM = String.raw`\d+(?:[.,]\d{1,2})?`;
const SEP = String.raw`[\s:\-–—|=.\t…_/]*`;
const TAIL = new RegExp(String.raw`^(.*?)${SEP}((?:from|starting|من|يبدأ)?\s*${NUM}(?:\s*(?:-|–|to|إلى|الى)\s*${NUM})?)\s*\+?\s*$`, 'i');
const HEAD = new RegExp(String.raw`^(${NUM})${SEP}(.+)$`);

const toNumber = (s: string) => {
  const m = s.match(new RegExp(NUM));
  return m ? Math.round(parseFloat(m[0].replace(',', '.')) * 100) / 100 : null;
};
const cleanName = (s: string) => s.replace(/^[\s\-–—•*·:|.)]+|[\s\-–—•*·:|.=(…_/]+$/g, '').replace(/\s+/g, ' ').trim();

export function parseServicesText(text: string): PastedService[] {
  const out = new Map<string, PastedService>();
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.replace(/[٠-٩۰-۹٫]/g, (c) => DIGITS[c]).replace(CURRENCY, ' ').replace(/\s+/g, ' ').trim();
    line = line.replace(/^\s*(?:[-•*·]|\d{1,2}[.)])\s+/, ''); // bullets and "1." / "1)" numbering
    if (!line) continue;
    let name = line; let price: number | null = null;
    const t = line.match(TAIL);
    if (t && cleanName(t[1])) { name = t[1]; price = toNumber(t[2]); }
    else {
      const h = line.match(HEAD);
      if (h && cleanName(h[2]) && !/\d/.test(h[2])) { name = h[2]; price = toNumber(h[1]); }
    }
    name = cleanName(name).slice(0, 80);
    if (!name || !/\p{L}/u.test(name)) continue;
    out.set(name.toLowerCase(), { name, price });
  }
  return [...out.values()];
}

export const normName = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
