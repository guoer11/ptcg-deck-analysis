-- City League Tier: use original official CSP stored in jp_results.points, never capacity.
create or replace function public.research_tier_v150(p_environment text,p_division text,p_days integer,p_group text,p_offset integer)
returns jsonb language sql stable security invoker set search_path='' as $$
with bounds as (
 select (now() at time zone 'Asia/Tokyo')::date today
), ranked as materialized (
 select r.event_id,r.result_no,r.rank,r.points,r.deck_code,e.event_date,e.title,e.shop_name,e.division,e.prefecture,e.event_type
 from public.jp_results r join public.research_event_environment e using(event_id) cross join bounds b
 where e.event_type=2 and e.event_date<=b.today and (p_days=0 or e.event_date>=b.today-(p_days-1))
 and (p_environment='' or (p_environment='unassigned' and e.environment_id is null) or e.environment_id::text=p_environment)
 and (p_division='' or e.division=p_division) and r.rank between 1 and 16
), classified as materialized (
 select c.* from public.research_deck_classified c where exists(select 1 from ranked r where r.deck_code=c.deck_code)
), included as materialized (
 select r.*,c.group_key,c.group_label,c.leaf_key,c.leaf_label,c.method,c.candidates,c.image
 from ranked r join classified c using(deck_code)
), grouped as (
 select i.group_key,min(i.group_label) label,coalesce(max(t.image_url),min(i.image)) image,max(t.secondary_image_url) secondary_image,
 count(*) n,count(distinct i.event_id) events,count(*) filter(where i.rank=1) first_places,
 count(*) filter(where i.rank=2) second_places,count(*) filter(where i.rank<=4) top4,count(*) filter(where i.rank<=8) top8,
 coalesce(sum(i.points) filter(where i.points>0),0) csp
 from included i left join public.research_deck_type t on t.key=i.group_key and not t.retired group by i.group_key
), detail as (
 select * from included where group_key=p_group order by event_date desc,rank,event_id,result_no limit 36 offset greatest(p_offset,0)
)
select jsonb_build_object(
 'events',(select count(distinct event_id) from ranked),
 'rankings',(select count(*) from ranked),
 'total',(select count(*) from included),
 'total_csp',(select coalesce(sum(points) filter(where points>0),0) from included),
 'unscored',(select count(*) from included where points is null or points<=0),
 'first_date',(select min(event_date) from ranked),'last_date',(select max(event_date) from ranked),
 'latest_city_date',(select max(e.event_date) from public.jp_events e where e.event_type=2),
 'groups',case when p_group='' then coalesce((select jsonb_agg(to_jsonb(g) order by csp desc,n desc,group_key) from grouped g),'[]'::jsonb) else '[]'::jsonb end,
 'count',(select count(*) from included where group_key=p_group),
 'rows',coalesce((select jsonb_agg(to_jsonb(d) order by event_date desc,rank,event_id,result_no) from detail d),'[]'::jsonb)
);
$$;
revoke all on function public.research_tier_v150(text,text,integer,text,integer) from public,anon,authenticated;
grant execute on function public.research_tier_v150(text,text,integer,text,integer) to service_role;
notify pgrst,'reload schema';
