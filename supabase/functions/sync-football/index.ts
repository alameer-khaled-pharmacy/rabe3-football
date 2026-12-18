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
