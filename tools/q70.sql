select season_start, count(*) as matches, count(distinct competition_id) as comps from ext_matches group by 1 order by 1 desc;
select done, count(*) as rows from history_queue group by 1;
select * from v_history_status limit 5;
