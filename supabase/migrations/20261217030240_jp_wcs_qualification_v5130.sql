
create function public.jp_wcs_events_v5130()
returns table(event_id bigint,label text,event_date date,league text,division text,threshold integer)
language sql stable security invoker set search_path='' as $$
 values
 (1142033::bigint,'CL 橫濱 大師組本戰','2026-09-22'::date,'master','マスター',8),
 (1113199::bigint,'CL 橫濱 少年組第 2 天','2026-09-22'::date,'senior','シニア',4),
 (1113202::bigint,'CL 橫濱 孩童組第 2 天','2026-09-22'::date,'junior','ジュニア',4),
 (1197441::bigint,'CL 千葉 大師組本戰','2026-11-23'::date,'master','マスター',8),
 (1167990::bigint,'CL 千葉 少年組第 1 天','2026-11-22'::date,'senior','シニア',4),
 (1167991::bigint,'CL 千葉 少年組第 2 天','2026-11-23'::date,'senior','シニア',4),
 (1167994::bigint,'CL 千葉 孩童組第 1 天','2026-11-22'::date,'junior','ジュニア',4),
 (1167995::bigint,'CL 千葉 孩童組第 2 天','2026-11-23'::date,'junior','ジュニア',4)
$$;
create function public.jp_wcs_event_status_v5130()
returns table(event_id bigint,label text,event_date date,league text,threshold integer,state text,archived bigint,indexed bigint,qualifying bigint)
language sql stable security invoker set search_path='' as $$
 with counts as (
 select w.*,e.event_id as found,e.event_type,e.event_date as actual_date,e.division as actual_division,e.source_kind,
 (select count(*) from public.jp_results r where r.event_id=w.event_id) as archived,
 (select count(*) from public.jp_player_history_v590 h where h.event_id=w.event_id) as indexed,
 (select array_agg(r.rank order by r.rank) from public.jp_results r where r.event_id=w.event_id and r.rank<=w.threshold) as result_ranks,
 (select array_agg(h.rank order by h.rank) from public.jp_player_history_v590 h where h.event_id=w.event_id and h.rank<=w.threshold) as indexed_ranks,
 exists(select 1 from public.jp_player_review_v590 v where v.event_id=w.event_id) as review
 from public.jp_wcs_events_v5130() w left join public.jp_events e using(event_id)
 ), evaluated as (
 select c.*,case when found is null or archived=0 then 'missing'
 when event_type is distinct from 1 or actual_date is distinct from event_date or actual_division is distinct from division or source_kind is distinct from 'live' or review then 'review'
 when archived<>indexed or indexed=0 then 'history_missing'
 when result_ranks is distinct from (case threshold when 8 then array[1,2,3,3,5,5,5,5] else array[1,2,3,3] end) or indexed_ranks is distinct from result_ranks then 'review'
 else 'ready' end as state from counts c
 )
 select event_id,label,event_date,league,threshold,state,archived,indexed,case when state='ready' then threshold::bigint else 0::bigint end from evaluated order by event_date,event_id
$$;
create function public.jp_wcs_hits_v5130()
returns table(player_key text,event_id bigint,label text,event_date date,league text,rank integer,threshold integer)
language sql stable security invoker set search_path='' as $$
 select h.player_key,w.event_id,w.label,w.event_date,w.league,h.rank,w.threshold
 from public.jp_wcs_event_status_v5130() w join public.jp_player_history_v590 h using(event_id)
 where w.state='ready' and h.rank<=w.threshold
$$;
create function public.jp_wcs_status_v5130() returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('events',coalesce((select jsonb_agg(to_jsonb(s) order by s.event_date,s.event_id) from public.jp_wcs_event_status_v5130() s),'[]'::jsonb),
 'slots',(select coalesce(sum(qualifying),0) from public.jp_wcs_event_status_v5130()),
 'unique_players',(select count(distinct player_key) from public.jp_wcs_hits_v5130()))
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
 select p.*,n.nickname,n.deck_code,coalesce(d.total_cards=60,false) deck_ready,
 exists(select 1 from public.jp_player_favorites f where f.owner_id=p_owner and f.player_key=p.player_key) favorite
 from page p cross join lateral (
 select h.nickname,h.deck_code from public.jp_player_history_v590 h join public.jp_events e using(event_id)
 where h.player_key=p.player_key and (p_division='' or e.division=p_division) and (p_type=0 or e.event_type=p_type)
 order by e.event_date desc,h.event_id desc limit 1) n left join public.jp_decks d on d.deck_code=n.deck_code
 )
 select jsonb_build_object('total',(select count(*) from filtered),'rows',coalesce((select jsonb_agg(to_jsonb(d)-'seq' order by d.seq) from display d),'[]'::jsonb),'snapshot',(select to_jsonb(s) from public.jp_player_rank_snapshot_v5110 s where s.season=2027 and s.league=p_league));
$function$
;
create function public.jp_player_wcs_profile_v5130(p_key text) returns jsonb language sql stable security invoker set search_path='' as $$
 select public.jp_player_rank_profile_v5110(p_key)||jsonb_build_object('wcs_cl',coalesce((select jsonb_agg(to_jsonb(h)-'player_key' order by h.event_date desc,h.event_id) from public.jp_wcs_hits_v5130() h where h.player_key=p_key),'[]'::jsonb))
$$;
revoke all on function public.jp_wcs_events_v5130(), public.jp_wcs_event_status_v5130(), public.jp_wcs_hits_v5130(),public.jp_wcs_status_v5130(),public.jp_player_wcs_search_v5130(uuid,text,text,integer,boolean,integer,text,text,text),public.jp_player_wcs_profile_v5130(text) from public,anon,authenticated;
grant execute on function public.jp_wcs_events_v5130(), public.jp_wcs_event_status_v5130(), public.jp_wcs_hits_v5130(),public.jp_wcs_status_v5130(),public.jp_player_wcs_search_v5130(uuid,text,text,integer,boolean,integer,text,text,text),public.jp_player_wcs_profile_v5130(text) to service_role;

