EXTRA = {
    # Egyptian league
    'mohamed el shenawy': 'محمد الشناوي', 'mohamed elshenawy': 'محمد الشناوي',
    'ahmed el shenawy': 'أحمد الشناوي', 'marwan attia': 'مروان عطية', 'emam ashour': 'إمام عاشور',
    'mohamed hany': 'محمد هاني', 'ramy rabia': 'رامي ربيعة', 'yasser ibrahim': 'ياسر إبراهيم',
    'hussein el shahat': 'حسين الشحات', 'mahmoud kahraba': 'محمود كهربا', 'mohamed sherif': 'محمد شريف',
    'ahmed sayed zizo': 'أحمد سيد زيزو', 'zizo': 'زيزو', 'nabil emad dunga': 'نبيل عماد دونغا',
    'shikabala': 'شيكابالا', 'abdallah el said': 'عبد الله السعيد', 'fiston mayele': 'فيستون ماييلي',
    'percy tau': 'بيرسي تاو', 'karim hafez': 'كريم حافظ', 'mohamed abdelmonem': 'محمد عبد المنعم',
    'hamdi fathi': 'حمدي فتحي', 'ahmed abdel kader': 'أحمد عبد القادر', 'omar kamal': 'عمر كمال',
    'mostafa shalaby': 'مصطفى شلبي', 'mohamed awad': 'محمد عواد', 'mohamed sobhi': 'محمد صبحي',
    'alaa abdelaziz': 'علاء عبد العزيز', 'mohamed elneny': 'محمد النني',
    # Saudi league
    'salem al dawsari': 'سالم الدوسري', 'mohammed kanno': 'محمد كنو', 'firas al brikan': 'فراس البريكان',
    'saleh al shehri': 'صالح الشهري', 'abdullah al hamdan': 'عبد الله الحمدان', 'ali al bulaihi': 'علي البليهي',
    'sultan al ghannam': 'سلطان الغنام', 'nawaf al aqidi': 'نواف العقيدي', 'abdulelah al malki': 'عبد الإله المالكي',
    'sergej milinkovic savic': 'سيرجي ميلينكوفيتش سافيتش', 'ruben neves': 'روبن نيفيز',
    'kalidou koulibaly': 'كاليدو كوليبالي', 'edouard mendy': 'إدوارد ميندي', 'roberto firmino': 'روبرتو فيرمينو',
    'n golo kante': 'نجولو كانتي', 'ngolo kante': 'نجولو كانتي', 'karim benzema': 'كريم بنزيما',
    'malcom': 'مالكوم', 'riyad mahrez': 'رياض محرز', 'sadio mane': 'ساديو ماني', 'cristiano ronaldo': 'كريستيانو رونالدو',
    # big European leagues / internationals
    'lionel messi': 'ليونيل ميسي', 'kylian mbappe': 'كيليان مبابي', 'erling haaland': 'إيرلينغ هالاند',
    'kevin de bruyne': 'كيفن دي بروين', 'harry kane': 'هاري كين', 'jude bellingham': 'جود بيلينغهام',
    'vinicius junior': 'فينيسيوس جونيور', 'rodri': 'رودري', 'lamine yamal': 'لامين يامال', 'pedri': 'بيدري',
    'gavi': 'غافي', 'robert lewandowski': 'روبرت ليفاندوفسكي', 'bukayo saka': 'بوكايو ساكا',
    'declan rice': 'ديكلان رايس', 'cole palmer': 'كول بالمر', 'phil foden': 'فيل فودين',
    'bernardo silva': 'برناردو سيلفا', 'bruno fernandes': 'برونو فيرنانديز', 'marcus rashford': 'ماركوس راشفورد',
    'victor osimhen': 'فيكتور أوسيمين', 'khvicha kvaratskhelia': 'خفيتشا كفاراتسخيليا',
    'lautaro martinez': 'لاوتارو مارتينيز', 'nicolo barella': 'نيكولو باريلا', 'florian wirtz': 'فلوريان فيرتز',
    'jamal musiala': 'جمال موسيالا', 'alphonso davies': 'ألفونسو ديفيز', 'achraf hakimi': 'أشرف حكيمي',
    'hakim ziyech': 'حكيم زياش', 'yassine bounou': 'ياسين بونو', 'sofyan amrabat': 'سفيان أمرابط',
    'youssef en nesyri': 'يوسف النصيري', 'azzedine ounahi': 'عز الدين أوناحي', 'ismael bennacer': 'إسماعيل بن ناصر',
    'akram afif': 'أكرم عفيف', 'almoez ali': 'المعز علي', 'musa al taamari': 'موسى التعمري',
    'yazan al naimat': 'يزن النعيمات', 'trezeguet': 'تريزيجيه', 'omar marmoush': 'عمر مرموش',
    'mostafa mohamed': 'مصطفى محمد', 'ramadan sobhi': 'رمضان صبحي', 'ahmed hegazi': 'أحمد حجازي',
    'mohamed abou gabal': 'محمد أبو جبل', 'neymar': 'نيمار', 'modric': 'مودريتش', 'luka modric': 'لوكا مودريتش',
}

p = 'supabase/functions/search-players/index.ts'
s = open(p).read()
start = s.index('const AR_NAMES: Record<string, string> = {')
end = s.index('};', start) + 2
block = s[start:end]
lines = ["  " + repr(k).replace('"', "'") + ": '" + v + "'," for k, v in EXTRA.items()]
new = block[:-2] + "\n" + "\n".join(lines) + "\n};"
s = s[:start] + new + s[end:]
open(p, 'w').write(s)
print('entries added:', len(EXTRA))
