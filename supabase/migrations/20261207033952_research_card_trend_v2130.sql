create function public.research_card_trend_v2130(p_environment text,p_division text,p_event_type integer,p_deck text,p_print boolean,p_periods jsonb) returns jsonb language sql stable security invoker set search_path='' as $$
with periods as materialized (
 select ord::int idx,(v->>'start')::date start_date,(v->>'end')::date end_date,0 band from jsonb_array_elements(p_periods) with ordinality a(v,ord)
 where ord<=6 and (v->>'start')::date<=(v->>'end')::date and (v->>'end')::date<=(now() at time zone 'Asia/Tokyo')::date
), ranges as materialized (
 select * from periods union all select 7,start_date,end_date,1 from periods where idx=2 union all select 8,start_date,end_date,2 from periods where idx=2
), ranked as materialized (
 select r.event_id,r.result_no,r.deck_code,r.rank,e.event_date from public.jp_results r join public.research_event_environment e using(event_id)
 where e.event_type in (1,2) and (p_event_type=0 or e.event_type=p_event_type)
 and (p_environment='' or (p_environment='unassigned' and e.environment_id is null) or e.environment_id::text=p_environment)
 and (p_division='' or e.division=p_division) and exists(select 1 from periods p where e.event_date between p.start_date and p.end_date)
), classified as materialized (
 select c.deck_code,c.group_key,c.leaf_key from public.research_tier_classified_v290 c where exists(select 1 from ranked r where r.deck_code=c.deck_code)
), included as materialized (
 select r.*,d.cards from ranked r join classified c using(deck_code) join public.jp_decks d using(deck_code)
 where p_deck='' or p_deck='g:'||c.group_key or p_deck='l:'||c.leaf_key
), samples as materialized (
 select p.idx,i.event_id,i.result_no,i.event_date from ranges p join included i on i.event_date between p.start_date and p.end_date
 and (p.band=0 or p.band=1 and i.rank between 1 and 4 or p.band=2 and i.rank between 5 and 16)
), raw as materialized (
 select i.event_id,i.result_no,x->>'name_jp' name_jp,x->>'category' category,x->>'card_id' card_id,x->>'image_url' image_url,(x->>'count')::int copies
 from included i cross join lateral jsonb_array_elements(i.cards) x
), per_deck as materialized (
 select event_id,result_no,name_jp,category,case when p_print then card_id else null end card_id,sum(copies) copies from raw group by 1,2,3,4,5
), grouped as (
 select s.idx,d.name_jp,d.category,d.card_id,count(*) used,sum(d.copies) copies from samples s join per_deck d using(event_id,result_no) group by 1,2,3,4
), representatives as (
 select distinct on (name_jp,category) name_jp,category,card_id,min(image_url) image_url from raw group by name_jp,category,card_id order by name_jp,category,sum(copies) desc,card_id
), print_images as (select card_id,min(image_url) image_url from raw group by card_id),
keys as (select distinct name_jp,category,card_id from grouped),
labeled as (
 select k.*,coalesce(m.zh_name,n.zh_name,o.zh_name) zh_name,(m.zh_name is null and n.zh_name is null and o.zh_name is not null) manual,
 j.set_code,j.collector_number,coalesce(m.tw_image_url,j.image_url,pi.image_url,rep.image_url) image_url
 from keys k left join public.card_name_by_name n on n.jp_name=k.name_jp
 left join representatives rep on rep.name_jp=k.name_jp and rep.category=k.category
 left join public.card_name_mapping m on m.jp_card_id=coalesce(k.card_id,rep.card_id)
 left join print_images pi on pi.card_id=coalesce(k.card_id,rep.card_id)
 left join public.card_name_overrides o on o.jp_name=k.name_jp
 left join public.jp_card_catalog j on j.card_id=coalesce(k.card_id,rep.card_id)
), totals as (select idx,count(*) decks,count(distinct event_id) events,min(event_date) first_date,max(event_date) last_date from samples group by idx)
select jsonb_build_object('periods',coalesce((select jsonb_agg(jsonb_build_object('idx',p.idx,'start',p.start_date,'end',p.end_date,'decks',coalesce(t.decks,0),'events',coalesce(t.events,0),'first_date',t.first_date,'last_date',t.last_date) order by p.idx) from ranges p left join totals t using(idx)),'[]'::jsonb),
'rows',coalesce((select jsonb_agg(to_jsonb(l)||jsonb_build_object('stats',coalesce((select jsonb_object_agg(g.idx,jsonb_build_object('used',g.used,'copies',g.copies)) from grouped g where g.name_jp is not distinct from l.name_jp and g.category is not distinct from l.category and g.card_id is not distinct from l.card_id),'{}'::jsonb)) order by l.name_jp,l.category,l.card_id) from labeled l),'[]'::jsonb));
$$;
revoke all on function public.research_card_trend_v2130(text,text,integer,text,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.research_card_trend_v2130(text,text,integer,text,boolean,jsonb) to service_role;
