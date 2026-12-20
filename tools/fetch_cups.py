import json, time, urllib.request, sys

KEY = "123"
def get(url):
    for _ in range(3):
        try:
            with urllib.request.urlopen(url, timeout=20) as r:
                return json.loads(r.read().decode())
        except Exception as e:
            print("err", e, file=sys.stderr)
            time.sleep(8)
    return {}

out = {}
for cid in ("4484", "4960"):
    seen = {}
    for rnd in range(1, 11):
        d = get(f"https://www.thesportsdb.com/api/v1/json/{KEY}/eventsround.php?id={cid}&r={rnd}&s=2026-2027")
        ev = d.get("events") or []
        for e in ev:
            seen[e["idEvent"]] = e
        print(cid, "round", rnd, "events", len(ev), "total", len(seen), flush=True)
        time.sleep(7)
        if not ev and rnd >= 3:
            break
    out[cid] = list(seen.values())

for cid, evs in out.items():
    dates = sorted({e["dateEvent"] for e in evs})
    print(cid, "fixtures", len(evs), "date range", dates[0] if dates else None, "->", dates[-1] if dates else None)
json.dump(out, open("/tmp/cups.json", "w"))
