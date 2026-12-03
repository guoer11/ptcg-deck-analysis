create or replace function public.research_deck_usage_details_v1100(p_environment text,p_division text,p_days integer,p_start date,p_end date,p_event_type integer,p_deck text,p_print boolean,p_name text,p_category text,p_card_id text,p_sort text,p_offset integer)
returns jsonb language sql stable security invoker set search_path='' as $$
with bounds as (select (now() at time zone 'Asia/Tokyo')::date today),
ranked as materialized (
 select r.event_id,r.result_no,r.deck_code,r.rank,r.points,e.event_date,e.title,e.shop_name,e.division,e.prefecture,e.event_type
 from public.jp_results r join public.research_event_environment e using(event_id) cross join bounds b
 where e.event_type in (1,2) and (p_event_type=0 or e.event_type=p_event_type) and e.event_date<=b.today
 and ((p_start is null and p_end is null and p_days in (0,7,14,30) and (p_days=0 or e.event_date>=b.today-(p_days-1)))
 or (p_start is not null and p_end is not null and p_days=0 and p_start<=p_end and p_end<=b.today and e.event_date between p_start and p_end))
 and (p_environment='' or (p_environment='unassigned' and e.environment_id is null) or e.environment_id::text=p_environment)
 and (p_division='' or e.division=p_division)
), classified as materialized (
 select c.deck_code,c.group_key,c.group_label,c.leaf_key,c.leaf_label,c.method,c.candidates from public.research_deck_classified c
 where exists(select 1 from ranked r where r.deck_code=c.deck_code)
), matches as materialized (
 select r.*,c.group_key,c.group_label,c.leaf_key,c.leaf_label,c.method,c.candidates,m.copies
 from ranked r join classified c using(deck_code) join public.jp_decks d using(deck_code)
 cross join lateral (
 select sum((x->>'count')::int) copies from jsonb_array_elements(d.cards) x
 where x->>'name_jp'=p_name and (x->>'category') is not distinct from p_category
 and (not p_print or (x->>'card_id') is not distinct from p_card_id)
 ) m
 where (p_deck='' or p_deck='g:'||c.group_key or p_deck='l:'||c.leaf_key) and m.copies>0
), ordered as (
 select *,row_number() over(order by case when p_sort='copies' then copies end desc nulls last,case when p_sort='rank' then rank end asc nulls last,event_date desc,event_id desc,rank asc nulls last,result_no) seq
 from matches
)
select jsonb_build_object('count',(select count(*) from matches),'copies',coalesce((select sum(copies) from matches),0),'rows',coalesce((select jsonb_agg(to_jsonb(o)-'seq' order by seq) from (select * from ordered order by seq limit 24 offset greatest(0,p_offset)) o),'[]'::jsonb));
$$;
revoke all on function public.research_deck_usage_details_v1100(text,text,integer,date,date,integer,text,boolean,text,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.research_deck_usage_details_v1100(text,text,integer,date,date,integer,text,boolean,text,text,text,text,integer) to service_role;
notify pgrst,'reload schema';
