import { supabase } from './supabase';

/**
 * A class's picture is stored in `classes.image_url` as either
 *   'preset:N' → one of the studio photos bundled with the app (below)
 *   a URL      → a photo staff uploaded to the `class-images` storage bucket
 *   null       → no picture
 *
 * Preset photos: Unsplash License (free to use, no attribution needed) —
 * credits in assets/images/class-presets/CREDITS.md.
 */
export const PRESET_IMAGES: { key: string; source: number }[] = [
  { key: 'preset:1', source: require('@/assets/images/class-presets/studio-1.jpg') },
  { key: 'preset:2', source: require('@/assets/images/class-presets/studio-2.jpg') },
  { key: 'preset:3', source: require('@/assets/images/class-presets/studio-3.jpg') },
];

export const DEFAULT_CLASS_IMAGE = PRESET_IMAGES[0].key;

export function isPresetImage(value: string | null | undefined): boolean {
  return !!value && value.startsWith('preset:');
}

/** A bundled asset (require → number) or a remote photo */
export type ClassImageSource = number | { uri: string };

/** What to hand to <Image source>; null when the class has no picture. */
export function classImageSource(value: string | null | undefined): ClassImageSource | null {
  if (!value) return null;
  if (isPresetImage(value)) return PRESET_IMAGES.find((p) => p.key === value)?.source ?? null;
  return { uri: value };
}

const BUCKET = 'class-images';

/** Uploads a photo picked from the phone and returns its public URL. */
export async function uploadClassImage(localUri: string, mimeType?: string | null): Promise<string> {
  const contentType = mimeType || 'image/jpeg';
  const ext = contentType.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
  const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const body = await (await fetch(localUri)).arrayBuffer();
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType });
  if (error) throw new Error(error.message);
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
