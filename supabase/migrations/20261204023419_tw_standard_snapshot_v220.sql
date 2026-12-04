
create table public.tw_standard_scan_pages (
 scan_id uuid not null, page integer not null check(page between 1 and 1500), last_page integer not null check(last_page between 1 and 1500), total integer not null check(total>=0),
 ids text[] not null check(cardinality(ids) between 1 and 100), checked_at timestamptz not null default now(),
 primary key(scan_id,page), check(page<=last_page)
);
create table public.tw_standard_snapshot (
 singleton boolean primary key default true check(singleton), scan_id uuid not null, ids text[] not null, checked_at timestamptz not null, page_count integer not null
);
alter table public.tw_standard_scan_pages enable row level security;
alter table public.tw_standard_snapshot enable row level security;
revoke all on public.tw_standard_scan_pages,public.tw_standard_snapshot from public,anon,authenticated;
grant select,insert,update,delete on public.tw_standard_scan_pages,public.tw_standard_snapshot to service_role;
create function public.publish_tw_standard_v220(p_scan uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare n int; l int; t int; first_at timestamptz; last_at timestamptz; all_ids text[];
begin
 select count(*),max(last_page),max(total),min(checked_at),max(checked_at) into n,l,t,first_at,last_at from public.tw_standard_scan_pages where scan_id=p_scan;
 if n=0 or n<>l or first_at<now()-interval '24 hours' or exists(select 1 from public.tw_standard_scan_pages where scan_id=p_scan and (last_page<>l or total<>t)) then raise exception 'Incomplete or changed official list'; end if;
 select array_agg(distinct x order by x) into all_ids from public.tw_standard_scan_pages p cross join lateral unnest(p.ids) x where p.scan_id=p_scan;
 if cardinality(all_ids)<1 or (t>0 and cardinality(all_ids)<>t) or exists(select 1 from unnest(all_ids) x left join public.tw_card_catalog c on c.card_id=x where c.card_id is null) then raise exception 'Official list count or catalog mismatch'; end if;
 insert into public.tw_standard_snapshot(singleton,scan_id,ids,checked_at,page_count) values(true,p_scan,all_ids,first_at,l) on conflict(singleton) do update set scan_id=excluded.scan_id,ids=excluded.ids,checked_at=excluded.checked_at,page_count=excluded.page_count where public.tw_standard_snapshot.checked_at<=excluded.checked_at;
 return jsonb_build_object('count',cardinality(all_ids),'checked_at',first_at,'pages',l);
end $$;
create function public.standard_energy_type_v220(p_name text) returns text language sql immutable security invoker set search_path='' as $$
select case regexp_replace(regexp_replace(translate(coalesce(p_name,''),'炎闘悪','火鬥惡'),'[【】［］[:space:]]','','g'),'^(基本|基礎)(.*)(エネルギー|能量)$','\2') when '草' then 'grass' when '火' then 'fire' when '水' then 'water' when '雷' then 'lightning' when '超' then 'psychic' when '鬥' then 'fighting' when '惡' then 'darkness' when '鋼' then 'metal' when '妖' then 'fairy' when 'フェアリー' then 'fairy' else null end;
$$;
create function public.research_standard_candidates_v220(p_jp text[],p_tw text[],p_pref text)
returns table(source_market text,source_id text,source_name text,tw_card_id text,zh_name text,tw_image_url text,set_code text,collector_number text,match_method text,standard_seen_at timestamptz)
language sql stable security invoker set search_path='' as $$
with snap as materialized(select ids,checked_at from public.tw_standard_snapshot where singleton and checked_at>=now()-interval '24 hours'),
eligible as materialized(select c.*,s.checked_at verified_at,public.standard_energy_type_v220(c.name) energy_type from snap s cross join lateral unnest(s.ids) id join public.tw_card_catalog c on c.card_id=id),
jp as materialized(select j.card_id,j.name,j.effect_key,public.standard_energy_type_v220(j.name) energy_type from public.jp_card_catalog j where j.card_id=any(p_jp)),
tw as materialized(select t.card_id,t.name,t.effect_key,public.standard_energy_type_v220(t.name) energy_type from public.tw_card_catalog t where t.card_id=any(p_tw)),
anchors as materialized(select j.card_id src,j.name src_name,k.card_id anchor from jp j join public.jp_card_catalog k on k.card_id=j.card_id or (j.effect_key is not null and k.effect_key=j.effect_key and j.name=k.name) where j.energy_type is null),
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
$$;
revoke all on function public.publish_tw_standard_v220(uuid),public.standard_energy_type_v220(text),public.research_standard_candidates_v220(text[],text[],text) from public,anon,authenticated;
grant execute on function public.publish_tw_standard_v220(uuid),public.standard_energy_type_v220(text),public.research_standard_candidates_v220(text[],text[],text) to service_role;
notify pgrst,'reload schema';

