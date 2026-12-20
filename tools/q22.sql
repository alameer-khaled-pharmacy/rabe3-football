select case
  when crest is null then 'none'
  when crest like '%thesportsdb%' then 'thesportsdb'
  when crest like '%football-data.org%' then 'football-data'
  else 'other' end as host, count(*) as n from ext_teams group by 1 order by 2 desc;
