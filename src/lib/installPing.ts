import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { supabase } from './supabase';
import { APP_VERSION } from './version';

const KEY = 'install:logged';

/** Tells Salon24/7 once that the app was installed on this phone or browser. No personal data is sent. */
export async function logInstallOnce() {
  try {
    if (await AsyncStorage.getItem(KEY)) return;
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}-${Math.random().toString(36).slice(2, 12)}`;
    const { error } = await supabase.rpc('log_app_install', { p_device: id, p_platform: Platform.OS, p_version: APP_VERSION });
    if (!error) await AsyncStorage.setItem(KEY, id);
  } catch {
    // Offline or not set up yet: try again next time the app opens.
  }
}
