import { router } from 'expo-router';
import React from 'react';
import { ProfileCard } from '@/components/ProfileCard';
import { Button, H1, PoweredBy, Screen } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import { space } from '@/theme';

export default function Profile() {
  const { signOut } = useAuth();
  return (
    <Screen>
      <H1 style={{ marginBottom: space(4) }}>Profile</H1>
      <ProfileCard />
      <Button title="Sign out" icon="log-out-outline" variant="danger" style={{ marginTop: space(6) }}
        onPress={async () => { await signOut(); router.replace('/welcome'); }} />
      <PoweredBy />
    </Screen>
  );
}
