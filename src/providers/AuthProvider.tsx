import type { Session } from '@supabase/supabase-js';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { staffEmail, staffPassword } from '@/lib/staffAuth';
import { friendlyError, supabase } from '@/lib/supabase';
import type { Business, Employee } from '@/lib/types';
import { WEB_APP_URL } from '@/lib/version';
import { PickedLogo, uploadLogo } from '@/lib/logo';
import { clearSelectedSalon, getSelectedSalon, loadSelectedSalon, saveSelectedSalon } from '@/lib/salon';

/** One of the owner's salons (owners can have several). */
export interface SalonSummary {
  id: string; name: string; shop_code: string; currency: string; timezone: string;
  state: 'active' | 'grace' | 'expired' | 'suspended'; paid_until: string | null; active: boolean;
}

interface AuthState {
  loading: boolean;
  session: Session | null;
  employee: Employee | null;
  business: Business | null;
  /** signed in but not yet linked to a shop (owner mid-onboarding) */
  needsShop: boolean;
  /** Salon24/7 platform admin (MHK Digital Solutions). Can sign in without a salon. */
  isPlatformAdmin: boolean;
  signInOwner(email: string, password: string): Promise<void>;
  /** Email a one-time sign-in code to an owner (creates the account if it's new). */
  sendOwnerCode(email: string): Promise<void>;
  /** Sign in with the code from the email. The session is kept on the device. */
  verifyOwnerCode(email: string, code: string): Promise<void>;
  signUpOwner(email: string, password: string): Promise<{ needsConfirmation: boolean; existing?: boolean }>;
  signInStaff(shopCode: string, username: string, pin: string): Promise<void>;
  /** Creates a salon (and uploads its logo if one was picked). logoError is set if only the logo failed. */
  createShop(input: { shopName: string; ownerName: string; currency: string; timezone: string; country: string; logo?: PickedLogo | null; phone?: string }): Promise<{ logoError?: string }>;
  refreshProfile(): Promise<void>;
  signOut(): Promise<void>;
  /** the owner's salons (empty for staff) */
  salons: SalonSummary[];
  refreshSalons(): Promise<void>;
  /** show another of the owner's salons on this device */
  switchSalon(id: string): Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [salons, setSalons] = useState<SalonSummary[]>([]);
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);

  const loadSalons = useCallback(async () => {
    const { data, error } = await supabase.rpc('my_businesses');
    if (!error && Array.isArray(data)) setSalons(data as SalonSummary[]);
  }, []);

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!s) {
      clearSelectedSalon();
      setEmployee(null);
      setBusiness(null);
      setSalons([]);
      setIsPlatformAdmin(false);
      setProfileLoaded(true);
      return;
    }
    await loadSelectedSalon(s.user.id);
    const { data: emp } = await supabase
      .from('employees').select('*').eq('user_id', s.user.id).eq('active', true).maybeSingle();
    let biz: Business | null = null;
    if (emp) {
      const { data } = await supabase.from('businesses').select('*').eq('id', emp.business_id).single();
      biz = (data as Business) ?? null;
    }
    const { data: admin } = await supabase.rpc('is_platform_admin');
    setIsPlatformAdmin(admin === true);
    // set together so screens never see an employee without their shop
    setEmployee(emp && biz ? (emp as Employee) : null);
    setBusiness(emp && biz ? biz : null);
    setProfileLoaded(true);
    if (emp?.role === 'owner') {
      // forget a saved salon this account no longer owns
      if (getSelectedSalon() && getSelectedSalon() !== emp.business_id) await saveSelectedSalon(s.user.id, null);
      loadSalons();
    } else {
      setSalons([]);
    }
  }, [loadSalons]);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadProfile(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        setProfileLoaded(false);
        loadProfile(s);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  const value = useMemo<AuthState>(() => ({
    loading: loading || (!!session && !profileLoaded),
    session,
    employee,
    business,
    needsShop: !!session && profileLoaded && !employee && !isPlatformAdmin,
    isPlatformAdmin,
    async signInOwner(email, password) {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw new Error(friendlyError(error.message));
    },
    async sendOwnerCode(email) {
      const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true, emailRedirectTo: WEB_APP_URL } });
      if (error) throw new Error(friendlyError(error.message));
    },
    async verifyOwnerCode(email, code) {
      const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' });
      if (error) throw new Error(/expired|invalid/i.test(error.message) ? 'That code is wrong or has expired. Ask for a new code.' : friendlyError(error.message));
    },
    async signUpOwner(email, password) {
      // After confirming, send people to the live web app (not the Supabase default, which may be localhost).
      const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: WEB_APP_URL } });
      if (error) throw new Error(friendlyError(error.message));
      // Supabase answers a sign-up for an email that already has an account with a user that has
      // no identities (and sends no email). Sign them in instead of telling them to check their email.
      if (!data.session && data.user && (data.user.identities ?? []).length === 0) {
        const signIn = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (signIn.error) {
          throw new Error(/not confirmed/i.test(signIn.error.message)
            ? 'This email is already registered. Open the confirmation email we sent, then use Sign in.'
            : 'This email already has an account. Use Sign in (or check the password).');
        }
        return { needsConfirmation: false, existing: true };
      }
      return { needsConfirmation: !data.session };
    },
    async signInStaff(shopCode, username, pin) {
      const { data: shop, error: lookupErr } = await supabase.rpc('shop_for_code', { p_code: shopCode });
      if (lookupErr) throw new Error(friendlyError(lookupErr.message));
      const loginKey = (shop as { login_key?: string } | null)?.login_key;
      if (!loginKey) throw new Error('Shop code not found. Ask the owner for the code in Settings.');
      const { error } = await supabase.auth.signInWithPassword({
        email: staffEmail(loginKey, username),
        password: staffPassword(loginKey, pin),
      });
      if (error) throw new Error(/Invalid login/i.test(error.message) ? 'Shop code, username or PIN is wrong' : friendlyError(error.message));
    },
    async createShop({ shopName, ownerName, currency, timezone, country, logo, phone }) {
      const { data: id, error } = await supabase.rpc('create_business', {
        p_name: shopName, p_owner_name: ownerName, p_currency: currency, p_timezone: timezone, p_country: country,
      });
      if (error) throw new Error(friendlyError(error.message));
      // A second salon: open it on this device straight away.
      if (session && employee && typeof id === 'string') await saveSelectedSalon(session.user.id, id);
      // Contact number for Salon24/7 support (renewal reminders). Never blocks setting up the salon.
      if (phone?.trim() && typeof id === 'string') await supabase.rpc('set_business_phone', { p_business: id, p_phone: phone.trim() });
      let logoError: string | undefined;
      if (logo && typeof id === 'string') {
        try { await uploadLogo(id, logo); } catch (e) { logoError = e instanceof Error ? e.message : String(e); }
      }
      await loadProfile(session);
      return { logoError };
    },
    salons,
    refreshSalons: loadSalons,
    async switchSalon(id) {
      if (!session) return;
      await saveSelectedSalon(session.user.id, id);
      // Remember it on the server too (used when no device choice is sent, e.g. live updates).
      await supabase.rpc('set_active_business', { p_business: id });
      await loadProfile(session);
    },
    async refreshProfile() {
      await loadProfile(session);
    },
    async signOut() {
      await supabase.auth.signOut();
    },
  }), [loading, session, employee, business, profileLoaded, loadProfile, salons, loadSalons, isPlatformAdmin]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}

/** For screens that are only reachable once signed in to a shop. */
export function useShop() {
  const { employee, business } = useAuth();
  if (!employee || !business) throw new Error('No shop loaded');
  return { me: employee, business };
}
