update ext_competitions set area_name = case lower(area_name)
  when 'england' then 'إنجلترا'
  when 'europe' then 'أوروبا'
  when 'netherlands' then 'هولندا'
  when 'brazil' then 'البرازيل'
  when 'spain' then 'إسبانيا'
  when 'italy' then 'إيطاليا'
  when 'germany' then 'ألمانيا'
  when 'portugal' then 'البرتغال'
  when 'france' then 'فرنسا'
  when 'world' then 'العالم'
  when 'scotland' then 'اسكتلندا'
  else area_name end
where lower(area_name) in ('england','europe','netherlands','brazil','spain','italy','germany','portugal','france','world','scotland');
select area_name, count(*) from ext_competitions where area_name ~ '^[A-Za-z]' group by 1;
