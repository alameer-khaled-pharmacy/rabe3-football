select c.id, c.name_ar, c.kind, c.season_format, c.last_sync_result,
       (select count(*) from ext_matches m where m.competition_id=c.id) as matches
from ext_competitions c
where c.id in ('4347','4358','4506','4570','5703','5190','5189','5192','5198','5649','FL1','BSA','CL','EC','DED','WC')
order by c.id;
