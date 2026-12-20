import json, os, sys, time, urllib.request

KEY = "123"
BUDGET = float(sys.argv[1]) if len(sys.argv) > 1 else 100.0
PROGRESS = "/tmp/bf_done.json"
OUT = "/tmp/bf.sql"

# id, provider name, season, max rounds
TASKS = [
    ("4347", "Swedish Allsvenskan", "2026", 17),
    ("4358", "Norwegian Eliteserien", "2026", 17),
    ("4506", "Coppa Italia", "2026-2027", 8),
    ("4570", "EFL Cup", "2026-2027", 8),
    ("5703", "Copa Federacion", "2026", 8),
    ("5189", "Kuwait Crown Prince Cup", "2026-2027", 8),
    ("5190", "Kuwait Emir Cup", "2026-2027", 8),
    ("5192", "Qatar QSL Cup", "2026-2027", 8),
    ("5198", "UAE League Cup", "2026-2027", 8),
    ("5649", "Saudi King Cup", "2026-2027", 8),
]

done = json.load(open(PROGRESS)) if os.path.exists(PROGRESS) else {}
start = time.time()


def q(v):
    if v is None:
        return "null"
    return "'" + str(v).replace("'", "''") + "'"


def get(url):
    for _ in range(2):
        try:
            with urllib.request.urlopen(url, timeout=20) as r:
                return json.loads(r.read().decode())
        except Exception as exc:
            print("err", exc, flush=True)
            time.sleep(5)
    return {}


for cid, name, season, maxr in TASKS:
    if cid in done:
        continue
    if time.time() - start > BUDGET:
        print("budget reached; remaining:", [t[0] for t in TASKS if t[0] not in done], flush=True)
        break
    events = {}
    empty_streak = 0
    for rnd in range(1, maxr + 1):
        d = get(f"https://www.thesportsdb.com/api/v1/json/{KEY}/eventsround.php?id={cid}&r={rnd}&s={season}")
        ev = d.get("events") or []
        for e in ev:
            events[e["idEvent"]] = e
        empty_streak = empty_streak + 1 if not ev else 0
        time.sleep(3)
        if empty_streak >= 3:
            break
        if time.time() - start > BUDGET:
            break
    source = "rounds"
    if not events:
        d = get(f"https://www.thesportsdb.com/api/v1/json/{KEY}/eventsseason.php?id={cid}&s={season}")
        for e in d.get("events") or []:
            events[e["idEvent"]] = e
        source = "season"
        time.sleep(3)
    print(f"{cid} {name} season={season} source={source} fixtures={len(events)}", flush=True)
    if not events:
        done[cid] = 0
        json.dump(done, open(PROGRESS, "w"))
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
        rows.append(
            "(" + ",".join([
                q(e["idEvent"]), "'thesportsdb'", q(cid), q(name), "2026",
                str(int(e["intRound"])) if e.get("intRound") else "null", q(stamp),
                q("FINISHED" if played else "TIMED"),
                q(hid), q(e.get("strHomeTeam")), q(e.get("strHomeTeamBadge")),
                q(aid), q(e.get("strAwayTeam")), q(e.get("strAwayTeamBadge")),
                str(int(hs)) if played else "null", str(int(as_)) if played else "null", "now()",
            ]) + ")"
        )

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
               f"season_format={q('calendar' if season == '2026' else 'split')} where id={q(cid)};")
    with open(OUT, "a") as fh:
        fh.write("\n".join(sql) + "\n")
    done[cid] = len(events)
    json.dump(done, open(PROGRESS, "w"))

print("done:", done, flush=True)
