select season_start, count(*) as rows, count(distinct team_id) as teams, min(played) as min_played, max(played) as max_played
from ext_standings where competition_id = 'EGY1' group by 1 order by 1 desc;
select position, team_name, played, won, drawn, lost, goal_difference, points
from ext_standings where competition_id = 'EGY1' and season_start = 2026 order by position limit 6;
select count(*) as dup_rows from (
  select team_id from ext_standings where competition_id = 'EGY1' and season_start = 2026 group by 1 having count(*) > 1
) t;
select season_start, count(*) from ext_matches where competition_id = 'EGY1' group by 1 order by 1 desc;
