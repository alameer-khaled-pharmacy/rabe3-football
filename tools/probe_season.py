import json, sys, time, urllib.request

season = sys.argv[1]
ids = sys.argv[2].split(',')
KEY = "123"
out = {}
for cid in ids:
    url = f"https://www.thesportsdb.com/api/v1/json/{KEY}/eventsseason.php?id={cid}&s={season}"
    try:
        with urllib.request.urlopen(url, timeout=20) as r:
            d = json.loads(r.read().decode())
        ev = d.get("events") or []
        dates = sorted({e.get("dateEvent") for e in ev if e.get("dateEvent")})
        print(f"{cid} s={season} events={len(ev)} range={dates[0] if dates else '-'}..{dates[-1] if dates else '-'}", flush=True)
        out[cid] = ev
    except Exception as exc:
        print(f"{cid} s={season} error {exc}", flush=True)
    time.sleep(5)
json.dump(out, open(f"/tmp/probe_{season}.json", "w"))
