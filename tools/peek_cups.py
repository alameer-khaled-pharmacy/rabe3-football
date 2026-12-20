import json
ev = json.load(open('/tmp/cup_4484.json'))
e = ev[0]
print(sorted(e.keys()))
print(json.dumps({k: e[k] for k in ('idEvent','strEvent','dateEvent','strTime','strTimestamp','intHomeScore','intAwayScore','strHomeTeam','strAwayTeam','strStatus','strProgress') if k in e}, ensure_ascii=False, indent=1))
print('---')
ev2 = json.load(open('/tmp/cup_4960.json'))
e2 = ev2[0]
print(json.dumps({k: e2[k] for k in ('idEvent','strEvent','dateEvent','strTime','strTimestamp','intHomeScore','intAwayScore') if k in e2}, ensure_ascii=False))
print('timezones', {e.get('strTimezone') for e in ev} | {e.get('strTimezone') for e in ev2})
