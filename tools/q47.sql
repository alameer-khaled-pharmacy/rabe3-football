update ext_competitions c set last_sync_result = 'ok_data', source_has_fixtures = true
where c.last_sync_result is distinct from 'ok_data'
  and exists (select 1 from ext_matches m where m.competition_id = c.id);
select count(*) as still_empty from ext_competitions where visible and not exists (select 1 from ext_matches m where m.competition_id = ext_competitions.id);
