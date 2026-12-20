import json, sys, time, urllib.request
KEY = "123"
for cid in ("5649", "5189"):
    for ep in ("eventspastleague", "eventsnextleague"):
        url = f"https://www.thesportsdb.com/api/v1/json/{KEY}/{ep}.php?id={cid}"
        try:
            with urllib.request.urlopen(url, timeout=20) as r:
                d = json.loads(r.read().decode())
            ev = d.get("events") or []
            dates = sorted({e.get("dateEvent") for e in ev if e.get("dateEvent")})
            print(cid, ep, len(ev), (dates[0] if dates else "-"), "..", (dates[-1] if dates else "-"), flush=True)
        except Exception as exc:
            print(cid, ep, "err", str(exc)[:50], flush=True)
        time.sleep(7)
