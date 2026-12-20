import re

p = 'supabase/functions/sync-rounds/index.ts'
s = open(p).read()

s = s.replace("select('id,name,kind').in('id', ORDER)", "select('id,name,kind,season_format').in('id', ORDER)")

s = s.replace(
    "'4483','4506','4484','4960'",
    "'4483','4506','4484','4960','5189','5192','5198','5199'")

old_start = s.index("        const totalRounds = pick.c.kind === 'cup' ? 6 : 17;")
old_end = s.index("        await admin.from('provider_sync').upsert({", old_start)

new_block = '''        const totalRounds = pick.c.kind === 'cup' ? 6 : 17;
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
'''
s = s[:old_start] + new_block + s[old_end:]
s = s.replace("        done[String(pick.c.id)] = { round: r, matches: count };",
              "        done[String(pick.c.id)] = { round: r, season, source: usedSource, matches: count };")
open(p, 'w').write(s)
print("patched", len(s))
