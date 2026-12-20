select status, count(*) from history_queue group by 1;
select season_start, count(*) from ext_matches group by 1 order by 1 desc limit 8;
select count(*) filter (where status='pending' and attempts >= 3) as stuck from history_queue;
select max(updated_at) as last_change from history_queue;
