import { Redirect } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Body, Loading, Screen, H1, Muted } from '@/components/ui';
import { isConfigured } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';

/** Sends each person to the right place for their role. */
export default function Index() {
  const { loading, session, employee, needsShop, isPlatformAdmin } = useAuth();
  if (!isConfigured) {
    return (
      <Screen>
        <H1>Setup needed</H1>
        <Body style={{ marginTop: 12 }}>
          Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to a .env file, then restart the app. See README.md.
        </Body>
      </Screen>
    );
  }
  if (loading) return <View style={{ flex: 1, justifyContent: 'center' }}><Loading /></View>;
  if (!session) return <Redirect href="/welcome" />;
  if (needsShop) return <Redirect href="/setup-shop" />;
  // The platform admin's own login has no salon: open the admin panel.
  if (!employee && isPlatformAdmin) return <Redirect href="/platform-admin" />;
  if (!employee) return <Screen><Muted>Loading your shop...</Muted></Screen>;
  return employee.role === 'owner' ? <Redirect href="/dashboard" /> : <Redirect href="/home" />;
}
