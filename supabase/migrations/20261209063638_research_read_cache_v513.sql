
create table analysis_private.research_catalog_cache_v513 (like public.research_catalog_rows);
create table analysis_private.research_classified_cache_v513 (like public.research_deck_classified);
create table analysis_private.research_cache_state_v513 (singleton boolean primary key default true check(singleton),catalog_gen bigint not null default 1,deck_gen bigint not null default 1,catalog_ready bigint not null default 0,deck_ready bigint not null default 0,catalog_at timestamptz,deck_at timestamptz);
insert into analysis_private.research_cache_state_v513(singleton) values(true);
alter table analysis_private.research_catalog_cache_v513 enable row level security;
alter table analysis_private.research_classified_cache_v513 enable row level security;
alter table analysis_private.research_cache_state_v513 enable row level security;
revoke all on analysis_private.research_catalog_cache_v513,analysis_private.research_classified_cache_v513,analysis_private.research_cache_state_v513 from public,anon,authenticated,service_role;
grant select on analysis_private.research_catalog_cache_v513,analysis_private.research_classified_cache_v513,analysis_private.research_cache_state_v513 to service_role;
grant update(catalog_gen,deck_gen) on analysis_private.research_cache_state_v513 to service_role;
create policy research_cache_state_service_v513 on analysis_private.research_cache_state_v513 for select to service_role using(singleton);
create policy research_cache_dirty_service_v513 on analysis_private.research_cache_state_v513 for update to service_role using(singleton) with check(singleton);
create index research_catalog_cache_market_v513 on analysis_private.research_catalog_cache_v513(market,set_code);
create index research_catalog_cache_family_v513 on analysis_private.research_catalog_cache_v513(family_id);
create index research_classified_cache_code_v513 on analysis_private.research_classified_cache_v513(deck_code);
create function analysis_private.research_cache_dirty_v513() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if TG_TABLE_NAME='jp_decks' then
  update analysis_private.research_cache_state_v513 set catalog_gen=catalog_gen+1,deck_gen=deck_gen+1 where singleton;
 elsif TG_TABLE_NAME in ('research_deck_override','research_deck_rule','research_deck_type') then
  update analysis_private.research_cache_state_v513 set deck_gen=deck_gen+1 where singleton;
 else
  update analysis_private.research_cache_state_v513 set catalog_gen=catalog_gen+1 where singleton;
 end if;
 return null;
end;
$$;
revoke all on function analysis_private.research_cache_dirty_v513() from public,anon,authenticated,service_role;
create trigger research_cache_dirty_catalog_product_v513 after insert or update or delete or truncate on public.catalog_product for each statement execute function analysis_private.research_cache_dirty_v513();
create trigger research_cache_dirty_jp_card_catalog_v513 after insert or update or delete or truncate on public.jp_card_catalog for each statement execute function analysis_private.research_cache_dirty_v513();
create trigger research_cache_dirty_tw_card_catalog_v513 after insert or update or delete or truncate on public.tw_card_catalog for each statement execute function analysis_private.research_cache_dirty_v513();
create trigger research_cache_dirty_jp_decks_v513 after insert or update or delete or truncate on public.jp_decks for each statement execute function analysis_private.research_cache_dirty_v513();
create trigger research_cache_dirty_research_species_v513 after insert or update or delete or truncate on public.research_species for each statement execute function analysis_private.research_cache_dirty_v513();
create trigger research_cache_dirty_research_deck_override_v513 after insert or update or delete or truncate on public.research_deck_override for each statement execute function analysis_private.research_cache_dirty_v513();
create trigger research_cache_dirty_research_deck_rule_v513 after insert or update or delete or truncate on public.research_deck_rule for each statement execute function analysis_private.research_cache_dirty_v513();
create trigger research_cache_dirty_research_deck_type_v513 after insert or update or delete or truncate on public.research_deck_type for each statement execute function analysis_private.research_cache_dirty_v513();
create function analysis_private.research_cache_refresh_v513() returns boolean language plpgsql security invoker set search_path='' as $$
declare s analysis_private.research_cache_state_v513;
begin
 if not pg_try_advisory_xact_lock(513,20261209) then return false; end if;
 select * into s from analysis_private.research_cache_state_v513 where singleton;
 if s.catalog_gen<>s.catalog_ready then
  delete from analysis_private.research_catalog_cache_v513 where true;
  insert into analysis_private.research_catalog_cache_v513 select * from public.research_catalog_rows;
 end if;
 if s.deck_gen<>s.deck_ready then
  delete from analysis_private.research_classified_cache_v513 where true;
  insert into analysis_private.research_classified_cache_v513 select * from public.research_deck_classified;
 end if;
 if s.catalog_gen<>s.catalog_ready or s.deck_gen<>s.deck_ready then
  update analysis_private.research_cache_state_v513 set catalog_ready=s.catalog_gen,deck_ready=s.deck_gen,catalog_at=case when s.catalog_gen<>s.catalog_ready then clock_timestamp() else catalog_at end,deck_at=case when s.deck_gen<>s.deck_ready then clock_timestamp() else deck_at end where singleton;
  return true;
 end if;
 return false;
