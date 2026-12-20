import json, datetime

comps = {
    '4484': ('Coupe de France', 'كأس فرنسا', 'فرنسا'),
    '4960': ('Turkish Cup', 'كأس تركيا', 'تركيا'),
}

def q(s):
    if s is None:
        return 'null'
    return "'" + str(s).replace("'", "''") + "'"

teams = {}
matches = []
for cid, (name, name_ar, area) in comps.items():
    evs = json.load(open(f'/tmp/cup_{cid}.json'))
    for e in evs:
        hid, aid = str(e['idHomeTeam']), str(e['idAwayTeam'])
        teams[hid] = (e['strHomeTeam'], e.get('strHomeTeamBadge'))
        teams[aid] = (e['strAwayTeam'], e.get('strAwayTeamBadge'))
        hs, as_ = e.get('intHomeScore'), e.get('intAwayScore')
        played = hs not in (None, '') and as_ not in (None, '')
        stamp = (e.get('strTimestamp') or f"{e['dateEvent']}T{e.get('strTime') or '00:00:00'}") + '+02:00'
        matches.append(dict(
            id=str(e['idEvent']), competition_id=cid, competition_name=name,
            matchday=e.get('intRound') and int(e['intRound']) or None,
            utc_date=stamp,
            status='FINISHED' if played else 'TIMED',
            home_team_id=hid, home_team_name=e['strHomeTeam'], home_team_crest=e.get('strHomeTeamBadge'),
            away_team_id=aid, away_team_name=e['strAwayTeam'], away_team_crest=e.get('strAwayTeamBadge'),
            home_score=int(hs) if played else None, away_score=int(as_) if played else None,
        ))

out = []
for cid, (name, name_ar, area) in comps.items():
    out.append(
        "insert into ext_competitions (id,provider,name,name_ar,kind,region,area_name,visible,source_has_fixtures,last_sync_at,last_sync_result,updated_at) "
        f"values ({q(cid)},'thesportsdb',{q(name)},{q(name_ar)},'cup','أوروبي',{q(area)},true,true,now(),'ok_data',now()) "
        "on conflict (id) do update set name_ar=excluded.name_ar, kind='cup', region=excluded.region, area_name=excluded.area_name, "
        "visible=true, source_has_fixtures=true, last_sync_at=now(), last_sync_result='ok_data', updated_at=now();"
    )

tv = []
for tid, (nm, crest) in teams.items():
    tv.append(f"({q(tid)},'thesportsdb',{q(nm)},{q(crest)},now())")
for i in range(0, len(tv), 200):
    out.append(
        "insert into ext_teams (id,provider,name,crest,updated_at) values " + ",".join(tv[i:i+200]) +
        " on conflict (id) do update set name=excluded.name, crest=excluded.crest, updated_at=excluded.updated_at;"
    )

mv = []
for m in matches:
    mv.append(
        "(" + ",".join([
            q(m['id']), "'thesportsdb'", q(m['competition_id']), q(m['competition_name']), "2026",
            str(m['matchday']) if m['matchday'] else 'null', q(m['utc_date']), q(m['status']),
            q(m['home_team_id']), q(m['home_team_name']), q(m['home_team_crest']),
            q(m['away_team_id']), q(m['away_team_name']), q(m['away_team_crest']),
            str(m['home_score']) if m['home_score'] is not None else 'null',
            str(m['away_score']) if m['away_score'] is not None else 'null',
            'now()',
        ]) + ")"
    )
for i in range(0, len(mv), 100):
    out.append(
        "insert into ext_matches (id,provider,competition_id,competition_name,season_start,matchday,utc_date,status,"
        "home_team_id,home_team_name,home_team_crest,away_team_id,away_team_name,away_team_crest,home_score,away_score,fetched_at) values "
        + ",".join(mv[i:i+100]) +
        " on conflict (id) do update set competition_id=excluded.competition_id, competition_name=excluded.competition_name,"
        " season_start=excluded.season_start, matchday=excluded.matchday, utc_date=excluded.utc_date, status=excluded.status,"
        " home_team_name=excluded.home_team_name, home_team_crest=excluded.home_team_crest,"
        " away_team_name=excluded.away_team_name, away_team_crest=excluded.away_team_crest,"
        " home_score=excluded.home_score, away_score=excluded.away_score, fetched_at=now();"
    )

open('/tmp/cups.sql', 'w').write("\n".join(out) + "\n")
print("teams", len(teams), "matches", len(matches), "statements", len(out))
