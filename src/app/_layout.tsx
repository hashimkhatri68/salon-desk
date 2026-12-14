import '@/lib/webAlert';
import { initLang, tr, useDirection, useLang } from '@/i18n';
import { Stack } from 'expo-router/stack';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { View } from 'react-native';
import { useFonts } from 'expo-font';
import { FONT_FILES, brandFamily } from '@/lib/fonts';
import { Loading } from '@/components/ui';
import { LegalGate } from '@/components/LegalGate';
import { UpdatePrompt } from '@/components/UpdatePrompt';
import { SplitIntro } from '@/components/SplitIntro';
import { AuthProvider, useAuth } from '@/providers/AuthProvider';
import { SubscriptionProvider } from '@/providers/SubscriptionProvider';
import { SyncProvider } from '@/providers/SyncProvider';
import { colors } from '@/theme';

export default function RootLayout() {
  const [langReady, setLangReady] = useState(false);
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  useEffect(() => { initLang().finally(() => setLangReady(true)); }, []);
  // If the fonts can't load, carry on with the system font rather than blocking the app.
  const ready = langReady && (fontsLoaded || !!fontError);
  if (!ready) return <View style={{ flex: 1, backgroundColor: '#02072F' }} />;
  return (
    <SafeAreaProvider>
      <DirectionRoot>
      <AuthProvider>
        <SyncProvider>
          <SubscriptionProvider>
            <StatusBar style="dark" />
            <AppStack />
            <UpdatePrompt />
            <LegalGate />
          </SubscriptionProvider>
        </SyncProvider>
      </AuthProvider>
      </DirectionRoot>
      <SplitIntro />
    </SafeAreaProvider>
  );
}

/** Lays the whole app out right to left in Arabic, straight away. */
function DirectionRoot({ children }: { children: React.ReactNode }) {
  const dir = useDirection();
  return <View style={[{ flex: 1 }, dir]}>{children}</View>;
}

/** Shop screens only exist for a signed-in, active employee; anything else goes back to the start. */
function AppStack() {
  const lang = useLang();
  const { loading, employee, isPlatformAdmin } = useAuth();
  if (loading) return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}><Loading /></View>;
  return (
    <Stack
      screenOptions={{
        headerTransparent: false,
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.ink, fontFamily: brandFamily('700', lang === 'ar') },
        contentStyle: { backgroundColor: colors.bg },
        headerBackTitle: 'Back',
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="legal/[doc]" options={{ title: '' }} />
      <Stack.Protected guard={!!employee}>
        <Stack.Screen name="(owner)" options={{ headerShown: false }} />
        <Stack.Screen name="(staff)" options={{ headerShown: false }} />
        <Stack.Screen name="sale/[id]" options={{ title: tr('Sale') }} />
        <Stack.Screen name="new-sale" options={{ title: tr('New sale'), presentation: 'modal' }} />
        <Stack.Screen name="close-day" options={{ title: tr('Daily closing') }} />
        <Stack.Screen name="employee/[id]" options={{ title: tr('Performance') }} />
      </Stack.Protected>
      <Stack.Protected guard={employee?.role === 'owner'}>
        <Stack.Screen name="services" options={{ title: tr('Services & prices') }} />
        <Stack.Screen name="alerts" options={{ title: tr('Alerts') }} />
        <Stack.Screen name="audit" options={{ title: tr('Audit trail') }} />
        <Stack.Screen name="add-salon" options={{ title: '' }} />
        <Stack.Screen name="all-salons" options={{ title: '' }} />
      </Stack.Protected>
      <Stack.Protected guard={isPlatformAdmin}>
        <Stack.Screen name="platform-admin" options={{ title: tr('Salon24/7 platform admin') }} />
        <Stack.Screen name="admin-services" options={{ title: tr('Load services and prices') }} />
        <Stack.Screen name="admin-shop" options={{ title: '' }} />
        <Stack.Screen name="admin-signups" options={{ title: tr('Unfinished sign-ups') }} />
        <Stack.Screen name="admin-admins" options={{ title: tr('Admins') }} />
      </Stack.Protected>
    </Stack>
  );
}
