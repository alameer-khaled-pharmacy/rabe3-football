select c.id, c.name_ar, c.kind, c.source_has_fixtures, c.last_sync_result, c.last_sync_at,
       (select count(*) from ext_matches m where m.competition_id=c.id) as matches,
       (select message from provider_sync p where p.id='thesportsdb:comp:'||c.id) as cursor,
       (select last_run_at from provider_sync p where p.id='thesportsdb:comp:'||c.id) as last_run
from ext_competitions c
where c.id in ('4347','4358','4506','4570','5703','5198','5192','5189','5190')
order by c.id;
