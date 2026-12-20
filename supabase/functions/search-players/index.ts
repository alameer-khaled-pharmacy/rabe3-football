import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const AR_NAMES: Record<string, string> = {
  'mohamed salah': 'محمد صلاح', 'cristiano ronaldo': 'كريستيانو رونالدو', 'lionel messi': 'ليونيل ميسي',
  'kylian mbappe': 'كيليان مبابي', 'erling haaland': 'إيرلينغ هالاند', 'mohamed elneny': 'محمد النني',
  'omar marmoush': 'عمر مرموش', 'trezeguet': 'تريزيجيه', 'mostafa mohamed': 'مصطفى محمد',
  'ramadan sobhi': 'رمضان صبحي', 'ahmed hegazi': 'أحمد حجازي', 'mohamed abou gabal': 'محمد أبو جبل',
  'achraf hakimi': 'أشرف حكيمي', 'hakim ziyech': 'حكيم زياش', 'yassine bounou': 'ياسين بونو',
  'riyad mahrez': 'رياض محرز', 'sadio mane': 'ساديو ماني', 'vinicius junior': 'فينيسيوس جونيور',
  'neymar': 'نيمار', 'kevin de bruyne': 'كيفن دي بروين', 'harry kane': 'هاري كين',

  'mohamed el shenawy': 'محمد الشناوي',
  'mohamed elshenawy': 'محمد الشناوي',
  'ahmed el shenawy': 'أحمد الشناوي',
  'marwan attia': 'مروان عطية',
  'emam ashour': 'إمام عاشور',
  'mohamed hany': 'محمد هاني',
  'ramy rabia': 'رامي ربيعة',
  'yasser ibrahim': 'ياسر إبراهيم',
  'hussein el shahat': 'حسين الشحات',
  'mahmoud kahraba': 'محمود كهربا',
  'mohamed sherif': 'محمد شريف',
  'ahmed sayed zizo': 'أحمد سيد زيزو',
  'zizo': 'زيزو',
  'nabil emad dunga': 'نبيل عماد دونغا',
  'shikabala': 'شيكابالا',
  'abdallah el said': 'عبد الله السعيد',
  'fiston mayele': 'فيستون ماييلي',
  'percy tau': 'بيرسي تاو',
  'karim hafez': 'كريم حافظ',
  'mohamed abdelmonem': 'محمد عبد المنعم',
  'hamdi fathi': 'حمدي فتحي',
  'ahmed abdel kader': 'أحمد عبد القادر',
  'omar kamal': 'عمر كمال',
  'mostafa shalaby': 'مصطفى شلبي',
  'mohamed awad': 'محمد عواد',
  'mohamed sobhi': 'محمد صبحي',
  'alaa abdelaziz': 'علاء عبد العزيز',
  'mohamed elneny': 'محمد النني',
  'salem al dawsari': 'سالم الدوسري',
  'mohammed kanno': 'محمد كنو',
  'firas al brikan': 'فراس البريكان',
  'saleh al shehri': 'صالح الشهري',
  'abdullah al hamdan': 'عبد الله الحمدان',
  'ali al bulaihi': 'علي البليهي',
  'sultan al ghannam': 'سلطان الغنام',
  'nawaf al aqidi': 'نواف العقيدي',
  'abdulelah al malki': 'عبد الإله المالكي',
  'sergej milinkovic savic': 'سيرجي ميلينكوفيتش سافيتش',
  'ruben neves': 'روبن نيفيز',
  'kalidou koulibaly': 'كاليدو كوليبالي',
  'edouard mendy': 'إدوارد ميندي',
  'roberto firmino': 'روبرتو فيرمينو',
  'n golo kante': 'نجولو كانتي',
  'ngolo kante': 'نجولو كانتي',
  'karim benzema': 'كريم بنزيما',
  'malcom': 'مالكوم',
  'riyad mahrez': 'رياض محرز',
  'sadio mane': 'ساديو ماني',
  'cristiano ronaldo': 'كريستيانو رونالدو',
  'lionel messi': 'ليونيل ميسي',
  'kylian mbappe': 'كيليان مبابي',
  'erling haaland': 'إيرلينغ هالاند',
  'kevin de bruyne': 'كيفن دي بروين',
  'harry kane': 'هاري كين',
  'jude bellingham': 'جود بيلينغهام',
  'vinicius junior': 'فينيسيوس جونيور',
  'rodri': 'رودري',
  'lamine yamal': 'لامين يامال',
  'pedri': 'بيدري',
  'gavi': 'غافي',
  'robert lewandowski': 'روبرت ليفاندوفسكي',
  'bukayo saka': 'بوكايو ساكا',
  'declan rice': 'ديكلان رايس',
  'cole palmer': 'كول بالمر',
  'phil foden': 'فيل فودين',
  'bernardo silva': 'برناردو سيلفا',
  'bruno fernandes': 'برونو فيرنانديز',
  'marcus rashford': 'ماركوس راشفورد',
  'victor osimhen': 'فيكتور أوسيمين',
  'khvicha kvaratskhelia': 'خفيتشا كفاراتسخيليا',
  'lautaro martinez': 'لاوتارو مارتينيز',
  'nicolo barella': 'نيكولو باريلا',
  'florian wirtz': 'فلوريان فيرتز',
  'jamal musiala': 'جمال موسيالا',
  'alphonso davies': 'ألفونسو ديفيز',
  'achraf hakimi': 'أشرف حكيمي',
  'hakim ziyech': 'حكيم زياش',
  'yassine bounou': 'ياسين بونو',
  'sofyan amrabat': 'سفيان أمرابط',
  'youssef en nesyri': 'يوسف النصيري',
  'azzedine ounahi': 'عز الدين أوناحي',
  'ismael bennacer': 'إسماعيل بن ناصر',
  'akram afif': 'أكرم عفيف',
  'almoez ali': 'المعز علي',
  'musa al taamari': 'موسى التعمري',
  'yazan al naimat': 'يزن النعيمات',
  'trezeguet': 'تريزيجيه',
  'omar marmoush': 'عمر مرموش',
  'mostafa mohamed': 'مصطفى محمد',
  'ramadan sobhi': 'رمضان صبحي',
  'ahmed hegazi': 'أحمد حجازي',
  'mohamed abou gabal': 'محمد أبو جبل',
  'neymar': 'نيمار',
  'modric': 'مودريتش',
  'luka modric': 'لوكا مودريتش',
};
const AR_QUERY: Record<string, string> = {
  'صلاح': 'Salah', 'ميسي': 'Messi', 'رونالدو': 'Ronaldo', 'مبابي': 'Mbappe', 'هالاند': 'Haaland',
  'مرموش': 'Marmoush', 'تريزيجيه': 'Trezeguet', 'النني': 'Elneny', 'حكيمي': 'Hakimi', 'زياش': 'Ziyech',
  'بونو': 'Bounou', 'محرز': 'Mahrez', 'ماني': 'Mane', 'نيمار': 'Neymar', 'بنزيما': 'Benzema',
  'دي بروين': 'De Bruyne', 'كين': 'Kane', 'ليفاندوفسكي': 'Lewandowski', 'مودريتش': 'Modric',
  'مصطفى محمد': 'Mostafa Mohamed', 'رمضان صبحي': 'Ramadan Sobhi', 'حجازي': 'Hegazi', 'أبو جبل': 'Abou Gabal',
};
const AR_POS: Record<string, string> = {
  'goalkeeper': 'حارس مرمى', 'defender': 'مدافع', 'centre-back': 'قلب دفاع', 'center-back': 'قلب دفاع',
  'full-back': 'ظهير', 'midfielder': 'لاعب وسط', 'defensive midfielder': 'وسط مدافع',
  'attacking midfielder': 'صانع ألعاب', 'right winger': 'جناح أيمن', 'left winger': 'جناح أيسر',
  'winger': 'جناح', 'forward': 'مهاجم', 'centre-forward': 'مهاجم صريح', 'striker': 'مهاجم',
};
const AR_COUNTRY: Record<string, string> = {
  'egypt': 'مصر', 'saudi arabia': 'السعودية', 'morocco': 'المغرب', 'algeria': 'الجزائر', 'tunisia': 'تونس',
  'libya': 'ليبيا', 'sudan': 'السودان', 'jordan': 'الأردن', 'iraq': 'العراق', 'kuwait': 'الكويت',
  'qatar': 'قطر', 'united arab emirates': 'الإمارات', 'bahrain': 'البحرين', 'oman': 'عمان', 'lebanon': 'لبنان',
  'syria': 'سوريا', 'palestine': 'فلسطين', 'yemen': 'اليمن', 'mauritania': 'موريتانيا', 'somalia': 'الصومال',
  'nigeria': 'نيجيريا', 'ghana': 'غانا', 'senegal': 'السنغال', 'ivory coast': 'ساحل العاج', 'cameroon': 'الكاميرون',
  'south africa': 'جنوب أفريقيا', 'kenya': 'كينيا', 'uganda': 'أوغندا', 'zambia': 'زامبيا', 'angola': 'أنغولا',
  'brazil': 'البرازيل', 'argentina': 'الأرجنتين', 'portugal': 'البرتغال', 'spain': 'إسبانيا', 'france': 'فرنسا',
  'england': 'إنجلترا', 'italy': 'إيطاليا', 'germany': 'ألمانيا', 'netherlands': 'هولندا', 'belgium': 'بلجيكا',
  'croatia': 'كرواتيا', 'serbia': 'صربيا', 'turkey': 'تركيا', 'russia': 'روسيا', 'ukraine': 'أوكرانيا',
  'norway': 'النرويج', 'sweden': 'السويد', 'denmark': 'الدنمارك', 'poland': 'بولندا', 'switzerland': 'سويسرا',
  'austria': 'النمسا', 'greece': 'اليونان', 'scotland': 'اسكتلندا', 'ireland': 'أيرلندا', 'usa': 'أمريكا',
  'united states': 'أمريكا', 'mexico': 'المكسيك', 'japan': 'اليابان', 'south korea': 'كوريا الجنوبية',
  'australia': 'أستراليا', 'iran': 'إيران', 'uzbekistan': 'أوزبكستان', 'colombia': 'كولومبيا', 'uruguay': 'أوروغواي',
};

