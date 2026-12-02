-- v1.1.0 additive research schema; legacy catalog and event writers unchanged.
create table public.research_species(
 species_id integer primary key,
 family_id integer not null,
 ja text not null,
 zh text not null,
 source_ref text not null
);
create index research_species_family_idx on public.research_species(family_id);
create table public.research_environment(
 id uuid primary key default gen_random_uuid(),
 market_code text not null check(market_code in ('JP','TW')),
 effective_from date not null,
 label text not null check(length(trim(label)) between 1 and 200),
 series_code text,
 source_url text,
 unique(market_code,effective_from)
);
alter table public.research_species enable row level security;
alter table public.research_environment enable row level security;
revoke all on public.research_species,public.research_environment from public,anon,authenticated;
grant select,insert,update on public.research_species,public.research_environment to service_role;
create function public.research_species_key(value text) returns text language sql immutable security invoker set search_path='' as $$
 select lower(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(value,''),'[[:space:]　]+','','g'),'^.*[の的]','',''),'^((メガ|超級|アローラ|ガラル|ヒスイ|パルデア|阿羅拉|伽勒爾|洗翠|帕底亞))+','','i'),'(VMAX|VSTAR|Xex|Yex|Zex|ex|GX|V|BREAK)$','','i'));
$$;
create or replace view public.research_catalog_rows with(security_invoker=true) as
with tw_names as (select zh_name,min(jp_name) jp_name from public.card_name_by_name group by zh_name having count(distinct jp_name)=1),
categories as (select x->>'card_id' as card_id,min(x->>'category') as category from public.jp_decks d cross join lateral jsonb_array_elements(d.cards) x group by x->>'card_id' having count(distinct x->>'category')=1),
tw_categories as (select m.tw_card_id,min(c.category) category from public.card_name_mapping m join categories c on c.card_id=m.jp_card_id group by m.tw_card_id having count(distinct c.category)=1),
cards as (
 select 'JP'::text market,j.card_id,j.name,j.set_code,j.collector_number,j.illustrator,j.hp,j.image_url,j.source_url,coalesce(m.zh_name,n.zh_name) as other_name,m.tw_card_id as other_id,m.tw_image_url as other_image,coalesce(c.category,case when j.hp is not null then 'pke' end) as category,null::text native_product
 from public.jp_card_catalog j left join public.card_name_mapping m on m.jp_card_id=j.card_id left join public.card_name_by_name n on n.jp_name=j.name left join categories c on c.card_id=j.card_id
 union all
 select 'TW',t.card_id,t.name,t.set_code,t.collector_number,t.illustrator,t.hp,t.image_url,t.source_url,n.jp_name,null::text,null::text,coalesce(c.category,case when t.hp is not null then 'pke' end),t.product_name
 from public.tw_card_catalog t left join tw_names n on n.zh_name=t.name left join tw_categories c on c.tw_card_id=t.card_id
), aliases as materialized (
 select distinct on (market,name_key) market,name_key,family_id,ja,zh from (
 select 'JP'::text market,lower(ja) name_key,family_id,ja,zh,species_id from public.research_species
 union all select 'TW',lower(zh),family_id,ja,zh,species_id from public.research_species
 ) x order by market,name_key,species_id
), keyed as materialized (
 select c.*,case when c.category='pke' or c.hp is not null then public.research_species_key(c.name) end as family_key from cards c
)
select c.market,c.card_id,c.name,c.set_code,c.collector_number,c.illustrator,c.hp,c.image_url,c.source_url,c.other_name,c.other_id,c.other_image,c.category,c.native_product,s.family_id,s.ja species_ja,s.zh species_zh,coalesce(p.product_name,c.native_product) product_name,p.release_date
from keyed c
left join aliases s on s.market=c.market and s.name_key=c.family_key
left join public.catalog_product p on p.market_code=c.market and p.source_system='official' and p.source_product_id=c.set_code and p.language_code=case when c.market='JP' then 'ja' else 'zh-TW' end;
create or replace view public.research_series with(security_invoker=true) as
with counts as (select 'JP'::text market,set_code,count(*) n,null::text product_name from public.jp_card_catalog group by set_code union all select 'TW',set_code,count(*),min(product_name) from public.tw_card_catalog group by set_code)
select c.market,c.set_code,c.n,coalesce(p.product_name,c.product_name) product_name,p.release_date,p.image_url from counts c left join public.catalog_product p on p.market_code=c.market and p.source_system='official' and p.source_product_id=c.set_code and p.language_code=case when c.market='JP' then 'ja' else 'zh-TW' end;
create or replace view public.research_event_environment with(security_invoker=true) as
select e.event_id,e.event_date,e.title,e.shop_name,e.division,e.prefecture,e.event_type,e.sync_state,env.id environment_id,env.label environment_label,env.effective_from
from public.jp_events e left join lateral (select id,label,effective_from from public.research_environment where market_code='JP' and effective_from<=e.event_date order by effective_from desc limit 1) env on true;
create function public.research_search(p_market text,p_query text,p_series text,p_family integer,p_category text,p_offset integer) returns jsonb language sql stable security invoker set search_path='' as $$
with matched as materialized (
select * from public.research_catalog_rows c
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
$$;
create function public.research_usage(p_market text,p_card_id text) returns jsonb language sql stable security invoker set search_path='' as $$
with targets as (
select p_card_id card_id where p_market='JP' and exists(select 1 from public.jp_card_catalog j where j.card_id=p_card_id)
union select jp_card_id from public.card_name_mapping where p_market='TW' and tw_card_id=p_card_id
), included as (
select r.event_id,r.rank,r.deck_code,e.event_date,e.title,e.shop_name,d.cards from public.jp_results r join public.jp_decks d on d.deck_code=r.deck_code and d.total_cards=60 join public.jp_events e on e.event_id=r.event_id
), used as (
select i.event_id,i.rank,i.deck_code,i.event_date,i.title,i.shop_name,(select sum((x->>'count')::int) from jsonb_array_elements(i.cards) x where x->>'card_id' in (select card_id from targets)) copies from included i
), hits as (select * from used where copies>0), examples as (select * from hits order by event_date desc,rank limit 50)
select jsonb_build_object('linked',exists(select 1 from targets),'decks',(select count(*) from included),'used',(select count(*) from hits),'copies',coalesce((select sum(copies) from hits),0),'rows',coalesce((select jsonb_agg(to_jsonb(examples)) from examples),'[]'::jsonb));
$$;
create function public.research_stats(p_environment text,p_query text) returns jsonb language sql stable security invoker set search_path='' as $$
with included as (
select r.event_id,r.result_no,d.cards from public.jp_results r join public.jp_decks d on d.deck_code=r.deck_code and d.total_cards=60 join public.research_event_environment e on e.event_id=r.event_id
where p_environment='' or (p_environment='unassigned' and e.environment_id is null) or e.environment_id::text=p_environment
), per_deck as (
select i.event_id,i.result_no,x->>'card_id' card_id,min(x->>'name_jp') name_jp,min(x->>'category') category,sum((x->>'count')::int) copies from included i cross join lateral jsonb_array_elements(i.cards) x group by i.event_id,i.result_no,x->>'card_id'
), grouped as (
select card_id,min(name_jp) name_jp,min(category) category,count(*) used,sum(copies) copies from per_deck group by card_id
), filtered as (
select g.*,coalesce(m.zh_name,n.zh_name) zh_name,j.set_code,j.collector_number from grouped g left join public.jp_card_catalog j using(card_id) left join public.card_name_mapping m on m.jp_card_id=g.card_id left join public.card_name_by_name n on n.jp_name=g.name_jp where p_query='' or strpos(lower(concat_ws(' ',g.name_jp,m.zh_name,n.zh_name,j.set_code,j.collector_number)),lower(p_query))>0 order by g.used desc,g.copies desc,g.card_id limit 150
)
select jsonb_build_object('decks',(select count(*) from included),'events',(select count(distinct event_id) from included),'rows',coalesce((select jsonb_agg(to_jsonb(filtered)) from filtered),'[]'::jsonb));
$$;
revoke all on public.research_catalog_rows,public.research_series,public.research_event_environment from public,anon,authenticated;
grant select on public.research_catalog_rows,public.research_series,public.research_event_environment to service_role;
revoke all on function public.research_species_key(text),public.research_search(text,text,text,integer,text,integer),public.research_usage(text,text),public.research_stats(text,text) from public,anon,authenticated;
grant execute on function public.research_species_key(text),public.research_search(text,text,text,integer,text,integer),public.research_usage(text,text),public.research_stats(text,text) to service_role;
