-- Select the current cache before planning the expensive live classification branch.
CREATE OR REPLACE FUNCTION public.research_tier_scope_v550(p_environment text, p_division text, p_days integer, p_group text, p_offset integer, p_start date, p_end date, p_leaf text, p_rank text, p_top integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY INVOKER
 SET search_path TO ''
AS $function$
BEGIN
 IF EXISTS (select 1 from analysis_private.research_cache_state_v513 where singleton and deck_gen=deck_ready and deck_at is not null) THEN
  RETURN (with bounds as (
 select (now() at time zone 'Asia/Tokyo')::date today
), ranked as materialized (
 select r.event_id,r.result_no,r.rank,r.points,r.deck_code,e.event_date,e.title,e.shop_name,e.division,e.prefecture,e.event_type
 from public.jp_results r join public.research_event_environment e using(event_id) cross join bounds b
 where e.event_type=2 and e.event_date<=b.today
 and ((p_start is null and p_end is null and p_days in (0,7,14,30) and (p_days=0 or e.event_date>=b.today-(p_days-1)))
 or (p_start is not null and p_end is not null and p_days=0 and p_start<=p_end and p_end<=b.today and e.event_date between p_start and p_end))
 and (p_environment='' or (p_environment='unassigned' and e.environment_id is null) or e.environment_id::text=p_environment)
 and (p_division='' or e.division=p_division) and p_top in (4,8,16) and r.rank between 1 and p_top
), classified as materialized (
 select c.deck_code,coalesce(f.key,c.group_key) group_key,coalesce(f.label,c.group_label) group_label,c.leaf_key,c.leaf_label,c.method,c.candidates,c.image,c.group_key original_group_key,c.group_label original_group_label
 from analysis_private.research_classified_cache_v513 c
 left join public.research_tier_family_member m on m.group_key=c.group_key
 left join public.research_tier_family f on f.key=m.family_key
 where exists(select 1 from ranked r where r.deck_code=c.deck_code)
), included as materialized (
 select r.*,c.group_key,c.group_label,c.leaf_key,c.leaf_label,c.method,c.candidates,c.image,c.original_group_key,c.original_group_label
 from ranked r join classified c using(deck_code)
), grouped as (
 select i.group_key,min(i.group_label) label,coalesce(max(f.image_url),max(t.image_url),min(i.image)) image,coalesce(max(f.secondary_image_url),max(t.secondary_image_url)) secondary_image,
 count(*) n,count(distinct i.event_id) events,count(*) filter(where i.rank=1) first_places,
 count(*) filter(where i.rank=2) second_places,count(*) filter(where i.rank<=4) top4,count(*) filter(where i.rank<=8) top8,
 coalesce(sum(i.points) filter(where i.points>0),0) csp
 from included i left join public.research_deck_type t on t.key=i.group_key and not t.retired left join public.research_tier_family f on f.key=i.group_key group by i.group_key
), detail as (
 select * from included where group_key=p_group and (p_leaf='' or leaf_key=p_leaf) and (p_rank='' or (p_rank='1' and rank=1) or (p_rank='2' and rank=2) or (p_rank='3-4' and rank between 3 and 4) or (p_rank='5-8' and rank between 5 and 8) or (p_rank='9-16' and rank between 9 and 16)) order by event_date desc,rank,event_id,result_no limit 36 offset greatest(p_offset,0)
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
 'subgroups',coalesce((select jsonb_agg(to_jsonb(x) order by n desc,leaf_key) from (select leaf_key,min(leaf_label) label,count(*) n from included where group_key=p_group group by leaf_key) x),'[]'::jsonb),
 'count',(select count(*) from included where group_key=p_group and (p_leaf='' or leaf_key=p_leaf) and (p_rank='' or (p_rank='1' and rank=1) or (p_rank='2' and rank=2) or (p_rank='3-4' and rank between 3 and 4) or (p_rank='5-8' and rank between 5 and 8) or (p_rank='9-16' and rank between 9 and 16))),
 'detail_csp',(select coalesce(sum(points) filter(where points>0),0) from included where group_key=p_group and (p_leaf='' or leaf_key=p_leaf) and (p_rank='' or (p_rank='1' and rank=1) or (p_rank='2' and rank=2) or (p_rank='3-4' and rank between 3 and 4) or (p_rank='5-8' and rank between 5 and 8) or (p_rank='9-16' and rank between 9 and 16))),
 'rows',coalesce((select jsonb_agg(to_jsonb(d) order by event_date desc,rank,event_id,result_no) from detail d),'[]'::jsonb)
));
 END IF;
 RETURN (with bounds as (
 select (now() at time zone 'Asia/Tokyo')::date today
), ranked as materialized (
 select r.event_id,r.result_no,r.rank,r.points,r.deck_code,e.event_date,e.title,e.shop_name,e.division,e.prefecture,e.event_type
 from public.jp_results r join public.research_event_environment e using(event_id) cross join bounds b
 where e.event_type=2 and e.event_date<=b.today
 and ((p_start is null and p_end is null and p_days in (0,7,14,30) and (p_days=0 or e.event_date>=b.today-(p_days-1)))
 or (p_start is not null and p_end is not null and p_days=0 and p_start<=p_end and p_end<=b.today and e.event_date between p_start and p_end))
 and (p_environment='' or (p_environment='unassigned' and e.environment_id is null) or e.environment_id::text=p_environment)
 and (p_division='' or e.division=p_division) and p_top in (4,8,16) and r.rank between 1 and p_top
), classified as materialized (
 select c.* from public.research_tier_classified_v290 c where exists(select 1 from ranked r where r.deck_code=c.deck_code)
), included as materialized (
 select r.*,c.group_key,c.group_label,c.leaf_key,c.leaf_label,c.method,c.candidates,c.image,c.original_group_key,c.original_group_label
 from ranked r join classified c using(deck_code)
), grouped as (
 select i.group_key,min(i.group_label) label,coalesce(max(f.image_url),max(t.image_url),min(i.image)) image,coalesce(max(f.secondary_image_url),max(t.secondary_image_url)) secondary_image,
 count(*) n,count(distinct i.event_id) events,count(*) filter(where i.rank=1) first_places,
 count(*) filter(where i.rank=2) second_places,count(*) filter(where i.rank<=4) top4,count(*) filter(where i.rank<=8) top8,
 coalesce(sum(i.points) filter(where i.points>0),0) csp
 from included i left join public.research_deck_type t on t.key=i.group_key and not t.retired left join public.research_tier_family f on f.key=i.group_key group by i.group_key
), detail as (
 select * from included where group_key=p_group and (p_leaf='' or leaf_key=p_leaf) and (p_rank='' or (p_rank='1' and rank=1) or (p_rank='2' and rank=2) or (p_rank='3-4' and rank between 3 and 4) or (p_rank='5-8' and rank between 5 and 8) or (p_rank='9-16' and rank between 9 and 16)) order by event_date desc,rank,event_id,result_no limit 36 offset greatest(p_offset,0)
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
 'subgroups',coalesce((select jsonb_agg(to_jsonb(x) order by n desc,leaf_key) from (select leaf_key,min(leaf_label) label,count(*) n from included where group_key=p_group group by leaf_key) x),'[]'::jsonb),
 'count',(select count(*) from included where group_key=p_group and (p_leaf='' or leaf_key=p_leaf) and (p_rank='' or (p_rank='1' and rank=1) or (p_rank='2' and rank=2) or (p_rank='3-4' and rank between 3 and 4) or (p_rank='5-8' and rank between 5 and 8) or (p_rank='9-16' and rank between 9 and 16))),
 'detail_csp',(select coalesce(sum(points) filter(where points>0),0) from included where group_key=p_group and (p_leaf='' or leaf_key=p_leaf) and (p_rank='' or (p_rank='1' and rank=1) or (p_rank='2' and rank=2) or (p_rank='3-4' and rank between 3 and 4) or (p_rank='5-8' and rank between 5 and 8) or (p_rank='9-16' and rank between 9 and 16))),
 'rows',coalesce((select jsonb_agg(to_jsonb(d) order by event_date desc,rank,event_id,result_no) from detail d),'[]'::jsonb)
));
END;
$function$;
REVOKE ALL ON FUNCTION public.research_tier_scope_v550(text,text,integer,text,integer,date,date,text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.research_tier_scope_v550(text,text,integer,text,integer,date,date,text,text,integer) TO service_role;
