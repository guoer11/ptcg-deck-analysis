-- v5.13.0 continuation: keep results and player history, expire only full JP decks.
alter table public.jp_events add column results_only boolean not null default false;
alter table public.jp_player_history_v590 add column archived_deck_label text;
create or replace function jp_retention.guard_event() returns trigger language plpgsql security invoker set search_path='' as $$
declare c date := jp_retention.cutoff();
begin
 if c is not null and new.event_date<c and not new.results_only then
  raise exception '日本賽事已超過最近兩彈牌組保留期限（%）',c using errcode='23514';
 end if;
 return new;
end $$;
-- Clearing a deck reference during archival is not a change of the player's result.
create or replace function analysis_private.jp_player_invalidate_v590()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' then
  if (old.event_id,old.rank,old.points,old.deck_code) is not distinct from (new.event_id,new.rank,new.points,new.deck_code) then return new; end if;
  if (old.event_id,old.rank,old.points) is not distinct from (new.event_id,new.rank,new.points)
     and old.deck_code is not null and new.deck_code is null
     and exists(select 1 from public.jp_events e where e.event_id=new.event_id and e.results_only) then return new; end if;
  delete from public.jp_player_history_v590 where event_id=old.event_id or event_id=new.event_id;
  return new;
 elsif tg_op='DELETE' then
  delete from public.jp_player_history_v590 where event_id=old.event_id; return old;
 else
  delete from public.jp_player_history_v590 where event_id=new.event_id; return new;
 end if;
end $$;
create or replace function jp_retention.cleanup(p_dry_run boolean default true) returns jsonb language plpgsql security invoker set search_path='' as $$
declare c date; old_ids bigint[]; old_codes text[]; e bigint; r bigint; d bigint; o bigint;
begin
 perform pg_catalog.set_config('lock_timeout','5s',true);
 lock table public.research_environment in share mode;
 lock table public.jp_events,public.jp_results,public.jp_decks,public.research_deck_override,public.jp_player_history_v590 in share row exclusive mode;
 c := jp_retention.cutoff();
 if c is null then return pg_catalog.jsonb_build_object('skipped','fewer than two effective JP environments'); end if;
 select coalesce(array_agg(event_id),'{}'::bigint[]) into old_ids from public.jp_events where event_date<c and not results_only;
 select coalesce(array_agg(x.deck_code),'{}'::text[]) into old_codes from public.jp_decks x
 where exists(select 1 from public.jp_results r where r.deck_code=x.deck_code and r.event_id=any(old_ids))
 and not exists(select 1 from public.jp_results r where r.deck_code=x.deck_code and not (r.event_id=any(old_ids)));
 select count(*) into e from public.jp_events where event_id=any(old_ids);
 select count(*) into r from public.jp_results where event_id=any(old_ids);
 select count(*) into d from public.jp_decks where deck_code=any(old_codes);
 select count(*) into o from public.research_deck_override where deck_code=any(old_codes);
 if not p_dry_run and e>0 then
  update public.jp_player_history_v590 h set archived_deck_label=coalesce(h.archived_deck_label,cl.leaf_label,cl.group_label)
  from public.research_deck_classified cl where h.event_id=any(old_ids) and h.deck_code=cl.deck_code and h.archived_deck_label is null;
  update public.jp_events set results_only=true,sync_state='complete',sync_error=null where event_id=any(old_ids);
  update public.jp_results set deck_code=null where event_id=any(old_ids) and deck_code is not null;
  update public.jp_player_history_v590 set deck_code=null where event_id=any(old_ids) and deck_code is not null;
  delete from public.research_deck_override where deck_code=any(old_codes);
  delete from public.jp_decks where deck_code=any(old_codes);
 end if;
 return pg_catalog.jsonb_build_object('dry_run',p_dry_run,'cutoff',c,'events',e,'results',r,'decks',d,'deck_overrides',o,'events_deleted',0,'results_deleted',0);
end $$;
create or replace function public.jp_player_profile_v590(p_key text,p_offset integer)
returns jsonb language sql stable security invoker set search_path='' as $$
 with history as materialized (
 select h.nickname,h.rank,h.points,h.deck_code,h.archived_deck_label,e.results_only,e.event_id,e.title,e.event_date,e.division,e.event_type,
 coalesce(d.total_cards=60,false) and not e.results_only as deck_ready
 from public.jp_player_history_v590 h join public.jp_events e using(event_id)
 left join public.jp_decks d on d.deck_code=h.deck_code where h.player_key=p_key
 ), page as (select * from history order by event_date desc,event_id desc limit 100 offset greatest(0,p_offset))
 select jsonb_build_object('total',(select count(*) from history),'rows',coalesce((select jsonb_agg(to_jsonb(p) order by p.event_date desc,p.event_id desc) from page p),'[]'::jsonb));
$$;

