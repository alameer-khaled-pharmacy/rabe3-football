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
  if (/[\u0600-\u06FF]/.test(q)) {
    const mapped = AR_QUERY[q];
    if (!mapped) return json({ players: [], note: 'بحث اللاعبين بالأسماء العربية متاح لأشهر اللاعبين بس دلوقتي، جرّب الاسم بالإنجليزي.' });
    q = mapped;
  }

  const { data: cached } = await admin.from('ext_players').select('id,name,name_ar,photo,team,nationality,nationality_ar,position,position_ar').ilike('name', `%${q}%`).limit(8);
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
      name_ar: AR_NAMES[(p.strPlayer ?? '').toLowerCase()] ?? null,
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
    return json({ players: rows, cached: false });
  } catch {
    return json({ players: [], note: 'مقدرتش أوصل للمصدر' });
  }
});
