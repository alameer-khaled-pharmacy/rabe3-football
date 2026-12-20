select c.id, (select count(*) from ext_matches m where m.competition_id=c.id) as matches,
       (select message from provider_sync p where p.id='football-data:fixtures-cursor') as cursor
from ext_competitions c where c.provider='football-data' order by c.id;
