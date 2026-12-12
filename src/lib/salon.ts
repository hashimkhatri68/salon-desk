import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The salon picked on this device, for owners with several salons. It is sent with every
 * request as the "x-salon-id" header, so the server shows that salon's data.
 */
let selected: string | null = null;
const key = (userId: string) => `salonqa.salon.${userId}`;

export const getSelectedSalon = () => selected;

export async function loadSelectedSalon(userId: string) {
  try { selected = (await AsyncStorage.getItem(key(userId))) || null; } catch { selected = null; }
  return selected;
}

export async function saveSelectedSalon(userId: string, salonId: string | null) {
  selected = salonId;
  try {
    if (salonId) await AsyncStorage.setItem(key(userId), salonId);
    else await AsyncStorage.removeItem(key(userId));
  } catch {}
}

export const clearSelectedSalon = () => { selected = null; };
