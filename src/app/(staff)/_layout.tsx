import { Ionicons } from '@expo/vector-icons';
import type { ColorValue } from 'react-native';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import React from 'react';
import { useAuth } from '@/providers/AuthProvider';
import { colors } from '@/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
const icon = (name: IconName) => ({ color, size }: { color: ColorValue; size: number }) => <Ionicons name={name} size={size} color={color as string} />;

/** Barbers: Home, New Service, My Sales, Profile. Cashiers also get Bills and Closing. */
export default function StaffTabs() {
  const { employee, loading } = useAuth();
  if (!loading && (!employee || employee.role === 'owner')) return <Redirect href="/" />;
  const cashier = employee?.role === 'cashier';
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarStyle: { minHeight: 60 },
      }}
    >
      <Tabs.Screen name="home" options={{ title: 'Home', tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen name="sell" options={{ title: 'New Service', tabBarIcon: icon('add-circle-outline') }} />
      <Tabs.Screen name="sales" options={{ title: cashier ? 'Bills' : 'My Sales', tabBarIcon: icon('receipt-outline') }} />
      <Tabs.Screen name="closing" options={{ title: 'Closing', tabBarIcon: icon('lock-closed-outline'), href: cashier ? undefined : null }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: icon('person-circle-outline') }} />
    </Tabs>
  );
}
