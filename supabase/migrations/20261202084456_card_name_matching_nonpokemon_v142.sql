-- Non-Pokemon fallback: require observed category, compatible HP, modern non-promo set and number.
-- Only relax missing Taiwan illustrator; never override conflicting valid artist evidence.
create or replace view public.card_name_relaxed_candidates with (security_invoker=true) as
with cats as (
 select x->>'name_jp' name,min(x->>'category') cat
 from public.jp_decks cross join lateral jsonb_array_elements(cards) x
 group by 1 having count(distinct x->>'category')=1 and min(x->>'category') in ('ene','gds','tool','sup','sta')
), candidates as (
 select j.card_id jp_card_id,j.name jp_name,t.card_id tw_card_id,t.name zh_name,t.image_url tw_image_url,j.set_code,j.collector_number,c.cat
 from public.jp_card_catalog j join cats c on c.name=j.name
 join public.tw_card_catalog t on j.set_code=t.set_code and j.collector_number=t.collector_number
 where j.set_code ~ '^(SV[0-9][A-Z0-9]*|M[0-9][A-Z0-9]*|MC|MA)$'
 and j.collector_number ~ '^[0-9]+/[0-9]+$'
 and j.hp is null and t.hp is null and (c.cat='ene')=(t.name like '%能量')
 and (t.illustrator is null or lower(trim(t.illustrator)) in ('','n/a'))
 and j.name not like '基本%エネルギー'
), strict_names as (
 select j.name jp_name,min(t.name) zh_name,count(distinct t.name) n
 from public.jp_card_catalog j join public.tw_card_catalog t on j.set_code=t.set_code and j.collector_number=t.collector_number
 where j.set_code<>'' and j.collector_number<>'' and j.hp is not distinct from t.hp
 and j.illustrator is not null and t.illustrator is not null and lower(j.illustrator)=lower(t.illustrator)
 group by j.name
), consensus as (
 select jp_name,min(zh_name) zh_name,min(cat) cat,count(distinct set_code) nsets
 from candidates group by jp_name having count(distinct zh_name)=1
)
select c.jp_card_id,c.jp_name,c.tw_card_id,c.zh_name,c.tw_image_url,c.set_code,c.collector_number
from candidates c join consensus n using(jp_name)
left join strict_names s using(jp_name)
where (s.jp_name is null or (s.n=1 and s.zh_name=n.zh_name))
and (n.cat='ene' or n.nsets>=2 or (s.n=1 and s.zh_name=n.zh_name));
revoke all on public.card_name_relaxed_candidates from public,anon,authenticated;
grant select on public.card_name_relaxed_candidates to service_role;

create or replace view public.card_name_mapping with (security_invoker=true) as
with strict as (
 select j.card_id jp_card_id,j.name jp_name,t.card_id tw_card_id,t.name zh_name,t.image_url tw_image_url,j.set_code,j.collector_number,
 count(*) over(partition by j.card_id) n
 from public.jp_card_catalog j join public.tw_card_catalog t on j.set_code=t.set_code and j.collector_number=t.collector_number
 where j.set_code<>'' and j.collector_number<>'' and j.hp is not distinct from t.hp
 and j.illustrator is not null and t.illustrator is not null and lower(j.illustrator)=lower(t.illustrator)
), relaxed as (
 select c.*,count(*) over(partition by jp_card_id) n from public.card_name_relaxed_candidates c
)
select jp_card_id,jp_name,tw_card_id,zh_name,tw_image_url,set_code,collector_number from strict where n=1
union all
select r.jp_card_id,r.jp_name,r.tw_card_id,r.zh_name,r.tw_image_url,r.set_code,r.collector_number
from relaxed r where r.n=1 and not exists(select 1 from strict s where s.jp_card_id=r.jp_card_id);

create or replace view public.card_name_by_name with (security_invoker=true) as
with strict_pairs as (
 select j.name jp_name,t.name zh_name
 from public.jp_card_catalog j join public.tw_card_catalog t on j.set_code=t.set_code and j.collector_number=t.collector_number
 where j.set_code<>'' and j.collector_number<>'' and j.hp is not distinct from t.hp
 and j.illustrator is not null and t.illustrator is not null and lower(j.illustrator)=lower(t.illustrator)
), basic(jp_name,zh_name) as (
 values ('基本草エネルギー','基本草能量'),('基本炎エネルギー','基本火能量'),('基本水エネルギー','基本水能量'),('基本雷エネルギー','基本雷能量'),('基本超エネルギー','基本超能量'),('基本闘エネルギー','基本鬥能量'),('基本悪エネルギー','基本惡能量'),('基本鋼エネルギー','基本鋼能量')
), valid_basic as (
 select b.* from basic b where exists(select 1 from public.tw_card_catalog t where t.name=b.zh_name) and exists(select 1 from public.jp_card_catalog j where j.name=b.jp_name)
), pairs as (
 select * from strict_pairs
 union all select jp_name,zh_name from public.card_name_relaxed_candidates
)
select p.jp_name,min(p.zh_name) zh_name from pairs p where not exists(select 1 from valid_basic b where b.jp_name=p.jp_name)
group by p.jp_name having count(distinct p.zh_name)=1
union all select jp_name,zh_name from valid_basic;
