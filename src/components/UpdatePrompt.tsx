import { useDirection } from '@/i18n';
import React, { useEffect, useState } from 'react';
import { AppState, Linking, Modal, Platform, View } from 'react-native';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { APP_VERSION, compareVersions, fetchLatestRelease, LatestRelease } from '@/lib/version';
import { colors, space } from '@/theme';

/** Checks for a newer APK on start and whenever the app comes back to the front. */
export function UpdatePrompt() {
  const dir = useDirection();
  const [latest, setLatest] = useState<LatestRelease | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let alive = true;
    const check = async () => {
      const r = await fetchLatestRelease();
      if (alive && r && compareVersions(r.version, APP_VERSION) > 0) setLatest(r);
    };
    check();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') check(); });
    return () => { alive = false; sub.remove(); };
  }, []);

  const visible = !!latest && dismissed !== latest.version;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setDismissed(latest?.version ?? null)}>
      <View style={[dir, { flex: 1, backgroundColor: 'rgba(6,22,64,0.55)', justifyContent: 'center', padding: space(6) }]}>
        <View style={{ backgroundColor: colors.card, borderRadius: 20, padding: space(6), borderWidth: 2, borderColor: colors.gold, maxWidth: 440, width: '100%', alignSelf: 'center' }}>
          <Text style={{ fontSize: 20, fontWeight: '800', color: colors.primary }}>New SalonDesk update</Text>
          <Text style={{ fontSize: 15, color: colors.inkSoft, marginTop: space(2) }}>
            Version {latest?.version} is ready. You have {APP_VERSION}. Update now to get the latest fixes. Your shop data stays safe.
          </Text>
          {latest?.notes ? <Text style={{ fontSize: 14, color: colors.ink, marginTop: space(3) }}>{latest.notes}</Text> : null}
          <View style={{ marginTop: space(5), gap: space(3) }}>
            <Button title="Update now" icon="download-outline" variant="success" onPress={() => { if (latest) Linking.openURL(latest.url); }} />
            <Button title="Later" variant="secondary" onPress={() => setDismissed(latest?.version ?? null)} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
