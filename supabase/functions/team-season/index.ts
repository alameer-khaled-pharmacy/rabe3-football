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

  let body: { teamId?: string; season?: string; leagueId?: string } = {};
  try { body = await req.json(); } catch { /* ignore */ }
  const teamId = String(body.teamId ?? '');
  const season = String(body.season ?? '');
  if (!/^\d+$/.test(teamId) || !/^\d{4}-\d{4}$/.test(season)) return json({ error: 'bad request' }, 400);
  const ALIAS: Record<string, string> = { EGY1: '4829' };
  const leagueId = ALIAS[String(body.leagueId ?? '')] ?? String(body.leagueId ?? '');
  const ids = /^\d+$/.test(leagueId) && leagueId !== teamId ? [leagueId, teamId] : [teamId];

  try {
    let events: any[] = [];
    for (const sourceId of ids) {
      const res = await fetch(`https://www.thesportsdb.com/api/v1/json/123/eventsseason.php?id=${sourceId}&s=${season}`);
      if (res.status === 429) return json({ error: 'busy', message: 'المصدر مشغول، جرّب تاني بعد شوية' }, 429);
      const text = await res.text();
      if (!text.startsWith('{')) return json({ error: 'provider', message: text.slice(0, 80) }, 502);
      const data = JSON.parse(text);
      events = data?.events ?? [];
      if (events.length) break;
      await new Promise((w) => setTimeout(w, 6500));
    }
    if (!events.length) return json({ ok: true, season, matches: 0, note: 'المصدر مابيرجعش مباريات للموسم ده' });

    const teamRows = new Map<string, Record<string, unknown>>();
    const rows = events.filter((e) => e?.idEvent && e?.idHomeTeam && e?.idAwayTeam).map((e) => {
      const played = e.intHomeScore !== null && e.intHomeScore !== '' && e.intAwayScore !== null && e.intAwayScore !== '';
      teamRows.set(String(e.idHomeTeam), { id: String(e.idHomeTeam), provider: 'thesportsdb', name: e.strHomeTeam, crest: e.strHomeTeamBadge ?? null, updated_at: new Date().toISOString() });
      teamRows.set(String(e.idAwayTeam), { id: String(e.idAwayTeam), provider: 'thesportsdb', name: e.strAwayTeam, crest: e.strAwayTeamBadge ?? null, updated_at: new Date().toISOString() });
      const stamp = e.strTimestamp ? `${e.strTimestamp}+02:00` : `${e.dateEvent}T${e.strTime ?? '00:00:00'}+02:00`;
      return {
        id: String(e.idEvent), provider: 'thesportsdb', competition_id: String(e.idLeague ?? ''), competition_name: e.strLeague ?? '',
        season_start: Number(season.slice(0, 4)), matchday: e.intRound ? Number(e.intRound) : null, utc_date: stamp,
        status: played ? 'FINISHED' : 'TIMED',
        home_team_id: String(e.idHomeTeam), home_team_name: e.strHomeTeam, home_team_crest: e.strHomeTeamBadge ?? null,
        away_team_id: String(e.idAwayTeam), away_team_name: e.strAwayTeam, away_team_crest: e.strAwayTeamBadge ?? null,
        home_score: played ? Number(e.intHomeScore) : null, away_score: played ? Number(e.intAwayScore) : null,
        fetched_at: new Date().toISOString(),
      };
    });
    if (teamRows.size) await admin.from('ext_teams').upsert([...teamRows.values()], { onConflict: 'id' });
    if (rows.length) await admin.from('ext_matches').upsert(rows, { onConflict: 'id' });
    return json({ ok: true, season, matches: rows.length, capped: rows.length >= 15 });
  } catch (err) {
    return json({ error: 'failed', message: String(err).slice(0, 120) }, 500);
  }
});