const AR_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
function normAr(s: string) {
  return s
    .replace(AR_DIACRITICS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}
const stripAl = (s: string) => s.split(' ').map((w) => w.replace(/^ال/, '')).join(' ');
const AR_INDEX: Record<string, string> = {};
const COMMON_AR_WORDS = new Set(['محمد','احمد','علي','عبد','ابو','محمود','مصطفى','يوسف','عمر','كريم','حسن','حسين','سالم','ياسين','رياض','حكيم','اشرف','سفيان','اسماعيل','جمال','فلوريان','لوكا','روبرت','هاري','كيفن','جود','كول','فيل','برونو','ماركوس','فيكتور','لاوتارو','نيكولو','الفونسو','ادوارد','كاليدو','روبن','سيرجي','مالكوم','نجولو','ساديو','روبرتو','فيستون','بيرسي','مروان','امام','رامي','ياسر','نبيل','شيكابالا','اكرم','المعز','موسى','يزن','عز','سيد','احمد','خالد','عبدالله','عبدالاله','صالح','سلطان','نواف','علي','محمد','فيليب','دافيد','لوران','بيرناردو','انطوان']);
function indexAr(ar: string, latin: string) {
  const k = normAr(ar);
  if (!k) return;
  if (!AR_INDEX[k]) AR_INDEX[k] = latin;
  const k2 = stripAl(k);
  if (k2 && !AR_INDEX[k2]) AR_INDEX[k2] = latin;
  // family name on its own, so «بنزيمة» finds «كريم بنزيمة»
  for (const w of k.split(' ')) {
    if (w.length < 4 || COMMON_AR_WORDS.has(w)) continue;
    if (!AR_INDEX[w]) AR_INDEX[w] = latin;
    const bare = w.replace(/^ال/, '');
    if (bare.length >= 4 && !AR_INDEX[bare]) AR_INDEX[bare] = latin;
  }
}
for (const [en, ar] of Object.entries(AR_NAMES)) indexAr(ar, en);
for (const [ar, en] of Object.entries(AR_QUERY)) indexAr(ar, en);

/** Arabic input -> the Latin name the provider knows. Full name first, then any single word. */
function resolveArabic(nq: string): string | null {
  const direct = AR_INDEX[nq] ?? AR_INDEX[stripAl(nq)];
  if (direct) return direct;
  const words = nq.split(' ').filter((w) => w.length >= 2).sort((a, b) => b.length - a.length);
  for (const w of words) {
    const hit = AR_INDEX[w] ?? AR_INDEX[w.replace(/^ال/, '')];
    if (hit) return hit;
  }
  return null;
}
const COLUMNS = 'id,name,name_ar,photo,team,nationality,nationality_ar,position,position_ar';

const latinKey = (v: string) => v.toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
const AR_BY_LATIN: Record<string, string> = {};
for (const [en, ar] of Object.entries(AR_NAMES)) AR_BY_LATIN[latinKey(en)] = ar;
const arNameFor = (latin: string) => AR_BY_LATIN[latinKey(latin)] ?? null;

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  let body: { q?: string } = {};
  try { body = await req.json(); } catch { /* ignore */ }
  let q = String(body.q ?? '').trim();
  if (q.length < 2) return json({ players: [] });
  let arabic = false;
  if (/[\u0600-\u06FF]/.test(q)) {
    arabic = true;
    const nq = normAr(q);
    const mapped = resolveArabic(nq);
    if (mapped) {
      q = mapped;
    } else {
      const { data: arHit } = await admin
        .from('ext_players')
        .select(COLUMNS)
        .ilike('name_ar', `%${nq}%`)
        .limit(8);
      if (arHit && arHit.length) return json({ players: arHit, cached: true });
      return json({ players: [], note: 'مش لاقي اللاعب ده بالاسم العربي. جرّب تكتب اسمه بالإنجليزي، أو اسم عيلته بس بالعربي.' });
    }
  }
  const { data: cached } = await admin.from('ext_players').select(COLUMNS).ilike('name', `%${q}%`).limit(8);
  if (cached && cached.length) return json({ players: cached, cached: true });

  try {
    const res = await fetch(`https://www.thesportsdb.com/api/v1/json/123/searchplayers.php?p=${encodeURIComponent(q)}`);
    if (res.status === 429) return json({ players: [], busy: true, note: 'المصدر مشغول، جرّب بعد شوية' });
    const text = await res.text();
    if (!text.startsWith('{')) return json({ players: [], note: 'المصدر مارجّعش نتيجة' });
    const data = JSON.parse(text);
    const list = ((data?.player ?? []) as any[]).filter((p) => p?.idPlayer && (p.strSport ?? 'Soccer') === 'Soccer');
    const rows = list.map((p) => ({
      id: String(p.idPlayer),
      name: p.strPlayer ?? '',
      name_ar: arNameFor(p.strPlayer ?? ''),
      photo: p.strCutout ?? p.strThumb ?? null,
      team: p.strTeam ?? null,
      nationality: p.strNationality ?? null,
      nationality_ar: AR_COUNTRY[String(p.strNationality ?? '').toLowerCase()] ?? null,
      position_ar: AR_POS[String(p.strPosition ?? '').toLowerCase()] ?? null,
      sport: p.strSport ?? null,
      position: p.strPosition ?? null,
      updated_at: new Date().toISOString(),
    }));
    if (rows.length) await admin.from('ext_players').upsert(rows, { onConflict: 'id' });
    return json({ players: rows, cached: false, arabic_query: arabic ? q : undefined });
  } catch {
    return json({ players: [], note: 'مقدرتش أوصل للمصدر' });
  }
});
