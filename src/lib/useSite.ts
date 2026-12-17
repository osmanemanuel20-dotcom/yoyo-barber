import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import type { GalleryItem, Service, Settings, WorkingHour } from './types';

export interface SiteData {
  ready: boolean;
  connected: boolean;
  error: string | null;
  settings: Settings | null;
  services: Service[];
  hours: WorkingHour[];
  gallery: GalleryItem[];
}

let cache: SiteData | null = null;

export function useSite(): SiteData {
  const [data, setData] = useState<SiteData>(
    cache ?? { ready: !supabase, connected: !!supabase, error: null, settings: null, services: [], hours: [], gallery: [] },
  );

  useEffect(() => {
    if (!supabase || cache) return;
    let alive = true;
    Promise.all([
      supabase.from('settings').select('*').eq('id', 1).single(),
      supabase.from('services').select('*').eq('active', true).order('sort').order('name'),
      supabase.from('working_hours').select('*').order('weekday').order('start_time'),
      supabase.from('gallery').select('*').order('sort').order('created_at', { ascending: false }),
    ]).then(([s, sv, h, g]) => {
      if (!alive) return;
      const err = s.error || sv.error || h.error || g.error;
      const next: SiteData = {
        ready: true,
        connected: true,
        error: err ? err.message : null,
        settings: (s.data as Settings) ?? null,
        services: (sv.data as Service[]) ?? [],
        hours: (h.data as WorkingHour[]) ?? [],
        gallery: (g.data as GalleryItem[]) ?? [],
      };
      if (!err) cache = next;
      setData(next);
    });
    return () => {
      alive = false;
    };
  }, []);

  return data;
}

export function clearSiteCache() {
  cache = null;
}
