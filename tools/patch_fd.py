p = 'supabase/functions/sync-football/_shared/provider.ts'
s = open(p).read()
if 'getCompetitionMatches' not in s:
    s = s.replace("""  async getStandings(competitionId: string) {""",
"""  async getCompetitionMatches(competitionId: string): Promise<ProviderMatch[]> {
    // Full current season for one competition (the date-window call only sees ~1 week).
    const data = await this.get<{ matches: any[] }>(`/competitions/${competitionId}/matches`);
    return (data.matches ?? []).map(mapMatch);
  }

  async getStandings(competitionId: string) {""")
open(p, 'w').write(s)

p = 'supabase/functions/sync-football/index.ts'
s = open(p).read()
if 'football-data:fixtures-cursor' not in s:
    anchor = "    // 3) standings: two competitions per run, rotating, to stay inside 10 calls/min"
    block = '''    // 2b) full-season fixtures: two competitions per run, rotating. The date-window
    //     call above only covers ~8 days, which leaves whole competitions looking empty.
    try {
      const { data: fxState } = await admin.from('provider_sync').select('message').eq('id', 'football-data:fixtures-cursor').maybeSingle();
      let fxCursor = Number(fxState?.message ?? '0');
      const fxTargets = [FREE_COMPETITIONS[fxCursor % FREE_COMPETITIONS.length], FREE_COMPETITIONS[(fxCursor + 1) % FREE_COMPETITIONS.length]];
      let fxRows = 0;
      for (const code of fxTargets) {
        try {
          const fixtures = await provider.getCompetitionMatches(code);
          calls.push(`fixtures:${code}`);
          const teams = new Map<string, Record<string, unknown>>();
          const rows = fixtures.map((m) => {
            teams.set(m.home.id, { id: m.home.id, provider: 'football-data', name: m.home.name, short_name: m.home.shortName ?? null, tla: m.home.tla ?? null, crest: m.home.crest ?? null, updated_at: new Date().toISOString() });
            teams.set(m.away.id, { id: m.away.id, provider: 'football-data', name: m.away.name, short_name: m.away.shortName ?? null, tla: m.away.tla ?? null, crest: m.away.crest ?? null, updated_at: new Date().toISOString() });
            return {
              id: m.id, provider: 'football-data', competition_id: m.competitionId, competition_name: m.competitionName,
              season_start: m.seasonStart, matchday: m.matchday, stage: m.stage, group_name: m.group,
              utc_date: m.utcDate, status: m.status,
              home_team_id: m.home.id, home_team_name: m.home.name, home_team_crest: m.home.crest,
              away_team_id: m.away.id, away_team_name: m.away.name, away_team_crest: m.away.crest,
              home_score: m.homeScore, away_score: m.awayScore, winner: m.winner,
              provider_updated: m.lastUpdated, fetched_at: new Date().toISOString(),
            };
          });
          if (teams.size) await admin.from('ext_teams').upsert([...teams.values()], { onConflict: 'id' });
          if (rows.length) await admin.from('ext_matches').upsert(rows, { onConflict: 'id' });
          fxRows += rows.length;
          await admin.from('ext_competitions').update({
            source_has_fixtures: rows.length > 0,
            last_sync_at: new Date().toISOString(),
            last_sync_result: rows.length > 0 ? 'ok_data' : 'ok_empty',
          }).eq('id', code);
        } catch (err) {
          result[`fixtures_${code}_error`] = String(err).slice(0, 200);
        }
      }
      fxCursor += 2;
      await admin.from('provider_sync').upsert({
        id: 'football-data:fixtures-cursor', provider: 'football-data', resource: 'fixtures-cursor',
        last_run_at: new Date().toISOString(), status: 'ok', message: String(fxCursor), items: fxRows, calls: calls.length,
      }, { onConflict: 'id' });
      result.fixtures_rows = fxRows;
    } catch (err) {
      result.fixtures_error = String(err).slice(0, 200);
    }

''' + anchor
    s = s.replace(anchor, block, 1)
open(p, 'w').write(s)
print('ok', 'fixtures-cursor' in s)
