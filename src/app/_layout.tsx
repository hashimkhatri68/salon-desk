import { Stack } from 'expo-router/stack';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { View } from 'react-native';
import { Loading } from '@/components/ui';
import { UpdatePrompt } from '@/components/UpdatePrompt';
import { AuthProvider, useAuth } from '@/providers/AuthProvider';
import { SubscriptionProvider } from '@/providers/SubscriptionProvider';
import { SyncProvider } from '@/providers/SyncProvider';
import { colors } from '@/theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <SyncProvider>
          <SubscriptionProvider>
            <StatusBar style="dark" />
            <AppStack />
            <UpdatePrompt />
          </SubscriptionProvider>
        </SyncProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

/** Shop screens only exist for a signed-in, active employee; anything else goes back to the start. */
function AppStack() {
  const { loading, employee } = useAuth();
  if (loading) return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}><Loading /></View>;
  return (
    <Stack
      screenOptions={{
        headerTransparent: false,
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.ink, fontWeight: '700' },
        contentStyle: { backgroundColor: colors.bg },
        headerBackTitle: 'Back',
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Protected guard={!!employee}>
        <Stack.Screen name="(owner)" options={{ headerShown: false }} />
        <Stack.Screen name="(staff)" options={{ headerShown: false }} />
        <Stack.Screen name="sale/[id]" options={{ title: 'Sale' }} />
        <Stack.Screen name="new-sale" options={{ title: 'New sale', presentation: 'modal' }} />
        <Stack.Screen name="close-day" options={{ title: 'Daily closing' }} />
        <Stack.Screen name="employee/[id]" options={{ title: 'Performance' }} />
      </Stack.Protected>
      <Stack.Protected guard={employee?.role === 'owner'}>
        <Stack.Screen name="services" options={{ title: 'Services & prices' }} />
        <Stack.Screen name="alerts" options={{ title: 'Alerts' }} />
        <Stack.Screen name="audit" options={{ title: 'Audit trail' }} />
        <Stack.Screen name="platform-admin" options={{ title: 'SalonQA platform admin' }} />
      </Stack.Protected>
    </Stack>
  );
}
