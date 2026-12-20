update ext_competitions set name_ar = 'فيناليسيما' where id = '5819';
update ext_competitions set name_ar = 'تصفيات كأس العالم للسيدات - الكونكاكاف' where id = '5841';
select id, name, name_ar, region, kind from ext_competitions where id in ('5819','5841');
select name, name_ar from ext_teams where name in ('Brighton and Hove Albion','Nottingham Forest FC','AFC Bournemouth','Ipswich Town FC','Real Sociedad','Bologna FC 1909','Flamengo','Palmeiras');
