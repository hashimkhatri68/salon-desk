import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';

export interface PickedLogo { uri: string; mimeType: string }

/** Lets the owner pick a square image for their salon logo. Returns null if they cancel. */
export async function pickLogo(): Promise<PickedLogo | null> {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7,
  });
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  const mimeType = a.mimeType && /^image\/(png|jpeg|webp)$/.test(a.mimeType) ? a.mimeType : 'image/jpeg';
  return { uri: a.uri, mimeType };
}

/** Uploads the logo to the salon's folder and saves it on the salon. Returns the public URL. */
export async function uploadLogo(businessId: string, logo: PickedLogo): Promise<string> {
  const body = await (await fetch(logo.uri)).arrayBuffer();
  if (body.byteLength > 2 * 1024 * 1024) throw new Error('That image is too large. Pick one under 2 MB.');
  const ext = logo.mimeType === 'image/png' ? 'png' : logo.mimeType === 'image/webp' ? 'webp' : 'jpg';
  const path = `${businessId}/logo-${Date.now()}.${ext}`;
  const up = await supabase.storage.from('salon-logos').upload(path, body, { contentType: logo.mimeType, upsert: false });
  if (up.error) throw new Error(up.error.message);
  const url = supabase.storage.from('salon-logos').getPublicUrl(path).data.publicUrl;
  const { error } = await supabase.rpc('set_business_logo', { p_business: businessId, p_url: url });
  if (error) throw new Error(error.message);
  return url;
}

export async function removeLogo(businessId: string) {
  const { error } = await supabase.rpc('set_business_logo', { p_business: businessId, p_url: null });
  if (error) throw new Error(error.message);
}
