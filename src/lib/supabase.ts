import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import { getSelectedSalon } from './salon';

// The shop's Supabase project. The publishable key is designed to ship inside
// apps (Row Level Security protects the data); override both with a .env file.
const DEFAULT_URL = 'https://ysqcxhrxvcrfofzjxxpr.supabase.co';
const DEFAULT_PUBLISHABLE_KEY = 'sb_publishable_qi_Ec-h7WoP5dlsHc0aElQ_TdcrszZR';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL || DEFAULT_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || DEFAULT_PUBLISHABLE_KEY;

export const isConfigured = Boolean(url && anonKey);

export const supabase = createClient(url || 'http://localhost', anonKey || 'missing-key', {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  realtime: { params: { eventsPerSecond: 10 } },
  global: {
    // Tell the server which of the owner's salons this device is showing.
    fetch: (input, init) => {
      const salon = getSelectedSalon();
      const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      // Only database calls carry it. Sign-in and the staff function use the owner's
      // last choice, which switching also saves on the server.
      if (!salon || !/\/rest\/v1\//.test(href)) return fetch(input, init);
      const headers = new Headers(init?.headers);
      headers.set('x-salon-id', salon);
      return fetch(input, { ...init, headers });
    },
  },
});

// Refresh tokens only while the app is in the foreground.
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

/** Unwrap a Supabase response or throw its error with a readable message. */
export async function unwrap<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(friendlyError(error.message));
  return data;
}

export function friendlyError(message: string): string {
  if (/Invalid login credentials/i.test(message)) return 'Wrong details. Check and try again.';
  if (/JWT expired|not signed in/i.test(message)) return 'Your session expired. Please sign in again.';
  if (/network request failed|failed to fetch/i.test(message)) return 'No internet connection.';
  if (/SUBSCRIPTION_INACTIVE/.test(message)) return message.replace(/^.*?SUBSCRIPTION_INACTIVE:\s*/, '');
  return message.replace(/^.*?ERROR:\s*/, '');
}