CREATE OR REPLACE FUNCTION public.jp_player_wcs_search_v5130(p_owner uuid, p_query text, p_division text, p_type integer, p_favorite boolean, p_offset integer, p_league text, p_sort text, p_wcs text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 with qualified as materialized (select player_key,jsonb_agg(jsonb_build_object('event_id',event_id,'label',label,'league',league,'event_date',event_date,'rank',rank,'threshold',threshold) order by event_date desc,event_id) as cl from public.jp_wcs_hits_v5130() group by player_key), matched as materialized (
 select h.player_key,count(*) as entries,max(e.event_date) as latest
 from public.jp_player_history_v590 h join public.jp_events e using(event_id)
 where (p_division='' or e.division=p_division) and (p_type=0 or e.event_type=p_type)
 and (not p_favorite or exists(select 1 from public.jp_player_favorites f where f.owner_id=p_owner and f.player_key=h.player_key))
 and (p_query='' or (p_query ~ '^[0-9]{10}$' and h.player_key=encode(sha256(convert_to('jp:'||p_query,'UTF8')),'hex')) or exists(select 1 from public.jp_player_history_v590 n where n.player_key=h.player_key and strpos(lower(n.nickname),lower(p_query))>0))
 group by h.player_key
 ), ranked as (
 select m.*,r.official_rank,r.observed_at as rank_observed_at,coalesce(r.player_id,other.player_id) as player_id,coalesce(q.cl,'[]'::jsonb) as wcs_cl,coalesce(r.official_rank<=40,false) as wcs_csp
 from matched m left join public.jp_player_rank_v5110 r on r.season=2027 and r.league=p_league and r.player_key=m.player_key
 left join lateral (select a.player_id from public.jp_player_rank_v5110 a where a.season=2027 and a.player_key=m.player_key limit 1) other on true left join qualified q on q.player_key=m.player_key
 ), filtered as (select * from ranked where p_wcs='' or (p_wcs='csp' and wcs_csp) or (p_wcs='cl' and jsonb_array_length(wcs_cl)>0) or (p_wcs='any' and (wcs_csp or jsonb_array_length(wcs_cl)>0))), ordered as (
 select *,row_number() over(order by case when p_sort='rank' then official_rank end asc nulls last,case when p_sort='date' then latest end desc nulls last,entries desc,latest desc,player_key) as seq from filtered
 ), page as (select * from ordered order by seq limit 50 offset greatest(0,p_offset)),
 display as (
 select p.*,n.nickname,n.deck_code,n.archived_deck_label,n.results_only,coalesce(d.total_cards=60,false) and not n.results_only as deck_ready,
 exists(select 1 from public.jp_player_favorites f where f.owner_id=p_owner and f.player_key=p.player_key) favorite
 from page p cross join lateral (
 select h.nickname,h.deck_code,h.archived_deck_label,e.results_only from public.jp_player_history_v590 h join public.jp_events e using(event_id)
 where h.player_key=p.player_key and (p_division='' or e.division=p_division) and (p_type=0 or e.event_type=p_type)
 order by e.event_date desc,h.event_id desc limit 1) n left join public.jp_decks d on d.deck_code=n.deck_code
 )
 select jsonb_build_object('total',(select count(*) from filtered),'rows',coalesce((select jsonb_agg(to_jsonb(d)-'seq' order by d.seq) from display d),'[]'::jsonb),'snapshot',(select to_jsonb(s) from public.jp_player_rank_snapshot_v5110 s where s.season=2027 and s.league=p_league));
$function$
;

-- Atomic, whitelist-only import. No deck codes or card contents are saved.
create function public.jp_wcs_save_results_v5130(p_event jsonb,p_rows jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare w record; eid bigint; n integer; ranks integer[]; result jsonb;
begin
 eid:=(p_event->>'event_id')::bigint;
 select * into w from public.jp_wcs_events_v5130() where event_id=eid;
 if not found or (p_event->>'event_date')::date is distinct from w.event_date
 or (p_event->>'event_type')::int is distinct from 1 or p_event->>'division' is distinct from w.division then
  raise exception 'WCS event metadata mismatch';
 end if;
 if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'invalid snapshot'; end if;
 n:=jsonb_array_length(p_rows);
 if n not between 1 and 64 or exists(select 1 from jsonb_array_elements(p_rows) x where x->>'deck_id' is not null) then raise exception 'invalid rank-only snapshot'; end if;
 select array_agg((x->>'rank')::int order by (x->>'rank')::int) into ranks from jsonb_array_elements(p_rows) x where (x->>'rank')::int<=w.threshold;
 if ranks is distinct from (case w.threshold when 8 then array[1,2,3,3,5,5,5,5] else array[1,2,3,3] end) then raise exception 'final placement pattern mismatch'; end if;
 perform pg_catalog.pg_advisory_xact_lock(eid);
 if exists(select 1 from public.jp_events where event_id=eid) or exists(select 1 from public.jp_results where event_id=eid) then
  raise exception 'event already archived; use existing review workflow';
 end if;
 insert into public.jp_events(event_id,event_date,event_type,title,division,prefecture,capacity,shop_name,source_kind,results_only,sync_state,last_sync_at)
 values(eid,w.event_date,1,p_event->>'title',w.division,p_event->>'prefecture',(p_event->>'capacity')::int,p_event->>'shop_name','live',true,'complete',now());
 insert into public.jp_results(event_id,result_no,rank,points,deck_code)
 select eid,ordinality::int,(x->>'rank')::int,(x->>'point')::int,null from jsonb_array_elements(p_rows) with ordinality as t(x,ordinality);
 result:=public.jp_player_save_v590(eid,p_rows);
 if (result->>'saved')::int is distinct from n or not exists(select 1 from public.jp_wcs_event_status_v5130() where event_id=eid and state='ready') then raise exception 'WCS result verification failed'; end if;
 return result||jsonb_build_object('event_id',eid,'results_only',true);
end $$;
revoke all on function public.jp_wcs_save_results_v5130(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.jp_wcs_save_results_v5130(jsonb,jsonb) to service_role;
