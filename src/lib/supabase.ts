import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** null până când sunt setate variabilele din .env (vezi README) */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;

export const GALLERY_BUCKET = 'gallery';

export function photoUrl(path: string): string {
  if (/^https?:|^\//.test(path)) return path;
  if (!supabase) return '';
  return supabase.storage.from(GALLERY_BUCKET).getPublicUrl(path).data.publicUrl;
}
