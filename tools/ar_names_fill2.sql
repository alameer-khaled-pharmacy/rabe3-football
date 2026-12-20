update ext_teams e set name_ar = v.ar
from (values
-- Sweden
('AIK','إيه آي كيه'),('Brommapojkarna','بروما بوجكارنا'),('Degerfors','ديغرفورش'),('Djurgården','يورغوردين'),
('Elfsborg','إلفسبورغ'),('GAIS','غايس'),('Häcken','هاكين'),('Halmstad','هالمستاد'),('Hammarby','هاماربي'),
('IFK Göteborg','غوتبورغ'),('Kalmar','كالمار'),('Malmö','مالمو'),('Mjällby','ميالبي'),('Örgryte','أورغريتي'),
('Sirius','سيريوس'),('Västerås','فاستيروس'),
-- Norway
('Aalesund','أوليسوند'),('Fredrikstad','فريدريكستاد'),('Hamarkameratene','هاماركاميراتيني'),
('KFUM-Kameratene Oslo','كفوم أوسلو'),('Kristiansund','كريستيانسوند'),('Lillestrøm','ليلستروم'),('Molde','مولده'),
('Rosenborg','روزنبورغ'),('Sandefjord','ساندفيورد'),('Sarpsborg 08','ساربسبورغ 08'),('Start','ستارت'),
('Tromsø','ترومسو'),('Vålerenga','فاليرينغا'),('Viking','فيكينغ'),
-- Italy
('Arezzo','أريتسو'),('Ascoli','أسكولي'),('Avellino','أفيلينو'),('Benevento','بينفينتو'),('Cagliari','كالياري'),
('Carrarese','كاراريزي'),('Catania','كاتانيا'),('Catanzaro','كاتانتزارو'),('Fiorentina','فيورنتينا'),
('Frosinone','فروزينوني'),('Hellas Verona','هيلاس فيرونا'),('Juve Stabia','يوفي ستابيا'),('Lazio','لاتسيو'),
('Mantova','مانتوفا'),('Modena','مودينا'),('Monza','مونزا'),('Padova','بادوفا'),('Parma','بارما'),
('Potenza','بوتنسا'),('Ravenna','رافينا'),('Südtirol','سودتيرول'),('Torino','تورينو'),('Udinese','أودينيزي'),
('Union Brescia','بريشيا'),('Venezia','فينيسيا'),('Vicenza','فيتشنزا'),('Virtus Entella','فيرتوس إنتيلا'),
-- England (League Cup)
('Bristol City','بريستول سيتي'),('Burnley','بيرنلي'),('Cardiff City','كارديف سيتي'),('Crawley Town','كراولي تاون'),
('Derby County','ديربي كاونتي'),('Huddersfield Town','هدرسفيلد تاون'),('Leicester City','ليستر سيتي'),
('Lincoln City','لينكولن سيتي'),('Middlesbrough','ميدلسبره'),('Millwall','ميلوول'),
('Milton Keynes Dons','ميلتون كينز دونز'),('Northampton Town','نورثامبتون تاون'),('Norwich City','نوريتش سيتي'),
('Notts County','نوتس كاونتي'),('Port Vale','بورت فايل'),('Portsmouth','بورتسموث'),
('Preston North End','بريستون نورث إند'),('Queens Park Rangers','كوينز بارك رينجرز'),('Rochdale','روتشديل'),
('Rotherham United','روثرهام يونايتد'),('Stevenage','ستيفينيج'),('Swindon Town','سويندون تاون'),
('Tranmere Rovers','ترانمير روفرز'),('Walsall','والسال'),('West Bromwich Albion','وست بروميتش ألبيون'),
('West Ham United','وست هام يونايتد'),('Wolverhampton Wanderers','ولفرهامبتون'),('Wrexham','ريكسهام'),
('Wycombe Wanderers','ويكومب واندررز'),('York City','يورك سيتي'),
-- Gulf
('Lusail','لوسيل'),('United FC Dubai','يونايتد دبي'),
-- Spain (Copa Federación)
('AD San Juan','سان خوان'),('Atlético Saguntino','أتلتيكو ساغونتينو'),('Badalona','بادالونا'),
('Bergantiños','بيرغانتيينيوس'),('Binéfar','بينيفار'),('Cacereño','كاسيرينيو'),('Caudal','كاودال'),
('Comillas','كومياس'),('Compostela','كومبوستيلا'),('Conil','كونيل'),('Derio','ديريو'),
('L''Hospitalet','لوسبيتاليت'),('Leioa','ليويا'),('Melilla','مليلية'),('Mensajero','مينساخيرو'),('Motril','موتريل'),
('Navalcarnero','نافالكارنيرو'),('Orihuela','أوريويلا'),('Porreres','بوريريس'),('Real Murcia','ريال مورسيا'),
('Recreativo de Huelva','ريكرياتيفو ويلبا'),('Salamanca UDS','سالامانكا'),('San Fernando','سان فرناندو'),
('Santa Marta','سانتا مارتا'),('Sestao River','سيستاو ريفر'),('Talavera de la Reina','تالافيرا دي لا راينا'),
('Terrassa','تيراسا'),('Torrent','تورينت'),('UD San Pedro','سان بيدرو'),('Vimenor','فيمينور'),
-- Euro qualifiers / finals
('Albania','ألبانيا'),('Denmark','الدنمارك'),('Georgia','جورجيا'),('Hungary','المجر'),('Italy','إيطاليا'),
('Poland','بولندا'),('Romania','رومانيا'),('Serbia','صربيا'),('Slovakia','سلوفاكيا'),('Slovenia','سلوفينيا'),
('Ukraine','أوكرانيا')
) as v(name, ar)
where e.name = v.name and (e.name_ar is null or e.name_ar = '');
