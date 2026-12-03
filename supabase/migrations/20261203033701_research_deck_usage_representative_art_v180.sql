CREATE OR REPLACE FUNCTION public.research_deck_usage_v180(p_environment text, p_division text, p_days integer, p_start date, p_end date, p_event_type integer, p_deck text, p_print boolean)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
with bounds as (select (now() at time zone 'Asia/Tokyo')::date today),
ranked as materialized (
 select r.event_id,r.result_no,r.deck_code,e.event_date
 from public.jp_results r join public.research_event_environment e using(event_id) cross join bounds b
 where e.event_type in (1,2) and (p_event_type=0 or e.event_type=p_event_type) and e.event_date<=b.today
 and ((p_start is null and p_end is null and p_days in (0,7,14,30) and (p_days=0 or e.event_date>=b.today-(p_days-1)))
 or (p_start is not null and p_end is not null and p_days=0 and p_start<=p_end and p_end<=b.today and e.event_date between p_start and p_end))
 and (p_environment='' or (p_environment='unassigned' and e.environment_id is null) or e.environment_id::text=p_environment)
 and (p_division='' or e.division=p_division)
), classified as materialized (
 select c.deck_code,c.group_key,c.group_label,c.leaf_key,c.leaf_label from public.research_deck_classified c
 where exists(select 1 from ranked r where r.deck_code=c.deck_code)
), available as materialized (
 select r.*,c.group_key,c.group_label,c.leaf_key,c.leaf_label from ranked r join classified c using(deck_code)
), options as (
 select 'g:'||group_key key,min(group_label) label,count(*) n,0 depth from available group by group_key
 union all select 'l:'||leaf_key,min(group_label)||' ／ '||min(leaf_label),count(*),1 from available where leaf_key<>group_key group by leaf_key
), included as materialized (
 select a.event_id,a.result_no,a.deck_code,a.event_date,d.cards from available a join public.jp_decks d using(deck_code)
 where p_deck='' or p_deck='g:'||a.group_key or p_deck='l:'||a.leaf_key
), raw as materialized (
 select i.event_id,i.result_no,x->>'name_jp' name_jp,x->>'category' category,x->>'card_id' card_id,x->>'image_url' image_url,(x->>'count')::int copies
 from included i cross join lateral jsonb_array_elements(i.cards) x
), per_deck as (
 select event_id,result_no,name_jp,category,case when p_print then card_id else null end card_id,sum(copies) copies
 from raw group by 1,2,3,4,5
), grouped as materialized (
 select name_jp,category,card_id,count(*) used,sum(copies) copies from per_deck group by 1,2,3
), names as materialized (select * from public.card_name_by_name),
prints as materialized (select * from public.card_name_mapping),
representatives as (
 select distinct on (name_jp,category) name_jp,category,card_id,min(image_url) image_url,sum(copies) copies
 from raw group by name_jp,category,card_id order by name_jp,category,sum(copies) desc,card_id
), print_images as (
 select card_id,min(image_url) image_url from raw group by card_id
),
labeled as (
 select g.*,coalesce(m.zh_name,n.zh_name,o.zh_name) zh_name,(m.zh_name is null and n.zh_name is null and o.zh_name is not null) manual,
 j.set_code,j.collector_number,coalesce(m.tw_image_url,j.image_url,pi.image_url,rep.image_url) image_url,
 coalesce(g.card_id,rep.card_id) representative_id
 from grouped g left join names n on n.jp_name=g.name_jp
 left join representatives rep on rep.name_jp=g.name_jp and rep.category=g.category
 left join prints m on m.jp_card_id=coalesce(g.card_id,rep.card_id)
 left join print_images pi on pi.card_id=coalesce(g.card_id,rep.card_id)
 left join public.card_name_overrides o on o.jp_name=g.name_jp
 left join public.jp_card_catalog j on j.card_id=coalesce(g.card_id,rep.card_id)
)
select jsonb_build_object('events',(select count(distinct event_id) from included),'decks',(select count(*) from included),
 'first_date',(select min(event_date) from included),'last_date',(select max(event_date) from included),
 'options',coalesce((select jsonb_agg(to_jsonb(o) order by depth,n desc,key) from options o),'[]'::jsonb),
 'rows',coalesce((select jsonb_agg(to_jsonb(l) order by used desc,copies desc,name_jp,category,card_id) from labeled l),'[]'::jsonb));
$function$;

