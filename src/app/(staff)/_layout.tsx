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

/** Barbers: Home, New Service, My Sales, Profile, Help. Cashiers also get Bills and Closing. */
export default function StaffTabs() {
  const { employee, loading } = useAuth();
  const lang = useLang();
  if (!loading && (!employee || employee.role === 'owner')) return <Redirect href="/" />;
  const cashier = employee?.role === 'cashier';
  return (
    <PinnedHeaderContext.Provider value={true}>
    <Tabs
      screenOptions={{
        headerShown: true,
        header: () => <ShopHeader />,
        tabBarActiveTintColor: colors.gold,
        tabBarInactiveTintColor: '#AFC0D8',
        tabBarLabelStyle: { fontSize: 11, fontFamily: brandFamily('700', lang === 'ar') },
        tabBarItemStyle: { paddingHorizontal: 0 },
        tabBarStyle: { minHeight: 60, backgroundColor: colors.primary, borderTopColor: colors.gold, borderTopWidth: 2 },
      }}
    >
      <Tabs.Screen name="home" options={{ title: tr('Home'), tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen name="sell" options={{ title: tr('New Service'), tabBarLabel: tr('New sale'), tabBarIcon: icon('add-circle-outline') }} />
      <Tabs.Screen name="sales" options={{ title: tr(cashier ? 'Bills' : 'My Sales'), tabBarIcon: icon('receipt-outline') }} />
      <Tabs.Screen name="closing" options={{ title: tr('Closing'), tabBarIcon: icon('lock-closed-outline'), href: cashier ? undefined : null }} />
      <Tabs.Screen name="profile" options={{ title: tr('Profile'), tabBarIcon: icon('person-circle-outline') }} />
      <Tabs.Screen name="help" options={{ title: tr('Help'), tabBarIcon: icon('help-circle-outline') }} />
    </Tabs>
    </PinnedHeaderContext.Provider>
  );
}
