begin;
create function public.intl_capacity_status() returns jsonb language sql stable security invoker set search_path = '' as $$
 select jsonb_build_object('db_bytes',pg_catalog.pg_database_size(pg_catalog.current_database()),'intl_bytes',pg_catalog.pg_total_relation_size('public.intl_labs_cache'::regclass),'checked_at',statement_timestamp(),'counts',coalesce((select jsonb_object_agg(kind,n) from (select case when cache_key='tournaments' then 'tournaments' when cache_key like '%:deck:%' then 'deck' when cache_key like '%:round:%' then 'round' else split_part(cache_key,':',3) end kind,count(*) n from public.intl_labs_cache group by 1) t),'{}'::jsonb),'tables',coalesce((select jsonb_agg(jsonb_build_object('name',relname,'bytes',bytes) order by bytes desc) from (select relname,pg_catalog.pg_total_relation_size(relid) bytes from pg_catalog.pg_stat_user_tables where schemaname='public' order by bytes desc limit 8) t),'[]'::jsonb));
$$;
revoke all on function public.intl_capacity_status() from public,anon,authenticated;
grant execute on function public.intl_capacity_status() to service_role;
create function public.intl_archive_missing(event_id integer, division_code text) returns jsonb language sql stable security invoker set search_path = '' as $$
 with eligible as (select distinct x->>'tp_id' player from public.intl_labs_cache c cross join lateral jsonb_array_elements(c.payload) x where c.cache_key=event_id::text||':'||division_code||':standings' and division_code in ('JR','SR') and x->>'decklist'='1' and x->>'tp_id' ~ '^[0-9]{1,8}$'), pending as (select player from eligible e where not exists(select 1 from public.intl_labs_cache c where c.cache_key=event_id::text||':'||division_code||':deck:'||e.player))
 select jsonb_build_object('total',(select count(*) from eligible),'missing',coalesce((select jsonb_agg(player::integer order by player::integer) from pending),'[]'::jsonb));
$$;
revoke all on function public.intl_archive_missing(integer,text) from public,anon,authenticated;
grant execute on function public.intl_archive_missing(integer,text) to service_role;
commit;
