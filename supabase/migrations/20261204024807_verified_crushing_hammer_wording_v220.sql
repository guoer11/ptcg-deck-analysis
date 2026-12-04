CREATE OR REPLACE FUNCTION public.research_standard_candidates_v220(p_jp text[], p_tw text[], p_pref text)
 RETURNS TABLE(source_market text, source_id text, source_name text, tw_card_id text, zh_name text, tw_image_url text, set_code text, collector_number text, match_method text, standard_seen_at timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
with snap as materialized(select ids,checked_at from public.tw_standard_snapshot where singleton and checked_at>=now()-interval '24 hours'),
eligible as materialized(select c.*,s.checked_at verified_at,public.standard_energy_type_v220(c.name) energy_type from snap s cross join lateral unnest(s.ids) id join public.tw_card_catalog c on c.card_id=id),
jp as materialized(select j.card_id,j.name,j.effect_key,public.standard_energy_type_v220(j.name) energy_type from public.jp_card_catalog j where j.card_id=any(p_jp)),
tw as materialized(select t.card_id,t.name,t.effect_key,public.standard_energy_type_v220(t.name) energy_type from public.tw_card_catalog t where t.card_id=any(p_tw)),
anchors as materialized(select j.card_id src,j.name src_name,k.card_id anchor from jp j join public.jp_card_catalog k on k.card_id=j.card_id or (j.effect_key is not null and k.effect_key=j.effect_key and j.name=k.name) where j.energy_type is null
 union select j.card_id,j.name,k.card_id from jp j join public.jp_card_catalog k on k.card_id='50596' and k.name=j.name and k.effect_key='425830e41cbc8c5b1b050624c2bde88249c5b1a1db018c732934ce31410b0ea3' where j.card_id='36531' and j.effect_key='eca26a5566484f02fdb80d19eec761e67930752464dec3395cc920848e11a2d3'),
maps as materialized(select m.* from public.card_name_mapping m where exists(select 1 from anchors) and exists(select 1 from eligible)),
bridges as materialized(select a.src,a.src_name,a.anchor,t.card_id target_id,t.name target_name,t.effect_key from anchors a join maps m on m.jp_card_id=a.anchor join public.tw_card_catalog t on t.card_id=m.tw_card_id),
pairs as (
 select 'JP' market,b.src,b.src_name,e.card_id,case when b.src=b.anchor and b.target_id=e.card_id then 'exact' else 'effect' end method from bridges b join eligible e on e.card_id=b.target_id or (b.effect_key is not null and e.effect_key=b.effect_key and e.name=b.target_name)
 union all select 'JP',j.card_id,j.name,e.card_id,'energy' from jp j join eligible e on j.energy_type=e.energy_type where j.energy_type is not null
 union all select 'TW',t.card_id,t.name,e.card_id,case when t.card_id=e.card_id then 'exact' else 'effect' end from tw t join eligible e on t.card_id=e.card_id or (t.effect_key is not null and t.effect_key=e.effect_key and t.name=e.name)
 union all select 'TW',t.card_id,t.name,e.card_id,'energy' from tw t join eligible e on t.energy_type=e.energy_type where t.energy_type is not null
), ranked as (
 select p.*,e.name,e.image_url,e.set_code,e.collector_number,e.verified_at,
 row_number() over(partition by market,src order by
 case when market='TW' and p.src=p.card_id then 0 else 1 end,
 case when p_pref='original' and method='exact' then 0 when p_pref='original' then 1 else 0 end,
 case when p_pref='normal' and (e.gameplay->>'rarity' in ('C','U','R','RR') or (coalesce(e.gameplay->>'rarity','')='' and (e.energy_type is not null or case when e.collector_number ~ '^[0-9]+/[0-9]+$' then split_part(e.collector_number,'/',1)::int<=split_part(e.collector_number,'/',2)::int else false end))) then 0 when p_pref='rare' and e.gameplay->>'rarity' in ('AR','SAR','SR','UR','HR','MA','MUR') then 0 when p_pref in ('normal','rare') then 1 else 0 end,
 case when p_pref='newest' or method='energy' then e.card_id::bigint end desc nulls last,case when method='exact' then 0 else 1 end,e.card_id) seq
 from pairs p join eligible e on e.card_id=p.card_id
)
select market,src,src_name,card_id,name,image_url,ranked.set_code,ranked.collector_number,method,verified_at from ranked where seq=1;
$function$;
revoke all on function public.research_standard_candidates_v220(text[],text[],text) from public,anon,authenticated;
grant execute on function public.research_standard_candidates_v220(text[],text[],text) to service_role;
