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
