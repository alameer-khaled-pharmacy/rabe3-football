import json, re, subprocess

src = open('tools/fixnames.py').read()
head = src.split("rows = json.loads")[0]
ns = {}
exec(head, ns)
translit = ns['translit']

rows = json.loads(subprocess.run(['bash', 'tools/sql.sh'],
                                 input="select id,name,name_ar from ext_teams where name ~ '[0-9]' order by id;",
                                 capture_output=True, text=True).stdout or '[]')

updates = []
for r in rows:
    name = r['name'] or ''
    stored = (r.get('name_ar') or '').strip()
    clean = re.sub(r'^\d+\.\s*', '', name)          # drop "1. " ordinals
    digits = re.sub(r'[^0-9]', '', clean)
    broken = bool(digits) and stored.count(digits) >= 2
    if not broken and re.match(r'^\d+\.\s', name) and re.search(r'\d$', stored):
        broken = True
    if not broken:
        continue
    new = translit(clean, v2=True)
    if new != stored:
        updates.append("('" + r['id'] + "','" + new.replace("'", "''") + "')")

print('digit repairs:', len(updates), flush=True)
stmts = []
for i in range(0, len(updates), 200):
    stmts.append("update ext_teams e set name_ar = v.ar from (values " + ",".join(updates[i:i + 200]) +
                 ") as v(id, ar) where e.id = v.id;")
open('/tmp/fixnames3.sql', 'w').write("\n".join(stmts) + "\n")
