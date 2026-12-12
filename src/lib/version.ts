import Constants from 'expo-constants';

/** Set by the APK build (1.0.<build number>); local dev builds show 1.0.0. */
export const APP_VERSION: string = Constants.expoConfig?.version ?? '1.0.0';

export const RELEASE_PAGE = 'https://github.com/hashimkhatri68/salonqa/releases/tag/latest';
export const WEB_APP_URL = 'https://hashimkhatri68.github.io/salonqa/app/';
export const APK_URL = 'https://github.com/hashimkhatri68/salonqa/releases/download/latest/SalonQA.apk';
const VERSION_URL = 'https://github.com/hashimkhatri68/salonqa/releases/download/latest/version.json';

/** -1 if a < b, 0 if equal, 1 if a > b (numeric, dot separated). */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
}

export type LatestRelease = { version: string; notes?: string; url: string };

/** Newest published build, or null when offline or the check fails. */
export async function fetchLatestRelease(): Promise<LatestRelease | null> {
  try {
    const res = await fetch(`${VERSION_URL}?t=${Date.now()}`);
    if (!res.ok) return null;
    const j = await res.json();
    if (typeof j?.version !== 'string') return null;
    return { version: j.version, notes: typeof j.notes === 'string' ? j.notes : undefined, url: typeof j.url === 'string' ? j.url : APK_URL };
  } catch {
    return null;
  }
}
