alter table ext_competitions add column if not exists season_format text not null default 'split';
select count(*) from ext_competitions where season_format = 'split';
