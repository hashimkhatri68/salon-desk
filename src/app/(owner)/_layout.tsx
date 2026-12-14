import { tr, useLang } from '@/i18n';
import { Ionicons } from '@expo/vector-icons';
import type { ColorValue } from 'react-native';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import React from 'react';
import { PinnedHeaderContext, ShopHeader } from '@/components/ShopHeader';
import { useAuth } from '@/providers/AuthProvider';
import { brandFamily } from '@/lib/fonts';
import { colors } from '@/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
const icon = (name: IconName) => ({ color, size }: { color: ColorValue; size: number }) => <Ionicons name={name} size={size} color={color as string} />;

export default function OwnerTabs() {
  const { employee, loading } = useAuth();
  const lang = useLang();
  if (!loading && employee?.role !== 'owner') return <Redirect href="/" />;
  return (
    <PinnedHeaderContext.Provider value={true}>
    <Tabs
      screenOptions={{
        headerShown: true,
        header: () => <ShopHeader showAlerts />,
        tabBarActiveTintColor: colors.gold,
        tabBarInactiveTintColor: '#AFC0D8',
        tabBarLabelStyle: { fontSize: 11, fontFamily: brandFamily('700', lang === 'ar') },
        tabBarItemStyle: { paddingHorizontal: 0 },
        tabBarStyle: { minHeight: 60, backgroundColor: colors.primary, borderTopColor: colors.gold, borderTopWidth: 2 },
      }}
    >
      <Tabs.Screen name="dashboard" options={{ title: tr('Dashboard'), tabBarLabel: tr('Home'), tabBarIcon: icon('grid-outline') }} />
      <Tabs.Screen name="transactions" options={{ title: tr('Transactions'), tabBarLabel: tr('Sales'), tabBarIcon: icon('receipt-outline') }} />
      <Tabs.Screen name="employees" options={{ title: tr('Employees'), tabBarLabel: tr('Staff'), tabBarIcon: icon('people-outline') }} />
      <Tabs.Screen name="reports" options={{ title: tr('Reports'), tabBarIcon: icon('bar-chart-outline') }} />
      <Tabs.Screen name="settings" options={{ title: tr('Settings'), tabBarIcon: icon('settings-outline') }} />
      <Tabs.Screen name="help" options={{ title: tr('Help'), tabBarIcon: icon('help-circle-outline') }} />
    </Tabs>
    </PinnedHeaderContext.Provider>
  );
}
