import { Stack } from 'expo-router/stack';
import React from 'react';
import { colors } from '@/theme';

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}
