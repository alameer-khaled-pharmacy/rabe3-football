select id, name, name_ar, kind from ext_competitions
where id in ('4347','4358','4506','4570','5703','5190','5189','5192','5198')
   or name ilike '%King%' or name_ar like '%خادم الحرمين%' or name_ar like '%الملك%'
order by id;
