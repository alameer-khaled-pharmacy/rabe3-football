-- queue rows for calendar-year competitions still using a split-season string
select q.competition_id, q.season, count(*) as rows, bool_and(q.done) as all_done
from history_queue q join ext_competitions c on c.id = q.competition_id
where c.season_format = 'calendar' and q.season like '%-%'
group by 1,2 order by 1 limit 20;
-- how many (comp, season) pairs look partial
select season_start, count(*) as pairs,
       count(*) filter (where matches < 30) as partial_pairs
from (
  select competition_id, season_start, count(*) as matches
  from ext_matches where season_start < 2026 group by 1,2
) t group by 1 order by 1 desc;
