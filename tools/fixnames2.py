import json, re, subprocess

rows = json.loads(subprocess.run(['bash', 'tools/sql.sh'],
                                 input="select id,name,name_ar from ext_teams order by id;",
                                 capture_output=True, text=True).stdout or '[]')

FIX_EXACT = {
    'Man Utd Zambia Academy': 'مان يونايتد زامبيا أكاديمي',
    'Crvena Zvezda': 'النجم الأحمر',
    'Power Dynamos': 'باور ديناموز',
    'The New Saints': 'ذا نو ساينتس',
}
# word-level repairs inside generated Arabic strings
WORD_FIX = [
    ('أنيتد', 'يونايتد'),
    (' فك ', ' '), (' فك', ''), ('إف سي', ''), ('إس سي', ''), ('إيه سي', ''),
    (' كلوب ', ' '),
]

updates = []
for r in rows:
    name = r['name'] or ''
    stored = (r.get('name_ar') or '').strip()
    if not stored:
        continue
    new = FIX_EXACT.get(name, stored)
    if new == stored:
        digits = re.sub(r'[^0-9]', '', name)
        if digits:
            letters = re.sub(r'[\d\s]+$', '', stored).strip()
            candidate = (letters + ' ' + digits).strip()
            if candidate != stored:
                new = candidate
        for a, b in WORD_FIX:
            if a in new:
                new = re.sub(r'\s+', ' ', new.replace(a, b)).strip()
    if new != stored:
        updates.append("('" + r['id'] + "','" + new.replace("'", "''") + "')")

print('rows to update:', len(updates), flush=True)
stmts = []
for i in range(0, len(updates), 200):
    stmts.append("update ext_teams e set name_ar = v.ar from (values " + ",".join(updates[i:i + 200]) +
                 ") as v(id, ar) where e.id = v.id;")
open('/tmp/fixnames2.sql', 'w').write("\n".join(stmts) + "\n")
