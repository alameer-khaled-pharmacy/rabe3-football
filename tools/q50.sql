with t as (
  select home_team_id as id, competition_id as comp from ext_matches where competition_id in ('4347','4358','4506','4570','5703','5192','5198','5190','5649','FL1','BSA','CL','EC','WC','DED')
  union all
  select away_team_id, competition_id from ext_matches where competition_id in ('4347','4358','4506','4570','5703','5192','5198','5190','5649','FL1','BSA','CL','EC','WC','DED')
)
select e.name, min(t.comp) as comp, count(*) as n
from t join ext_teams e on e.id = t.id
where e.name_ar is null
group by e.name order by comp, e.name;
