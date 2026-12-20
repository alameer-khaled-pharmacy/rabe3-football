import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-sync-key',
};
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
  const result: Record<string, unknown> = {};
  const calls: string[] = [];
  try {
    // 4c) Continuous rotation over the wider competition list.
    //     One round per competition per visit, in the order the product needs it
    //     (Egypt -> Saudi -> big five -> rest of the Arab leagues -> African ->
    //     remaining European and cups). Oldest visit first, 429 backs off.
    try {
      const ORDER = ['4829','5185','4668','5649','4520','4657','4753','5987','4828','4678','4663','5991','5056','5055','4823','5213','5250','4826','5243','5256','5245','5247','5252','5255','4802','4827','4974','4754','5241','4955','5229','5211','4745','5259','5975','4344','4337','4339','4338','4330','4336','4629','4422','4482','4570','4483','4506','4484','4960','5189','5192','5198','5703','4481','5071','4720','5057','5961','5190','4621','4675','4354','4340','4358','4347','4691','4630','4693','4631','4713','5193','5972','5627'];
      const rank = new Map(ORDER.map((id, i) => [id, i]));
      const { data: compRows } = await admin.from('ext_competitions').select('id,name,kind,season_format').in('id', ORDER);
      const comps = (compRows ?? []) as any[];
      const { data: states } = await admin.from('provider_sync').select('id,last_run_at,message').like('id', 'thesportsdb:comp:%');
      const stateMap = new Map<string, any>();
      for (const st of (states ?? []) as any[]) stateMap.set(String(st.id).replace('thesportsdb:comp:', ''), st);
      const order = comps.map((c) => {
        const st = stateMap.get(String(c.id));
        return { c, last: st?.last_run_at ? new Date(st.last_run_at).getTime() : 0, cursor: Number(st?.message ?? '1') || 1 };
      }).sort((a, b) => (a.last - b.last) || ((rank.get(String(a.c.id)) ?? 99) - (rank.get(String(b.c.id)) ?? 99)));
      const started = Date.now();
      const done: Record<string, unknown> = {};
      for (const pick of order) {
        if (Date.now() - started > 80000) break;
        const totalRounds = pick.c.kind === 'cup' ? 6 : 17;
        const r = ((pick.cursor - 1) % totalRounds) + 1;
        const splitSeason = '2026-2027';
        const calendarSeason = '2026';
        let season = pick.c.season_format === 'calendar' ? calendarSeason : splitSeason;
        let count = 0;
        let ok = false;
        let flipped = false;
        let usedSource = 'rounds';
        const pull = async (url: string) => {
          const res = await fetch(url);
          if (res.status === 429) throw new Error('rate limited');
          const text = await res.text();
          if (!text.startsWith('{')) throw new Error(`provider said: ${text.slice(0, 40)}`);
          return (JSON.parse(text)?.events ?? []) as any[];
        };
        for (let attempt = 0; attempt < 2 && !ok; attempt++) {
          try {
            let events = await pull(`https://www.thesportsdb.com/api/v1/json/123/eventsround.php?id=${pick.c.id}&r=${r}&s=${season}`);
            if (!events.length) {
              const other = season === calendarSeason ? splitSeason : calendarSeason;
              const alt = await pull(`https://www.thesportsdb.com/api/v1/json/123/eventsround.php?id=${pick.c.id}&r=${r}&s=${other}`);
              if (alt.length) { events = alt; season = other; flipped = true; }
            }
            if (!events.length && pick.c.kind === 'cup') {
              const seasonEvents = await pull(`https://www.thesportsdb.com/api/v1/json/123/eventsseason.php?id=${pick.c.id}&s=${season}`);
              if (seasonEvents.length) { events = seasonEvents; usedSource = 'season'; }
            }
            const teamRows = new Map<string, Record<string, unknown>>();
            const rows = events.filter((e) => e?.idEvent && e?.idHomeTeam && e?.idAwayTeam).map((e) => {
              const played = e.intHomeScore !== null && e.intHomeScore !== '' && e.intAwayScore !== null && e.intAwayScore !== '';
              teamRows.set(String(e.idHomeTeam), { id: String(e.idHomeTeam), provider: 'thesportsdb', name: e.strHomeTeam, crest: e.strHomeTeamBadge ?? null, updated_at: new Date().toISOString() });
              teamRows.set(String(e.idAwayTeam), { id: String(e.idAwayTeam), provider: 'thesportsdb', name: e.strAwayTeam, crest: e.strAwayTeamBadge ?? null, updated_at: new Date().toISOString() });
              const stamp = e.strTimestamp ? `${e.strTimestamp}+02:00` : `${e.dateEvent}T${e.strTime ?? '00:00:00'}+02:00`;
              return {
                id: String(e.idEvent), provider: 'thesportsdb', competition_id: String(pick.c.id), competition_name: pick.c.name,
                season_start: 2026, matchday: e.intRound ? Number(e.intRound) : null, utc_date: stamp,
                status: played ? 'FINISHED' : 'TIMED',
                home_team_id: String(e.idHomeTeam), home_team_name: e.strHomeTeam, home_team_crest: e.strHomeTeamBadge ?? null,
                away_team_id: String(e.idAwayTeam), away_team_name: e.strAwayTeam, away_team_crest: e.strAwayTeamBadge ?? null,
                home_score: played ? Number(e.intHomeScore) : null, away_score: played ? Number(e.intAwayScore) : null,
                fetched_at: new Date().toISOString(),
              };
            });
            if (teamRows.size) await admin.from('ext_teams').upsert([...teamRows.values()], { onConflict: 'id' });
            if (rows.length) await admin.from('ext_matches').upsert(rows, { onConflict: 'id' });
            count = rows.length;
            ok = true;
          } catch (err) {
            result[`rot_${pick.c.id}_r${r}_error`] = String(err).slice(0, 110);
            await new Promise((w) => setTimeout(w, 9000));
          }
        }
        if (flipped) {
          await admin.from('ext_competitions')
            .update({ season_format: season === calendarSeason ? 'calendar' : 'split' })
            .eq('id', String(pick.c.id));
        }
        await admin.from('provider_sync').upsert({
          id: `thesportsdb:comp:${pick.c.id}`, provider: 'thesportsdb', resource: 'competition',
          last_run_at: new Date().toISOString(), last_success_at: ok ? new Date().toISOString() : null,
          status: ok ? 'ok' : 'error', message: String(pick.cursor + 1), items: count, calls: calls.length,
        }, { onConflict: 'id' });
        await admin.from('ext_competitions').update({
          source_has_fixtures: count > 0 ? true : undefined,
          last_sync_at: new Date().toISOString(),
          last_sync_result: ok ? (count > 0 ? 'ok_data' : 'ok_empty') : undefined,
        }).eq('id', String(pick.c.id));
        done[String(pick.c.id)] = { round: r, season, source: usedSource, matches: count };
        await new Promise((w) => setTimeout(w, 6800));
      }
      result.rotation = done;
      result.rotation_count = Object.keys(done).length;
    } catch (err) {
      result.rotation_error = String(err).slice(0, 200);
    }

  } catch (err) {
    return json({ ok: false, error: String(err).slice(0, 300) }, 500);
  }
  return json({ ok: true, ...result });
});
