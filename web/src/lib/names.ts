import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export interface CompMeta {
  ar: string;
  emblem: string | null;
  region: string | null;
  area: string | null;
  kind: string;
}

export interface NameMaps {
  teams: Record<string, string>;
  comps: Record<string, string>;
  compMeta: Record<string, CompMeta>;
  ready: boolean;
}

const EMPTY: NameMaps = { teams: {}, comps: {}, compMeta: {}, ready: false };

/** Country/area names the providers send in English, rendered in Arabic. */
const AREA_AR: Record<string, string> = {
  england: 'إنجلترا', europe: 'أوروبا', netherlands: 'هولندا', brazil: 'البرازيل',
  spain: 'إسبانيا', italy: 'إيطاليا', germany: 'ألمانيا', portugal: 'البرتغال',
  france: 'فرنسا', world: 'العالم', scotland: 'اسكتلندا', turkey: 'تركيا',
  'south america': 'أمريكا الجنوبية', 'north america': 'أمريكا الشمالية', africa: 'أفريقيا', asia: 'آسيا',
};

export function areaName(value?: string | null) {
  if (!value || !value.trim()) return '';
  return AREA_AR[value.trim().toLowerCase()] ?? value;
}

let cache: NameMaps | null = null;
let inflight: Promise<NameMaps> | null = null;

async function load(): Promise<NameMaps> {
  const teams: Record<string, string> = {};
  // PostgREST caps a response at the project row limit (1000), so page through it.
  for (let from = 0; ; from += 1000) {
    const page = await supabase.from('ext_teams').select('id,name_ar').not('name_ar', 'is', null).range(from, from + 999);
    const rows = (page.data ?? []) as { id: string; name_ar: string }[];
    for (const r of rows) teams[r.id] = r.name_ar;
    if (rows.length < 1000) break;
  }
  const c = await supabase.from('ext_competitions').select('id,name,name_ar,emblem,region,area_name,kind').limit(2000);
  const comps: Record<string, string> = {};
  const compMeta: Record<string, CompMeta> = {};
  for (const r of (c.data ?? []) as {
    id: string; name: string; name_ar: string | null; emblem: string | null;
    region: string | null; area_name: string | null; kind: string;
  }[]) {
    const ar = r.name_ar ?? r.name;
    comps[r.id] = ar;
    compMeta[r.id] = { ar, emblem: r.emblem, region: r.region, area: areaName(r.area_name), kind: r.kind };
  }
  return { teams, comps, compMeta, ready: true };
}

/** One shared source of Arabic names for every screen. */
export function useNameMaps(): NameMaps {
  const [maps, setMaps] = useState<NameMaps>(cache ?? EMPTY);
  useEffect(() => {
    if (cache) { setMaps(cache); return; }
    let alive = true;
    if (!inflight) inflight = load().then((m) => { cache = m; return m; });
    inflight.then((m) => { if (alive) setMaps(m); }).catch(() => { if (alive) setMaps(EMPTY); });
    return () => { alive = false; };
  }, []);
  return maps;
}

export function teamName(maps: NameMaps, id: string, fallback: string) {
  return maps.teams[id] ?? fallback;
}

export function compName(maps: NameMaps, id: string, fallback?: string | null) {
  return maps.comps[id] ?? (fallback && fallback.trim() ? fallback : id);
}
