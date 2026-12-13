import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';
import { getSelectedSalon } from './salon';

export interface PickedFile { base64: string; mimeType: string }
export interface ExtractedItem { name: string; price: number | null }

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    const n = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (b === undefined ? '=' : B64[(n >> 6) & 63]) + (c === undefined ? '=' : B64[n & 63]);
  }
  return out;
}

const MAX_BYTES = 10 * 1024 * 1024;

/** Take a photo of the price list with the camera, or pick one from the gallery. */
export async function pickPriceListPhoto(fromCamera: boolean): Promise<PickedFile | null> {
  if (fromCamera) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Allow camera access to take a photo of the price list.');
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, base64: true };
  const res = fromCamera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  let base64 = a.base64 ?? '';
  if (!base64) base64 = toBase64(new Uint8Array(await (await fetch(a.uri)).arrayBuffer()));
  const mimeType = a.mimeType && /^image\/(png|jpeg|webp|gif)$/.test(a.mimeType) ? a.mimeType : 'image/jpeg';
  return { base64, mimeType };
}

/** Pick a PDF (or an image file) of the price list. */
export async function pickPriceListFile(): Promise<PickedFile | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  if (a.size && a.size > MAX_BYTES) throw new Error('That file is too large. Use a file under 10 MB.');
  const bytes = new Uint8Array(await (await fetch(a.uri)).arrayBuffer());
  if (bytes.byteLength > MAX_BYTES) throw new Error('That file is too large. Use a file under 10 MB.');
  const name = (a.name ?? '').toLowerCase();
  let mimeType = (a.mimeType ?? '').toLowerCase();
  if (!mimeType || mimeType === 'application/octet-stream') {
    mimeType = name.endsWith('.pdf') ? 'application/pdf' : name.endsWith('.png') ? 'image/png' : name.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
  }
  if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
  return { base64: toBase64(bytes), mimeType };
}

/** Sends the file to the server, which reads the services and prices on it. Nothing is saved yet. */
export async function extractPriceList(file: PickedFile): Promise<{ items: ExtractedItem[]; currency: string | null }> {
  const salon = getSelectedSalon();
  const { data, error } = await supabase.functions.invoke('extract-price-list', {
    body: { file_base64: file.base64, mime_type: file.mimeType },
    headers: salon ? { 'x-salon-id': salon } : undefined,
  });
  if (error) {
    let msg = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === 'function') msg = (await ctx.json()).error ?? msg;
    } catch { /* keep generic message */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return { items: (data?.items ?? []) as ExtractedItem[], currency: data?.currency ?? null };
}

export const normName = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
