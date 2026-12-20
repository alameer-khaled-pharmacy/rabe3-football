update provider_sync set message = '4' where id = 'football-data:fixtures-cursor';
insert into provider_sync (id, provider, resource, message, status) values ('football-data:fixtures-cursor','football-data','fixtures-cursor','4','ok')
on conflict (id) do update set message = '4';
select message from provider_sync where id = 'football-data:fixtures-cursor';
