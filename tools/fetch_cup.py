import json, time, urllib.request, sys

KEY = "123"
cid = sys.argv[1]
def get(url):
    for _ in range(3):
        try:
            with urllib.request.urlopen(url, timeout=20) as r:
                return json.loads(r.read().decode())
        except Exception as e:
            print("err", e, flush=True)
            time.sleep(8)
    return {}

seen = {}
for rnd in range(1, 11):
    d = get(f"https://www.thesportsdb.com/api/v1/json/{KEY}/eventsround.php?id={cid}&r={rnd}&s=2026-2027")
    ev = d.get("events") or []
    for e in ev:
        seen[e["idEvent"]] = e
    print(cid, "round", rnd, "events", len(ev), "total", len(seen), flush=True)
    if not ev and rnd >= 3:
        break
    time.sleep(6)

json.dump(list(seen.values()), open(f"/tmp/cup_{cid}.json", "w"))
dates = sorted({e["dateEvent"] for e in seen.values()})
print(cid, "fixtures", len(seen), "range", dates[0] if dates else None, "->", dates[-1] if dates else None, flush=True)
