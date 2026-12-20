select c.id, c.name_ar, c.kind, c.region, c.visible, c.last_sync_result,
       (select count(*) from ext_matches m where m.competition_id=c.id) as matches,
       (select min(utc_date)::date from ext_matches m where m.competition_id=c.id) as first_day,
       (select max(utc_date)::date from ext_matches m where m.competition_id=c.id) as last_day
from ext_competitions c where c.id in ('4484','4960');
