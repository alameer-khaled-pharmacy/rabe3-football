import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  let body: { q?: string } = {};
  try { body = await req.json(); } catch { /* ignore */ }
  const q = String(body.q ?? '').trim();
  if (q.length < 2) return json({ players: [] });

  const { data: cached } = await admin.from('ext_players').select('id,name,name_ar,photo,team,nationality,position').ilike('name', `%${q}%`).limit(8);
  if (cached && cached.length) return json({ players: cached, cached: true });

  try {
    const res = await fetch(`https://www.thesportsdb.com/api/v1/json/123/searchplayers.php?p=${encodeURIComponent(q)}`);
    if (res.status === 429) return json({ players: [], busy: true, note: 'المصدر مشغول، جرّب بعد شوية' });
    const text = await res.text();
    if (!text.startsWith('{')) return json({ players: [], note: 'المصدر مارجّعش نتيجة' });
    const data = JSON.parse(text);
    const list = ((data?.player ?? []) as any[]).filter((p) => p?.idPlayer && (p.strSport ?? 'Soccer') === 'Soccer');
    const rows = list.map((p) => ({
      id: String(p.idPlayer),
      name: p.strPlayer ?? '',
      name_ar: null,
      photo: p.strCutout ?? p.strThumb ?? null,
      team: p.strTeam ?? null,
      nationality: p.strNationality ?? null,
      sport: p.strSport ?? null,
      position: p.strPosition ?? null,
      updated_at: new Date().toISOString(),
    }));
    if (rows.length) await admin.from('ext_players').upsert(rows, { onConflict: 'id' });
    return json({ players: rows, cached: false });
  } catch {
    return json({ players: [], note: 'مقدرتش أوصل للمصدر' });
  }
});
