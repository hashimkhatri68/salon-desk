import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { WEB_APP_URL } from './version';
import { friendlyError, supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

/** Reads access_token / refresh_token (or an error) from the #fragment or ?query of a redirect URL. */
function tokensFrom(url: string) {
  const params = new URLSearchParams();
  const [beforeHash, hash = ''] = url.split('#');
  const query = beforeHash.split('?')[1] ?? '';
  for (const part of [query, hash]) new URLSearchParams(part).forEach((v, k) => params.set(k, v));
  return {
    access_token: params.get('access_token'),
    refresh_token: params.get('refresh_token'),
    error: params.get('error_description') || params.get('error'),
  };
}

/**
 * Owner sign-in with Google. On the web app the page goes to Google and comes back to the web app;
 * in the Android app a browser sheet opens and returns to the app (salondesk://auth-callback).
 * The session is then kept on the device, so owners stay signed in.
 */
export async function signInWithGoogle(): Promise<void> {
  if (Platform.OS === 'web') {
    // Come back to the web app this page belongs to (the live address, or a local test copy).
    const live = new URL(WEB_APP_URL);
    const redirectTo = window.location.origin === live.origin ? WEB_APP_URL : `${window.location.origin}${live.pathname}`;
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    if (error) throw new Error(friendlyError(error.message));
    return; // the browser leaves for Google; finishWebOAuthRedirect() picks the session up on return
  }
  const redirectTo = Linking.createURL('auth-callback');
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
  if (error || !data?.url) throw new Error(friendlyError(error?.message ?? 'Google sign-in is not available'));
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return; // closed by the person
  const t = tokensFrom(result.url);
  if (t.error) throw new Error(friendlyError(t.error));
  if (!t.access_token || !t.refresh_token) throw new Error('Google sign-in did not finish. Please try again.');
  const { error: setErr } = await supabase.auth.setSession({ access_token: t.access_token, refresh_token: t.refresh_token });
  if (setErr) throw new Error(friendlyError(setErr.message));
}

/** Web app: after Google sends the person back, store the session from the URL and tidy the address bar. */
export async function finishWebOAuthRedirect(): Promise<string | null> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const href = window.location.href;
  if (!/access_token=|error_description=/.test(href)) return null;
  const t = tokensFrom(href);
  window.history.replaceState(null, '', window.location.pathname);
  if (t.error) return t.error;
  if (t.access_token && t.refresh_token) {
    const { error } = await supabase.auth.setSession({ access_token: t.access_token, refresh_token: t.refresh_token });
    if (error) return friendlyError(error.message);
  }
  return null;
}
