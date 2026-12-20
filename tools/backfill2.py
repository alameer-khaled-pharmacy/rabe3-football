import json, os, sys, time, urllib.request

KEY = "123"
BUDGET = float(sys.argv[1]) if len(sys.argv) > 1 else 95.0
PROGRESS = "/tmp/bf2_done.json"
OUT = "/tmp/bf2.sql"

TASKS = [
    ("4358", "Norwegian Eliteserien", ["2026"]),
    ("4506", "Coppa Italia", ["2026-2027"]),
    ("4570", "EFL Cup", ["2026-2027"]),
    ("5703", "Copa Federacion", ["2026"]),
    ("5189", "Kuwait Crown Prince Cup", ["2026-2027", "2026"]),
    ("5190", "Kuwait Emir Cup", ["2026-2027"]),
    ("5192", "Qatar QSL Cup", ["2026-2027"]),
    ("5198", "UAE League Cup", ["2026-2027"]),
    ("5649", "Saudi King Cup", ["2026-2027", "2026"]),
]

done = json.load(open(PROGRESS)) if os.path.exists(PROGRESS) else {}
start = time.time()


def q(v):
    if v is None:
        return "null"
    return "'" + str(v).replace("'", "''") + "'"


def get(url):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=20) as r:
                return json.loads(r.read().decode())
        except Exception as exc:
            print("  retry", str(exc)[:40], flush=True)
            time.sleep(12 * (attempt + 1))
    return {}


for cid, name, seasons in TASKS:
    if cid in done:
        continue
    if time.time() - start > BUDGET:
        print("budget; remaining:", [t[0] for t in TASKS if t[0] not in done], flush=True)
        break
    events, used = {}, None
    for season in seasons:
        d = get(f"https://www.thesportsdb.com/api/v1/json/{KEY}/eventsseason.php?id={cid}&s={season}")
        for e in d.get("events") or []:
            events[e["idEvent"]] = e
        used = season
        time.sleep(8)
        if events:
            break
    print(f"{cid} {name} season={used} fixtures={len(events)}", flush=True)
    if not events:
        continue
    teams, rows = {}, []
    for e in events.values():
        if not e.get("idHomeTeam") or not e.get("idAwayTeam"):
            continue
        hid, aid = str(e["idHomeTeam"]), str(e["idAwayTeam"])
        teams[hid] = (e.get("strHomeTeam"), e.get("strHomeTeamBadge"))
        teams[aid] = (e.get("strAwayTeam"), e.get("strAwayTeamBadge"))
        hs, as_ = e.get("intHomeScore"), e.get("intAwayScore")
        played = hs not in (None, "") and as_ not in (None, "")
        stamp = (e.get("strTimestamp") or f"{e.get('dateEvent')}T{e.get('strTime') or '00:00:00'}") + "+02:00"
        rows.append("(" + ",".join([
            q(e["idEvent"]), "'thesportsdb'", q(cid), q(name), "2026",
            str(int(e["intRound"])) if e.get("intRound") else "null", q(stamp),
            q("FINISHED" if played else "TIMED"),
            q(hid), q(e.get("strHomeTeam")), q(e.get("strHomeTeamBadge")),
            q(aid), q(e.get("strAwayTeam")), q(e.get("strAwayTeamBadge")),
            str(int(hs)) if played else "null", str(int(as_)) if played else "null", "now()",
        ]) + ")")
    sql = []
    tv = [f"({q(t)},'thesportsdb',{q(nm)},{q(cr)},now())" for t, (nm, cr) in teams.items()]
    for i in range(0, len(tv), 200):
        sql.append("insert into ext_teams (id,provider,name,crest,updated_at) values " + ",".join(tv[i:i + 200]) +
                   " on conflict (id) do update set name=excluded.name, crest=excluded.crest, updated_at=excluded.updated_at;")
    for i in range(0, len(rows), 100):
        sql.append(
            "insert into ext_matches (id,provider,competition_id,competition_name,season_start,matchday,utc_date,status,"
            "home_team_id,home_team_name,home_team_crest,away_team_id,away_team_name,away_team_crest,home_score,away_score,fetched_at) values "
            + ",".join(rows[i:i + 100]) +
            " on conflict (id) do update set competition_id=excluded.competition_id, competition_name=excluded.competition_name,"
            " season_start=excluded.season_start, matchday=excluded.matchday, utc_date=excluded.utc_date, status=excluded.status,"
            " home_team_name=excluded.home_team_name, home_team_crest=excluded.home_team_crest,"
            " away_team_name=excluded.away_team_name, away_team_crest=excluded.away_team_crest,"
            " home_score=excluded.home_score, away_score=excluded.away_score, fetched_at=now();"
        )
    sql.append(f"update ext_competitions set source_has_fixtures=true, last_sync_at=now(), last_sync_result='ok_data', "
               f"season_format={q('calendar' if used == '2026' else 'split')} where id={q(cid)};")
    with open(OUT, "a") as fh:
        fh.write("\n".join(sql) + "\n")
    done[cid] = len(events)
    json.dump(done, open(PROGRESS, "w"))

print("done:", done, flush=True)
