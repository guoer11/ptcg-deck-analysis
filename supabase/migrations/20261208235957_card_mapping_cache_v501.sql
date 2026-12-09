-- v5.0.1: service-only indexed snapshots of the existing mapping views.
create table public.card_name_mapping_cache_v501 (like public.card_name_mapping);
create table public.card_name_by_name_cache_v501 (like public.card_name_by_name);
alter table public.card_name_mapping_cache_v501 enable row level security;
alter table public.card_name_by_name_cache_v501 enable row level security;
revoke all on public.card_name_mapping_cache_v501,public.card_name_by_name_cache_v501 from public,anon,authenticated,service_role;
grant select on public.card_name_mapping_cache_v501,public.card_name_by_name_cache_v501 to service_role;
create index card_name_mapping_cache_v501_id_idx on public.card_name_mapping_cache_v501(jp_card_id);
create index card_name_by_name_cache_v501_name_idx on public.card_name_by_name_cache_v501(jp_name);
create table analysis_private.card_mapping_cache_state_v501 (
 singleton boolean primary key default true check(singleton),
 generation bigint not null default 1,
 refreshed_generation bigint not null default 0,
 refreshed_at timestamptz
);
alter table analysis_private.card_mapping_cache_state_v501 enable row level security;
revoke all on analysis_private.card_mapping_cache_state_v501 from public,anon,authenticated,service_role;
insert into analysis_private.card_mapping_cache_state_v501(singleton) values(true);
create function analysis_private.mark_card_mapping_cache_v501() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 update analysis_private.card_mapping_cache_state_v501 set generation=generation+1 where singleton;
 return null;
end;
$$;
revoke all on function analysis_private.mark_card_mapping_cache_v501() from public,anon,authenticated,service_role;
-- The existing source tables are server-write-only; grant only the state-column access needed by the trigger.
grant select(singleton,generation),update(generation) on analysis_private.card_mapping_cache_state_v501 to service_role;
create policy card_mapping_dirty_service_v501 on analysis_private.card_mapping_cache_state_v501 for select to service_role using (singleton);
create policy card_mapping_dirty_update_service_v501 on analysis_private.card_mapping_cache_state_v501 for update to service_role using (singleton) with check (singleton);
create trigger card_mapping_dirty_jp_v501 after insert or update or delete or truncate on public.jp_card_catalog for each statement execute function analysis_private.mark_card_mapping_cache_v501();
create trigger card_mapping_dirty_tw_v501 after insert or update or delete or truncate on public.tw_card_catalog for each statement execute function analysis_private.mark_card_mapping_cache_v501();
create trigger card_mapping_dirty_deck_v501 after insert or update or delete or truncate on public.jp_decks for each statement execute function analysis_private.mark_card_mapping_cache_v501();
create function analysis_private.refresh_card_mapping_cache_v501() returns boolean
language plpgsql security invoker set search_path='' as $$
declare g bigint; r bigint;
begin
 if not pg_try_advisory_xact_lock(501,20261209) then return false; end if;
 select generation,refreshed_generation into g,r from analysis_private.card_mapping_cache_state_v501 where singleton;
 if g=r then return false; end if;
 -- DELETE/INSERT is atomic under MVCC: readers see the previous complete cache until commit.
 delete from public.card_name_mapping_cache_v501 where true;
 insert into public.card_name_mapping_cache_v501 select * from public.card_name_mapping;
 delete from public.card_name_by_name_cache_v501 where true;
 insert into public.card_name_by_name_cache_v501 select * from public.card_name_by_name;
 update analysis_private.card_mapping_cache_state_v501 set refreshed_generation=g,refreshed_at=clock_timestamp() where singleton;
 return true;
end;
$$;
revoke all on function analysis_private.refresh_card_mapping_cache_v501() from public,anon,authenticated,service_role;
select analysis_private.refresh_card_mapping_cache_v501();
analyze public.card_name_mapping_cache_v501;
analyze public.card_name_by_name_cache_v501;
select cron.schedule('card-mapping-cache-v501','*/5 * * * *','select analysis_private.refresh_card_mapping_cache_v501();');

