CREATE OR REPLACE FUNCTION public.research_effect_candidates_v210(p_ids text[], p_pref text)
 RETURNS TABLE(jp_card_id text, jp_name text, tw_card_id text, zh_name text, tw_image_url text, set_code text, collector_number text, match_method text, standard_seen_at timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
with eligible_tw as materialized (select * from public.tw_card_catalog where standard_seen_at>=now()-interval '7 days'),
seeds as materialized (select j.card_id,j.name,j.effect_key from public.jp_card_catalog j where j.card_id=any(p_ids) and j.effect_key is not null and exists(select 1 from eligible_tw)),
same_jp as materialized (
 select s.card_id src,s.name src_name,j.card_id anchor from seeds s join public.jp_card_catalog j on j.effect_key=s.effect_key and j.name=s.name
), mapped as materialized (select m.* from public.card_name_mapping m where exists(select 1 from same_jp)), bridges as materialized (
 select a.src,a.src_name,a.anchor,m.tw_card_id,t.effect_key tw_key,t.name tw_name
 from same_jp a join mapped m on m.jp_card_id=a.anchor join public.tw_card_catalog t on t.card_id=m.tw_card_id
), choices as (
 select b.src,b.src_name,b.anchor,t.card_id,t.name,t.image_url,t.set_code,t.collector_number,t.gameplay,t.standard_seen_at,(select max(p.release_date) from public.catalog_product p where p.market_code='TW' and p.series_code=t.set_code and p.source_system='official') release_date,
 case when b.anchor=b.src and b.tw_card_id=t.card_id then 'exact' else 'effect' end method
 from bridges b join eligible_tw t on t.card_id=b.tw_card_id or (b.tw_key is not null and t.effect_key=b.tw_key and t.name=b.tw_name)
), dedup as (
 select distinct on (src,card_id) * from choices order by src,card_id,case when method='exact' then 0 else 1 end,anchor
), ranked as (
 select *,row_number() over(partition by src order by
 case when p_pref='original' and method='exact' then 0 when p_pref='original' then 1 else 0 end,
 case when p_pref='normal' and (gameplay->>'rarity' in ('C','U','R','RR') or (coalesce(gameplay->>'rarity','')='' and case when collector_number ~ '^[0-9]+/[0-9]+$' then split_part(collector_number,'/',1)::int<=split_part(collector_number,'/',2)::int else false end)) then 0
 when p_pref='rare' and gameplay->>'rarity' in ('AR','SAR','SR','UR','HR','MA','MUR') then 0 when p_pref in ('normal','rare') then 1 else 0 end,
 case when p_pref='newest' then release_date end desc nulls last,
 case when p_pref='newest' and card_id ~ '^[0-9]{1,10}$' then card_id::bigint end desc nulls last,
 case when method='exact' then 0 else 1 end,card_id) seq
 from dedup
)
select src,src_name,card_id,name,image_url,set_code,collector_number,method,standard_seen_at from ranked where seq=1 or (p_pref='all' and seq<=100) order by src,seq;
$function$;
revoke all on function public.research_effect_candidates_v210(text[],text) from public,anon,authenticated;
grant execute on function public.research_effect_candidates_v210(text[],text) to service_role;
notify pgrst,'reload schema';
