// Scheduled sync: pulls football-data.org into our own tables so the app
// never calls the provider and never burns the 10 calls/minute budget.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { FootballDataOrg, type ProviderMatch } from './_shared/provider.ts';

const FREE_COMPETITIONS = ['PL', 'BL1', 'SA', 'PD', 'FL1', 'DED', 'PPL', 'ELC', 'BSA', 'CL', 'WC', 'EC'];

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-sync-key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

function ymd(date: Date) {
  return date.toISOString().slice(0, 10);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const token = Deno.env.get('FOOTBALL_DATA_TOKEN');
  const syncKey = Deno.env.get('SYNC_KEY') ?? '';
  const admin = createClient(url, service);

  if (!token) return json({ error: 'FOOTBALL_DATA_TOKEN is not configured' }, 500);

  const auth = req.headers.get('Authorization') ?? '';
  const key = req.headers.get('x-sync-key') ?? '';
  const isService = auth.includes(service);
  if (!isService && (syncKey === '' || key !== syncKey)) return json({ error: 'unauthorized' }, 401);

  const provider = new FootballDataOrg(token);

  const recomputeStandings = async (compId: string, seasonStart: number) => {
    const { data: played } = await admin
      .from('ext_matches')
      .select('home_team_id,home_team_name,home_team_crest,away_team_id,away_team_name,away_team_crest,home_score,away_score')
      .eq('competition_id', compId).eq('status', 'FINISHED').limit(1000);
    type Agg = { id: string; name: string; crest: string | null; p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number };
    const table = new Map<string, Agg>();
    const bump = (id: string, name: string, crest: string | null, gf: number, ga: number) => {
      const a = table.get(id) ?? { id, name, crest, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
      a.p += 1; a.gf += gf; a.ga += ga;
      if (gf > ga) { a.w += 1; a.pts += 3; } else if (gf === ga) { a.d += 1; a.pts += 1; } else { a.l += 1; }
      table.set(id, a);
    };
    for (const m of (played ?? []) as any[]) {
      if (m.home_score === null || m.away_score === null) continue;
      bump(String(m.home_team_id), m.home_team_name, m.home_team_crest, m.home_score, m.away_score);
      bump(String(m.away_team_id), m.away_team_name, m.away_team_crest, m.away_score, m.home_score);
    }
    const ordered = [...table.values()].sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || a.name.localeCompare(b.name));
    const standings = ordered.map((a, i) => ({
      provider: 'thesportsdb', competition_id: compId, season_start: seasonStart, position: i + 1,
      team_id: a.id, team_name: a.name, team_crest: a.crest,
      played: a.p, won: a.w, drawn: a.d, lost: a.l, goals_for: a.gf, goals_against: a.ga,
      goal_difference: a.gf - a.ga, points: a.pts, fetched_at: new Date().toISOString(),
    }));
    if (!standings.length) return 0;
    await admin.from('ext_standings').delete().eq('competition_id', compId).eq('season_start', seasonStart);
    const { error } = await admin.from('ext_standings').insert(standings);
    if (error) throw error;
    return standings.length;
  };

  const calls: string[] = [];
  const started = new Date();
  const result: Record<string, unknown> = {};

  try {
    // 1) competitions (one call, cached for a day)
    const comps = await provider.listCompetitions();
    calls.push('competitions');
    const freeRows = comps
      .filter((c) => c.code && FREE_COMPETITIONS.includes(c.code))
      .map((c) => ({
        id: c.code!, provider: 'football-data', name: c.name, code: c.code, area_name: c.area ?? null,
        emblem: c.emblem ?? null, plan: 'free', updated_at: new Date().toISOString(),
      }));
    if (freeRows.length) await admin.from('ext_competitions').upsert(freeRows, { onConflict: 'id' });

    // 2) matches: today - 1 day .. today + 7 days (one call)
    const from = new Date(started); from.setUTCDate(from.getUTCDate() - 1);
    const to = new Date(started); to.setUTCDate(to.getUTCDate() + 7);
    const matches: ProviderMatch[] = await provider.listMatches(ymd(from), ymd(to));
    calls.push('matches');

    const teamMap = new Map<string, Record<string, unknown>>();
    const matchRows = matches
      .filter((m) => m.home.id && m.away.id && FREE_COMPETITIONS.includes(m.competitionId))
      .map((m) => {
        teamMap.set(m.home.id, { id: m.home.id, provider: 'football-data', name: m.home.name, short_name: m.home.shortName ?? null, tla: m.home.tla ?? null, crest: m.home.crest ?? null, updated_at: new Date().toISOString() });
        teamMap.set(m.away.id, { id: m.away.id, provider: 'football-data', name: m.away.name, short_name: m.away.shortName ?? null, tla: m.away.tla ?? null, crest: m.away.crest ?? null, updated_at: new Date().toISOString() });
        return {
          id: m.id,
          provider: 'football-data',
          competition_id: m.competitionId,
          competition_name: m.competitionName,
          season_start: m.seasonStart,
          matchday: m.matchday,
          stage: m.stage,
          group_name: m.group,
          utc_date: m.utcDate,
          status: m.status,
          home_team_id: m.home.id, home_team_name: m.home.name, home_team_crest: m.home.crest,
          away_team_id: m.away.id, away_team_name: m.away.name, away_team_crest: m.away.crest,
          home_score: m.homeScore, away_score: m.awayScore, winner: m.winner,
          provider_updated: m.lastUpdated,
          fetched_at: new Date().toISOString(),
        };
      });

    const ids = matchRows.map((m) => m.id);
    const prev = new Map<string, { home: number | null; away: number | null; status: string | null }>();
    if (ids.length) {
      const { data: before } = await admin.from('ext_matches').select('id,home_score,away_score,status').in('id', ids);
      (before ?? []).forEach((r: any) => prev.set(r.id, { home: r.home_score, away: r.away_score, status: r.status }));
    }

    if (teamMap.size) await admin.from('ext_teams').upsert([...teamMap.values()], { onConflict: 'id' });
    if (matchRows.length) await admin.from('ext_matches').upsert(matchRows, { onConflict: 'id' });

    await admin.from('provider_sync').upsert({
      id: 'football-data:matches', provider: 'football-data', resource: 'matches',
      last_run_at: new Date().toISOString(), last_success_at: new Date().toISOString(),
      status: 'ok', message: null, items: matchRows.length, calls: calls.length,
    }, { onConflict: 'id' });
    result.matches = matchRows.length;

    // queue notifications for followed teams (reminder before kickoff, result at full time)
    const windowStart = Date.now() - 6 * 3600 * 1000;
    const windowEnd = Date.now() + 48 * 3600 * 1000;
    let queued = 0;
    for (const m of matchRows) {
      const t = new Date(m.utc_date).getTime();
      if (t < windowStart || t > windowEnd) continue;
      const { error } = await admin.rpc('fn_enqueue_match_notifications', { p_match_id: m.id });
      if (!error) queued++;
    }
    result.notification_candidates = queued;

    // goal alerts: score changed since the last sync
    let goals = 0;
    for (const m of matchRows) {
      const p = prev.get(m.id);
      if (!p) continue;
      const changed = p.home !== m.home_score || p.away !== m.away_score;
      if (!changed) continue;
      if (m.status === 'SCHEDULED' || m.status === 'TIMED' || m.status === 'POSTPONED' || m.status === 'CANCELLED') continue;
      const { data } = await admin.rpc('fn_enqueue_goal', { p_match_id: m.id });
      goals += Number(data ?? 0);
    }
    result.goal_alerts = goals;

    // 3) standings: two competitions per run, rotating, to stay inside 10 calls/min
    const { data: state } = await admin.from('provider_sync').select('message').eq('id', 'football-data:standings-cursor').maybeSingle();
    let cursor = Number(state?.message ?? '0');
    const targets = [FREE_COMPETITIONS[cursor % FREE_COMPETITIONS.length], FREE_COMPETITIONS[(cursor + 1) % FREE_COMPETITIONS.length]];
    let standingsRows = 0;
    for (const code of targets) {
      try {
        const { seasonStart, rows } = await provider.getStandings(code);
        calls.push(`standings:${code}`);
        const payload = rows.map((r) => ({
          provider: 'football-data', competition_id: code, season_start: seasonStart,
          stage: r.stage, group_name: r.group, position: r.position,
          team_id: r.team.id, team_name: r.team.name, team_crest: r.team.crest,
          played: r.played, won: r.won, drawn: r.drawn, lost: r.lost,
          goals_for: r.goalsFor, goals_against: r.goalsAgainst, goal_difference: r.goalDifference,
          points: r.points, form: r.form, fetched_at: new Date().toISOString(),
        }));
        const standingsTeams = rows.map((r) => ({
          id: r.team.id, provider: 'football-data', name: r.team.name,
          short_name: r.team.shortName ?? null, tla: r.team.tla ?? null, crest: r.team.crest ?? null,
          updated_at: new Date().toISOString(),
        }));
        if (standingsTeams.length) await admin.from('ext_teams').upsert(standingsTeams, { onConflict: 'id' });
        if (payload.length) {
          await admin.from('ext_standings').delete().eq('competition_id', code).eq('season_start', seasonStart ?? 0);
          const { error } = await admin.from('ext_standings').insert(payload);
          if (error) throw error;
          standingsRows += payload.length;
        }
      } catch (err) {
        result[`standings_${code}_error`] = String(err).slice(0, 200);
      }
    }
    cursor += 2;
    await admin.from('provider_sync').upsert({
      id: 'football-data:standings-cursor', provider: 'football-data', resource: 'cursor',
      last_run_at: new Date().toISOString(), status: 'ok', message: String(cursor), items: standingsRows, calls: calls.length,
    }, { onConflict: 'id' });
    await admin.from('provider_sync').upsert({
      id: 'football-data:standings', provider: 'football-data', resource: 'standings',
      last_run_at: new Date().toISOString(), last_success_at: new Date().toISOString(),
      status: 'ok', message: targets.join(','), items: standingsRows, calls: calls.length,
    }, { onConflict: 'id' });
    result.standings = standingsRows;

    // 4) Egyptian Premier League (TheSportsDB, free key). Two rounds per run,
    //    ~5s apart to stay under the provider's rate limit, then the table is
    //    recomputed from the results we actually hold.
    try {
      const EGY = { league: '4829', season: '2026-2027', rounds: 17, compId: 'EGY1', compName: 'Egyptian Premier League' };
      const { data: stateEgy } = await admin.from('provider_sync').select('last_run_at,message').eq('id', 'thesportsdb:egy-cursor').maybeSingle();
      const lastAt = stateEgy?.last_run_at ? new Date(stateEgy.last_run_at).getTime() : 0;
      if (Date.now() - lastAt > 8 * 60 * 1000) {
        let cursor = Number(stateEgy?.message ?? '1') || 1;
        const rounds = [cursor, cursor + 1].map((r) => ((r - 1) % EGY.rounds) + 1);
        let egyMatches = 0;
        for (const r of rounds) {
          try {
            const res = await fetch(`https://www.thesportsdb.com/api/v1/json/123/eventsround.php?id=${EGY.league}&r=${r}&s=${EGY.season}`);
            const text = await res.text();
            if (!text.startsWith('{')) throw new Error(`provider said: ${text.slice(0, 60)}`);
            const data = JSON.parse(text);
            const events: any[] = data?.events ?? [];
            const teamRows = new Map<string, Record<string, unknown>>();
            const rows = events.filter((e) => e?.idEvent && e?.idHomeTeam && e?.idAwayTeam).map((e) => {
              const played = e.intHomeScore !== null && e.intHomeScore !== '' && e.intAwayScore !== null && e.intAwayScore !== '';
              teamRows.set(String(e.idHomeTeam), { id: String(e.idHomeTeam), provider: 'thesportsdb', name: e.strHomeTeam, crest: e.strHomeTeamBadge ?? null, updated_at: new Date().toISOString() });
              teamRows.set(String(e.idAwayTeam), { id: String(e.idAwayTeam), provider: 'thesportsdb', name: e.strAwayTeam, crest: e.strAwayTeamBadge ?? null, updated_at: new Date().toISOString() });
              const stamp = e.strTimestamp ? `${e.strTimestamp}+02:00` : `${e.dateEvent}T${e.strTime ?? '00:00:00'}+02:00`;
              return {
                id: String(e.idEvent), provider: 'thesportsdb', competition_id: EGY.compId, competition_name: EGY.compName,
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
            egyMatches += rows.length;
          } catch (err) {
            result[`egy_round_${r}_error`] = String(err).slice(0, 160);
          }
          await new Promise((r) => setTimeout(r, 5200));
        }
        calls.push('egyptian');

        // table from results
        const { data: played } = await admin
          .from('ext_matches')
          .select('home_team_id,home_team_name,home_team_crest,away_team_id,away_team_name,away_team_crest,home_score,away_score')
          .eq('competition_id', EGY.compId).eq('status', 'FINISHED').limit(1000);
        type Agg = { id: string; name: string; crest: string | null; p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number };
        const table = new Map<string, Agg>();
        const bump = (id: string, name: string, crest: string | null, gf: number, ga: number) => {
          const a = table.get(id) ?? { id, name, crest, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
          a.p += 1; a.gf += gf; a.ga += ga;
          if (gf > ga) { a.w += 1; a.pts += 3; } else if (gf === ga) { a.d += 1; a.pts += 1; } else { a.l += 1; }
          table.set(id, a);
        };
        for (const m of (played ?? []) as any[]) {
          if (m.home_score === null || m.away_score === null) continue;
          bump(String(m.home_team_id), m.home_team_name, m.home_team_crest, m.home_score, m.away_score);
          bump(String(m.away_team_id), m.away_team_name, m.away_team_crest, m.away_score, m.home_score);
        }
        const ordered = [...table.values()].sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || a.name.localeCompare(b.name));
        const standings = ordered.map((a, i) => ({
          provider: 'thesportsdb', competition_id: EGY.compId, season_start: 2026, position: i + 1,
          team_id: a.id, team_name: a.name, team_crest: a.crest,
          played: a.p, won: a.w, drawn: a.d, lost: a.l, goals_for: a.gf, goals_against: a.ga,
          goal_difference: a.gf - a.ga, points: a.pts, fetched_at: new Date().toISOString(),
        }));
        if (standings.length) {
          await admin.from('ext_standings').delete().eq('competition_id', EGY.compId).eq('season_start', 2026);
          const { error } = await admin.from('ext_standings').insert(standings);
          if (error) throw error;
        }
        await admin.from('provider_sync').upsert({
          id: 'thesportsdb:egy-cursor', provider: 'thesportsdb', resource: 'cursor',
          last_run_at: new Date().toISOString(), last_success_at: new Date().toISOString(),
          status: 'ok', message: String(cursor + 2), items: egyMatches, calls: calls.length,
        }, { onConflict: 'id' });
        result.egyptian = { rounds, matches: egyMatches, table: standings.length };
      }
    } catch (err) {
      result.egyptian_error = String(err).slice(0, 200);
    }


    // 4b) Egyptian League Cup (TheSportsDB league 5185). Two rounds per run,
    //     cycling over its five rounds; knockout/group so no table is built.
    try {
      const CUP = { league: '5185', season: '2026-2027', rounds: 5, compId: '5185', compName: 'Egypt League Cup' };
      const { data: stateCup } = await admin.from('provider_sync').select('last_run_at,message').eq('id', 'thesportsdb:cup-cursor').maybeSingle();
      const lastCup = stateCup?.last_run_at ? new Date(stateCup.last_run_at).getTime() : 0;
      if (Date.now() - lastCup > 8 * 60 * 1000) {
        let cursor = Number(stateCup?.message ?? '1') || 1;
        const rounds = [cursor, cursor + 1].map((r) => ((r - 1) % CUP.rounds) + 1);
        let cupMatches = 0;
        for (const r of rounds) {
          try {
            const res = await fetch(`https://www.thesportsdb.com/api/v1/json/123/eventsround.php?id=${CUP.league}&r=${r}&s=${CUP.season}`);
            const text = await res.text();
            if (!text.startsWith('{')) throw new Error(`provider said: ${text.slice(0, 60)}`);
            const data = JSON.parse(text);
            const events: any[] = data?.events ?? [];
            const teamRows = new Map<string, Record<string, unknown>>();
            const rows = events.filter((e) => e?.idEvent && e?.idHomeTeam && e?.idAwayTeam).map((e) => {
              const played = e.intHomeScore !== null && e.intHomeScore !== '' && e.intAwayScore !== null && e.intAwayScore !== '';
              teamRows.set(String(e.idHomeTeam), { id: String(e.idHomeTeam), provider: 'thesportsdb', name: e.strHomeTeam, crest: e.strHomeTeamBadge ?? null, updated_at: new Date().toISOString() });
              teamRows.set(String(e.idAwayTeam), { id: String(e.idAwayTeam), provider: 'thesportsdb', name: e.strAwayTeam, crest: e.strAwayTeamBadge ?? null, updated_at: new Date().toISOString() });
              const stamp = e.strTimestamp ? `${e.strTimestamp}+02:00` : `${e.dateEvent}T${e.strTime ?? '00:00:00'}+02:00`;
              return {
                id: String(e.idEvent), provider: 'thesportsdb', competition_id: CUP.compId, competition_name: CUP.compName,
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
            cupMatches += rows.length;
          } catch (err) {
            result[`cup_round_${r}_error`] = String(err).slice(0, 160);
          }
          await new Promise((r) => setTimeout(r, 5200));
        }
        calls.push('cup');
        await admin.from('provider_sync').upsert({
          id: 'thesportsdb:cup-cursor', provider: 'thesportsdb', resource: 'cursor',
          last_run_at: new Date().toISOString(), last_success_at: new Date().toISOString(),
          status: 'ok', message: String(cursor + 2), items: cupMatches, calls: calls.length,
        }, { onConflict: 'id' });
        result.cup = { rounds, matches: cupMatches };
      }
    } catch (err) {
      result.cup_error = String(err).slice(0, 200);
    }

    // 4c) Rotation over the wider competition list (free key: ~1 request / 9s).
    //     Each run advances one competition by two rounds, oldest-first.
    try {
      const PRIORITY = ['4668','4520','4657','4753','5987','4828','4678','4663','5991','5056','5055','4823','5250','4826','5243','5256','5245','5247','4802','4827','4974','4754','5241','4328','4482','4335','4332','4331','4334','4344','4337','4339','4338','4330','4336','4629','4422','4480','4481','5071','5649'];
      const { data: compRows } = await admin.from('ext_competitions').select('id,name,name_ar,kind').in('id', PRIORITY);
      const comps = (compRows ?? []) as any[];
      const { data: states } = await admin.from('provider_sync').select('id,last_run_at,message').like('id', 'thesportsdb:comp:%');
      const stateMap = new Map<string, any>();
      for (const st of (states ?? []) as any[]) stateMap.set(String(st.id).replace('thesportsdb:comp:', ''), st);
      const order = comps.map((c) => {
        const st = stateMap.get(String(c.id));
        return { c, last: st?.last_run_at ? new Date(st.last_run_at).getTime() : 0, cursor: Number(st?.message ?? '1') || 1 };
      }).sort((a, b) => a.last - b.last);
      const picks = order.filter((p) => Date.now() - p.last > 10 * 60 * 1000).slice(0, 2);
      for (const pick of picks) {
        const totalRounds = pick.c.kind === 'cup' ? 5 : 17;
        const rounds = [pick.cursor, pick.cursor + 1].map((r) => ((r - 1) % totalRounds) + 1);
        let count = 0;
        for (const r of rounds) {
          try {
            const res = await fetch(`https://www.thesportsdb.com/api/v1/json/123/eventsround.php?id=${pick.c.id}&r=${r}&s=2026-2027`);
            const text = await res.text();
            if (!text.startsWith('{')) throw new Error(`provider said: ${text.slice(0, 40)}`);
            const data = JSON.parse(text);
            const events: any[] = data?.events ?? [];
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
            count += rows.length;
          } catch (err) {
            result[`rot_${pick.c.id}_r${r}_error`] = String(err).slice(0, 120);
          }
          await new Promise((r2) => setTimeout(r2, 9000));
        }
        await admin.from('provider_sync').upsert({
          id: `thesportsdb:comp:${pick.c.id}`, provider: 'thesportsdb', resource: 'competition',
          last_run_at: new Date().toISOString(), last_success_at: new Date().toISOString(),
          status: 'ok', message: String(pick.cursor + 2), items: count, calls: calls.length,
        }, { onConflict: 'id' });
        result.rotation = { ...(result.rotation as Record<string, unknown> ?? {}), [pick.c.id]: { rounds, matches: count } };
      }
    } catch (err) {
      result.rotation_error = String(err).slice(0, 200);
    }

    // 5) Single-league product: only the Egyptian league is synced and shown.

    result.calls = calls;
    result.ok = true;
    return json(result);
  } catch (err) {
    const message = String(err).slice(0, 400);
    await admin.from('provider_sync').upsert({
      id: 'football-data:matches', provider: 'football-data', resource: 'matches',
      last_run_at: new Date().toISOString(), status: 'error', message, calls: calls.length,
    }, { onConflict: 'id' });
    return json({ ok: false, error: message, calls }, 500);
  }
});
