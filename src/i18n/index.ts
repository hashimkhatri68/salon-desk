import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { I18nManager } from 'react-native';
import { setDateLanguage } from '@/lib/dates';
import { AR } from './ar';

/**
 * English is written straight in the code. Arabic comes from a dictionary keyed by the
 * English text. Keys may hold {placeholders} for text built from numbers or names,
 * e.g. 'Code {code} · {n} staff'. Shared components translate their text automatically.
 */
export type Lang = 'en' | 'ar';
const KEY = 'salonqa.lang';
let lang: Lang = 'en';
const listeners = new Set<() => void>();

export async function initLang() {
  try {
    const v = await AsyncStorage.getItem(KEY);
    if (v === 'ar' || v === 'en') lang = v;
  } catch { /* keep English */ }
  // Direction is applied with a style on the root view (instant, no restart), so keep the
  // native layout left-to-right. This also undoes the right-to-left setting of version 1.0.19.
  I18nManager.allowRTL(false);
  I18nManager.forceRTL(false);
}

/** Root style: Arabic lays the whole app out right to left. */
export function useDirection() {
  const l = useLang();
  return { direction: l === 'ar' ? 'rtl' : 'ltr' } as const;
}

export function getLang(): Lang { return lang; }
setDateLanguage(() => lang === 'ar');
export const isArabic = () => lang === 'ar';

/** Switch language. Text and layout direction change at once. */
export async function setLang(l: Lang) {
  lang = l;
  cache.clear();
  listeners.forEach((f) => f());
  await AsyncStorage.setItem(KEY, l);
}

export function useLang(): Lang {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => lang, () => lang);
}

// ---- lookup ----
type Pattern = { re: RegExp; names: string[]; ar: string };
const patterns: Pattern[] = [];
for (const [en, ar] of Object.entries(AR)) {
  if (!en.includes('{')) continue;
  const names: string[] = [];
  const src = en.split(/(\{\w+\})/).map((part) => {
    const m = part.match(/^\{(\w+)\}$/);
    if (m) { names.push(m[1]); return '(.+?)'; }
    return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }).join('');
  patterns.push({ re: new RegExp(`^${src}$`, 's'), names, ar });
}
const cache = new Map<string, string>();
const missing = new Set<string>();

function fill(template: string, vars: Record<string, unknown>) {
  return template.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

/** Translate English text (with optional {vars}) into the current language. */
export function tr(en: string, vars?: Record<string, unknown>): string {
  if (lang === 'en' || !en) return vars ? fill(en, vars) : en;
  if (vars) {
    const t = AR[en];
    if (t === undefined) missing.add(en);
    return fill(t ?? en, vars);
  }
  const hit = cache.get(en);
  if (hit !== undefined) return hit;
  const core = en.trim();
  let out: string | undefined = AR[core];
  if (out === undefined) {
    for (const p of patterns) {
      const m = core.match(p.re);
      if (!m) continue;
      const vars2: Record<string, string> = {};
      p.names.forEach((n, i) => { vars2[n] = tr(m[i + 1]); });
      out = fill(p.ar, vars2);
      break;
    }
  }
  // "Barber · 3 customers · QAR 50.00": translate each part on its own.
  if (out === undefined && core.includes(' · ')) out = core.split(' · ').map((x) => tr(x)).join(' · ');
  if (out === undefined && core.includes('\n')) out = core.split('\n').map((x) => tr(x)).join('\n');
  if (out === undefined) {
    if (/[A-Za-z]{3,}/.test(core) && !/^[A-Z]{3} [-\d.,]+$/.test(core)) missing.add(core);
    out = core;
  }
  if (core !== en) out = en.replace(core, out);
  cache.set(en, out);
  return out;
}

/** Strings with no Arabic yet (used while building the dictionary). */
export function missingTranslations() { return [...missing]; }
(globalThis as Record<string, unknown>).__salonqaMissing = missingTranslations;
