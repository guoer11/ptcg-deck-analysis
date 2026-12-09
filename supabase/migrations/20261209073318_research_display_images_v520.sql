-- Display-only card art alternatives. This does not alter editor/standard mapping.
create function public.research_display_images_v520(p_ids text[])
returns table(jp_card_id text,jp_name text,tw_card_id text,zh_name text,tw_image_url text,image_match text)
language sql stable security invoker set search_path='' as $$
with source as materialized (
 select j.* from public.jp_card_catalog j where cardinality(p_ids) between 1 and 60 and j.card_id=any(p_ids)
), candidates as (
 select s.card_id as jp_card_id,s.name as jp_name,t.card_id as tw_card_id,m.zh_name,t.image_url as tw_image_url,'exact'::text as image_match,0 as priority
 from source s join public.card_name_mapping_cache_v501 m on m.jp_card_id=s.card_id join public.tw_card_catalog t on t.card_id=m.tw_card_id
 union all
 select s.card_id,s.name,t.card_id,m.zh_name,t.image_url,'effect',1
 from source s join public.jp_card_catalog j on j.name=s.name and j.effect_key=s.effect_key
 join public.card_name_mapping_cache_v501 m on m.jp_card_id=j.card_id join public.tw_card_catalog t on t.card_id=m.tw_card_id
 where s.gameplay->>'complete'='true' and j.gameplay->>'complete'='true' and t.gameplay->>'complete'='true'
 union all
 select s.card_id,s.name,t.card_id,t.name,t.image_url,'basic_energy',2
 from source s join (values ('基本草エネルギー','基本【草】能量'),('基本炎エネルギー','基本【火】能量'),('基本水エネルギー','基本【水】能量'),('基本雷エネルギー','基本【雷】能量'),('基本超エネルギー','基本【超】能量'),('基本闘エネルギー','基本【鬥】能量'),('基本悪エネルギー','基本【惡】能量'),('基本鋼エネルギー','基本【鋼】能量')) e(jp,zh) on s.name=e.jp
 join public.tw_card_catalog t on t.name=e.zh and t.gameplay->>'kind'='基本能量卡'
 where s.gameplay->>'kind'='基本エネルギー'
)
select distinct on (c.jp_card_id) c.jp_card_id,c.jp_name,c.tw_card_id,c.zh_name,c.tw_image_url,c.image_match
from candidates c
where c.tw_image_url ~ '^https://asia\.pokemon-card\.com/tw/card-img/[A-Za-z0-9_.%-]+\.(png|jpg|jpeg)$'
order by c.jp_card_id,c.priority,case when c.tw_card_id ~ '^[0-9]{1,10}$' then c.tw_card_id::bigint end desc nulls last,c.tw_card_id;
$$;
revoke all on function public.research_display_images_v520(text[]) from public,anon,authenticated;
grant execute on function public.research_display_images_v520(text[]) to service_role;
