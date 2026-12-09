import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { ClosingView } from '@/components/ClosingView';

export default function CloseDay() {
  const { date } = useLocalSearchParams<{ date?: string }>();
  return <ClosingView date={date} edges={[]} />;
}
