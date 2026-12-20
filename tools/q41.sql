select id, resource, status, last_run_at, last_success_at, items, message from provider_sync where id like 'football-data%' order by id;
select c.id, c.name_ar, c.provider, c.visible, c.current_season_start,
       (select count(*) from ext_matches m where m.competition_id=c.id) as matches
from ext_competitions c where c.provider='football-data' order by c.id;