end;
$$;
revoke all on function analysis_private.research_cache_refresh_v513() from public,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION analysis_private.research_deck_browser_v130_cached_v513(p_environment text, p_division text, p_type integer, p_group text, p_offset integer, p_subgroup text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
with entries as materialized(
 select r.event_id,r.result_no,r.rank,r.deck_code,e.event_date,e.title,e.shop_name,e.division,e.prefecture,e.event_type,e.environment_id,c.group_key,c.group_label,c.leaf_key,c.leaf_label,c.image,c.method,c.candidates
 from public.jp_results r join analysis_private.research_classified_cache_v513 c using(deck_code) join public.research_event_environment e on e.event_id=r.event_id
 where (p_environment='' or (p_environment='unassigned' and e.environment_id is null) or e.environment_id::text=p_environment)
 and (p_division='' or e.division=p_division) and (p_type=0 or e.event_type=p_type)
), groups as (
 select group_key,min(group_label) label,coalesce(min(image),'') image,count(*) n,count(distinct event_id) events,count(*) filter(where rank=1) first_places from entries group by group_key order by n desc,group_key
), subs as (
 select leaf_key key,min(leaf_label) label,count(*) n from entries where group_key=p_group group by leaf_key order by n desc,leaf_key
), filtered as (
 select * from entries where (group_key=p_group or (p_group='pending' and group_key in ('mixed','unknown'))) and (p_subgroup='' or leaf_key=p_subgroup)
), page as (select * from filtered order by event_date desc,rank,event_id desc,result_no limit 36 offset greatest(p_offset,0))
select jsonb_build_object('total',(select count(*) from entries),'groups',coalesce((select jsonb_agg(to_jsonb(groups)) from groups),'[]'::jsonb),'subgroups',coalesce((select jsonb_agg(to_jsonb(subs)) from subs),'[]'::jsonb),'count',(select count(*) from filtered),'rows',coalesce((select jsonb_agg(to_jsonb(page)) from page),'[]'::jsonb));
$function$
;
CREATE OR REPLACE FUNCTION analysis_private.research_search_cached_v513(p_market text, p_query text, p_series text, p_family integer, p_category text, p_offset integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
with matched as materialized (
select * from analysis_private.research_catalog_cache_v513 c
where (p_market='ALL' or c.market=p_market)
and (p_series='' or c.set_code=p_series)
and (p_family is null or c.family_id=p_family)
and (p_category='' or coalesce(c.category,'unknown')=p_category)
and (p_query='' or strpos(lower(concat_ws(' ',c.name,c.other_name,c.species_ja,c.species_zh,c.set_code,c.collector_number,c.card_id)),lower(p_query))>0
or strpos(lower(c.collector_number),regexp_replace(p_query,'(^|/)0+([0-9])','\1\2','g'))>0)
), page as (
select * from matched order by release_date desc nulls last,set_code desc,case when collector_number ~ '^[0-9]+/' then split_part(collector_number,'/',1)::integer else 999999 end,market,card_id limit 48 offset greatest(p_offset,0)
)
select jsonb_build_object('total',(select count(*) from matched),'rows',coalesce((select jsonb_agg(to_jsonb(page)) from page),'[]'::jsonb));
$function$
;
create function public.research_search_v513(p_market text,p_query text,p_series text,p_family integer,p_category text,p_offset integer) returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
 if exists(select 1 from analysis_private.research_cache_state_v513 where singleton and catalog_gen=catalog_ready) then
 return analysis_private.research_search_cached_v513(p_market,p_query,p_series,p_family,p_category,p_offset);
 end if;
 return public.research_search(p_market,p_query,p_series,p_family,p_category,p_offset);
end;
$$;
create function public.research_deck_browser_v513(p_environment text,p_division text,p_type integer,p_group text,p_offset integer,p_subgroup text) returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
 if exists(select 1 from analysis_private.research_cache_state_v513 where singleton and deck_gen=deck_ready) then
 return analysis_private.research_deck_browser_v130_cached_v513(p_environment,p_division,p_type,p_group,p_offset,p_subgroup);
 end if;
 return public.research_deck_browser_v130(p_environment,p_division,p_type,p_group,p_offset,p_subgroup);
end;
$$;
revoke all on function analysis_private.research_search_cached_v513(text,text,text,integer,text,integer),analysis_private.research_deck_browser_v130_cached_v513(text,text,integer,text,integer,text),public.research_search_v513(text,text,text,integer,text,integer),public.research_deck_browser_v513(text,text,integer,text,integer,text) from public,anon,authenticated;
grant execute on function analysis_private.research_search_cached_v513(text,text,text,integer,text,integer),analysis_private.research_deck_browser_v130_cached_v513(text,text,integer,text,integer,text),public.research_search_v513(text,text,text,integer,text,integer),public.research_deck_browser_v513(text,text,integer,text,integer,text) to service_role;
select cron.schedule('research-cache-v513','*/5 * * * *','select analysis_private.research_cache_refresh_v513();');

