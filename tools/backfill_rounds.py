import json, os, sys, time, urllib.request

KEY = "123"
BUDGET = float(sys.argv[1])
# argv[2]: id:name:season:maxrounds,...
TASKS = []
for spec in sys.argv[2].split(','):
    cid, name, season, maxr = spec.split(':')
    TASKS.append((cid, name, season, int(maxr)))
PROGRESS = "/tmp/bf4_done.json"
OUT = "/tmp/bf4.sql"
done = json.load(open(PROGRESS)) if os.path.exists(PROGRESS) else {}
start = time.time()


def q(v):
    return "null" if v is None else "'" + str(v).replace("'", "''") + "'"


def get(url):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=20) as r:
                return json.loads(r.read().decode())
        except Exception as exc:
            print("  retry", str(exc)[:40], flush=True)
            time.sleep(10 * (attempt + 1))
    return {}


for cid, name, season, maxr in TASKS:
    if cid in done:
        continue
    if time.time() - start > BUDGET:
        print("budget; remaining:", [t[0] for t in TASKS if t[0] not in done], flush=True)
        break
    events, streak = {}, 0
    for rnd in range(1, maxr + 1):
        d = get(f"https://www.thesportsdb.com/api/v1/json/{KEY}/eventsround.php?id={cid}&r={rnd}&s={season}")
        ev = d.get("events") or []
        for e in ev:
            events[e["idEvent"]] = e
        streak = streak + 1 if not ev else 0
        print(f"  {cid} r{rnd} -> {len(ev)}", flush=True)
        time.sleep(7)
        if streak >= 2 or time.time() - start > BUDGET:
            break
    print(f"{cid} {name} s={season} fixtures={len(events)}", flush=True)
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
    sql.append(f"update ext_competitions set source_has_fixtures=true, last_sync_at=now(), last_sync_result='ok_data' where id={q(cid)};")
    with open(OUT, "a") as fh:
        fh.write("\n".join(sql) + "\n")
    done[cid] = len(events)
    json.dump(done, open(PROGRESS, "w"))
print("done:", done, flush=True)
