import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { Body, Button, ErrorBox, Field, H1, Muted, Screen, Segmented, Spacer } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import { signInWithGoogle } from '@/lib/googleSignIn';
import { colors, space } from '@/theme';

export default function OwnerLogin() {
  const { signInOwner, signUpOwner } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const [googleBusy, setGoogleBusy] = useState(false);
  const google = async () => {
    setError(null); setInfo(null); setGoogleBusy(true);
    try { await signInWithGoogle(); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setGoogleBusy(false); }
  };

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
    <Screen edges={['top', 'bottom']}>
      <View style={{ maxWidth: 480, width: '100%', alignSelf: 'center', paddingTop: space(8) }}>
        <Button title="Back" icon="chevron-back" variant="ghost" size="md" onPress={() => router.back()} style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} />
        <H1>Owner account</H1>
        <Muted style={{ marginTop: 4, marginBottom: space(5) }}>Full access to the dashboard, reports, staff and settings.</Muted>
        <Button title="Continue with Google" icon="logo-google" variant="secondary" onPress={google} loading={googleBusy} />
        <Muted style={{ marginTop: space(2), textAlign: 'center' }}>Quickest way in. New owners can start here too. You stay signed in on this phone.</Muted>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3), marginVertical: space(5) }}>
          <View style={{ flex: 1, height: 1, backgroundColor: colors.line }} />
          <Text style={{ color: colors.inkSoft, fontSize: 13 }}>or use email</Text>
          <View style={{ flex: 1, height: 1, backgroundColor: colors.line }} />
        </View>
        <Segmented options={[{ key: 'signin', label: 'Sign in' }, { key: 'signup', label: 'New shop' }]} value={mode} onChange={setMode} />
        <Spacer h={space(5)} />
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry={!showPw} autoCapitalize="none" autoCorrect={false} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} />
        <Button title={showPw ? 'Hide password' : 'Show password'} icon={showPw ? 'eye-off-outline' : 'eye-outline'} variant="ghost" size="md"
          onPress={() => setShowPw((v) => !v)} style={{ alignSelf: 'flex-start', paddingHorizontal: 0, marginTop: -space(2), marginBottom: space(2) }} />
        <ErrorBox message={error} />
        {info && <Body style={{ color: colors.success, marginBottom: space(3) }}>{info}</Body>}
        <Button title={mode === 'signin' ? 'Sign in' : 'Create account'} onPress={submit} loading={busy} />
      </View>
    </Screen>
  );
}
