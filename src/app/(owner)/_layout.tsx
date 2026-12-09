import { Ionicons } from '@expo/vector-icons';
import type { ColorValue } from 'react-native';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import React from 'react';
import { useAuth } from '@/providers/AuthProvider';
import { colors, tabColor } from '@/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
const icon = (name: IconName) => ({ color, size }: { color: ColorValue; size: number }) => <Ionicons name={name} size={size} color={color as string} />;

export default function OwnerTabs() {
  const { employee, loading } = useAuth();
  if (!loading && employee?.role !== 'owner') return <Redirect href="/" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
        tabBarStyle: { minHeight: 60 },
      }}
    >
      <Tabs.Screen name="dashboard" options={{ tabBarActiveTintColor: tabColor.dashboard, title: 'Dashboard', tabBarIcon: icon('grid-outline') }} />
      <Tabs.Screen name="transactions" options={{ tabBarActiveTintColor: tabColor.transactions, title: 'Transactions', tabBarIcon: icon('receipt-outline') }} />
      <Tabs.Screen name="employees" options={{ tabBarActiveTintColor: tabColor.employees, title: 'Employees', tabBarIcon: icon('people-outline') }} />
      <Tabs.Screen name="reports" options={{ tabBarActiveTintColor: tabColor.reports, title: 'Reports', tabBarIcon: icon('bar-chart-outline') }} />
      <Tabs.Screen name="settings" options={{ tabBarActiveTintColor: tabColor.settings, title: 'Settings', tabBarIcon: icon('settings-outline') }} />
    </Tabs>
  );
}
