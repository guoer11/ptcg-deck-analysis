create extension if not exists pg_cron;
create schema if not exists jp_retention;
revoke all on schema jp_retention from public, anon, authenticated;
grant usage on schema jp_retention to service_role;
create or replace function jp_retention.cutoff() returns date language sql stable security invoker set search_path='' as $$
 select distinct effective_from from public.research_environment where market_code='JP' and effective_from <= (pg_catalog.now() at time zone 'Asia/Tokyo')::date order by effective_from desc offset 1 limit 1
$$;
revoke all on function jp_retention.cutoff() from public, anon, authenticated;
grant execute on function jp_retention.cutoff() to service_role;
create or replace function jp_retention.guard_event() returns trigger language plpgsql security invoker set search_path='' as $$
declare c date := jp_retention.cutoff();
begin
 if c is not null and new.event_date < c then raise exception '日本賽事已超過最近兩彈保留期限（%）',c using errcode='23514'; end if;
 return new;
end $$;
revoke all on function jp_retention.guard_event() from public, anon, authenticated;
grant execute on function jp_retention.guard_event() to service_role;
drop trigger if exists jp_retention_guard_event on public.jp_events;
create trigger jp_retention_guard_event before insert or update of event_date on public.jp_events for each row execute function jp_retention.guard_event();
create or replace function jp_retention.cleanup(p_dry_run boolean default true) returns jsonb language plpgsql security invoker set search_path='' as $$
declare c date; old_ids bigint[]; old_codes text[]; e bigint; r bigint; d bigint; o bigint;
begin
 perform pg_catalog.set_config('lock_timeout','5s',true);
 lock table public.research_environment in share mode;
 lock table public.jp_events,public.jp_results,public.jp_decks,public.research_deck_override in share row exclusive mode;
 c := jp_retention.cutoff();
 if c is null then return pg_catalog.jsonb_build_object('skipped','fewer than two effective JP environments'); end if;
 select coalesce(array_agg(event_id),'{}'::bigint[]) into old_ids from public.jp_events where event_date<c;
 select coalesce(array_agg(x.deck_code),'{}'::text[]) into old_codes from public.jp_decks x
 where exists(select 1 from public.jp_results r where r.deck_code=x.deck_code and r.event_id=any(old_ids))
 and not exists(select 1 from public.jp_results r where r.deck_code=x.deck_code and not (r.event_id=any(old_ids)));
 select count(*) into e from public.jp_events where event_id=any(old_ids);
 select count(*) into r from public.jp_results where event_id=any(old_ids);
 select count(*) into d from public.jp_decks where deck_code=any(old_codes);
 select count(*) into o from public.research_deck_override where deck_code=any(old_codes);
 if not p_dry_run then
  delete from public.jp_results where event_id=any(old_ids);
  delete from public.research_deck_override where deck_code=any(old_codes);
  delete from public.jp_decks where deck_code=any(old_codes);
  delete from public.jp_events where event_id=any(old_ids);
 end if;
 return pg_catalog.jsonb_build_object('dry_run',p_dry_run,'cutoff',c,'events',e,'results',r,'decks',d,'deck_overrides',o);
end $$;
revoke all on function jp_retention.cleanup(boolean) from public, anon, authenticated, service_role;
select cron.schedule('jp-two-environment-retention','10 18 * * *',$job$select jp_retention.cleanup(false);$job$);
