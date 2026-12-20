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
# hand-mapped clubs (settled Arabic renderings)
FIX = {
    'Liverpool':'ليفربول','Manchester United':'مانشستر يونايتد','Manchester City':'مانشستر سيتي',
    'Arsenal':'أرسنال','Chelsea':'تشيلسي','Tottenham Hotspur':'توتنهام هوتسبير','Newcastle United':'نيوكاسل يونايتد',
    'Aston Villa':'أستون فيلا','Everton':'إيفرتون','Leeds United':'ليدز يونايتد','Celtic':'سلتيك','Rangers':'رينجرز',
    'Real Madrid':'ريال مدريد','FC Barcelona':'برشلونة','Barcelona':'برشلونة','Atlético Madrid':'أتلتيكو مدريد',
    'Sevilla FC':'إشبيلية','Sevilla':'إشبيلية','Real Betis':'ريال بيتيس','Valencia CF':'فالنسيا','Valencia':'فالنسيا',
    'Villarreal CF':'فياريال','Villarreal':'فياريال','Athletic Club':'أتلتيك بلباو','Real Sociedad':'ريال سوسيداد',
    'FC Bayern München':'بايرن ميونخ','Bayern Munich':'بايرن ميونخ','Borussia Dortmund':'بوروسيا دورتموند',
    'RB Leipzig':'لايبزيغ','Bayer Leverkusen':'باير ليفركوزن','Eintracht Frankfurt':'آينتراخت فرانكفورت',
    'VfB Stuttgart':'شتوتغارت','VfL Wolfsburg':'فولفسبورغ','Borussia Mönchengladbach':'بوروسيا مونشنغلادباخ',
    'Inter':'إنتر ميلان','Internazionale':'إنتر ميلان','AC Milan':'ميلان','Milan':'ميلان','Juventus':'يوفنتوس',
    'Napoli':'نابولي','AS Roma':'روما','Roma':'روما','Atalanta':'أتالانتا','Bologna':'بولونيا','Lazio':'لاتسيو',
    'Paris Saint-Germain':'باريس سان جيرمان','Olympique de Marseille':'مارسيليا','Olympique Lyonnais':'ليون',
    'AS Monaco':'موناكو','Lille OSC':'ليل','OGC Nice':'نيس','Stade Rennais':'رين','FC Nantes':'نانت',
    'SL Benfica':'بنفيكا','FC Porto':'بورتو','Sporting CP':'سبورتنغ لشبونة','AFC Ajax':'أياكس','Ajax':'أياكس',
    'PSV':'آيندهوفن','PSV Eindhoven':'آيندهوفن','Feyenoord':'فينورد','AZ Alkmaar':'آز ألكمار','FC Twente':'تفينتي',
    'Flamengo':'فلامنغو','Palmeiras':'بالميراس','Corinthians':'كورينثيانز','São Paulo':'ساو باولو','Santos':'سانتوس',
    'Botafogo':'بوتافوغو','Fluminense':'فلومينينسي','Vasco da Gama':'فاسكو دا غاما','Grêmio':'غريميو',
    'Internacional':'إنترناسيونال','Cruzeiro':'كروزيرو','Atlético Mineiro':'أتلتيكو مينيرو','Bahia':'باهيا',
    'Al Hilal':'الهلال','Al Nassr':'النصر','Al Ittihad':'الاتحاد','Al Ahli':'الأهلي','Al Shabab':'الشباب',
    'Kilmarnock':'كيلمارنوك','Freiburg':'فرايبورغ','Hoffenheim':'هوفنهايم','Mainz 05':'ماينز','Werder Bremen':'فيردر بريمن',
    'FC Augsburg':'أوغسبورغ','Union Berlin':'يونيون برلين','FC Köln':'كولن','Hamburger SV':'هامبورغ','Schalke 04':'شالكه',
    'Olympiacos':'أولمبياكوس','Panathinaikos':'باناثينايكوس','AEK Athens':'أيك أثينا','PAOK':'باوك',
    'Fenerbahçe':'فنربخشة','Galatasaray':'غلطة سراي','Beşiktaş':'بشكتاش','Trabzonspor':'طرابزون سبور',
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


def translit(name: str) -> str:
    s = name.strip().lower()
    for k, v in ACCENT.items():
        s = s.replace(k, v)
    s = re.sub(r'[^a-z0-9\s\-]', '', s)
    out = []
    for word in s.split():
        w = re.sub(r'[^a-z0-9]', '', word)
        if not w:
            continue
        if w.endswith('e') and len(w) > 3:
            w = w[:-1]
        prefix = ''
        if w[0] in VOWELS:
            prefix = 'إ' if w[0] in 'aei' else 'أ'
            w = w[1:]
        body, i = [], 0
        while i < len(w):
            ch = w[i]
            if ch.isdigit():
                body.append(ch); i += 1; continue
            if ch == 'c':
                nxt = w[i + 1] if i + 1 < len(w) else ''
                body.append('س' if nxt in 'eiy' else 'ك'); i += 1; continue
            if ch == 'g':
                nxt = w[i + 1] if i + 1 < len(w) else ''
                body.append('ج' if nxt in 'eiy' else 'غ'); i += 1; continue
            matched = False
            for src, dst in DIGRAPHS:
                if w.startswith(src, i):
                    body.append(dst); i += len(src); matched = True; break
            if matched:
                continue
            body.append(SINGLE.get(ch, ''))
            i += 1
        rendered = re.sub(r'(.)\1+', r'\1', prefix + ''.join(body))
        if rendered:
            out.append(rendered)
    return ' '.join(out) or name


rows = json.loads(subprocess.run(['bash', 'tools/sql.sh'],
                                 input="select id,name from ext_teams where name_ar is null order by id;",
                                 capture_output=True, text=True).stdout or '[]')
print('teams to name:', len(rows), flush=True)
vals, hand = [], 0
for r in rows:
    if r['name'] in FIX:
        ar = FIX[r['name']]
        hand += 1
    else:
        ar = translit(r['name'])
    vals.append("('" + r['id'] + "','" + ar.replace("'", "''") + "')")
stmts = []
for i in range(0, len(vals), 200):
    stmts.append("update ext_teams e set name_ar = v.ar from (values " + ",".join(vals[i:i + 200]) +
                 ") as v(id, ar) where e.id = v.id and e.name_ar is null;")
open('/tmp/translit.sql', 'w').write("\n".join(stmts) + "\n")
print('hand-mapped:', hand, 'generated:', len(rows) - hand, flush=True)
