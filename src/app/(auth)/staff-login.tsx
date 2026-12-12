import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { Button, ErrorBox, Field, H1, Muted, Row, Screen, Spacer } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { colors, radius, space } from '@/theme';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

/** Shop code + username are remembered on the device; staff then just type their PIN. */
export default function StaffLogin() {
  const { signInStaff } = useAuth();
  const [shopCode, setShopCode] = useState('');
  const [shopName, setShopName] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    AsyncStorage.multiGet(['staff:shop', 'staff:user']).then(([[, s], [, u]]) => {
      if (s) setShopCode(s);
      if (u) setUsername(u);
    });
  }, []);

  useEffect(() => {
    const code = shopCode.replace(/\s/g, '').toUpperCase();
    if (code.length < 3) { setShopName(null); return; }
    const t = setTimeout(async () => {
      const { data } = await supabase.rpc('shop_for_code', { p_code: code });
      setShopName((data as { name?: string } | null)?.name ?? '');
    }, 400);
    return () => clearTimeout(t);
  }, [shopCode]);

  const submit = async (p = pin) => {
    setError(null);
    if (!shopCode.trim() || !username.trim()) return setError('Enter the shop code and your username');
    if (p.length < 4) return setError('Enter your PIN');
    setBusy(true);
    try {
      await signInStaff(shopCode, username, p);
      await AsyncStorage.multiSet([['staff:shop', shopCode.trim().toUpperCase()], ['staff:user', username.trim().toLowerCase()]]);
      router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  const press = (k: string) => {
    if (k === 'del') return setPin((v) => v.slice(0, -1));
    if (!k || pin.length >= 6) return;
    setPin(pin + k);
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={{ maxWidth: 420, width: '100%', alignSelf: 'center', paddingTop: space(6) }}>
        <Button title="Back" icon="chevron-back" variant="ghost" size="md" onPress={() => router.back()} style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} />
        <H1>Staff sign in</H1>
        <Spacer h={space(4)} />
        <Row gap={10}>
          <Field style={{ flex: 1 }} label="Shop code" value={shopCode} onChangeText={(t) => setShopCode(t.toUpperCase())} autoCapitalize="characters" autoCorrect={false} />
          <Field style={{ flex: 1 }} label="Username" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} />
        </Row>
        {shopName !== null && (
          <Muted style={{ marginTop: -6, marginBottom: space(3) }}>{shopName ? `Shop: ${shopName}` : 'No shop with that code'}</Muted>
        )}
        <Row style={{ justifyContent: 'center', gap: 14, marginVertical: space(4) }}>
          {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
            <View key={i} style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: i < pin.length ? colors.primary : colors.line }} />
          ))}
        </Row>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
          {KEYS.map((k, i) => (
            <Pressable
              key={i}
              disabled={!k}
              onPress={() => press(k)}
              style={({ pressed }) => ({
                width: '31%', height: 64, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center',
                backgroundColor: !k ? 'transparent' : pressed ? colors.primarySoft : colors.card,
              })}
            >
              {k === 'del' ? <Ionicons name="backspace-outline" size={26} color={colors.ink} /> : <Text style={{ fontSize: 26, fontWeight: '600', color: colors.ink }}>{k}</Text>}
            </Pressable>
          ))}
        </View>
        <Spacer h={space(4)} />
        <ErrorBox message={error} />
        <Button title="Sign in" onPress={() => submit()} loading={busy} disabled={pin.length < 4} />
      </View>
    </Screen>
  );
}
