create table public.research_tier_family (
 key text primary key check(key ~ '^tf-[a-f0-9-]{36}$'), label text not null check(length(btrim(label)) between 1 and 80), image_url text, secondary_image_url text
);
create table public.research_tier_family_member (
 group_key text primary key references public.research_deck_type(key) on delete cascade, family_key text not null references public.research_tier_family(key) on delete cascade
);
alter table public.research_tier_family enable row level security;
alter table public.research_tier_family_member enable row level security;
revoke all on public.research_tier_family,public.research_tier_family_member from public,anon,authenticated;
grant select,insert,update,delete on public.research_tier_family,public.research_tier_family_member to service_role;
create view public.research_tier_classified_v290 with (security_invoker=true) as
select c.deck_code,coalesce(f.key,c.group_key) group_key,coalesce(f.label,c.group_label) group_label,c.leaf_key,c.leaf_label,c.method,c.candidates,c.image,c.group_key original_group_key,c.group_label original_group_label
from public.research_deck_classified c left join public.research_tier_family_member m on m.group_key=c.group_key left join public.research_tier_family f on f.key=m.family_key;
revoke all on public.research_tier_classified_v290 from public,anon,authenticated;
grant select on public.research_tier_classified_v290 to service_role;
create function public.research_tier_family_save_v290(p_key text,p_label text,p_members text[],p_image text,p_secondary text,p_delete boolean) returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if p_key is null or p_key !~ '^tf-[a-f0-9-]{36}$' then raise exception 'Invalid family key'; end if;
 lock table public.research_tier_family,public.research_tier_family_member in share row exclusive mode;
 if p_delete then delete from public.research_tier_family where key=p_key;return jsonb_build_object('ok',true);end if;
 if p_label is null or length(btrim(p_label)) not between 1 and 80 or coalesce(cardinality(p_members),0)<1 or cardinality(p_members)>100 then raise exception 'Invalid family';end if;
 if exists(select 1 from unnest(p_members) k where k in ('unknown','mixed','pending') or not exists(select 1 from public.research_deck_type t where t.key=k and not t.retired and t.parent_key is null)) then raise exception 'Invalid member';end if;
 if exists(select 1 from public.research_tier_family_member m where m.group_key=any(p_members) and m.family_key<>p_key) then raise exception 'Member already assigned';end if;
 if (p_image is not null and not exists(select 1 from public.research_deck_type t where p_image in (t.image_url,t.secondary_image_url))) or (p_secondary is not null and not exists(select 1 from public.research_deck_type t where p_secondary in (t.image_url,t.secondary_image_url))) then raise exception 'Invalid artwork';end if;
 insert into public.research_tier_family(key,label,image_url,secondary_image_url) values(p_key,btrim(p_label),p_image,p_secondary) on conflict(key) do update set label=excluded.label,image_url=excluded.image_url,secondary_image_url=excluded.secondary_image_url;
 delete from public.research_tier_family_member where family_key=p_key;
 insert into public.research_tier_family_member(group_key,family_key) select distinct k,p_key from unnest(p_members) k;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.research_tier_family_save_v290(text,text,text[],text,text,boolean) from public,anon,authenticated;
grant execute on function public.research_tier_family_save_v290(text,text,text[],text,text,boolean) to service_role;
CREATE FUNCTION public.research_deck_usage_details_v290(p_environment text, p_division text, p_days integer, p_start date, p_end date, p_event_type integer, p_deck text, p_print boolean, p_name text, p_category text, p_card_id text, p_sort text, p_offset integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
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
 select c.deck_code,c.group_key,c.group_label,c.leaf_key,c.leaf_label,c.method,c.candidates from public.research_tier_classified_v290 c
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
$function$
;
CREATE FUNCTION public.research_deck_usage_v290(p_environment text, p_division text, p_days integer, p_start date, p_end date, p_event_type integer, p_deck text, p_print boolean)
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
 select c.deck_code,c.group_key,c.group_label,c.leaf_key,c.leaf_label from public.research_tier_classified_v290 c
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
$function$
;
CREATE FUNCTION public.research_tier_v290(p_environment text, p_division text, p_days integer, p_group text, p_offset integer, p_start date, p_end date, p_leaf text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
with bounds as (
 select (now() at time zone 'Asia/Tokyo')::date today
), ranked as materialized (
 select r.event_id,r.result_no,r.rank,r.points,r.deck_code,e.event_date,e.title,e.shop_name,e.division,e.prefecture,e.event_type
 from public.jp_results r join public.research_event_environment e using(event_id) cross join bounds b
 where e.event_type=2 and e.event_date<=b.today
 and ((p_start is null and p_end is null and p_days in (0,7,14,30) and (p_days=0 or e.event_date>=b.today-(p_days-1)))
 or (p_start is not null and p_end is not null and p_days=0 and p_start<=p_end and p_end<=b.today and e.event_date between p_start and p_end))
 and (p_environment='' or (p_environment='unassigned' and e.environment_id is null) or e.environment_id::text=p_environment)
 and (p_division='' or e.division=p_division) and r.rank between 1 and 16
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
 select * from included where group_key=p_group and (p_leaf='' or leaf_key=p_leaf) order by event_date desc,rank,event_id,result_no limit 36 offset greatest(p_offset,0)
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
 'count',(select count(*) from included where group_key=p_group and (p_leaf='' or leaf_key=p_leaf)),
 'rows',coalesce((select jsonb_agg(to_jsonb(d) order by event_date desc,rank,event_id,result_no) from detail d),'[]'::jsonb)
);
$function$
;
revoke all on function public.research_tier_v290(text,text,integer,text,integer,date,date,text), public.research_deck_usage_v290(text,text,integer,date,date,integer,text,boolean), public.research_deck_usage_details_v290(text,text,integer,date,date,integer,text,boolean,text,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.research_tier_v290(text,text,integer,text,integer,date,date,text), public.research_deck_usage_v290(text,text,integer,date,date,integer,text,boolean), public.research_deck_usage_details_v290(text,text,integer,date,date,integer,text,boolean,text,text,text,text,integer) to service_role;
select public.research_tier_family_save_v290('tf-'||gen_random_uuid()::text,'鋼路卡',array(select key from public.research_deck_type where not retired and label in ('金屬路卡(鋼)','魔靈路卡（鋼）','火雞路卡（鋼）')),(select image_url from public.research_deck_type where not retired and label='金屬路卡(鋼)'),null,false);
