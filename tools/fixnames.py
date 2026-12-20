import json, re, subprocess

ACCENT = {
    'á':'a','à':'a','â':'a','ä':'a','å':'a','ã':'a','ā':'a','ă':'a','ą':'a',
    'é':'e','è':'e','ê':'e','ë':'e','ē':'e','ę':'e','ě':'e',
    'í':'i','ì':'i','î':'i','ï':'i','ī':'i','į':'i','ı':'i',
    'ó':'o','ò':'o','ô':'o','ö':'o','õ':'o','ø':'o','ō':'o','ő':'o','œ':'oe',
    'ú':'u','ù':'u','û':'u','ü':'u','ū':'u','ů':'u','ű':'u',
    'ñ':'n','ń':'n','ň':'n','ç':'c','ć':'c','č':'c','š':'s','ś':'s','ş':'s','ž':'z','ź':'z','ż':'z',
    'ł':'l','ğ':'g','ř':'r','ß':'ss','đ':'d','ð':'d','þ':'th','æ':'ae',
}
DIGRAPHS = [
    ('tsch','تش'), ('sch','ش'), ('tion','شن'), ('sh','ش'), ('ch','تش'), ('ck','ك'), ('ph','ف'),
    ('th','ث'), ('kh','خ'), ('gh','غ'), ('qu','كو'), ('oo','و'), ('ee','ي'),
    ('ou','و'), ('ai','اي'), ('ei','اي'), ('au','او'), ('eu','يو'), ('ie','ي'),
    ('ss','س'), ('tt','ت'), ('ll','ل'), ('mm','م'), ('nn','ن'), ('pp','ب'), ('rr','ر'),
    ('dd','د'), ('gg','غ'), ('ff','ف'), ('bb','ب'), ('cc','ك'), ('zz','ز'), ('kk','ك'),
]
SINGLE = {
    'a':'ا','b':'ب','d':'د','f':'ف','h':'ه','i':'ي','j':'ج',
    'k':'ك','l':'ل','m':'م','n':'ن','o':'و','p':'ب','q':'ق','r':'ر','s':'س','t':'ت',
    'u':'و','v':'ف','w':'و','x':'كس','y':'ي','z':'ز',
}
VOWELS = set('aeiou')

# words that are part of a club name and have a settled Arabic form
WORDS = {
    'united':'يونايتد', 'city':'سيتي', 'town':'تاون', 'rovers':'روفرز', 'county':'كاونتي',
    'wanderers':'واندررز', 'athletic':'أثلتيك', 'albion':'ألبيون', 'dynamos':'ديناموز',
    'dynamo':'دينامو', 'sporting':'سبورتنغ', 'sport':'سبورت', 'club':'كلوب', 'the':'ذا',
    'and':'أند', 'academy':'أكاديمي', 'reserves':'ريزيرفس', 'youth':'يوث', 'sports':'سبورتس',
}
# club prefixes that carry no name in Arabic usage
DROP = {'fc','sc','ac','as','cf','sv','fk','sk','if','bk','afc','cd','ud','sd','ca','cs',
        'us','ss','ssc','rc','rcd','gd','tsg','vfb','vfl','sv','kv','kf','nk','hnk','fk',
        'club','the','de','del','da','do','dos','di','of'}
FIX = {
    'Crvena Zvezda':'النجم الأحمر', 'Power Dynamos':'باور ديناموز',
}


def translit(name: str, v2: bool = True) -> str:
    s = name.strip().lower()
    for k, v in ACCENT.items():
        s = s.replace(k, v)
    s = re.sub(r'[^a-z0-9\s\-&]', '', s)
    out = []
    for word in s.split():
        w = re.sub(r'[^a-z0-9]', '', word)
        if not w:
            continue
        if v2 and w in WORDS:
            out.append(WORDS[w])
            continue
        if v2 and w in DROP:
            continue
        digits = re.sub(r'[^0-9]', '', w)
        if v2 and digits and re.fullmatch(r'\d+', w):
            out.append(digits)
            continue
        w_letters = re.sub(r'[0-9]', '', w)
        if not w_letters:
            out.append(digits)
            continue
        if w_letters.endswith('e') and len(w_letters) > 3:
            w_letters = w_letters[:-1]
        prefix = ''
        if w_letters[0] in VOWELS:
            prefix = 'إ' if w_letters[0] in 'aei' else 'أ'
            w_letters = w_letters[1:]
        body, i = [], 0
        while i < len(w_letters):
            ch = w_letters[i]
            if ch == 'c':
                nxt = w_letters[i + 1] if i + 1 < len(w_letters) else ''
                body.append('س' if nxt in 'eiy' else 'ك'); i += 1; continue
            if ch == 'g':
                nxt = w_letters[i + 1] if i + 1 < len(w_letters) else ''
                body.append('ج' if nxt in 'eiy' else 'غ'); i += 1; continue
            matched = False
            for src, dst in DIGRAPHS:
                if w_letters.startswith(src, i):
                    body.append(dst); i += len(src); matched = True; break
            if matched:
                continue
            body.append(SINGLE.get(ch, ''))
            i += 1
        rendered = prefix + ''.join(body)
        if v2:
            rendered = re.sub(r'([^\d])\1+', r'\1', rendered)
        else:
            rendered = re.sub(r'(.)\1+', r'\1', rendered)
        rendered = rendered + (digits if v2 and digits and not re.fullmatch(r'\d+', w) else '')
        if rendered:
            out.append(rendered)
    return ' '.join(out) or name


rows = json.loads(subprocess.run(['bash', 'tools/sql.sh'],
                                 input="select id,name,name_ar from ext_teams order by id;",
                                 capture_output=True, text=True).stdout or '[]')
updates, changed, kept = [], 0, 0
for r in rows:
    stored = (r.get('name_ar') or '').strip()
    generated = stored and stored == translit(r['name'], v2=False)
    if not generated:
        kept += 1
        continue
    new = FIX.get(r['name']) or translit(r['name'], v2=True)
    if new != stored:
        changed += 1
        updates.append("('" + r['id'] + "','" + new.replace("'", "''") + "')")
print('generated rows kept as-is:', kept, 'rewritten:', changed, flush=True)
stmts = []
for i in range(0, len(updates), 200):
    stmts.append("update ext_teams e set name_ar = v.ar from (values " + ",".join(updates[i:i + 200]) +
                 ") as v(id, ar) where e.id = v.id;")
open('/tmp/fixnames.sql', 'w').write("\n".join(stmts) + "\n")
samples = [r['name'] for r in rows if (r.get('name_ar') or '') == translit(r['name'], v2=False)][:0]
for probe in ('Skelmersdale United', 'The New Saints', 'ASPL 2000', 'Iberia 1999', 'Alanya 1221',
              '1922 Akşehirspor', 'Yalova FK 77', 'Crvena Zvezda', 'Power Dynamos', 'Bury', 'Macclesfield'):
    print(probe, '->', translit(probe, v2=True), flush=True)
