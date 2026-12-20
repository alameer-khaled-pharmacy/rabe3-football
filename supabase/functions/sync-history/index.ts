import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-sync-key',
};
const CANON: Record<string, string> = { '4829': 'EGY1' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const syncKey = Deno.env.get('SYNC_KEY') ?? '';
  const auth = req.headers.get('authorization') ?? '';
  const isService = serviceKey !== '' && auth === `Bearer ${serviceKey}`;
  const key = req.headers.get('x-sync-key') ?? '';
  if (!isService && (syncKey === '' || key !== syncKey)) return json({ error: 'unauthorized' }, 401);
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  const started = Date.now();
  const done: Record<string, unknown> = {};
  let matches = 0;
  try {
    while (Date.now() - started < 80000) {
      const { data: rows } = await admin
        .from('history_queue')
        .select('id,competition_id,season,round,attempts')
        .eq('done', false)
        .order('attempts', { ascending: true })
        .order('id', { ascending: true })
        .limit(1);
      const job = (rows ?? [])[0] as { id: number; competition_id: string; season: string; round: number; attempts: number } | undefined;
      if (!job) break;

      let ok = false;
      let count = 0;
      try {
        const res = await fetch(`https://www.thesportsdb.com/api/v1/json/123/eventsround.php?id=${job.competition_id}&r=${job.round}&s=${job.season}`);
        if (res.status === 429) {
          await admin.from('history_queue').update({ attempts: job.attempts + 1, updated_at: new Date().toISOString() }).eq('id', job.id);
          await new Promise((w) => setTimeout(w, 12000));
          continue;
        }
        const text = await res.text();
        if (!text.startsWith('{')) throw new Error(`provider said: ${text.slice(0, 40)}`);
        const data = JSON.parse(text);
        const events: any[] = data?.events ?? [];
        const seasonStart = Number(job.season.slice(0, 4));
        const teamRows = new Map<string, Record<string, unknown>>();
        const list = events.filter((e) => e?.idEvent && e?.idHomeTeam && e?.idAwayTeam).map((e) => {
          const played = e.intHomeScore !== null && e.intHomeScore !== '' && e.intAwayScore !== null && e.intAwayScore !== '';
          teamRows.set(String(e.idHomeTeam), { id: String(e.idHomeTeam), provider: 'thesportsdb', name: e.strHomeTeam, crest: e.strHomeTeamBadge ?? null, updated_at: new Date().toISOString() });
          teamRows.set(String(e.idAwayTeam), { id: String(e.idAwayTeam), provider: 'thesportsdb', name: e.strAwayTeam, crest: e.strAwayTeamBadge ?? null, updated_at: new Date().toISOString() });
          const stamp = e.strTimestamp ? `${e.strTimestamp}+02:00` : `${e.dateEvent}T${e.strTime ?? '00:00:00'}+02:00`;
          return {
            id: String(e.idEvent), provider: 'thesportsdb', competition_id: CANON[job.competition_id] ?? job.competition_id, competition_name: e.strLeague ?? '',
            season_start: seasonStart, matchday: e.intRound ? Number(e.intRound) : job.round, utc_date: stamp,
            status: played ? 'FINISHED' : 'TIMED',
            home_team_id: String(e.idHomeTeam), home_team_name: e.strHomeTeam, home_team_crest: e.strHomeTeamBadge ?? null,
            away_team_id: String(e.idAwayTeam), away_team_name: e.strAwayTeam, away_team_crest: e.strAwayTeamBadge ?? null,
            home_score: played ? Number(e.intHomeScore) : null, away_score: played ? Number(e.intAwayScore) : null,
            fetched_at: new Date().toISOString(),
          };
        });
        if (teamRows.size) await admin.from('ext_teams').upsert([...teamRows.values()], { onConflict: 'id' });
        if (list.length) await admin.from('ext_matches').upsert(list, { onConflict: 'id' });
        count = list.length;
        ok = true;
      } catch {
        // provider hiccup: count the attempt and move on
      }
      await admin.from('history_queue').update({
        done: ok, attempts: job.attempts + 1, updated_at: new Date().toISOString(),
      }).eq('id', job.id);
      if (ok) {
        await admin.from('ext_competitions').update({
          last_sync_at: new Date().toISOString(),
          last_sync_result: count > 0 ? 'ok_data' : 'ok_empty',
        }).eq('id', CANON[job.competition_id] ?? job.competition_id);
      }
      done[`${job.competition_id}:${job.season}:r${job.round}`] = count;
      matches += count;
      await new Promise((w) => setTimeout(w, 6800));
    }
    const { count: remaining } = await admin.from('history_queue').select('id', { count: 'exact', head: true }).eq('done', false);
    return json({ ok: true, jobs: Object.keys(done).length, matches, remaining });
  } catch (err) {
    return json({ ok: false, error: String(err).slice(0, 300), jobs: Object.keys(done).length, matches }, 500);
  }
});
