import { useDirection } from '@/i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LegalView } from '@/components/LegalView';
import { Text } from '@/components/Text';
import { Button, Segmented } from '@/components/ui';
import { getLang, useLang } from '@/i18n';
import { LEGAL_VERSION, PRIVACY, TERMS } from '@/legal/content';
import { useAuth } from '@/providers/AuthProvider';
import { colors, space } from '@/theme';

const key = (userId: string) => `salonqa.legal.${LEGAL_VERSION}.${userId}`;

/** After sign-in, each user accepts the current Terms of Use and Privacy Policy once (and again when they change). */
export function LegalGate() {
  const dir = useDirection();
  const { session, employee } = useAuth();
  useLang();
  const userId = session?.user.id;
  const [needed, setNeeded] = useState(false);
  const [tab, setTab] = useState<'terms' | 'privacy'>('terms');
  const [ticked, setTicked] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!userId || !employee) { setNeeded(false); return; }
    AsyncStorage.getItem(key(userId)).then((v) => { if (alive) setNeeded(!v); }).catch(() => {});
    return () => { alive = false; };
  }, [userId, employee]);

  if (!needed || !userId) return null;
  const lang = getLang();
  const doc = (tab === 'terms' ? TERMS : PRIVACY)[lang];
  const accept = async () => {
    await AsyncStorage.setItem(key(userId), new Date().toISOString());
    setNeeded(false);
  };
  return (
    <Modal visible animationType="slide" onRequestClose={() => {}}>
      <View style={[dir, { flex: 1, backgroundColor: colors.bg, paddingTop: space(10) }]}>
        <View style={{ paddingHorizontal: space(4) }}>
          <Text style={{ fontSize: 20, fontWeight: '800', color: colors.primary }}>Before you start</Text>
          <Text style={{ fontSize: 14, color: colors.inkSoft, marginTop: 4, marginBottom: space(3) }}>Please read and accept the SalonDesk Terms of Use and Privacy Policy.</Text>
          <Segmented options={[{ key: 'terms', label: 'Terms of Use' }, { key: 'privacy', label: 'Privacy Policy' }]} value={tab} onChange={setTab} />
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: space(4) }}>
          <LegalView doc={doc} rtl={lang === 'ar'} />
        </ScrollView>
        <View style={{ padding: space(4), borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.card }}>
          <Pressable onPress={() => setTicked((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: space(3) }}>
            <Ionicons name={ticked ? 'checkbox' : 'square-outline'} size={24} color={colors.primary} />
            <Text style={{ flex: 1, fontSize: 14, color: colors.ink }}>I have read and agree to the Terms of Use and Privacy Policy</Text>
          </Pressable>
          <Button title="I agree" icon="checkmark-circle" variant="success" disabled={!ticked} onPress={accept} />
        </View>
      </View>
    </Modal>
  );
}
