import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Body, Button, ErrorBox, Field, H1, Muted, Screen, Segmented, Spacer } from '@/components/ui';
import { tr } from '@/i18n';
import { useAuth } from '@/providers/AuthProvider';
import { colors, space } from '@/theme';

const RESEND_SECONDS = 60;

/**
 * Owner sign-in. Main way: type your email, get a 6-digit code by email, type it in.
 * New owners use the same steps (the account is created on the first code).
 * Owners stay signed in on the phone. Email and password stay available as a backup.
 */
export default function OwnerLogin() {
  const [usePassword, setUsePassword] = useState(false);
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={{ maxWidth: 480, width: '100%', alignSelf: 'center', paddingTop: space(8) }}>
        <Button title="Back" icon="chevron-back" variant="ghost" size="md" onPress={() => router.back()} style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} />
        <H1>Owner account</H1>
        <Muted style={{ marginTop: 4, marginBottom: space(5) }}>Full access to the dashboard, reports, staff and settings.</Muted>
        {usePassword ? <PasswordForm /> : <CodeForm />}
        <Spacer h={space(4)} />
        <Button title={usePassword ? 'Sign in with an email code instead' : 'Use a password instead'} variant="ghost" size="md"
          onPress={() => setUsePassword((v) => !v)} />
      </View>
    </Screen>
  );
}

function CodeForm() {
  const { sendOwnerCode, verifyOwnerCode } = useAuth();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const send = async () => {
    setError(null);
    const e = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(e)) return setError('Enter your email');
    setBusy(true);
    try {
      await sendOwnerCode(e);
      setSentTo(e); setCode(''); setWait(RESEND_SECONDS);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setError(null);
    if (!/^\d{6,10}$/.test(code)) return setError('Enter the code from the email');
    setBusy(true);
    try {
      await verifyOwnerCode(sentTo!, code);
      router.replace('/'); // goes on to salon setup for a new owner
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (!sentTo) {
    return (
      <>
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email"
          onSubmitEditing={send} returnKeyType="send" />
        <Muted style={{ marginTop: -space(2), marginBottom: space(4) }}>We email you a 6-digit code. No password needed. New owners start here too.</Muted>
        <ErrorBox message={error} />
        <Button title="Email me a code" icon="mail-outline" onPress={send} loading={busy} />
      </>
    );
  }
  return (
    <>
      <Body style={{ marginBottom: space(3) }}>{tr('We sent a code to {email}. It can take a minute to arrive; check spam too.', { email: sentTo })}</Body>
      <Field label="Code from the email" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 10))}
        keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={10}
        onSubmitEditing={verify} />
      <ErrorBox message={error} />
      <Button title="Sign in" onPress={verify} loading={busy} />
      <Spacer h={space(2)} />
      <Muted style={{ textAlign: 'center' }}>You stay signed in on this phone.</Muted>
      <Spacer h={space(3)} />
      <Button title={wait > 0 ? tr('Send a new code ({n}s)', { n: wait }) : 'Send a new code'} variant="secondary" size="md" disabled={wait > 0 || busy} onPress={send} />
      <Button title="Use a different email" variant="ghost" size="md" onPress={() => { setSentTo(null); setCode(''); setError(null); }} />
    </>
  );
}

/** Backup: the earlier email and password sign-in, for owners who already set a password. */
function PasswordForm() {
  const { signInOwner, signUpOwner } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const submit = async () => {
    setError(null); setInfo(null);
    if (!email.includes('@')) return setError('Enter your email');
    if (password.length < 8) return setError('Password must be at least 8 characters');
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInOwner(email, password);
        router.replace('/');
      } else {
        const r = await signUpOwner(email, password);
        if (r.needsConfirmation) setInfo('Check your email and tap the link to confirm. Then come back here, tap Sign in and enter the same email and password.');
        else router.replace(r.existing ? '/' : '/setup-shop');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Segmented options={[{ key: 'signin', label: 'Sign in' }, { key: 'signup', label: 'New shop' }]} value={mode} onChange={setMode} />
      <Spacer h={space(5)} />
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry={!showPw} autoCapitalize="none" autoCorrect={false} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} />
      <Button title={showPw ? 'Hide password' : 'Show password'} icon={showPw ? 'eye-off-outline' : 'eye-outline'} variant="ghost" size="md"
        onPress={() => setShowPw((v) => !v)} style={{ alignSelf: 'flex-start', paddingHorizontal: 0, marginTop: -space(2), marginBottom: space(2) }} />
      <ErrorBox message={error} />
      {info && <Body style={{ color: colors.success, marginBottom: space(3) }}>{info}</Body>}
      <Button title={mode === 'signin' ? 'Sign in' : 'Create account'} onPress={submit} loading={busy} />
    </>
  );
}
